#!/usr/bin/env python3
"""CompTIA Security+ / Pentest+ study web.

Username-only access (no registration). Scores are kept for 24 hours only:
expired attempts are purged automatically; the username record remains.
Admin: username `matrix`; set the ADMIN_PASSWORD environment variable to enable admin login.
Correct answers are never sent to the client during an exam; scoring is server-side.
"""
import csv
import hmac
import io
import json
import os
import random
import re
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import Flask, Response, jsonify, request, send_from_directory, session

from questions import PENTEST, SECURITY

try:  # large collected bank (see collect_questions.py); optional if absent
    from questions_collected import PENTEST_COLLECTED, SECURITY_COLLECTED

    SECURITY = SECURITY + SECURITY_COLLECTED
    PENTEST = PENTEST + PENTEST_COLLECTED
except Exception:
    pass

BASE = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = bool(os.environ.get("VERCEL"))
IS_VERCEL_HTTPS = IS_VERCEL and os.environ.get("VERCEL_ENV", "production") != "development"
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
DB_PATH = os.environ.get("DB_PATH") or (os.path.join("/tmp", "comptia.db") if IS_VERCEL else os.path.join(BASE, "comptia.db"))
ADMIN_USER = "matrix"
ADMIN_PASS = os.environ.get("ADMIN_PASSWORD", "")
RETENTION_HOURS = 24
PASS_MARK = 750  # indicative, on the 0-1000 scale used by this app

if USE_PG:
    import psycopg
    from psycopg.rows import dict_row

if IS_VERCEL and not USE_PG:
    raise RuntimeError(
        "DATABASE_URL (Postgres, e.g. Neon) is required on Vercel: serverless filesystems are not persistent."
    )

SECRET_KEY = os.environ.get("SECRET_KEY")
if IS_VERCEL and not SECRET_KEY:
    raise RuntimeError("SECRET_KEY environment variable is required on Vercel (generate with: openssl rand -hex 32).")
if not SECRET_KEY:
    SECRET_KEY = "comptia-study-local-secret-change-me"

app = Flask(__name__, static_folder="static", static_url_path="/static")
app.secret_key = SECRET_KEY
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=IS_VERCEL_HTTPS,
)

BANKS = {"security": SECURITY, "pentest": PENTEST}
EXAM_LABEL = {
    "security": "Security+ (SY0-701)",
    "pentest": "Pentest+ (PT0-002/003)",
    "skillboost": "🚀 Model Skill Boost Session",
}
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.\-]{3,30}$")


def now():
    return datetime.now(timezone.utc)


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds")


class _Conn:
    """Thin wrapper so the app can run on SQLite locally and Postgres on Vercel."""

    def __init__(self, raw, pg=False):
        self.raw = raw
        self.pg = pg

    def execute(self, sql, params=()):
        if self.pg:
            sql = sql.replace("?", "%s")
        return self.raw.execute(sql, params)

    def commit(self):
        self.raw.commit()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            self.raw.commit()
        else:
            self.raw.rollback()
        self.raw.close()
        return False


def db():
    if USE_PG:
        return _Conn(psycopg.connect(DATABASE_URL, row_factory=dict_row), pg=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    return _Conn(con)


def init_db():
    if USE_PG:
        users_sql = """CREATE TABLE IF NOT EXISTS users(
                   username TEXT PRIMARY KEY,
                   created_at TEXT NOT NULL)"""
        attempts_sql = """CREATE TABLE IF NOT EXISTS attempts(
                   id SERIAL PRIMARY KEY,
                   username TEXT NOT NULL,
                   exam TEXT NOT NULL,
                   num_q INTEGER NOT NULL,
                   time_limit_min INTEGER NOT NULL,
                   status TEXT NOT NULL DEFAULT 'in_progress',
                   questions_json TEXT NOT NULL,
                   answers_json TEXT,
                   correct INTEGER,
                   score INTEGER,
                   started_at TEXT NOT NULL,
                   submitted_at TEXT,
                   duration_sec INTEGER)"""
    else:
        users_sql = """CREATE TABLE IF NOT EXISTS users(
                   username TEXT PRIMARY KEY COLLATE NOCASE,
                   created_at TEXT NOT NULL)"""
        attempts_sql = """CREATE TABLE IF NOT EXISTS attempts(
                   id INTEGER PRIMARY KEY AUTOINCREMENT,
                   username TEXT NOT NULL,
                   exam TEXT NOT NULL,
                   num_q INTEGER NOT NULL,
                   time_limit_min INTEGER NOT NULL,
                   status TEXT NOT NULL DEFAULT 'in_progress',
                   questions_json TEXT NOT NULL,
                   answers_json TEXT,
                   correct INTEGER,
                   score INTEGER,
                   started_at TEXT NOT NULL,
                   submitted_at TEXT,
                   duration_sec INTEGER)"""
    with db() as con:
        con.execute(users_sql)
        con.execute(attempts_sql)
        if USE_PG:
            con.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username))"
            )
        con.execute("CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(username, submitted_at)")


