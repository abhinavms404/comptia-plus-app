"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const LETTERS = ["A", "B", "C", "D"];
let me = null;
let selectedExam = "security";
let exam = null; // {attemptId,label,questions[],timeLeft,answers[],flagged:Set,timerId,startedAt}
let modalCb = null;

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
let currentView = "home";
function moveGlider(glider, btn) {
  if (!glider || !btn || btn.hidden || !btn.offsetParent) { if (glider) glider.style.opacity = "0"; return; }
  glider.style.opacity = "1";
  glider.style.width = btn.offsetWidth + "px";
  glider.style.height = btn.offsetHeight + "px";
  glider.style.top = btn.offsetTop + "px";
  glider.style.transform = `translateX(${btn.offsetLeft}px)`;
}
function syncNavGlider(view) {
  const seg = $("#nav-seg");
  if (!seg) return;
  const glider = seg.querySelector(".seg-glider");
  const map = { home: "#btn-nav-home", exam: "#btn-nav-dash", result: "#btn-nav-dash", dashboard: "#btn-nav-dash", admin: "#btn-nav-admin" };
  const btn = $(map[view] || "#btn-nav-home");
  seg.querySelectorAll(".btn").forEach((b) => b.classList.toggle("seg-active", b === btn));
  requestAnimationFrame(() => moveGlider(glider, btn));
}
function syncThemeGlider() {
  const wrap = $(".theme-dots");
  if (!wrap) return;
  const glider = wrap.querySelector(".theme-glider");
  const btn = wrap.querySelector('[data-our-theme][aria-pressed="true"]');
  requestAnimationFrame(() => moveGlider(glider, btn));
}
window.addEventListener("resize", () => { syncNavGlider(currentView); syncThemeGlider(); });
window.addEventListener("load", () => setTimeout(() => { syncNavGlider(currentView); syncThemeGlider(); }, 350));

