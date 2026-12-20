<p align="center">
  <a href="https://comptia-plus.vercel.app/">
    <img src="docs/screenshots/00-banner.png" alt="CompTIA Study — Security+ and Pentest+ exam practice" width="100%">
  </a>
</p>

<h1 align="center">CompTIA Study — Security+ &amp; Pentest+ Exam Simulator</h1>

<p align="center">
  Timed, fullscreen-enforced practice exams, wrong-answer review, a personal dashboard, and a four-theme responsive interface.<br>
  <strong>No registration — just pick a username.</strong>
</p>

<p align="center">
  <a href="https://comptia-plus.vercel.app/"><img src="https://img.shields.io/badge/Live%20App-comptia--plus.vercel.app-111827?style=for-the-badge&logo=vercel&logoColor=white" alt="Open the live app"></a>
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12">
  <img src="https://img.shields.io/badge/Flask-3.1.3-000000?style=for-the-badge&logo=flask&logoColor=white" alt="Flask 3.1.3">
  <img src="https://img.shields.io/badge/Database-SQLite%20%7C%20Postgres-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="SQLite locally, PostgreSQL on Vercel">
  <img src="https://img.shields.io/badge/Questions-4%2C742-0ea5e9?style=for-the-badge" alt="4,742 practice questions">
</p>

## Live app