def insert_attempt(con, username, exam, num_q, time_min, questions):
    sql = (
        "INSERT INTO attempts(username,exam,num_q,time_limit_min,status,questions_json,started_at)"
        " VALUES(?,?,?,?,?,?,?)"
    )
    params = (username, exam, num_q, time_min, "in_progress", json.dumps(questions), iso(now()))
    if USE_PG:
        return con.execute(sql + " RETURNING id", params).fetchone()["id"]
    return con.execute(sql, params).lastrowid


def storage_label():
    if USE_PG:
        return "postgres"
    return "sqlite-ephemeral" if IS_VERCEL else "sqlite"


def count_attempts(con):
    return con.execute("SELECT COUNT(*) AS n FROM attempts").fetchone()["n"]


def purge_expired():
    """Scores live for 24h only. Usernames remain; their old scores are removed."""
    cutoff = iso(now() - timedelta(hours=RETENTION_HOURS))
    stale_exam_cutoff = iso(now() - timedelta(hours=10))
    with db() as con:
        con.execute(
            "DELETE FROM attempts WHERE submitted_at IS NOT NULL AND submitted_at < ?",
            (cutoff,),
        )
        con.execute(
            "DELETE FROM attempts WHERE status='in_progress' AND started_at < ?",
            (stale_exam_cutoff,),
        )


_last_purge = 0.0


@app.before_request
def _purge():
    global _last_purge
    if not request.path.startswith("/api/"):
        return
    if time.time() - _last_purge < 60:
        return
    _last_purge = time.time()
    try:
        purge_expired()
    except Exception:
        pass  # DB may not exist on very first request; init_db runs at startup


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("username"):
            return jsonify(error="Please enter your username first."), 401
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if session.get("role") != "admin":
            return jsonify(error="Admin (matrix) login required."), 403
        return fn(*args, **kwargs)

    return wrapper


def public_question(q):
    return {"id": q["id"], "domain": q["domain"], "question": q["question"], "options": q["options"]}


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    return jsonify(
        ok=True,
        security_questions=len(SECURITY),
        pentest_questions=len(PENTEST),
        storage=storage_label(),
    )