function show(view) {
  currentView = view;
  ["home", "exam", "result", "dashboard", "admin"].forEach((v) => {
    document.getElementById("view-" + v).hidden = v !== view;
  });
  window.scrollTo({ top: 0 });
  syncNavGlider(view);
}
function fmtTime(min) { return `${Math.floor(min / 60)}h ${min % 60}m`; }
function fmtClock(sec) {
  sec = Math.max(0, sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
function fmtDur(sec) { if (sec == null) return "—"; return fmtClock(sec); }
function fmtWhen(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function openModal(title, text, okLabel, cb) {
  const t = title.toLowerCase();
  const iconImg = $("#modal-icon-img"), iconText = $("#modal-icon-text");
  const iconSrc = t.includes("log out") ? "/static/icons/ic-logout.svg"
    : t.includes("submit") ? "/static/icons/ic-check.svg"
    : (t.includes("clear") || t.includes("delete")) ? "/static/icons/ic-trash.svg" : null;
  iconImg.hidden = !iconSrc;
  iconText.hidden = !!iconSrc;
  if (iconSrc) iconImg.src = iconSrc;
  $("#modal-title").textContent = title;
  $("#modal-text").textContent = text;
  $("#modal-ok").textContent = okLabel;
  modalCb = cb;
  $("#modal").hidden = false;
}
$("#modal-cancel").onclick = () => { $("#modal").hidden = true; modalCb = null; };
$("#modal-ok").onclick = () => { const cb = modalCb; $("#modal").hidden = true; modalCb = null; if (cb) cb(); };

function refreshChrome() {
  $("#whoami").textContent = me ? (me.role === "admin" ? "🛠️ matrix (admin)" : "👋 " + me.username) : "";
  $("#btn-logout").hidden = !me;
  $("#btn-nav-home").hidden = !me;
  if (me && me.role === "admin") { $("#btn-nav-admin").hidden = false; $("#btn-nav-dash").hidden = true; }
  else { $("#btn-nav-admin").hidden = true; $("#btn-nav-dash").hidden = !me; }
  const navSeg = $("#nav-seg");
  if (navSeg) navSeg.hidden = ![...navSeg.querySelectorAll(".btn")].some((b) => !b.hidden);
  $("#setup-area").hidden = !me || me.role === "admin";
  $("#login-card").style.display = me ? "none" : "";
  if (me && me.role === "admin") {
    // admins land directly in panel via dashboard button flow; show home with hint
    $("#login-card").style.display = "none";
  }
}

/* ---------- themes: Light + Adopix Classic / Royal Purple / Sunset ---------- */
function applyTheme(name) {
  const html = document.documentElement;
  if (name === "light") {
    delete html.dataset.theme;
    html.removeAttribute("data-ad-theme");
  } else {
    html.dataset.theme = "dark";
    if (name === "purple" || name === "sunset") html.dataset.adTheme = name;
    else html.removeAttribute("data-ad-theme");
  }
  try {
    localStorage.setItem("comptia-theme-v2", name);
    localStorage.setItem("comptia-theme", name === "light" ? "light" : "dark");
  } catch (e) {}
  $$("[data-our-theme]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ourTheme === name)));
  syncModeBtn();
  syncThemeGlider();
}
function syncModeBtn() {
  const btn = $("#btn-mode");
  if (!btn) return;
  btn.textContent = document.documentElement.dataset.theme === "dark" ? "☀️ Light" : "🌙 Dark";
}
$("#btn-mode").onclick = () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "classic");
function placeThemeMenu() {
  const m = $("#theme-menu");
  const bar = document.querySelector(".topbar");
  if (!m || !bar) return;
  const mobile = window.innerWidth <= 700;
  m.classList.toggle("menu-fixed", mobile);
  if (!mobile) { m.style.top = ""; m.style.left = ""; m.style.right = ""; m.style.width = ""; return; }
  const r = bar.getBoundingClientRect();
  m.style.setProperty("top", (r.bottom + 8) + "px", "important");
  m.style.setProperty("left", "10px", "important");
  m.style.setProperty("right", "10px", "important");
  m.style.setProperty("width", "auto", "important");
}
function closeThemeMenu() {
  const m = $("#theme-menu");
  if (m) { m.hidden = true; m.classList.remove("menu-fixed"); m.style.top = ""; }
  const b = $("#btn-menu");
  if (b) b.setAttribute("aria-expanded", "false");
}
$$("[data-our-theme]").forEach((b) => b.addEventListener("click", () => applyTheme(b.dataset.ourTheme)));
$("#btn-menu").onclick = (e) => {
  e.stopPropagation();
  const m = $("#theme-menu");
  m.hidden = !m.hidden;
  $("#btn-menu").setAttribute("aria-expanded", String(!m.hidden));
  if (!m.hidden) { placeThemeMenu(); requestAnimationFrame(() => { placeThemeMenu(); syncThemeGlider(); }); }
};
document.addEventListener("click", (e) => {
  const wrap = document.querySelector(".menu-wrap");
  const m = $("#theme-menu");
  if (wrap && !wrap.contains(e.target) && !(m && m.contains(e.target))) closeThemeMenu();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeThemeMenu(); });
window.addEventListener("resize", () => { const m = $("#theme-menu"); if (m && !m.hidden) placeThemeMenu(); });
window.addEventListener("scroll", () => { const m = $("#theme-menu"); if (m && !m.hidden && window.innerWidth <= 700) placeThemeMenu(); }, { passive: true });
const menuWrap = document.querySelector(".menu-wrap");
let menuCloseTimer = null;
menuWrap.addEventListener("mouseenter", () => clearTimeout(menuCloseTimer));
menuWrap.addEventListener("mouseleave", () => { menuCloseTimer = setTimeout(closeThemeMenu, 180); });
applyTheme((() => {
  try { return localStorage.getItem("comptia-theme-v2") || (localStorage.getItem("comptia-theme") === "dark" ? "classic" : "light"); }
  catch (e) { return "light"; }
})());

/* ---------- boot ---------- */
(async function init() {
  try {
    me = await api("/api/me");
    if (!me.username) me = null;
  } catch { me = null; }
  const h = await api("/api/health").catch(() => ({}));
  selectExam("security");
  syncSetup();
  refreshChrome();
  if (me && me.role === "admin") showAdmin();
})();

/* ---------- login ---------- */
$("#username").addEventListener("input", (e) => {
  $("#password").hidden = e.target.value.trim().toLowerCase() !== "matrix";
  if (!$("#password").hidden) $("#password").focus();
});
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#login-err").textContent = "";
  try {
    me = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ username: $("#username").value, password: $("#password").value }),
    });
    $("#password").value = "";
    refreshChrome();
    if (me.role === "admin") showAdmin();
    else show("home");
  } catch (err) { $("#login-err").textContent = err.message; }
});
async function logout() {
  stopExamTimer();
  exam = null;
  const gate = $("#fs-gate"); if (gate) gate.hidden = true;
  await exitExamFullscreen();
  await api("/api/logout", { method: "POST" }).catch(() => {});
  me = null; refreshChrome(); show("home");
}
$("#btn-logout").onclick = () => {
  const inExam = !!(exam && exam.timerId);
  openModal("Log out?", inExam
    ? "You have an exam in progress — logging out will discard it. Continue?"
    : "You will be logged out. Continue?",
    "Yes, log out", logout);
};
$("#btn-nav-home").onclick = () => { stopExamTimer(); exam = null; const gate=$("#fs-gate"); if (gate) gate.hidden = true; exitExamFullscreen(); show("home"); };

