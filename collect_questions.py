#!/usr/bin/env python3
"""Collect free CompTIA practice questions from public sources and regenerate
questions_collected.py (deduplicated against questions.py and within itself).

Sources (public, free practice banks):
  - ProfTIA            https://www.proftia.com/practice/        (Sec 259, Pen relevant subset)
  - CertPracticeLab    https://certpracticelab.com/             (JS question banks, 120+120)
  - CertQuests         https://certquests.com/data/free/        (92 Sec / 61 Pen) + path packs
  - QuizBuffet         https://quizbuffet.com/data/certifications/ (1900 Sec / 2160 Pen JSON)
  - GitHub iakhator    MIT-licensed SY0-701 bank (400 questions) raw JSON
  - CertBlaze          https://www.certblaze.com/comptia/pt0-003/questions (180 Pen, 18 pages)

Filters: exactly 4 distinct options, single correct answer, non-empty stem and
explanation, no multi-select / simulation instructions, not a duplicate stem.
ProfTIA PenTest+ off-syllabus filler topics (Hardware/OS/Mobile/Troubleshooting/
Storage/Networking basics, "Security", Operational Procedures) are excluded -
those pages are generic A+ material, not PT0 objectives.
QuizBuffet PenTest+ "definition matching" templated stems are rewritten to a
direct stem and capped at one per keyword to avoid flooding the bank.
Run:  python3 collect_questions.py
"""
import html
import json
import re
import time
import urllib.request
from collections import Counter
from pathlib import Path

from questions import PENTEST as BASE_PEN, SECURITY as BASE_SEC

SEC1 = "1. General Security Concepts"
SEC2 = "2. Threats, Vulnerabilities & Mitigations"
SEC3 = "3. Security Architecture"
SEC4 = "4. Security Operations"
SEC5 = "5. Security Program Management"
P1 = "1. Planning and Scoping"
P2 = "2. Information Gathering & Vulnerability Identification"
P3 = "3. Attacks and Exploits"
P4 = "4. Penetration Testing Tools"
P5 = "5. Reporting and Communication"
SEC_BY_NUM = {1: SEC1, 2: SEC2, 3: SEC3, 4: SEC4, 5: SEC5}
PEN_BY_NUM = {1: P1, 2: P2, 3: P3, 4: P4, 5: P5}
UA = {"User-Agent": "Mozilla/5.0 (study downloader)"}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=45).read().decode(errors="ignore")


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(s)))).strip()


def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", str(s).lower()).strip()


stats = Counter()


def add(bucket, domain, stem, options, correct, explanation, source):
    stem = clean(stem)
    options = [clean(o) for o in (options or [])]
    explanation = clean(explanation or "")
    if len(stem) < 15 or len(options) != 4 or not isinstance(correct, int) or not (0 <= correct < 4):
        stats[f"reject_shape:{source}"] += 1
        return
    if any(not o for o in options) or len({norm(o) for o in options}) != 4:
        stats[f"reject_options:{source}"] += 1
        return
    low = stem.lower()
    if any(k in low for k in ("select two", "select three", "choose two", "choose three",
                               "simulation", "click on", "drag and drop", "instructions -")):
        stats[f"reject_multi_or_pbq:{source}"] += 1
        return
    if not explanation:
        explanation = f"Correct answer: {options[correct]}."
    key = norm(stem)
    if not key:
        return
    bucket.append((domain, stem, options, correct, explanation, source, key))


def letter_idx(letter):
    order = {"a": 0, "b": 1, "c": 2, "d": 3}
    return order.get(str(letter).strip().lower())