@app.get("/api/me")
def me():
    return jsonify(
        username=session.get("username"),
        role=session.get("role", "user" if session.get("username") else None),
        security_questions=len(SECURITY),
        pentest_questions=len(PENTEST),
        max_questions=100,
        retention_hours=RETENTION_HOURS,
    )


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    if not USERNAME_RE.match(username):
        return jsonify(error="Username must be 3-30 characters: letters, numbers, _ . -"), 400
    if username.lower() == ADMIN_USER:
        if not ADMIN_PASS or not hmac.compare_digest(password, ADMIN_PASS):
            return jsonify(error="Admin password incorrect for 'matrix'."), 401
        session.clear()
        session["username"] = ADMIN_USER
        session["role"] = "admin"
        return jsonify(username=ADMIN_USER, role="admin")
    # Reserved-name guard: normal users cannot use 'matrix' without admin password (handled above).
    with db() as con:
        insert_sql = (
            "INSERT INTO users(username, created_at) VALUES(?,?) ON CONFLICT DO NOTHING"
            if USE_PG
            else "INSERT OR IGNORE INTO users(username, created_at) VALUES(?,?)"
        )
        con.execute(insert_sql, (username, iso(now())))
        canonical = con.execute(
            "SELECT username FROM users WHERE LOWER(username)=LOWER(?)", (username,)
        ).fetchone()["username"]
    session.clear()
    session["username"] = canonical
    session["role"] = "user"
    return jsonify(username=canonical, role="user")


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.post("/api/exam/start")
@login_required
def exam_start():
    if session.get("role") == "admin":
        return jsonify(error="Admin account (matrix) cannot sit exams. Use a study username."), 403
    data = request.get_json(silent=True) or {}
    if data.get("skill_boost"):
        # Model Skill Boost Session: mixed Security+ + Pentest+ practice set.
        # Built only from the legitimate practice bank - NOT real/leaked exam questions.
        pool = random.sample(SECURITY, 25) + random.sample(PENTEST, 25)
        random.shuffle(pool)
        questions = []
        for i, (domain, text, options, correct_idx, explanation) in enumerate(pool):
            opts = list(options)
            correct_text = opts[correct_idx]
            random.shuffle(opts)
            questions.append(
                {
                    "id": f"skillboost-{i}",
                    "domain": domain,
                    "question": text,
                    "options": opts,
                    "correct_index": opts.index(correct_text),
                }
            )
        with db() as con:
            attempt_id = insert_attempt(con, session["username"], "skillboost", 50, 60, questions)
        return jsonify(
            attempt_id=attempt_id,
            exam="skillboost",
            exam_label=EXAM_LABEL["skillboost"],
            total_questions=50,
            time_minutes=60,
            total_marks=1000,
            pass_mark=PASS_MARK,
            quick=False,
            paper=None,
            skill_boost=True,
            questions=[public_question(q) for q in questions],
        )
    exam = str(data.get("exam", "")).lower()
    if exam not in BANKS:
        return jsonify(error="Choose Security+ or Pentest+."), 400
    quick = bool(data.get("quick"))
    bank = BANKS[exam]
    paper = data.get("paper")
    rng = None
    if paper is not None:
        try:
            paper = int(paper)
        except (TypeError, ValueError):
            return jsonify(error="Invalid practice paper."), 400
        if not (1 <= paper <= 3):
            return jsonify(error="Practice papers are Paper 1, 2 or 3."), 400
        num_q, time_min = 30, 60
        rng = random.Random(f"paper:{exam}:{paper}")  # fixed paper: same questions every attempt
    elif quick:
        num_q, time_min = 90, 90
    else:
        try:
            num_q = int(data.get("num_questions", 30))
            time_min = int(data.get("time_minutes", 120))
        except (TypeError, ValueError):
            return jsonify(error="Invalid question count or time."), 400
    if not (1 <= num_q <= 100):
        return jsonify(error="Questions must be between 1 and 100 (max 100)."), 400
    if not (60 <= time_min <= 300):
        return jsonify(error="Time must be between 1 hour and 5 hours."), 400
    num_q = min(num_q, len(bank))
    if rng is not None:
        picked = rng.sample(range(len(bank)), num_q)
    else:
        picked = random.sample(range(len(bank)), num_q)
    questions = []
    for idx in picked:
        domain, text, options, correct_idx, explanation = bank[idx]
        opts = list(options)
        correct_text = opts[correct_idx]
        (rng or random).shuffle(opts)
        questions.append(
            {
                "id": f"{exam}-{idx}",
                "domain": domain,
                "question": text,
                "options": opts,
                "correct_index": opts.index(correct_text),
            }
        )
    with db() as con:
        attempt_id = insert_attempt(con, session["username"], exam, num_q, time_min, questions)
    return jsonify(
        attempt_id=attempt_id,
        exam=exam,
        exam_label=EXAM_LABEL[exam],
        total_questions=num_q,
        time_minutes=time_min,
        total_marks=1000,
        pass_mark=PASS_MARK,
        quick=quick,
        paper=paper,
        questions=[public_question(q) for q in questions],
    )


@app.post("/api/exam/submit")
@login_required
def exam_submit():
    data = request.get_json(silent=True) or {}
    try:
        attempt_id = int(data.get("attempt_id"))
        answers = data.get("answers") or []
    except (TypeError, ValueError):
        return jsonify(error="Invalid submission."), 400
    with db() as con:
        row = con.execute(
            "SELECT * FROM attempts WHERE id=? AND username=?", (attempt_id, session["username"])
        ).fetchone()
        if row is None:
            return jsonify(error="Exam not found for this user."), 404
        if row["status"] != "in_progress":
            return jsonify(error="This exam was already submitted."), 400
        questions = json.loads(row["questions_json"])
        review = []
        correct = 0
        for i, q in enumerate(questions):
            chosen = answers[i] if i < len(answers) else None
            if isinstance(chosen, bool) or not isinstance(chosen, int) or not (0 <= chosen < 4):
                chosen = None
            is_correct = chosen is not None and chosen == q["correct_index"]
            correct += 1 if is_correct else 0
            review.append(
                {
                    "number": i + 1,
                    "domain": q["domain"],
                    "question": q["question"],
                    "options": q["options"],
                    "chosen_index": chosen,
                    "correct_index": q["correct_index"],
                    "is_correct": is_correct,
                }
            )
        total = len(questions)
        score = round(correct / total * 1000) if total else 0
        submitted = now()
        started_at = datetime.fromisoformat(row["started_at"])
        duration = max(0, int((submitted - started_at).total_seconds()))
        if isinstance(data.get("elapsed_sec"), int) and 0 <= data["elapsed_sec"] <= row["time_limit_min"] * 60 + 60:
            duration = data["elapsed_sec"]
        con.execute(
            "UPDATE attempts SET status='submitted', answers_json=?, correct=?, score=?,"
            " submitted_at=?, duration_sec=? WHERE id=?",
            (json.dumps(answers), correct, score, iso(submitted), duration, attempt_id),
        )
    return jsonify(
        attempt_id=attempt_id,
        exam_label=EXAM_LABEL[row["exam"]],
        exam=row["exam"],
        correct=correct,
        total=total,
        score=score,
        total_marks=1000,
        percent=round(correct / total * 100, 1) if total else 0,
        passed=score >= PASS_MARK,
        pass_mark=PASS_MARK,
        duration_sec=duration,
        time_limit_min=row["time_limit_min"],
        submitted_at=iso(submitted),
        review=review,
    )