/* ---------- setup ---------- */
function selectExam(ex) {
  selectedExam = ex;
  $$(".exam-card").forEach((c) => {
    const on = c.dataset.exam === ex;
    c.classList.toggle("selected", on);
    const lab = c.querySelector(".exam-cta-label");
    if (lab) lab.textContent = on ? "Selected" : "Select exam";
  });
  const pn = $("#paper-exam-name");
  if (pn) pn.textContent = ex === "security" ? "Security+" : "Pentest+";
  const bs = $("#boost-papers-security"), bp = $("#boost-papers-pentest");
  if (bs && bp) { bs.hidden = ex !== "security"; bp.hidden = ex !== "pentest"; }
}
function examSplash(btn, e) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.15;
  const span = document.createElement("span");
  span.className = "ad-ripple exam-ripple";
  span.style.width = span.style.height = size + "px";
  span.style.left = (e.clientX - rect.left - size / 2) + "px";
  span.style.top = (e.clientY - rect.top - size / 2) + "px";
  btn.appendChild(span);
  span.addEventListener("animationend", () => span.remove(), { once: true });
}
$$(".exam-card").forEach((c) => {
  c.addEventListener("pointerdown", (e) => examSplash(c, e));
  c.addEventListener("click", () => selectExam(c.dataset.exam));
});

function syncSetup() {
  const n = +$("#numq").value, t = +$("#time").value;
  $("#numq-num").value = n;
  $("#time-label").textContent = fmtTime(t);
  $("#setup-summary").textContent = `${n} questions · ${fmtTime(t)} · 1000 marks · ${selectedExam === "security" ? "Security+" : "Pentest+"}`;
}
$("#numq").addEventListener("input", syncSetup);
$("#time").addEventListener("input", syncSetup);
$("#numq-num").addEventListener("change", (e) => {
  let v = Math.max(1, Math.min(100, +e.target.value || 1));
  $("#numq").value = v; syncSetup();
});
async function startExam(payload) {
  $("#setup-err").textContent = "";
  const ok = await enterExamFullscreen();
  if (!ok) {
    const supported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen || document.documentElement.msRequestFullscreen);
    $("#setup-err").textContent = supported
      ? "Fullscreen is required to start the exam. Please allow fullscreen permission and click Start again."
      : "Fullscreen is required to start the exam, but this browser does not support fullscreen. Please use a modern browser (Chrome/Edge/Firefox).";
    return;
  }
  try {
    const data = await api("/api/exam/start", { method: "POST", body: JSON.stringify(payload) });
    exam = {
      attemptId: data.attempt_id,
      label: data.exam_label,
      questions: data.questions,
      answers: Array(data.total_questions).fill(null),
      flagged: new Set(),
      idx: 0,
      timeLeft: data.time_minutes * 60,
      totalSec: data.time_minutes * 60,
      timerId: null,
    };
    $("#exam-title").textContent = data.exam_label;
    $("#exam-sub").textContent = `${data.total_questions} questions · ${fmtTime(data.time_minutes)} · 1000 marks · Pass 750${data.paper ? ` · 📄 Paper ${data.paper}` : ""}`;
    show("exam");
    renderQuestion();
    renderPalette();
    exam.timerId = setInterval(tick, 1000);
    tick();
  } catch (err) {
    $("#setup-err").textContent = err.message;
    await exitExamFullscreen();
  }
}
$("#btn-start").onclick = () => startExam({ exam: selectedExam, num_questions: +$("#numq").value, time_minutes: +$("#time").value });
$("#btn-quick").onclick = () => startExam({ exam: selectedExam, quick: true });
$$(".paper-btn").forEach((b) => b.addEventListener("click", () => startExam({ exam: selectedExam, paper: +b.dataset.paper })));
$("#btn-skillboost").onclick = () => startExam({ skill_boost: true });
$$(".boost-paper-btn").forEach((b) => b.addEventListener("click", () => startExam({ exam: b.dataset.exam, paper: +b.dataset.paper })));