# ---------------- ProfTIA ----------------
def parse_proftia(t, domain):
    out = []
    for art in re.findall(r"<article.*?>(.*?)</article>", t, re.S):
        hm = re.search(r"<h2[^>]*>(.*?)</h2>", art, re.S)
        if not hm:
            continue
        qtext = re.sub(r"^Q\d+\.\s*", "", clean(hm.group(1)))
        opts, correct = [], None
        for li in re.findall(r"<li[^>]*>(.*?)</li>", art, re.S):
            iscorr = "✓ Correct" in li or "border-green" in li
            txt = re.sub(r"^[A-D]\.\s*", "", clean(li)).replace("✓ Correct", "").strip()
            opts.append(txt)
            if iscorr:
                correct = len(opts) - 1
        em = re.search(r"Explanation:</span>\s*(.*?)(?:<a |\Z)", art, re.S)
        expl = clean(em.group(1)) if em else ""
        out.append((qtext, opts, correct, expl))
    return out


def collect_proftia(sec_out, pen_out):
    sec_topics = {
        "general-security-concepts": SEC1,
        "threats-vulnerabilities-and-mitigations": SEC2,
        "security-architecture": SEC3,
        "security-operations": SEC4,
        "security-program-management-and-oversight": SEC5,
    }
    for slug, dom in sec_topics.items():
        try:
            for q, o, c, e in parse_proftia(get(f"https://www.proftia.com/practice/security-plus/{slug}.html"), dom):
                add(sec_out, dom, q, o, c, e, "proftia-sec")
        except Exception as ex:
            print("proftia sec", slug, "ERR", ex)
        time.sleep(0.3)
    pen_topics = {  # only genuinely PT0-relevant topics; A+ filler excluded
        "planning-and-scoping": P1,
        "attacks-and-exploits": P3,
        "post-exploitation": P3,
        "reporting-and-communication": P5,
        "more-practice-questions": P2,
    }
    for slug, dom in pen_topics.items():
        try:
            for q, o, c, e in parse_proftia(get(f"https://www.proftia.com/practice/pentest-plus/{slug}.html"), dom):
                d = dom
                if slug == "more-practice-questions" and re.search(r"nmap|scan|tool|script|burp|metasploit", q, re.I):
                    d = P4
                add(pen_out, d, q, o, c, e, "proftia-pen")
        except Exception as ex:
            print("proftia pen", slug, "ERR", ex)
        time.sleep(0.3)


# ---------------- CertPracticeLab ----------------
def collect_cpl(sec_out, pen_out):
    sec_map = {
        "General Security Concepts": SEC1,
        "Threats, Vulnerabilities & Mitigations": SEC2,
        "Threats, Vulnerabilities, and Mitigations": SEC2,
        "Security Architecture": SEC3,
        "Security Operations": SEC4,
        "Security Program Management & Oversight": SEC5,
    }
    pen_map = {
        "Engagement Management": P1,
        "Reconnaissance and Enumeration": P2,
        "Vulnerability Discovery and Analysis": P2,
        "Attacks and Exploits": P3,
        "Post-exploitation and Lateral Movement": P3,
    }

    def parse_js(url, varname):
        t = get(url)
        i = t.find(f"var {varname}")
        j = t.find("[", i)
        data, _ = json.JSONDecoder().raw_decode(t[j:])
        return data

    try:
        for q in parse_js("https://certpracticelab.com/questions-security-plus.js", "SECPLUS_QUESTIONS"):
            if q.get("type") != "single":
                stats["reject_multi_or_pbq:cpl-sec"] += 1
                continue
            opts = [o["label"] for o in q["options"]]
            corr = next((i for i, o in enumerate(q["options"]) if o.get("correct")), None)
            expl = (q["options"][corr].get("why") if corr is not None else "") or ""
            add(sec_out, sec_map.get(q.get("domainName"), SEC4), q["stem"], opts, corr, expl, "cpl-sec")
    except Exception as ex:
        print("cpl sec ERR", ex)
    try:
        for q in parse_js("https://certpracticelab.com/questions-pentest-plus.js", "PENTEST_QUESTIONS"):
            if q.get("type") != "single":
                stats["reject_multi_or_pbq:cpl-pen"] += 1
                continue
            opts = [o["label"] for o in q["options"]]
            corr = next((i for i, o in enumerate(q["options"]) if o.get("correct")), None)
            expl = (q["options"][corr].get("why") if corr is not None else "") or ""
            add(pen_out, pen_map.get(q.get("domainName"), P3), q["stem"], opts, corr, expl, "cpl-pen")
    except Exception as ex:
        print("cpl pen ERR", ex)