**Open the live site:** [comptia-plus.vercel.app](https://comptia-plus.vercel.app/)

The app runs a Flask backend and a static HTML/CSS/JavaScript SPA. The production deployment uses Neon Postgres for persistent storage; local development uses SQLite with no extra setup.

> **Independent study tool.** Not affiliated with CompTIA, Inc. COMPTIA, Security+, and PenTest+ are trademarks of CompTIA, Inc. This project uses practice questions only — it does not contain real or leaked exam questions.

---

## About

**CompTIA Study** is a complete exam-practice web app for:

| Exam | Code | Practice questions | Objective areas |
|---|---|---:|---|
| CompTIA Security+ | SY0-701 | **2,746** | 5 domains |
| CompTIA Pentest+ | PT0-003 | **1,996** | 5 domains |
| **Total** | | **4,742** | 10 domains |

Users enter a username and can immediately start a timed exam, without email, password, or registration. Answers are scored on the server; correct answers never leave the server while an exam is in progress.

The app is designed as a focused study tool: configure an exam, complete it under a timer and fullscreen gate, review every question, then track progress on a personal dashboard. Scores are retained for **24 hours** and cleaned up automatically.

### Highlights

- **4,742 practice questions** across Security+ (SY0-701) and Pentest+ (PT0-003) objective areas, each with four options.
- **Exam modes:** custom exam builder, Quick Start, three fixed practice papers per exam, and mixed Skill Boost sessions.
- **Real exam-style flow:** countdown timer, question palette, flag-for-review, previous/next navigation, answer progress, and timed submission.
- **Fullscreen enforcement:** an exam cannot start unless the page enters fullscreen; leaving fullscreen mid-exam pauses the timer and shows a resume gate.
- **Server-side scoring:** 0–1000 score, 750 pass mark (indicative), per-domain breakdown, and answer-key review after submission.
- **Personal dashboard:** score trend line chart, average/best scores, pass rate, domain mastery bars, and recent attempt history.
- **24-hour retention:** expired attempts are purged automatically while usernames remain.
- **Four themes:** Light, Classic Dark, Royal Purple, and Sunset Glass.
- **Responsive mobile layout** with a mobile-first header and exam navigation.
- **Optional admin panel:** usage stats, per-user results, database size, CSV export, and data cleanup controls.
- **Zero frontend build step:** a single Flask app with vanilla JavaScript and CSS.
- **Secure defaults:** no default admin password, server-side scoring, HTTP-only session cookies, and secure cookies on HTTPS deployments.

---

## Screenshots

### Home and exam picker

![Home page with Security+ and Pentest+ exam cards](docs/screenshots/02-home.png)

The home view lets a user choose Security+ or Pentest+, configure a custom exam, launch Quick Start, or open a fixed practice paper. Skill Boost sessions are available below the exam cards.

### Four built-in themes

The app ships with a light theme and three dark visual styles. Use the `⋯` menu in the header to switch between Light, Classic Dark, Royal Purple, and Sunset Glass.

![Grid showing Light, Classic Dark, Royal Purple, and Sunset Glass themes](docs/screenshots/12-themes-grid.png)

| Light | Classic Dark |
|---|---|
| ![Light theme](docs/screenshots/07-theme-light.png) | ![Classic Dark theme](docs/screenshots/08-theme-classic-dark.png) |
| **Royal Purple** | **Sunset Glass** |
| ![Royal Purple theme](docs/screenshots/09-theme-royal-purple.png) | ![Sunset Glass theme](docs/screenshots/10-theme-sunset-glass.png) |

<p align="center">
  <img src="docs/screenshots/11-theme-picker.png" alt="Theme picker open in the header" width="90%">
</p>

### Username access

![Login card asking for a username](docs/screenshots/01-login.png)

No account or email is required. Entering a username creates the study record and signs the user in for a 24-hour score history window.

### Mobile layout

<p align="center">
  <img src="docs/screenshots/06-mobile.png" alt="Mobile layout at 390px width" width="300">
</p>

The header, cards, sliders, theme picker, and exam controls adapt to small screens.

---

## Exam modes

| Mode | Questions | Time | Notes |
|---|---:|---:|---|
| **Custom exam** | 1–100 | 60–300 minutes | Choose Security+ or Pentest+, set the question count and time limit. Defaults to 30 questions / 120 minutes. |
| **Quick Start** | 90 | 90 minutes | One-click exam using the selected exam bank. |
| **Previous practice papers** | 30 | 60 minutes | Three fixed papers (`Paper 1`, `Paper 2`, `Paper 3`) per exam. The same questions appear every attempt, so users can measure improvement on identical material. |
| **Model Skill Boost** | 50 | 60 minutes | Mixed session of 25 Security+ + 25 Pentest+ questions, drawn fresh each time. |
| **Skill Boost papers** | 30 | 60 minutes | Three fixed mixed papers per exam for focused revision. |

### During an exam

- The timer counts down in the header and turns warning-colored in the final minutes.
- The question palette marks answered, unanswered, current, and flagged questions.
- Users can move with **Previous**, **Next**, jump via palette buttons, or flag questions.
- An unanswered-question warning appears before submitting early.
- If fullscreen is exited, the timer pauses and the exam is covered by a fullscreen resume gate. The user must re-enter fullscreen to continue.
- Submitting exits fullscreen and opens the result view.

### Scoring and review

- Every question is worth an equal share of **1,000 marks**, so the score is `round(correct / total * 1000)`.
- The displayed pass mark is **750/1000** (indicative; CompTIA uses scaled scores on the real exams).
- Results include correct count, wrong count, skipped count, time used, pass/fail status, and a per-domain summary.
- The review screen lists wrong and skipped answers, then all questions, marking the correct option and the user's choice.
- Review data includes the question, options, chosen answer, and correct answer; explanations are not shown in the UI.

---

## Question bank

| Exam | Domain | Questions |
|---|---|---:|
| **Security+ (SY0-701)** | 1. General Security Concepts | 311 |
| | 2. Threats, Vulnerabilities &amp; Mitigations | 615 |
| | 3. Security Architecture | 376 |
| | 4. Security Operations | 856 |
| | 5. Security Program Management | 588 |
| | **Security+ total** | **2,746** |
| **Pentest+ (PT0-003)** | 1. Planning and Scoping | 336 |
| | 2. Information Gathering &amp; Vulnerability Identification | 430 |
| | 3. Attacks and Exploits | 1,049 |
| | 4. Penetration Testing Tools | 103 |
| | 5. Reporting and Communication | 78 |
| | **Pentest+ total** | **1,996** |

### Sources and policy

The bank combines original exam-style questions with entries collected from public, free practice sources and deduplicated against the base bank:

- **ProfTIA** — public practice questions.
- **CertPracticeLab** — public JavaScript question banks.
- **CertQuests** — public free question data.
- **QuizBuffet** — public certification practice JSON, filtered and rewritten to direct question stems.
- **CertBlaze** — public Pentest+ practice questions.
- **iakhator/comptia-security-plus-701** — MIT-licensed SY0-701 practice bank.
- **Original questions** in `questions.py`.

Collection rules keep only questions with exactly four distinct options, a single correct answer, a non-empty stem, and no multi-select or simulation instructions. Off-syllabus Pentest+ filler is excluded. The bank is intended strictly for practice and revision; it is not a dump of live exam content.

The collection and cleanup scripts are included:

```bash
python3 collect_questions.py   # rebuild questions_collected.py from public sources
python3 polish_questions.py    # normalize length tells, option prefixes, and stems
```

Both scripts regenerate `questions_collected.py`; run them only if you want to refresh the bank and have network access.

---

## Tech stack

| Layer | Implementation |
|---|---|
| Backend | Python 3.12, Flask 3.1.3 |
| Frontend | Vanilla JavaScript, HTML5, CSS3 (no framework or bundler) |
| Local database | SQLite (`comptia.db`) |
| Production database | PostgreSQL (Neon on Vercel) via `psycopg` 3.3.10 |
| Sessions | Flask signed cookie sessions |
| Charts | Custom CSS bars and an HTML canvas line chart |
| Deployment | Vercel Python runtime; `vercel.json` sets a 60-second function limit |
| Themes | CSS custom properties, with dark-mode overrides and three dark theme variants |

### Architecture

```mermaid
flowchart LR
    U[Browser] -->|Static files| S[Flask static server]
    U -->|JSON API| A[Flask app.py]
    A -->|SQLite locally| DB1[(comptia.db)]
    A -->|Postgres on Vercel| DB2[(Neon Postgres)]
    A --> Q[Question banks\nquestions.py + questions_collected.py]
    A --> R[Server-side scoring\n24h retention & purge]
```

- **`app.py`** exposes the REST endpoints, scores submissions on the server, enforces login and admin roles, initializes the schema, and handles both SQLite and PostgreSQL.
- **`static/index.html`** defines the single-page views: home, exam, result, dashboard, and admin.
- **`static/app.js`** contains the SPA state machine, fullscreen gate, timer, palette, review, dashboard chart, theme controller, and admin actions.
- **`static/style.css`** includes the responsive layout, light/dark tokens, and the three dark themes.
- **`questions.py`** holds the original base bank; **`questions_collected.py`** holds the deduplicated collected bank.

### Repository layout

```text
.
├── app.py                     # Flask API, auth, scoring, retention, admin
├── questions.py               # original base question bank
├── questions_collected.py     # collected/deduplicated bank
├── collect_questions.py       # public-source collector
├── polish_questions.py        # bank cleanup and style normalization
├── requirements.txt           # Flask + psycopg
├── vercel.json                # Vercel function settings
├── .python-version            # Python 3.12
├── docs/
│   └── screenshots/           # README images (no exam/result captures)
└── static/
    ├── index.html
    ├── app.js
    ├── style.css
    ├── comptia-logo.png
    ├── security-logo.png
    ├── pentest-logo.png
    └── icons/
```

---

## Getting started locally

### Requirements

- Python 3.12+
- pip
- A modern browser (for fullscreen support)

### Run with SQLite

```bash
git clone https://github.com/abhinavms404/comptia-plus-app.git
cd comptia-plus-app

python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: enable the admin panel for this shell
export ADMIN_PASSWORD='choose-a-strong-password'

python app.py
```

Open <http://127.0.0.1:5000>. The SQLite database is created automatically at `comptia.db` in the project folder.

### Run with PostgreSQL

```bash
export DATABASE_URL='postgresql://user:password@host:5432/database'
export SECRET_KEY="$(openssl rand -hex 32)"
export ADMIN_PASSWORD='choose-a-strong-password'
python app.py
```

The schema is created automatically on first connection. On Vercel, `DATABASE_URL` is required because the serverless filesystem is not persistent.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | On Vercel | PostgreSQL connection string. If omitted locally, SQLite is used. |
| `SECRET_KEY` | On Vercel | Signs session cookies. Generate with `openssl rand -hex 32`. A local-only fallback exists for development. |
| `ADMIN_PASSWORD` | No | Enables admin login when set. If unset or empty, admin login is rejected. No default password is shipped. |
| `DB_PATH` | No | Overrides the local SQLite database path. |
| `PORT` | No | Local server port; defaults to `5000`. |

### Admin panel

Admin access is optional and environment-gated. Set `ADMIN_PASSWORD` before starting the app or deploying. The admin username is defined in the source code; the password is never stored in the repository.

The admin view provides:

- total usernames, submitted attempts, in-progress attempts, and database size;
- per-user attempts, best score, average score, and last attempt time;
- recent submitted scores;
- CSV export of submitted attempts;
- cleanup actions: delete a user, clear expired data, clear all scores while keeping usernames, or clear all data;
- `POST /api/my-data/clear` for user-initiated removal of personal attempts.

---

## API overview

All endpoints return JSON unless noted.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Serve the SPA. |
| `GET` | `/api/health` | Health check with bank sizes and storage mode. |
| `GET` | `/api/me` | Current session user, role, bank sizes, and limits. |
| `POST` | `/api/login` | Username sign-in; admin login requires `ADMIN_PASSWORD`. |
| `POST` | `/api/logout` | Clear the session. |
| `POST` | `/api/exam/start` | Start a custom, quick, paper, or Skill Boost exam. |
| `POST` | `/api/exam/submit` | Submit answers and calculate the score server-side. |
| `GET` | `/api/dashboard` | Personal attempts, score trend, and domain mastery. |
| `POST` | `/api/my-data/clear` | Delete the current user's attempts. |
| `GET` | `/api/admin/overview` | Admin users, attempts, and storage overview. |
| `POST` | `/api/admin/clear` | Admin cleanup scopes: `expired`, `all_scores`, `all_data`, `user`. |
| `GET` | `/api/admin/export.csv` | CSV download of submitted attempts. |

---

## Deployment notes

The project is configured for zero-config Flask hosting on Vercel:

1. Import the repository into Vercel.
2. Add a Postgres database (for example, a Neon integration) and set `DATABASE_URL`.
3. Set `SECRET_KEY` to a long random value.
4. Optionally set `ADMIN_PASSWORD` to enable the admin panel.
5. Deploy. `vercel.json` limits `app.py` to 60 seconds and excludes local database/runtime files.

Production uses `SESSION_COOKIE_SECURE` behavior automatically on HTTPS. Local `.env` files, SQLite databases, `.vercel/`, caches, and secrets are excluded by `.gitignore`.

### Data retention

- Submitted attempts are shown for **24 hours**.
- Expired attempts are purged automatically on access; the username record remains.
- The admin can clear expired data, all scores, all data, or an individual user.
- No admin password, API token, database URL, or `.env` file is included in this repository.

---

## Limitations and notes

- The 750/1000 pass mark is a study threshold based on the raw percentage, not an official CompTIA scaled score.
- Practice questions are for revision only and may not match the difficulty, wording, or distribution of the live exams.
- Explanations are not displayed in the result review UI.
- Admin login is disabled until `ADMIN_PASSWORD` is configured.
- Screenshots show the demo username `demo_showcase`; no credentials are embedded in the images.

---

## Credits and disclaimer

- Question sources are credited in the [Question bank](#question-bank) section and in `collect_questions.py`.
- CompTIA, Security+, and PenTest+ are trademarks of CompTIA, Inc. This project is an independent study tool and is not affiliated with, endorsed by, or sponsored by CompTIA.
- Third-party question banks remain subject to their respective source terms; review those terms before redistributing collected content.

<p align="center">
  <a href="https://comptia-plus.vercel.app/"><strong>Open the live app → comptia-plus.vercel.app</strong></a>
</p>