/* ---------- exam UI ---------- */
function answeredCount() { return exam.answers.filter((a) => a !== null).length; }
function renderQuestion() {
  const q = exam.questions[exam.idx];
  $("#q-domain").textContent = q.domain;
  $("#q-number").textContent = `Question ${exam.idx + 1} of ${exam.questions.length}`;
  $("#q-text").textContent = q.question;
  const box = $("#q-options");
  box.innerHTML = "";
  q.options.forEach((opt, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "option" + (exam.answers[exam.idx] === i ? " selected" : "");
    b.innerHTML = `<span class="letter">${LETTERS[i]}</span><span></span>`;
    b.querySelector("span:last-child").textContent = opt;
    b.onclick = () => { exam.answers[exam.idx] = i; renderQuestion(); renderPalette(); };
    box.appendChild(b);
  });
  $("#btn-prev").disabled = exam.idx === 0;
  $("#btn-next").textContent = exam.idx === exam.questions.length - 1 ? "Last question ✓" : "Next →";
  const flag = $("#btn-flag");
  flag.classList.toggle("active", exam.flagged.has(exam.idx));
  flag.textContent = exam.flagged.has(exam.idx) ? "🚩 Flagged" : "🚩 Flag";
  updateProgress();
}
function updateProgress() {
  const done = answeredCount();
  $("#progress-bar").style.width = `${(done / exam.questions.length) * 100}%`;
  $("#progress-text").textContent = `${done}/${exam.questions.length} answered`;
  $("#palette-count").textContent = `${done} answered · ${exam.questions.length - done} remaining · ${exam.flagged.size} flagged`;
}
function renderPalette() {
  const pal = $("#palette");
  pal.innerHTML = "";
  exam.questions.forEach((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pal-btn" + (exam.answers[i] !== null ? " answered" : "") + (exam.flagged.has(i) ? " flagged" : "") + (i === exam.idx ? " current" : "");
    b.textContent = i + 1;
    b.onclick = () => { exam.idx = i; renderQuestion(); renderPalette(); };
    pal.appendChild(b);
  });
  updateProgress();
}
function tick() {
  if (!exam) return;
  exam.timeLeft -= 1;
  const t = $("#timer");
  t.textContent = fmtClock(exam.timeLeft);
  t.classList.toggle("low", exam.timeLeft <= 300);
  if (exam.timeLeft <= 0) { stopExamTimer(); submitExam(true); }
}
function stopExamTimer() { if (exam && exam.timerId) { clearInterval(exam.timerId); exam.timerId = null; } }
function pauseForFullscreen() {
  if (!exam) return;
  stopExamTimer();
  const gate = $("#fs-gate");
  const err = $("#fs-gate-err");
  if (err) err.textContent = "";
  if (gate) gate.hidden = false;
}
function resumeAfterFullscreen() {
  const gate = $("#fs-gate");
  if (gate) gate.hidden = true;
  if (!exam || exam.timerId) return;
  exam.timerId = setInterval(tick, 1000);
  tick();
}
document.addEventListener("fullscreenchange", () => {
  if (!exam) { const g=$("#fs-gate"); if (g) g.hidden = true; return; }
  if (!isFullscreen()) pauseForFullscreen();
  else resumeAfterFullscreen();
});
document.addEventListener("webkitfullscreenchange", () => {
  if (!exam) { const g=$("#fs-gate"); if (g) g.hidden = true; return; }
  if (!isFullscreen()) pauseForFullscreen();
  else resumeAfterFullscreen();
});
const fsResumeBtn = document.getElementById("btn-fs-resume");
if (fsResumeBtn) fsResumeBtn.onclick = async () => {
  const err = $("#fs-gate-err");
  if (err) err.textContent = "";
  const ok = await enterExamFullscreen();
  if (!ok) { if (err) err.textContent = "Fullscreen permission was blocked. Click the browser’s site/fullscreen permission and try again."; }
};
function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
async function enterExamFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (isFullscreen()) return true;
  if (!req) return false;
  try { await req.call(el); } catch (e) { /* blocked */ }
  return isFullscreen();
}
async function exitExamFullscreen() {
  const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
  if (!isFullscreen() || !exit) return;
  try { await exit.call(document); } catch (e) { /* ignore */ }
}
$("#btn-prev").onclick = () => { if (exam.idx > 0) { exam.idx--; renderQuestion(); renderPalette(); } };
$("#btn-next").onclick = () => { if (exam.idx < exam.questions.length - 1) { exam.idx++; renderQuestion(); renderPalette(); } };
$("#btn-flag").onclick = () => {
  exam.flagged.has(exam.idx) ? exam.flagged.delete(exam.idx) : exam.flagged.add(exam.idx);
  renderQuestion(); renderPalette();
};
function confirmSubmit(auto) {
  const left = exam.questions.length - answeredCount();
  if (auto) return submitExam(true);
  openModal("Submit exam?", left > 0
    ? `You still have ${left} unanswered question(s). You can still go back — submit anyway? Your score will be calculated out of 1000 and wrong answers will be shown for review.`
    : "All questions answered. Submit now? Your score out of 1000 and wrong-answer review will be shown.",
    "Yes, submit", () => submitExam(false));
}
$("#btn-submit-2").onclick = () => confirmSubmit(false);
window.addEventListener("beforeunload", (e) => { if (exam && exam.timerId) { e.preventDefault(); e.returnValue = ""; } });