def fetch_attempts(username=None):
    with db() as con:
        if username:
            rows = con.execute(
                "SELECT * FROM attempts WHERE username=? AND status='submitted' ORDER BY submitted_at DESC",
                (username,),
            ).fetchall()
        else:
            rows = con.execute(
                "SELECT * FROM attempts WHERE status='submitted' ORDER BY submitted_at DESC"
            ).fetchall()
    return rows


def domain_mastery(rows):
    stats = {}
    for r in rows:
        try:
            qs = json.loads(r["questions_json"])
            ans = json.loads(r["answers_json"] or "[]")
        except Exception:
            continue
        for i, q in enumerate(qs):
            chosen = ans[i] if i < len(ans) else None
            ok = isinstance(chosen, int) and not isinstance(chosen, bool) and chosen == q["correct_index"]
            s = stats.setdefault(q["domain"], {"correct": 0, "total": 0})
            s["total"] += 1
            s["correct"] += 1 if ok else 0
    out = []
    for domain, s in sorted(stats.items()):
        out.append(
            {
                "domain": domain,
                "correct": s["correct"],
                "total": s["total"],
                "percent": round(s["correct"] / s["total"] * 100, 1) if s["total"] else 0,
            }
        )
    return out


@app.get("/api/dashboard")
@login_required
def dashboard():
    if session.get("role") == "admin":
        return jsonify(error="Use the admin panel for matrix. Study users use their own dashboard."), 403
    rows = fetch_attempts(session["username"])
    attempts = []
    for r in rows:
        attempts.append(
            {
                "id": r["id"],
                "exam": r["exam"],
                "exam_label": EXAM_LABEL.get(r["exam"], r["exam"]),
                "num_q": r["num_q"],
                "correct": r["correct"],
                "score": r["score"],
                "percent": round((r["correct"] or 0) / r["num_q"] * 100, 1) if r["num_q"] else 0,
                "passed": (r["score"] or 0) >= PASS_MARK,
                "submitted_at": r["submitted_at"],
                "duration_sec": r["duration_sec"],
                "time_limit_min": r["time_limit_min"],
            }
        )
    scores = [a["score"] for a in attempts]
    stats = {
        "attempts": len(attempts),
        "best": max(scores) if scores else None,
        "average": round(sum(scores) / len(scores)) if scores else None,
        "latest": scores[0] if scores else None,
        "pass_rate": round(sum(1 for a in attempts if a["passed"]) / len(attempts) * 100, 1) if attempts else None,
        "improvement_vs_first": (scores[0] - scores[-1]) if len(scores) >= 2 else None,
        "improvement_vs_previous": (scores[0] - scores[1]) if len(scores) >= 2 else None,
    }
    return jsonify(
        username=session["username"],
        retention_hours=RETENTION_HOURS,
        note="Scores are kept for 24 hours only, then automatically removed. Your username entry remains.",
        stats=stats,
        trend=list(reversed(attempts)),
        attempts=attempts,
        domains=domain_mastery(rows),
    )


@app.post("/api/my-data/clear")
@login_required
def clear_my_data():
    if session.get("role") == "admin":
        return jsonify(error="Admins use the admin panel."), 403
    with db() as con:
        con.execute("DELETE FROM attempts WHERE username=?", (session["username"],))
    return jsonify(ok=True, message="All your exam data was cleared.")