# ---------------- CertQuests ----------------
def sec_domain_from_tags(tags):
    t = " ".join(tags or []).lower()
    rules = [
        (("cryptograph", "pki", "cia", "authentication", "identity", "aaa", "zero trust"), SEC1),
        (("malware", "social", "attacks", "threat", "vulnerab"), SEC2),
        (("architecture", "network-security", "ids", "cloud", "endpoint", "resilience"), SEC3),
        (("incident", "forensic", "operations", "monitoring", "hardening", "patch"), SEC4),
        (("risk", "governance", "compliance", "policy", "program", "privacy", "audit"), SEC5),
    ]
    for keys, dom in rules:
        if any(k in t for k in keys):
            return dom
    return SEC4


def pen_domain_from_tags(tags):
    t = " ".join(tags or []).lower()
    rules = [
        (("planning", "scoping", "roe", "legal", "authorization", "engagement", "methodology", "ptes"), P1),
        (("recon", "enumeration", "scanning", "osint", "discovery"), P2),
        (("reporting", "communication", "documentation"), P5),
        (("tool", "nmap", "burp", "metasploit", "code", "script"), P4),
    ]
    for keys, dom in rules:
        if any(k in t for k in keys):
            return dom
    return P3


def collect_certquests(sec_out, pen_out):
    for pack, out, tagfn, src in [
        ("comptia-security-plus", sec_out, sec_domain_from_tags, "certquests-sec"),
        ("comptia-pentest", pen_out, pen_domain_from_tags, "certquests-pen"),
    ]:
        try:
            d = json.loads(get(f"https://certquests.com/data/free/{pack}.json"))
            for q in d.get("questions", []):
                if isinstance(q.get("correct"), list):
                    stats[f"reject_multi_or_pbq:{src}"] += 1
                    continue
                add(out, tagfn(q.get("tags")), q.get("question"), q.get("options"), q.get("correct"), q.get("explanation"), src)
        except Exception as ex:
            print("cq free", pack, "ERR", ex)
        # learning-path embedded quizzes (q/choices/correctIndex/explanation)
        try:
            d = json.loads(get(f"https://certquests.com/data/paths/{pack}.json"))

            def walk(o):
                if isinstance(o, dict):
                    if isinstance(o.get("questions"), list):
                        for q in o["questions"]:
                            if isinstance(q.get("correctIndex"), int) and len(q.get("choices", [])) == 4:
                                add(out, tagfn(q.get("tags")), q["q"], q["choices"], q["correctIndex"], q.get("explanation"), src + "-path")
                    for v in o.values():
                        walk(v)
                elif isinstance(o, list):
                    for v in o:
                        walk(v)

            walk(d)
        except Exception as ex:
            print("cq path", pack, "ERR", ex)