async function submitExam(auto) {
  if (!exam) return;
  const current = exam;
  stopExamTimer();
  $("#exam-err").textContent = "";
  try {
    const data = await api("/api/exam/submit", {
      method: "POST",
      body: JSON.stringify({ attempt_id: current.attemptId, answers: current.answers }),
    });
    exam = null;
    await exitExamFullscreen();
    renderResult(data);
  } catch (err) {
    $("#exam-err").textContent = err.message + (auto ? " (time expired — please submit manually)" : "");
    if (!auto) current.timerId = setInterval(tick, 1000);
  }
}

/* ---------- result ---------- */
function reviewCard(r, showAll) {
  const div = document.createElement("div");
  div.className = "card review-card" + (r.is_correct ? "" : " wrong");
  const opts = r.options.map((o, i) => {
    let cls = "";
    if (i === r.correct_index) cls = ' class="correct-opt"';
    else if (i === r.chosen_index) cls = ' class="wrong-opt"';
    const marker = i === r.correct_index ? " ✅ Correct" : (i === r.chosen_index ? " ❌ Your answer" : "");
    return `<li${cls}>${LETTERS[i]}. ${escapeHtml(o)}${marker}</li>`;
  }).join("");
  div.innerHTML = `<span class="chip">${escapeHtml(r.domain)}</span> <span class="muted">Q${r.number}</span>
    <h4></h4><ol>${opts}</ol>`;
  div.querySelector("h4").textContent = r.question;
  return div;
}
function escapeHtml(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

function renderResult(data) {
  $("#res-score").textContent = data.score;
  $("#score-ring").style.setProperty("--p", data.score / 10);
  $("#score-ring").style.background = `conic-gradient(${data.passed ? "var(--green)" : "var(--red)"} ${data.score / 10}%, var(--panel2) 0)`;
  $("#res-title").textContent = `${data.exam_label} — ${data.total} questions`;
  const badge = $("#res-pass");
  badge.textContent = data.passed ? `✅ PASS — ${data.score}/1000 (pass mark ${data.pass_mark})` : `❌ Not yet — ${data.score}/1000 (pass mark ${data.pass_mark})`;
  badge.className = "pass-badge " + (data.passed ? "pass" : "fail");
  const frac = $("#res-fraction");
  frac.innerHTML = "";
  const big = document.createElement("span");
  big.textContent = `${data.correct} / ${data.total}`;
  const lbl = document.createElement("span");
  lbl.className = "res-fraction-label";
  lbl.textContent = " questions correct";
  frac.append(big, lbl);
  const skipped = data.total - data.correct - data.review.filter((r) => !r.is_correct && r.chosen_index === null).length * 0;
  const wrong = data.review.filter((r) => !r.is_correct && r.chosen_index !== null).length;
  const unans = data.review.filter((r) => r.chosen_index === null).length;
  $("#res-stats").innerHTML = [
    [data.score + "/1000", "Your mark"], [`${data.percent}%`, "Percentage"],
    [`${data.correct}/${data.total}`, "Correct"],
    [wrong, "Wrong"], [unans, "Skipped"], [fmtDur(data.duration_sec), "Time used"],
  ].map(([v, l]) => `<div class="rstat"><strong>${v}</strong><span>${l}</span></div>`).join("");

  const wl = $("#wrong-list"); wl.innerHTML = "";
  const wrongs = data.review.filter((r) => !r.is_correct);
  if (!wrongs.length) wl.innerHTML = `<div class="card"><p>🎉 Perfect — no wrong or skipped answers!</p></div>`;
  wrongs.forEach((r) => wl.appendChild(reviewCard(r)));

  const al = $("#all-list"); al.innerHTML = "";
  data.review.forEach((r) => al.appendChild(reviewCard(r)));
  show("result");
}
$("#btn-res-home").onclick = () => { refreshChrome(); show("home"); };
$("#btn-res-dash").onclick = () => showDashboard();

/* ---------- dashboard ---------- */
function statCard(v, label) { return `<div class="dcard"><strong>${v ?? "—"}</strong><span>${label}</span></div>`; }
async function showDashboard() {
  if (!me) return;
  show("dashboard");
  $("#dash-stats").innerHTML = statCard("…", "Loading");
  try {
    const d = await api("/api/dashboard");
    $("#dash-note").textContent = `👋 ${d.username} · ${d.note}`;
    const s = d.stats;
    $("#dash-stats").innerHTML =
      statCard(s.attempts, "Attempts (24h)") +
      statCard(s.best != null ? s.best + "/1000" : null, "Best score") +
      statCard(s.average != null ? s.average + "/1000" : null, "Average") +
      statCard(s.latest != null ? s.latest + "/1000" : null, "Latest score") +
      statCard(s.pass_rate != null ? s.pass_rate + "%" : null, "Pass rate") +
      statCard(s.improvement_vs_first != null ? (s.improvement_vs_first >= 0 ? "+" : "") + s.improvement_vs_first : null, "Improvement vs first");
    // trend chart (professional line/area chart)
    const chart = $("#dash-chart"); chart.innerHTML = "";
    if (!d.trend.length) { chart.innerHTML = `<p class="muted">No scores yet — take an exam to see your trend.</p>`; }
    else {
      const n = d.trend.length;
      const vals = d.trend.map(a => Math.max(0, Math.min(1000, Number(a.score) || 0)));
      const labels = d.trend.map(a => a.exam === "security" ? "Sec+" : a.exam === "skillboost" ? "Boost" : "Pen+");
      const W = 720, H = 300, pad = {t: 20, r: 24, b: 42, l: 46};
      const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
      const xFor = (i) => pad.l + (n === 1 ? iw / 2 : (i * iw / (n - 1)));
      const yFor = (v) => pad.t + ih - (v / 1000) * ih;
      const pts = vals.map((v,i) => ({x:xFor(i), y:yFor(v), v, label:labels[i], i}));
      const lineD = pts.map((p,i) => `${i===0?'M':'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      const areaD = `${lineD} L ${pts[pts.length-1].x.toFixed(1)} ${(pad.t+ih).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.t+ih).toFixed(1)} Z`;
      const passY = yFor(750);
      const avg = Math.round(vals.reduce((s,v)=>s+v,0)/n);
      const latest = vals[n-1];
      const yTicks = [0,250,500,750,1000];
      chart.innerHTML = `
        <div class="trend-wrap">
          <div class="trend-head">
            <div class="trend-stat"><span class="trend-stat-label">Latest</span><strong class="trend-stat-val">${latest}<small>/1000</small></strong></div>
            <div class="trend-stat"><span class="trend-stat-label">Average</span><strong class="trend-stat-val">${avg}<small>/1000</small></strong></div>
            <div class="trend-stat"><span class="trend-stat-label">Attempts</span><strong class="trend-stat-val">${n}</strong></div>
            <div class="trend-legend-inline"><span><i class="tl-dot score"></i>Score</span><span><i class="tl-dot pass"></i>Pass mark (750)</span></div>
          </div>
          <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score trend chart">
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.28"/>
                <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.02"/>
              </linearGradient>
              <filter id="trendShadow" x="-5%" y="-10%" width="110%" height="140%">
                <feDropShadow dx="0" dy="6" stdDeviation="4" flood-color="#2563eb" flood-opacity=".18"/>
              </filter>
            </defs>
            ${yTicks.map(t => {
              const y = yFor(t).toFixed(1);
              return `<g><line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="trend-grid" /><text x="${pad.l-10}" y="${(+y+4).toFixed(1)}" text-anchor="end" class="trend-y">${t}</text></g>`;
            }).join('')}
            <line x1="${pad.l}" y1="${passY.toFixed(1)}" x2="${W-pad.r}" y2="${passY.toFixed(1)}" class="trend-pass" />
            <text x="${W-pad.r}" y="${(passY-7).toFixed(1)}" text-anchor="end" class="trend-pass-label">PASS 750</text>
            <path d="${areaD}" fill="url(#trendFill)"></path>
            <path d="${lineD}" class="trend-line" filter="url(#trendShadow)"></path>
            ${pts.map(p => `
              <g>
                <line x1="${p.x.toFixed(1)}" y1="${pad.t}" x2="${p.x.toFixed(1)}" y2="${(pad.t+ih).toFixed(1)}" class="trend-vline" />
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" class="${p.v>=750?'trend-dot pass':'trend-dot fail'}" />
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" class="trend-dot-inner" />
                <text x="${p.x.toFixed(1)}" y="${(p.y-14).toFixed(1)}" text-anchor="middle" class="trend-val">${p.v}</text>
                <text x="${p.x.toFixed(1)}" y="${(H-10).toFixed(1)}" text-anchor="middle" class="trend-x">#${p.i+1} ${escapeHtml(p.label)}</text>
              </g>`).join('')}
          </svg>
        </div>`;
    }
    const imp = s.improvement_vs_previous;
    const impEl = $("#dash-improve");
    if (imp != null) {
      const up = imp >= 0;
      impEl.className = "dash-insight " + (up ? "up" : "down");
      impEl.innerHTML = `<span class="dash-insight-icon">${up ? "↗" : "↘"}</span><span><strong>${up ? "+" : ""}${imp} points</strong> vs previous attempt <span class="dash-insight-msg">${up ? "· Keep pushing, you’re improving." : "· Review weak areas and retry."}</span></span>`;
    } else {
      impEl.className = "dash-insight neutral";
      impEl.innerHTML = `<span class="dash-insight-icon">◎</span><span>Take at least two exams to see improvement tracking.</span>`;
    }
    // domains
    const dom = $("#dash-domains"); dom.innerHTML = "";
    if (!d.domains.length) dom.innerHTML = `<p class="muted">Domain mastery appears after your first exam.</p>`;
    d.domains.forEach((x) => {
      const row = document.createElement("div"); row.className = "domain-row";
      row.innerHTML = `<span class="dname"></span><span>${x.percent}% (${x.correct}/${x.total})</span><div class="mbar"><div style="width:${x.percent}%"></div></div>`;
      row.querySelector(".dname").textContent = x.domain;
      dom.appendChild(row);
    });
    // table
    const tb = $("#dash-table tbody"); tb.innerHTML = "";
    d.attempts.forEach((a) => {
      tb.innerHTML += `<tr><td>${a.exam_label}</td><td><strong>${a.score}/1000</strong></td><td>${a.correct}/${a.num_q}</td>
        <td><span class="pill ${a.passed ? "pass" : "fail"}">${a.passed ? "PASS" : "FAIL"}</span></td>
        <td>${fmtWhen(a.submitted_at)}</td><td>${fmtDur(a.duration_sec)}</td></tr>`;
    });
    $("#dash-empty").hidden = d.attempts.length > 0;
  } catch (err) { $("#dash-stats").innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`; }
}
$("#btn-nav-dash").onclick = showDashboard;
$("#btn-goto-dash").onclick = showDashboard;
$("#btn-dash-home").onclick = () => show("home");
$("#btn-clear-mine").onclick = () => openModal("Clear my scores?", "This permanently deletes all your exam attempts on this device/server. Your username entry remains. Continue?", "Yes, clear mine", async () => {
  try { await api("/api/my-data/clear", { method: "POST" }); showDashboard(); }
  catch (e) { alert(e.message); }
});

/* ---------- admin ---------- */
async function showAdmin() {
  if (!me || me.role !== "admin") return;
  show("admin");
  try {
    const d = await api("/api/admin/overview");
    $("#admin-stats").innerHTML =
      statCard(d.total_users, "Usernames") +
      statCard(d.total_attempts, "Scores (24h)") +
      statCard(d.in_progress, "In progress") +
      statCard((d.db_size_bytes / 1024).toFixed(1) + " KB", "Database size");
    $("#admin-storage-note").textContent = `Database: ${(d.db_size_bytes / 1024).toFixed(1)} KB · Retention: scores auto-removed after ${d.retention_hours}h. If storage is full, clear expired or all scores below (usernames are kept unless you choose full clear).`;
    const ub = $("#admin-users tbody"); ub.innerHTML = "";
    if (!d.users.length) ub.innerHTML = `<tr><td colspan="6" class="muted">No study usernames yet.</td></tr>`;
    d.users.forEach((u) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td></td><td>${u.attempts}</td><td>${u.best ?? "—"}</td><td>${u.average != null ? Math.round(u.average) : "—"}</td><td>${fmtWhen(u.last_attempt)}</td><td><button class="btn small danger-outline">Delete user</button></td>`;
      tr.querySelector("td").textContent = u.username;
      tr.querySelector("button").onclick = () => openModal(`Delete ${u.username}?`, "This deletes the user and ALL their exam data. Continue?", "Delete user", async () => {
        try { const r = await api("/api/admin/clear", { method: "POST", body: JSON.stringify({ scope: "user", username: u.username }) }); $("#admin-msg").textContent = r.message; $("#admin-err").textContent = ""; showAdmin(); }
        catch (e) { $("#admin-err").textContent = e.message; }
      });
      ub.appendChild(tr);
    });
    const rb = $("#admin-recent tbody"); rb.innerHTML = "";
    if (!d.recent.length) rb.innerHTML = `<tr><td colspan="6" class="muted">No scores in the last 24 hours.</td></tr>`;
    d.recent.forEach((r) => {
      rb.innerHTML += `<tr><td>${escapeHtml(r.username)}</td><td>${r.exam_label}</td><td><strong>${r.score}/1000</strong></td><td>${r.correct}/${r.num_q}</td><td><span class="pill ${r.passed ? "pass" : "fail"}">${r.passed ? "PASS" : "FAIL"}</span></td><td>${fmtWhen(r.submitted_at)}</td></tr>`;
    });
  } catch (err) { $("#admin-err").textContent = err.message; }
}
$("#btn-nav-admin").onclick = showAdmin;
$$("[data-clear]").forEach((b) => b.addEventListener("click", () => {
  const scope = b.dataset.clear;
  const labels = {
    expired: ["Clear expired only?", "Removes scores older than 24 hours and abandoned exams. Current scores are kept.", "Clear expired"],
    all_scores: ["Clear ALL scores?", "Deletes every exam attempt (all users). Usernames are kept. This cannot be undone.", "Clear all scores"],
    all_data: ["Clear ALL data?", "Deletes ALL scores AND all username records. The site starts empty. This cannot be undone.", "Clear everything"],
  };
  const [t, txt, ok] = labels[scope];
  openModal(t, txt, ok, async () => {
    try {
      const r = await api("/api/admin/clear", { method: "POST", body: JSON.stringify({ scope }) });
      $("#admin-msg").textContent = r.message; $("#admin-err").textContent = "";
      showAdmin();
    } catch (e) { $("#admin-err").textContent = e.message; }
  });
}));