# ---------------- Admin ----------------
@app.get("/api/admin/overview")
@admin_required
def admin_overview():
    with db() as con:
        if USE_PG:
            db_size = con.execute(
                "SELECT pg_database_size(current_database()) AS n"
            ).fetchone()["n"]
            users = con.execute(
                """SELECT u.username, u.created_at,
                          COUNT(a.id) AS attempts,
                          MAX(a.score) AS best,
                          AVG(a.score)::float AS average,
                          MAX(a.submitted_at) AS last_attempt
                   FROM users u LEFT JOIN attempts a
                     ON LOWER(a.username)=LOWER(u.username) AND a.status='submitted'
                   GROUP BY u.username ORDER BY LOWER(u.username)"""
            ).fetchall()
        else:
            db_size = os.path.getsize(DB_PATH) if os.path.exists(DB_PATH) else 0
            users = con.execute(
                """SELECT u.username, u.created_at,
                          COUNT(a.id) AS attempts,
                          MAX(a.score) AS best,
                          AVG(a.score) AS average,
                          MAX(a.submitted_at) AS last_attempt
                   FROM users u LEFT JOIN attempts a
                     ON LOWER(a.username)=LOWER(u.username) AND a.status='submitted'
                   GROUP BY u.username ORDER BY u.username COLLATE NOCASE"""
            ).fetchall()
        total_attempts = con.execute(
            "SELECT COUNT(*) AS n FROM attempts WHERE status='submitted'"
        ).fetchone()["n"]
        in_progress = con.execute(
            "SELECT COUNT(*) AS n FROM attempts WHERE status='in_progress'"
        ).fetchone()["n"]
        recent = con.execute(
            """SELECT id, username, exam, num_q, correct, score, submitted_at, duration_sec
               FROM attempts WHERE status='submitted'
               ORDER BY submitted_at DESC LIMIT 100"""
        ).fetchall()
    return jsonify(
        db_size_bytes=db_size,
        users=[dict(u) for u in users],
        total_users=len(users),
        total_attempts=total_attempts,
        in_progress=in_progress,
        retention_hours=RETENTION_HOURS,
        recent=[
            {
                **dict(r),
                "exam_label": EXAM_LABEL.get(r["exam"], r["exam"]),
                "passed": (r["score"] or 0) >= PASS_MARK,
            }
            for r in recent
        ],
    )


@app.post("/api/admin/clear")
@admin_required
def admin_clear():
    data = request.get_json(silent=True) or {}
    scope = str(data.get("scope", ""))
    with db() as con:
        if scope == "expired":
            before = count_attempts(con)
            if USE_PG:
                con.commit()
            purge_expired()
            after = count_attempts(con)
            msg = f"Removed {before-after} expired/abandoned record(s)."
        elif scope == "all_scores":
            con.execute("DELETE FROM attempts")
            msg = "All exam attempts (in-progress and submitted) cleared. Usernames kept."
        elif scope == "all_data":
            con.execute("DELETE FROM attempts")
            con.execute("DELETE FROM users")
            msg = "All data cleared: attempts and username records removed."
        elif scope == "user":
            username = str(data.get("username", "")).strip()
            if not USERNAME_RE.match(username) or username.lower() == ADMIN_USER:
                return jsonify(error="Invalid user."), 400
            con.execute("DELETE FROM attempts WHERE LOWER(username)=LOWER(?)", (username,))
            con.execute("DELETE FROM users WHERE LOWER(username)=LOWER(?)", (username,))
            msg = f"User '{username}' and all their data were deleted."
        else:
            return jsonify(error="Unknown clear scope."), 400
        con.commit()
        if not USE_PG:
            con.execute("VACUUM")  # must run outside a transaction
    return jsonify(ok=True, message=msg)


@app.get("/api/admin/export.csv")
@admin_required
def admin_export():
    rows = fetch_attempts()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "username", "exam", "questions", "correct", "score_1000", "passed", "submitted_at", "duration_sec"])
    for r in rows:
        w.writerow(
            [
                r["id"], r["username"], EXAM_LABEL.get(r["exam"], r["exam"]), r["num_q"],
                r["correct"], r["score"], (r["score"] or 0) >= PASS_MARK,
                r["submitted_at"], r["duration_sec"],
            ]
        )
    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=comptia-scores.csv"},
    )


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "5000"))
    print(f"CompTIA study web on http://127.0.0.1:{port}  (bank: Security+={len(SECURITY)}, Pentest+={len(PENTEST)})")
    app.run(host="127.0.0.1", port=port, debug=False)
else:
    init_db()