# ---------------- QuizBuffet ----------------
def collect_quizbuffet(sec_out, pen_out):
    sec_domains = {
        "general-security-concepts": SEC1,
        "threats-vulnerabilities-and-mitigations": SEC2,
        "security-architecture": SEC3,
        "security-operations": SEC4,
        "security-program-management-and-oversight": SEC5,
    }
    for slug, dom in sec_domains.items():
        try:
            d = json.loads(get(f"https://quizbuffet.com/data/certifications/comptia-security-plus/{slug}.json"))
            for q in d.get("questions", []):
                answers = q.get("answers", [])
                opts = [a.get("text") for a in answers]
                ids = [a.get("id") for a in answers]
                cletter = str(q.get("correct", "")).lower()
                idx = ids.index(cletter) if cletter in ids else letter_idx(cletter)
                expl = (q.get("explanations") or {}).get(cletter, "") if isinstance(q.get("explanations"), dict) else ""
                add(sec_out, dom, q.get("text"), opts, idx, expl, "quizbuffet-sec")
        except Exception as ex:
            print("qb sec", slug, "ERR", ex)
    pen_domains = {
        "engagement-management": P1,
        "reconnaissance-and-enumeration": P2,
        "vulnerability-discovery-and-analysis": P2,
        "attacks-and-exploits": P3,
        "post-exploitation-and-lateral-movement": P3,
    }
    seen_kw = set()
    for slug, dom in pen_domains.items():
        try:
            d = json.loads(get(f"https://quizbuffet.com/data/certifications/comptia-pentest-plus/{slug}.json"))
            for q in d.get("questions", []):
                answers = q.get("answers", [])
                opts = [a.get("text") for a in answers]
                ids = [a.get("id") for a in answers]
                cletter = str(q.get("correct", "")).lower()
                idx = ids.index(cletter) if cletter in ids else letter_idx(cletter)
                expl = (q.get("explanations") or {}).get(cletter, "") if isinstance(q.get("explanations"), dict) else ""
                stem = q.get("text", "")
                templated = ("best matches" in stem.lower()) or ("best describes" in stem.lower())
                if templated:
                    kw = q.get("keyword") or ""
                    if not kw or kw in seen_kw:
                        stats["reject_qb_templated_dup:quizbuffet-pen"] += 1
                        continue
                    seen_kw.add(kw)
                    stem = f"Which statement correctly describes this PenTest+ concept: {kw}?"
                add(pen_out, dom, stem, opts, idx, expl, "quizbuffet-pen")
        except Exception as ex:
            print("qb pen", slug, "ERR", ex)


# ---------------- GitHub iakhator (MIT, SY0-701) ----------------
def collect_github(sec_out):
    base = "https://raw.githubusercontent.com/iakhator/comptia-security-plus-701/main/src/data/"
    files = {f"ch{i}_{s}.json": i for i in range(1, 6) for s in ("TestA", "TestB")}
    files["finalExam.json"] = None
    for fname, ch in files.items():
        try:
            data = json.loads(get(base + fname))
        except Exception as ex:
            print("gh", fname, "ERR", ex)
            continue
        items = data if isinstance(data, list) else data.get("questions", [])
        for q in items:
            opts_d = q.get("options") or {}
            if isinstance(opts_d, dict):
                opts = [opts_d.get(k) for k in ("A", "B", "C", "D")]
            else:
                opts = list(opts_d)
            corr = letter_idx(q.get("correct"))
            if corr is None and isinstance(q.get("correct"), str) and q["correct"] in opts:
                corr = opts.index(q["correct"])
            dom = SEC_BY_NUM.get(ch) if ch else SEC4
            if not ch:
                m = re.search(r"[Oo]bjective\s+([1-5])", q.get("objective", ""))
                dom = SEC_BY_NUM.get(int(m.group(1)), SEC4) if m else SEC4
            add(sec_out, dom, q.get("question"), opts, corr, q.get("explanation"), "github-iakhator-sec")


