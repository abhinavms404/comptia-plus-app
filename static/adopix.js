(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initPreloader() {
    var el = document.querySelector("[data-ad-preloader]");
    if (!el) return;
    function hide() {
      el.classList.add("is-done");
    }
    window.addEventListener("load", function () {
      window.setTimeout(hide, reduceMotion ? 0 : 650);
    });
    window.setTimeout(hide, 3000);
  }

  function initReveal() {
    var items = document.querySelectorAll(".ad-reveal");
    if (!items.length) return;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el) { io.observe(el); });
  }

  function initTilt() {
    document.querySelectorAll("[data-ad-tilt]").forEach(function (el) {
      var rect = null;
      var raf = 0;
      function update(e) {
        if (!rect) rect = el.getBoundingClientRect();
        var x = (e.clientX - rect.left) / rect.width;
        var y = (e.clientY - rect.top) / rect.height;
        el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
        if (reduceMotion) return;
        var rx = (0.5 - y) * 9;
        var ry = (x - 0.5) * 11;
        el.style.transform = "perspective(900px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) translateY(-4px)";
      }
      el.addEventListener("pointerenter", function () {
        rect = el.getBoundingClientRect();
      });
      el.addEventListener("pointermove", function (e) {
        if (raf) return;
        raf = window.requestAnimationFrame(function () {
          raf = 0;
          update(e);
        });
      });
      el.addEventListener("pointerleave", function () {
        el.style.transform = "";
        el.style.removeProperty("--mx");
        el.style.removeProperty("--my");
        rect = null;
      });
    });
  }

  function initRipple() {
    document.addEventListener("pointerdown", function (e) {
      var btn = e.target.closest(".ad-btn");
      if (!btn || reduceMotion) return;
      var rect = btn.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height) * 1.1;
      var span = document.createElement("span");
      span.className = "ad-ripple";
      span.style.width = size + "px";
      span.style.height = size + "px";
      span.style.left = (e.clientX - rect.left - size / 2) + "px";
      span.style.top = (e.clientY - rect.top - size / 2) + "px";
      btn.appendChild(span);
      span.addEventListener("animationend", function () { span.remove(); });
    });
  }

  function animateBar(container, to, label) {
    var bar = container.querySelector(".ad-progress__bar");
    if (!bar) return;
    var target = to != null ? to : Number(bar.getAttribute("data-ad-progress")) || 0;
    bar.style.width = "0%";
    container.setAttribute("aria-valuenow", "0");
    var labelEl = label || container.closest(".ad-card, .ad-glass") && container.closest(".ad-card, .ad-glass").querySelector("[data-ad-progress-label]");
    if (labelEl) labelEl.textContent = "0%";
    if (reduceMotion) {
      bar.style.width = target + "%";
      container.setAttribute("aria-valuenow", String(target));
      if (labelEl) labelEl.textContent = target + "%";
      return;
    }
    void bar.offsetWidth;
    window.requestAnimationFrame(function () {
      bar.style.width = target + "%";
      container.setAttribute("aria-valuenow", String(target));
    });
    var start = performance.now();
    var duration = 1400;
    function tick(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      var value = Math.round(target * eased);
      container.setAttribute("aria-valuenow", String(value));
      if (labelEl) labelEl.textContent = value + "%";
      if (p < 1) window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }

  function animateProgressOnView() {
    var bars = document.querySelectorAll(".ad-progress");
    if (!bars.length) return;
    if (!("IntersectionObserver" in window)) {
      bars.forEach(function (bar) { animateBar(bar); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateBar(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });
    bars.forEach(function (bar) {
      bar.querySelectorAll(".ad-progress__bar").forEach(function (b) { b.style.width = "0%"; });
      var label = bar.closest(".ad-card, .ad-hero__preview");
      if (label) {
        var l = label.querySelector("[data-ad-progress-label]");
        if (l) l.textContent = "0%";
      }
      io.observe(bar);
    });
  }

  function initReplay() {
    document.querySelectorAll("[data-ad-replay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var card = btn.closest(".ad-card");
        var bar = card && card.querySelector(".ad-progress");
        if (bar) animateBar(bar);
      });
    });
  }

  function toast(message, type) {
    var wrap = document.querySelector("[data-ad-toast-wrap]");
    if (!wrap) return;
    var el = document.createElement("div");
    el.className = "ad-toast" + (type ? " ad-toast--" + type : "");
    el.setAttribute("role", "status");
    var dot = document.createElement("i");
    var text = document.createElement("span");
    text.textContent = message;
    el.appendChild(dot);
    el.appendChild(text);
    wrap.appendChild(el);
    window.setTimeout(function () {
      el.classList.add("is-out");
      el.addEventListener("transitionend", function () { el.remove(); }, { once: true });
      window.setTimeout(function () { el.remove(); }, 500);
    }, 3200);
  }

  function initToasts() {
    document.querySelectorAll("[data-ad-toast]").forEach(function (el) {
      el.addEventListener("click", function () {
        toast(el.getAttribute("data-ad-toast"), el.getAttribute("data-ad-toast-type") || "");
      });
    });
  }

  function openModal(id) {
    var modal = document.querySelector('[data-ad-modal="' + id + '"]');
    if (!modal) return;
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
    var focusable = modal.querySelector("button, [href], input");
    if (focusable) focusable.focus();
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    function close() {
      modal.classList.remove("is-open");
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      modal.removeEventListener("click", onBackdrop);
    }
    function onBackdrop(e) {
      if (e.target === modal) close();
    }
    modal.addEventListener("keydown", onKey);
    document.addEventListener("keydown", onKey);
    modal.addEventListener("click", onBackdrop);
    modal._adClose = close;
  }

  function initModals() {
    document.querySelectorAll("[data-ad-modal-open]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openModal(btn.getAttribute("data-ad-modal-open"));
      });
    });
    document.querySelectorAll("[data-ad-modal]").forEach(function (modal) {
      modal.querySelectorAll("[data-ad-modal-close]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (typeof modal._adClose === "function") modal._adClose();
          else {
            modal.classList.remove("is-open");
            document.body.style.overflow = "";
          }
        });
      });
    });
  }

  function animateRing(ring) {
    var target = Number(ring.getAttribute("data-ad-ring")) || 0;
    var label = ring.querySelector("span");
    ring.style.setProperty("--p", "0");
    if (label) label.textContent = "0%";
    if (reduceMotion) {
      ring.style.setProperty("--p", String(target));
      if (label) label.textContent = target + "%";
      return;
    }
    var start = performance.now();
    var duration = 1700;
    function tick(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      var value = target * eased;
      ring.style.setProperty("--p", value.toFixed(1));
      if (label) label.textContent = Math.round(value) + "%";
      if (p < 1) window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }

  function initRings() {
    var rings = document.querySelectorAll("[data-ad-ring]");
    if (!rings.length) return;
    if (!("IntersectionObserver" in window)) {
      rings.forEach(animateRing);
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animateRing(entry.target);
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.35 });
      rings.forEach(function (ring) { io.observe(ring); });
    }
    document.querySelectorAll("[data-ad-replay-rings]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var scope = btn.closest("section") || document;
        scope.querySelectorAll("[data-ad-ring]").forEach(animateRing);
        scope.querySelectorAll(".ad-progress").forEach(function (bar) { animateBar(bar); });
      });
    });
  }

  function initThemes() {
    var btns = document.querySelectorAll("[data-ad-theme-btn]");
    if (!btns.length) return;
    var key = "adopix-theme";
    function apply(name) {
      if (name === "classic") document.documentElement.removeAttribute("data-ad-theme");
      else document.documentElement.setAttribute("data-ad-theme", name);
      btns.forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(btn.getAttribute("data-ad-theme-btn") === name));
      });
      try { localStorage.setItem(key, name); } catch (e) {}
      document.dispatchEvent(new CustomEvent("ad-theme-change"));
    }
    var saved = "classic";
    try { saved = localStorage.getItem(key) || "classic"; } catch (e) {}
    if (!document.querySelector('[data-ad-theme-btn="' + saved + '"]')) saved = "classic";
    apply(saved);
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        apply(btn.getAttribute("data-ad-theme-btn"));
      });
    });
  }

  var FIBER_THEMES = {
    classic: {
      bg: "#050505",
      glow: ["rgba(255,255,255,0.15)", "rgba(255,255,255,0.05)"],
      streak: ["#ffffff", "#bfc3cc", "#6e7078"]
    },
    purple: {
      bg: "#050505",
      glow: ["rgba(139,92,246,0.2)", "rgba(109,40,217,0.08)"],
      streak: ["#a78bfa", "#ede9fe", "#6d28d9"]
    },
    sunset: {
      bg: "#050304",
      glow: ["rgba(255,74,16,0.2)", "rgba(255,58,0,0.08)"],
      streak: ["#ff8a2a", "#ffe2b8", "#ff6a1a"]
    }
  };

  function initFibers() {
    var canvas = document.querySelector(".ad-fibers");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var x = 7;
    function rnd() {
      x = (x * 16807) % 2147483647;
      return x / 2147483647;
    }
    function gauss() {
      var u = 0, v = 0;
      while (!u) u = rnd();
      v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185 * v);
    }
    var strands = [];
    for (var i = 0; i < 84; i++) {
      strands.push({
        side: i % 2,
        y: Math.max(0.05, Math.min(0.95, 0.5 + gauss() * 0.17)),
        inner: 0.22 + rnd() * 0.3,
        width: 0.6 + rnd() * 2.2,
        alpha: 0.25 + rnd() * 0.75,
        speed: 0.25 + rnd() * 0.6,
        phase: rnd() * 6.28,
        hot: rnd() < 0.12
      });
    }
    function currentTheme() {
      var name = document.documentElement.getAttribute("data-ad-theme") || "classic";
      return FIBER_THEMES[name] || FIBER_THEMES.classic;
    }
    function rgba(hex, a) {
      var n = parseInt(hex.slice(1), 16);
      return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
    }
    var w = 0, h = 0, dpr = 1, t0 = performance.now(), raf = 0, last = 0;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
    }
    function draw(now) {
      var P = currentTheme();
      var t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = P.bg;
      ctx.fillRect(0, 0, w, h);
      var cx = w / 2, cy = h * 0.44;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.55);
      g.addColorStop(0, P.glow[0]);
      g.addColorStop(0.45, P.glow[1]);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (var i = 0; i < strands.length; i++) {
        var s = strands[i];
        var y0 = h * s.y;
        var pulse = 0.55 + 0.45 * Math.sin(t * s.speed * 2.2 + s.phase);
        var sx = s.side ? w * 1.05 : -w * 0.05;
        var k = s.inner * (0.92 + 0.08 * Math.sin(t * s.speed + s.phase));
        var ex = sx + (cx - sx) * k;
        var ey = y0 + (cy - y0) * k;
        var col = s.hot ? P.streak[0] : s.alpha > 0.6 ? P.streak[1] : P.streak[2];
        var lg = ctx.createLinearGradient(sx, y0, ex, ey);
        lg.addColorStop(0, "rgba(0,0,0,0)");
        lg.addColorStop(0.55, rgba(col, (s.alpha * pulse).toFixed(3)));
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = lg;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(sx, y0);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      var vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, "rgba(0,0,0,0.32)");
      vg.addColorStop(0.25, "rgba(0,0,0,0)");
      vg.addColorStop(0.75, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.32)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
    function loop(now) {
      raf = window.requestAnimationFrame(loop);
      if (now - last < 32) return;
      last = now;
      draw(now);
    }
    function start() {
      window.cancelAnimationFrame(raf);
      resize();
      if (reduceMotion) {
        draw(performance.now());
        return;
      }
      t0 = performance.now();
      raf = window.requestAnimationFrame(loop);
    }
    start();
    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        resize();
        if (reduceMotion) draw(performance.now());
      }, 120);
    });
    document.addEventListener("ad-theme-change", function () {
      if (reduceMotion) draw(performance.now());
    });
  }

  window.Adopix = {
    toast: toast,
    openModal: openModal,
    animateProgress: animateBar,
    animateRing: animateRing
  };

  document.addEventListener("DOMContentLoaded", function () {
    initPreloader();
    initReveal();
    initTilt();
    initRipple();
    animateProgressOnView();
    initRings();
    initReplay();
    initToasts();
    initModals();
    initThemes();
    initFibers();
  });
})();