# ---------------- CertBlaze PT0-003 ----------------
def collect_certblaze(pen_out):
    for page in range(1, 19):
        url = "https://www.certblaze.com/comptia/pt0-003/questions" if page == 1 else f"https://www.certblaze.com/comptia/pt0-003/questions/{page}"
        try:
            t = get(url)
        except Exception as ex:
            print("certblaze", page, "ERR", ex)
            continue
        for art in re.findall(r'<article class="question-card".*?</article>', t, re.S):
            qm = re.search(r'question-card__text">(.*?)</p>', art, re.S)
            if not qm:
                continue
            stem = clean(qm.group(1))
            opts, corr = [], None
            for lm in re.finditer(r'<label class="answer-option" data-correct="(True|False)">(.*?)</label>', art, re.S):
                txt = clean(re.sub(r'<span class="answer-option__letter">.*?</span>', "", lm.group(2), flags=re.S))
                opts.append(txt)
                if lm.group(1) == "True":
                    corr = len(opts) - 1
            em = re.search(r'question-card__explanation-text">(.*?)</p>', art, re.S)
            expl = clean(em.group(1)) if em else ""
            dom = pen_domain_from_tags([stem])
            add(pen_out, dom, stem, opts, corr, expl, "certblaze-pen")
        time.sleep(0.3)


def dedupe(bucket, base):
    seen = {norm(q[1]) for q in base}
    out, dropped = [], 0
    for domain, stem, options, correct, expl, source, key in bucket:
        if key in seen:
            dropped += 1
            stats[f"dup:{source}"] += 1
            continue
        seen.add(key)
        out.append((domain, stem, options, correct, expl))
    return out, dropped


REP_RE = re.compile(r"(executive summary|report (should|must|writing)|finding.*report|report.*finding|"
                    r"risk rating|severity.*report|remediation recommendation|attack narrative|"
                    r"report components|post-report|final report)", re.I)
TOOL_RE = re.compile(r"(which (of the following )?tools?|best tool|tool (is )?(used|best)|"
                     r"usage of (nmap|burp|metasploit)|nmap\s+-[a-z]|msfconsole|burp suite)", re.I)


def rebalance_pen(domain, stem):
    """PT0-003 sources fold tools/reporting into other domains; move clear
    report-artifact and tool-selection stems to P5/P4 for the PT0-001-style
    dashboard buckets used by this app. Conservative patterns only."""
    if REP_RE.search(stem):
        return P5
    if TOOL_RE.search(stem):
        return P4
    return domain


def main():
    sec_raw, pen_raw = [], []
    collect_proftia(sec_raw, pen_raw)
    collect_cpl(sec_raw, pen_raw)
    collect_certquests(sec_raw, pen_raw)
    collect_quizbuffet(sec_raw, pen_raw)
    collect_github(sec_raw)
    collect_certblaze(pen_raw)
    pen_raw = [(rebalance_pen(d, s), s, o, c, e, src, k) for d, s, o, c, e, src, k in pen_raw]
    sec_new, d1 = dedupe(sec_raw, BASE_SEC)
    pen_new, d2 = dedupe(pen_raw, BASE_PEN)
    print(f"raw collected: sec={len(sec_raw)} pen={len(pen_raw)}")
    print(f"after dedupe vs base+internal: sec={len(sec_new)} (dropped {d1}) pen={len(pen_new)} (dropped {d2})")
    print("by source kept:", Counter())
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")
    print("SEC domains:", Counter(q[0] for q in sec_new))
    print("PEN domains:", Counter(q[0] for q in pen_new))
    header = '''# Collected practice questions - regenerated by collect_questions.py.
# Sources: ProfTIA, CertPracticeLab, CertQuests, QuizBuffet, GitHub iakhator (MIT), CertBlaze.
# Format matches questions.py: (domain, question, [4 options], correct_index, explanation)
'''
    body = [header]
    body.append("SECURITY_COLLECTED = [\n")
    for q in sec_new:
        body.append(repr(q) + ",\n")
    body.append("]\n\nPENTEST_COLLECTED = [\n")
    for q in pen_new:
        body.append(repr(q) + ",\n")
    body.append("]\n")
    out = Path(__file__).with_name("questions_collected.py")
    out.write_text("".join(body), encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size/1024:.0f} KB); totals with base: SEC={len(BASE_SEC)+len(sec_new)} PEN={len(BASE_PEN)+len(pen_new)}")


if __name__ == "__main__":
    main()
