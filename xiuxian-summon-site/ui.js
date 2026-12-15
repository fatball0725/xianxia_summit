/* ============================================================
   亿万种仙途 · 界面 / 五段抽卡 / 表演
   依赖：data.js（词库）、pix.js（像素原语）、engine.js（生成）、avatar.js（像素小人）
   ============================================================ */
(function () {
  "use strict";
  var X = window.XIUXIAN, AV = window.XIUXIAN_AVATAR, DATA = window.XIUXIAN_DATA || {}, Pix = window.Pix;
  var $ = function (id) { return document.getElementById(id); };
  var el = function (s, r) { return (r || document).querySelector(s); };
  var els = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function toast(msg, ms) {
    var t = $("toast"); t.textContent = msg; t.classList.add("is-on");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("is-on"); }, ms || 2600);
  }
  /** 异步异常收集：画布 rAF 循环里抛的错不会有人接，这里统一留痕（带堆栈） */
  var errCount = 0;
  function showErr(tag, e) {
    errCount++;
    var box = $("errBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "errBox";
      box.style.cssText = "position:fixed;left:0;bottom:0;z-index:99;max-width:100%;padding:4px 8px;background:#a8492b;color:#f8f1dc;font:12px/1.5 monospace;white-space:pre-wrap";
      document.body.appendChild(box);
    }
    box.textContent += "[" + tag + "] " + (e && e.stack ? e.stack : String(e)) + "\n";
    return errCount;
  }
  var TIER_LABEL = ["零阶", "一阶", "二阶", "三阶", "四阶", "五阶"];
  var RCOL = ["#7a6f5b", "#37674b", "#2f527f", "#8e6416", "#a8492b", "#7a3f8a"];
  var RGB = {
    beige: [231, 218, 187], beigeHi: [248, 241, 220], beigeLo: [195, 175, 136], beige2: [216, 200, 164],
    ink: [36, 29, 20], ink2: [75, 61, 42], ink3: [111, 95, 69],
    accent: [168, 73, 43], jade: [55, 103, 75],
    r0: [122, 111, 91], r1: [55, 103, 75], r2: [47, 82, 127], r3: [142, 100, 22], r4: [168, 73, 43], r5: [122, 63, 138]
  };
  var RUNES = [["01110", "10001", "00100", "01010", "10001"], ["10001", "01010", "00100", "01010", "10001"],
               ["00100", "01110", "10101", "01110", "00100"], ["11011", "01010", "00100", "01010", "11011"]];
  /* 八卦：每卦三爻，从上到下，1=实爻 0=断爻 */
  var TRIGRAMS = [[1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1], [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]];
  var rgba = Pix.rgba;

  /* ================= 局部工具 ================= */
  function tierPill(t) { return '<span class="tierpill">' + TIER_LABEL[t | 0] + "</span>"; }
  var GROWTH_LABEL = { fast: "入门快", slow_start: "前期慢·后期快", steady: "平稳", peak: "全期最强", slow: "修炼最难" };
  function meleeLabel(m) { return m >= 2 ? "极擅近战" : m === 1 ? "擅近战" : m === 0 ? "近战一般" : m === -1 ? "不擅近战" : "极不擅近战"; }
  function riskLabel(r) { return ["几乎不暴毙", "偶有风险", "容易暴毙", "极易暴毙"][r] || "偶有风险"; }
  /** 种族/道途特质的展示：特长标签 + 一行机械说明 */
  function traitsChips(tr) {
    if (!tr) return "—";
    var chips = (tr.tags || []).map(function (t) { return '<span class="tierpill">' + esc(t) + "</span>"; }).join("");
    return chips + '<span class="traitsub">' + esc(GROWTH_LABEL[tr.growth] || "") + " · " +
      esc(meleeLabel(tr.melee || 0)) + " · " + esc(riskLabel(tr.risk || 0)) + "</span>";
  }
  function kv(k, v) { return '<div class="kv"><span class="kv-k">' + k + '</span><span class="kv-v">' + v + "</span></div>"; }
  function entry(tag, name, textHtml, tier) {
    // textHtml 由调用方自己转义；这里直接拼，方便在正文后挂概率标签
    return '<div class="entry"><span class="entry-tag">' + tag + '</span><span class="entry-body"><b>' +
      esc(name || "（词库暂缺）") + "</b>" + (tier != null ? tierPill(tier) : "") + "<p>" + (textHtml || "—") + "</p></span></div>";
  }
  function modTags(tech) {
    if (!tech) return "";
    var out = [];
    Object.keys(tech.mods || {}).forEach(function (k) {
      var v = tech.mods[k];
      out.push('<span class="mod ' + (v > 0 ? "up" : "down") + '">' + k + (v > 0 ? " +" : " ") + v + "</span>");
    });
    (tech.flags || []).forEach(function (f) {
      out.push('<span class="mod flag">' + (f === "noRomance" ? "无情道 · 情缘归零" : "无门无派") + "</span>");
    });
    return out.length ? '<div class="mods">' + out.join("") + "</div>" : "";
  }

  /* ================= 存档 ================= */
  var LS = { codex: "xiuxian.codex.v2", history: "xiuxian.history.v2", stats: "xiuxian.stats.v2" };
  var store = { codex: {}, history: [], stats: { summons: 0 } };
  function loadStore() {
    try {
      ["xiuxian.codex.v1", "xiuxian.history.v1", "xiuxian.stats.v1"].forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { }
    try {
      var c = JSON.parse(localStorage.getItem(LS.codex) || "{}");
      if (c && typeof c === "object") store.codex = c;
      var h = JSON.parse(localStorage.getItem(LS.history) || "[]");
      if (Array.isArray(h)) store.history = h.slice(0, 200);
      var s = JSON.parse(localStorage.getItem(LS.stats) || "{}");
      if (s && typeof s === "object") store.stats = { summons: s.summons || 0 };
    } catch (e) { }
  }
  var saveTimer = null;
  function saveStore() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(LS.codex, JSON.stringify(store.codex));
        localStorage.setItem(LS.history, JSON.stringify(store.history));
        localStorage.setItem(LS.stats, JSON.stringify(store.stats));
      } catch (e) { toast("存档写入失败：浏览器存储可能已满"); }
    }, 250);
  }
  function listMeta() {
    var lists = (DATA.meta && DATA.meta.lists) || [];
    if (!lists.length) {
      return Object.keys(DATA).filter(function (k) { return k !== "meta" && k !== "groups" && Array.isArray(DATA[k]); })
        .map(function (k) { return { key: k, label: k, group: "basic", count: DATA[k].length, tracked: true }; });
    }
    return lists.map(function (m) {
      return { key: m.key, label: m.label, group: m.group, count: m.count, tracked: m.tracked !== false };
    });
  }
  var GROUPS = DATA.groups || { basic: "基础", talent: "天赋", path: "修行", bond: "情缘", end: "结局" };
  function codexCount() {
    var n = 0; Object.keys(store.codex).forEach(function (k) { n += Object.keys(store.codex[k]).length; }); return n;
  }
  function codexTotal() {
    var t = 0; listMeta().forEach(function (m) { if (m.tracked) t += (m.count || 0); }); return t;
  }
  function collect(profile) {
    var fresh = [];
    X.codexEntries(profile).forEach(function (e) {
      if (!e.id) return;
      if (!store.codex[e.key]) store.codex[e.key] = {};
      if (!store.codex[e.key][e.id]) { store.codex[e.key][e.id] = Date.now(); fresh.push(e.key + ":" + e.id); }
    });
    saveStore(); renderFooter();
    return fresh;
  }

  /* ================= 视图 ================= */
  var view = "summon";
  function showView(v) {
    view = v;
    els(".view").forEach(function (s) { s.classList.toggle("is-on", s.getAttribute("data-view") === v); });
    els(".navbtn[data-view]").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-view") === v); });
    if (v === "codex") renderCodex();
    if (v === "history") renderHistory();
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); }
  }
  els(".navbtn[data-view]").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.getAttribute("data-view")); });
  });

  /* ================= 模式：普通人 / 大能 ================= */
  var mode = "mortal";
  function setMode(m) {
    mode = X.modeOf(m);
    els(".modebtn").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-mode") === mode); });
    return mode;
  }
  els(".modebtn").forEach(function (b) {
    b.addEventListener("click", function () {
      var m = b.getAttribute("data-mode");
      if (m === mode) return;
      setMode(m);
      startProfile();
      toast(m === "great" ? "大能模式：这次抽的是万里挑一的强者" : "普通人模式：大多数人生来普通", 2800);
    });
  });

  /* ================= 背景星尘 ================= */
  (function () {
    var box = $("bgStars"); if (!box) return;
    var n = Math.min(150, Math.round(window.innerWidth * window.innerHeight / 13000)), out = [];
    for (var i = 0; i < n; i++) {
      var x = Math.random() * 100, y = Math.random() * 100, s = Math.random() < .3 ? 3 : 2;
      out.push('<i style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;width:' + s + 'px;height:' + s +
        'px;animation-duration:' + (2 + Math.random() * 5).toFixed(1) + 's;animation-delay:-' + (Math.random() * 6).toFixed(1) + 's"></i>');
    }
    box.innerHTML = out.join("");
  })();

  /* ================= 法阵 ================= */
  var sigil = (function () {
    var cv = $("sigilCv"), px = new Pix(cv, 128, 128), C = 64, charge = 0, full = false, t = 0;
    function fit() {
      var avail = Math.min(window.innerWidth * 0.72, 360);
      var k = Math.max(2, Math.floor(avail / 128));
      var size = 128 * k;
      cv.style.width = size + "px"; cv.style.height = size + "px";
      $("altar").style.width = size + "px";
    }
    fit(); window.addEventListener("resize", fit);
    function trigram(angle, bits, col) {
      // 三爻沿切向排布：实爻一条整线，断爻两截
      var ux = Math.cos(angle + Math.PI / 2), uy = Math.sin(angle + Math.PI / 2);
      for (var i = 0; i < 3; i++) {
        var r = 47 + (1 - i) * 4.5, x = C + Math.cos(angle) * r, y = C + Math.sin(angle) * r;
        if (bits[i]) {
          px.thick(x - ux * 6.5, y - uy * 6.5, x + ux * 6.5, y + uy * 6.5, 2, col);
        } else {
          px.thick(x - ux * 6.5, y - uy * 6.5, x - ux * 1.8, y - uy * 1.8, 2, col);
          px.thick(x + ux * 1.8, y + uy * 1.8, x + ux * 6.5, y + uy * 6.5, 2, col);
        }
      }
    }
    function draw() {
      px.clear();
      var i, a;
      px.circle(C, C, 61, rgba(RGB.beige, full ? 150 : 95));
      for (i = 0; i < 48; i++) {
        if (i % 3 === 0) continue;
        a = (i / 48) * Math.PI * 2 - Math.PI / 2;
        px.p(C + Math.cos(a) * 57, C + Math.sin(a) * 57, rgba(RGB.beigeLo, 110));
      }
      for (i = 0; i < 8; i++) trigram((i / 8) * Math.PI * 2 - Math.PI / 2, TRIGRAMS[i], rgba(RGB.beige, full ? 235 : 180));
      var rot = t * 0.06;
      for (i = 0; i < 32; i++) {
        a = (i / 32) * Math.PI * 2 + rot;
        px.line(C + Math.cos(a) * 35, C + Math.sin(a) * 35, C + Math.cos(a) * (i % 4 === 0 ? 31 : 33), C + Math.sin(a) * (i % 4 === 0 ? 31 : 33),
          rgba(RGB.beigeLo, i % 4 === 0 ? 150 : 80));
      }
      px.circle(C, C, 24, rgba(RGB.beigeLo, 120));
      for (i = 0; i < 4; i++) {
        a = (i / 4) * Math.PI * 2 + Math.PI / 4 - rot * 0.6;
        var x = C + Math.cos(a) * 16, y = C + Math.sin(a) * 16;
        px.thick(x - Math.sin(a) * 4.5, y + Math.cos(a) * 4.5, x + Math.sin(a) * 4.5, y - Math.cos(a) * 4.5, 1, rgba(RGB.beigeLo, 130));
      }
      for (i = 0; i < 4; i++) {
        a = (i / 4) * Math.PI * 2;
        px.line(C + Math.cos(a) * 6, C + Math.sin(a) * 6, C + Math.cos(a) * 53, C + Math.sin(a) * 53, rgba(RGB.beigeLo, 55));
      }
      var core = 2 + Math.round(charge * 4), pulse = 0.5 + 0.5 * Math.sin(t * 0.09);
      px.disc(C, C, core, rgba(full ? RGB.beigeHi : RGB.beige, 150 + 80 * pulse));
      px.rune(C - 2, C - 2, RUNES[Math.floor(t / 6) % RUNES.length], rgba(RGB.jade, full ? 240 : 150), 1);
      if (charge > 0.001) {
        var a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * charge, steps = Math.max(10, Math.round(Math.abs(a1 - a0) * 52));
        var col = full ? rgba(RGB.beigeHi, 255) : rgba(RGB.jade, 235);
        for (var s2 = 0; s2 <= steps; s2++) {
          var aa = a0 + (a1 - a0) * (s2 / steps);
          px.p(C + Math.cos(aa) * 52, C + Math.sin(aa) * 52, col);
          if (charge > .98) px.p(C + Math.cos(aa) * 51, C + Math.sin(aa) * 51, col);
        }
      }
      px.flush();
    }
    var raf = 0, last = 0;
    function loop(now) {
      try {
        if (now - last > 55) { t += 1; last = now; draw(); }
      } catch (e) { showErr("法阵绘制", e); }
      raf = requestAnimationFrame(loop);
    }
    loop(0);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop);
    });
    return {
      set: function (p, isFull) { charge = p; full = !!isFull; draw(); },
      reset: function () { charge = 0; full = false; draw(); }
    };
  })();

  /* ================= 粒子 ================= */
  var FX = (function () {
    var cv = $("fx"), px = null, S = 4, parts = [], rings = [], running = false, raf = 0, t0 = 0, col = RGB.beige, col2 = RGB.jade;
    function resize() {
      px = new Pix(cv, Math.ceil(window.innerWidth / S), Math.ceil(window.innerHeight / S));
      cv.style.width = window.innerWidth + "px"; cv.style.height = window.innerHeight + "px";
      parts = []; rings = [];
    }
    resize();
    window.addEventListener("resize", function () { if (!running) resize(); });
    function cx() { return px.w / 2; }
    function cy() { return px.h / 2; }
    function spawn(kind, n, opt) {
      opt = opt || {};
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, p;
        if (kind === "in") {
          var rr = Math.min(px.w, px.h) * (0.30 + Math.random() * 0.30);
          p = { x: cx() + Math.cos(a) * rr, y: cy() + Math.sin(a) * rr * 0.75, vx: -Math.cos(a) * rr * 0.055, vy: -Math.sin(a) * rr * 0.042 };
        } else if (kind === "out") {
          var v = 0.8 + Math.random() * 2.2;
          p = { x: cx() + (Math.random() - .5) * 8, y: cy() + (Math.random() - .5) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.75 };
        } else if (kind === "up") {
          p = { x: Math.random() * px.w, y: px.h + 2, vx: (Math.random() - .5) * 0.35, vy: -(0.35 + Math.random() * 1.05) };
        } else if (kind === "rain") {
          p = { x: Math.random() * px.w * 1.5 - px.w * .25, y: -6 - Math.random() * 40, vx: -(0.5 + Math.random() * 0.7), vy: 1.7 + Math.random() * 2.4 };
        } else if (kind === "dust") {
          p = { x: Math.random() * px.w, y: Math.random() * px.h, vx: (Math.random() - .5) * .18, vy: (Math.random() - .5) * .18 };
        } else {
          p = { x: Math.random() * px.w, y: -4 - Math.random() * 40, vx: (Math.random() - .5) * .3, vy: 0.3 + Math.random() * .8, rune: true };
        }
        p.life = 1;
        p.decay = (opt.slow ? 0.0032 : 0.007) + Math.random() * 0.011;
        p.sz = opt.big ? 2 : (Math.random() < .25 ? 2 : 1);
        p.c = Math.random() < (opt.goldBias == null ? .5 : opt.goldBias) ? col : (Math.random() < .5 ? col2 : RGB.beigeHi);
        if (p.rune) p.map = RUNES[Math.floor(Math.random() * RUNES.length)];
        p.alpha = 150 + Math.random() * 105;
        parts.push(p);
      }
    }
    function ring(r, v, life) { rings.push({ r: r, v: v, life: 1, decay: life }); }
    function frame(now) {
      if (!running) return;
      try {
        var dt = Math.min(2.2, (now - t0) / 16.7); t0 = now;
        px.clear();
        var i, p;
        for (i = parts.length - 1; i >= 0; i--) {
          p = parts[i];
          p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
          if (p.life <= 0 || p.y < -24 || p.y > px.h + 26 || p.x < -26 || p.x > px.w + 26) { parts.splice(i, 1); continue; }
          var c = rgba(p.c, Math.round(p.alpha * Math.min(1, p.life * 1.15)));
          if (p.rune) px.rune(Math.round(p.x), Math.round(p.y), p.map, c, 1);
          else px.rect(Math.round(p.x), Math.round(p.y), p.sz, p.sz, c);
        }
        for (i = rings.length - 1; i >= 0; i--) {
          var g = rings[i];
          g.life -= g.decay * dt; g.r += g.v * dt;
          if (g.life <= 0 || g.r > Math.max(px.w, px.h)) { rings.splice(i, 1); continue; }
          px.circle(cx(), cy(), Math.round(g.r), rgba(col, Math.round(200 * g.life)));
        }
        px.flush();
      } catch (e) { showErr("粒子绘制", e); }
      if (parts.length || rings.length) raf = requestAnimationFrame(frame);
      else { running = false; if (px) { px.clear(); px.flush(); } }
    }
    function start() { if (!running) { running = true; t0 = performance.now(); raf = requestAnimationFrame(frame); } }
    return {
      resize: resize,
      setHue: function (c) { col = c; col2 = [231, 218, 187]; },
      setTone: function (t) { col = t; },
      clear: function () { parts = []; rings = []; if (px) { px.clear(); px.flush(); } },
      charge: function (p, isFull) {
        if (Math.random() < 0.4) {
          var rr = Math.min(px.w, px.h) * (0.3 + Math.random() * 0.24), a = Math.random() * Math.PI * 2;
          parts.push({ x: cx() + Math.cos(a) * rr, y: cy() + Math.sin(a) * rr * .75, vx: -Math.cos(a) * rr * .05, vy: -Math.sin(a) * rr * .04,
                       life: 1, decay: .02, sz: 1, c: isFull ? RGB.beigeHi : RGB.beigeLo, alpha: 210 });
          start();
        }
      },
      chargeEnd: function (ok) { ring(3, ok ? 4.5 : 1.1, .022); spawn(ok ? "out" : "dust", ok ? 22 : 10, { goldBias: .7 }); start(); },
      burstAt: function (n, opt) { spawn("out", n, opt); ring(2, 3, .02); start(); },
      summon: function (r) {
        var cfg = [
          { out: 12 }, { up: 26, out: 10, dust: 8 }, { up: 44, out: 18, ring: 1 }, { up: 68, out: 32, rune: 6, ring: 1.3 },
          { up: 100, rain: 22, out: 40, rune: 10, ring: 1.7 }, { up: 150, rain: 36, out: 60, rune: 22, dust: 20, ring: 2.3, slow: true }
        ][r] || { out: 12 };
        for (var k in cfg) {
          if (k === "ring") { for (var q = 0; q < cfg[k]; q++) ring(4, 3.2 + q * 1.4, .02); continue; }
          spawn(k === "rune" ? "glyph" : k, cfg[k], { goldBias: r >= 3 ? .78 : .45, slow: cfg.slow, big: r >= 4 });
        }
        start();
      }
    };
  })();

  /* ================= 揭晓演出 ================= */
  var SHOW = [
    { ms: 520,  beam: 0,   beamMs: 0,    shake: 0, flash: 0, hold: 200 },
    { ms: 760,  beam: .3,  beamMs: 260,  shake: 0, flash: 0, hold: 240 },
    { ms: 1050, beam: .55, beamMs: 440,  shake: 1, flash: 1, hold: 320 },
    { ms: 1450, beam: .8,  beamMs: 720,  shake: 1, flash: 2, hold: 460 },
    { ms: 2100, beam: 1,   beamMs: 1050, shake: 2, flash: 3, hold: 700 },
    { ms: 3000, beam: 1,   beamMs: 1500, shake: 3, flash: 4, hold: 1000 }
  ];
  var showing = false, showTimers = [];
  function overlayOn(on) { $("overlay").classList.toggle("is-on", on); }
  function flash(n) {
    var f = $("ovFlash"), peak = [0, .18, .4, .7, 1][n] || 0;
    f.style.transition = "none"; f.style.opacity = String(peak);
    setTimeout(function () { f.style.transition = "opacity .4s steps(4,end)"; f.style.opacity = "0"; }, 40);
  }
  function later(fn, ms) { showTimers.push(setTimeout(fn, ms)); }

  function playShow(intensity, headline, sub, tone, done) {
    var cfg = SHOW[Math.max(0, Math.min(5, intensity))] || SHOW[0];
    var ov = $("overlay"), beam = $("ovBeam"), banner = $("ovBanner"), skipEl = el(".ov-skip");
    showing = true;
    showTimers.forEach(clearTimeout); showTimers = [];
    FX.setTone(tone || RGB.beige); FX.clear(); FX.summon(cfg === SHOW[0] ? 0 : Math.min(5, intensity + 1));
    overlayOn(true);
    beam.style.transition = "none";
    beam.style.transform = "translate(-50%,-50%) scaleY(0)"; beam.style.opacity = "0";
    banner.classList.remove("is-on");
    skipEl.classList.remove("is-on");
    later(function () { skipEl.classList.add("is-on"); }, 420);
    if (cfg.beam) {
      later(function () {
        if (!showing) return;
        beam.style.transition = "transform " + (cfg.beamMs / 1000).toFixed(2) + "s steps(10,end),opacity .3s steps(3,end)";
        beam.style.opacity = String(0.3 + cfg.beam * 0.45);
        beam.style.transform = "translate(-50%,-50%) scaleY(1)";
      }, 40);
    }
    for (var i = 0; i < cfg.flash; i++) {
      (function (k) { later(function () { if (showing) flash(k + 1); }, 180 + k * (cfg.ms / (cfg.flash + 1.7))); })(i);
    }
    if (cfg.shake) {
      var sh = function () { ov.classList.add("shake"); setTimeout(function () { ov.classList.remove("shake"); }, 480); };
      later(sh, 360);
      if (intensity >= 4) later(sh, Math.round(cfg.ms * .68));
    }
    later(function () {
      if (!showing) return;
      var bn = el(".ov-banner-name", banner), bd = el(".ov-banner-desc", banner);
      bn.textContent = headline || "";
      bd.textContent = sub || "";
      banner.style.color = tone || RCOL[intensity] || "#e7dabb";
      banner.classList.add("is-on");
      FX.summon(Math.min(5, intensity + 1));
    }, Math.round(cfg.beam ? cfg.beamMs * .62 : cfg.ms * .32));
    later(end, cfg.ms + cfg.hold);
    function end() {
      if (!showing) return;
      showing = false;
      showTimers.forEach(clearTimeout); showTimers = [];
      overlayOn(false); FX.clear(); banner.classList.remove("is-on");
      if (done) done();
    }
    ov.onclick = function () { if (showing) end(); };
  }

  /* ================= 像素小人：挂载 ================= */
  function spriteTag(i, w, h) { return '<canvas class="sprite-cv" data-si="' + i + '"></canvas>'; }
  function mount(html, specs, scope) {
    scope.innerHTML = html;
    var cvs = els(".sprite-cv", scope);
    cvs.forEach(function (cv) {
      var sp = specs[+cv.getAttribute("data-si")];
      if (sp) AV.paint(cv, sp.o, sp.w, sp.h);
    });
    return cvs.length;
  }
  function orbTag(i) { return '<canvas class="orb-cv" data-si="' + i + '"></canvas>'; }

  /* ================= 段标题与进度 ================= */
  function renderSteps(profile) {
    var done = profile ? profile.done : [];
    $("stepBar").innerHTML = X.STAGES.map(function (st) {
      var cls = done.indexOf(st.key) >= 0 ? "done" : (done.length + 1 === st.n ? "now" : "");
      return '<span class="step ' + cls + '"><b>' + st.n + "</b>" + st.title + "</span>";
    }).join("");
    var next = null;
    for (var i = 0; i < X.STAGES.length; i++) if (done.indexOf(X.STAGES[i].key) < 0) { next = X.STAGES[i]; break; }
    if (next) {
      $("drawTitle").textContent = "第 " + "一二三四五"[next.n - 1] + " 抽 · " + next.title;
      $("drawHint").textContent = X.MODES[mode].name + " · " + next.hint;
      el(".ah-sub", $("altarHint")).textContent = "按住法阵约半秒，松手即抽";
      $("altarLine").textContent = "还差 " + (X.STAGES.length - done.length) + " 段，这个人就完整了。";
    } else {
      $("drawTitle").textContent = "五段已满";
      $("drawHint").textContent = "这一位已经抽完了，去看完整命格卡";
      el(".ah-sub", $("altarHint")).textContent = "已经抽满";
      $("altarLine").textContent = "可以按「再抽一位」换一个人。";
    }
    $("btn-finish").hidden = !(profile && profile.done.length === X.STAGES.length);
    el(".ah-main", $("altarHint")).textContent = next ? "按住" : "已满";
    return next;
  }

  /* ================= 各段面板 ================= */
  function panelHead(st, right) {
    return '<div class="panel-head"><h3>' + st.title + '</h3><span class="sub">' + st.hint + "</span>" +
      (right ? '<span class="tagm">' + right + "</span>" : "") + "</div>";
  }
  function panelBasic(b, st) {
    var specs = [], html = [];
    html.push(panelHead(st, "第 " + st.n + " 抽"));
    html.push('<div class="panel-body"><div class="two-col">');
    specs.push({ o: { basic: b }, w: 192, h: 256 });
    html.push('<div class="sprite-box">' + spriteTag(0, 192, 256) + '<div class="sprite-cap">' +
      esc((b.race ? b.race.name : "—") + " · " + b.gender + " · " + (b.mark ? b.mark.name : "无异征")) + "</div></div>");
    html.push('<div class="kvs">');
    html.push('<div class="kv"><span class="kv-k">颜值</span><span class="kv-v"><span class="bigscore">' +
      b.face.score.toFixed(1) + '<small> / 10</small></span><br>' + esc(b.face.note) + "</span></div>");
    html.push(kv("姓名", "<b>" + esc(b.name) + "</b>" + (b.daoName ? "　道号 · " + esc(b.daoName) : "")));
    html.push(kv("种族", esc(b.race ? b.race.name : "—") + (b.race ? tierPill(b.race.tier) : "") + "　" + esc(b.gender)));
    html.push(kv("种族特质", traitsChips(b.race && b.race.traits)));
    html.push(kv("道途", b.pathway ? "<b>" + esc(b.pathway.name) + "</b>" + tierPill(b.pathway.tier) + "<br>" +
      esc(b.pathway.text) + traitsChips(b.pathway.traits) : "—"));
    html.push(kv("职业", b.profession ? "<b>" + esc(b.profession.name) + "</b>　<span class=\"tierpill\">" +
      esc(b.profession.class) + "</span><br>" + esc(b.profession.text) : "—"));
    html.push(kv("发色", esc(b.hairColor ? b.hairColor.text : "—") +
      (b.hairColor ? ' <span class="tierpill" style="background:' + esc(b.hairColor.color) + ';color:#f8f1dc">' + esc(b.hairColor.color) + "</span>" : "")));
    html.push(kv("发型", esc(b.hairStyle ? b.hairStyle.name + "：" + b.hairStyle.text : "—")));
    html.push(kv("特殊外貌", esc(b.mark ? b.mark.name + "：" + b.mark.text : "—") + (b.mark ? tierPill(b.mark.tier) : "")));
    html.push(kv("出身地", esc(b.region ? b.region.text : "—")));
    html.push(kv("身世", esc(b.origin ? b.origin.text : "—") + '<span class="plus">／</span>' + esc(b.encounter ? b.encounter.text : "—")));
    html.push(kv("外貌", esc(b.lookForm ? b.lookForm.text : "—") + '<span class="plus">／</span>' + esc(b.lookAura ? b.lookAura.text : "—")));
    html.push(kv("性格", esc(b.temperMain ? b.temperMain.text : "—") + '<span class="plus">／</span>' + esc(b.temperQuirk ? b.temperQuirk.text : "—")));
    html.push(kv("性格标签", b.temperTag ? "<b>" + esc(b.temperTag.name) + "</b>：" + esc(b.temperTag.text) : "—"));
    html.push("</div></div></div>");
    return { html: html.join(""), specs: specs };
  }
  /** 某个词条的真实出现概率：先按阶（各阶占比＝作者写下的比例）抽阶，再在阶内按 weight 抽 */
  function entryProb(listKey, entry) {
    var arr = DATA[listKey] || [];
    if (!arr.length || !entry) return 0;
    var cnt = [0, 0, 0, 0, 0, 0];
    arr.forEach(function (e) { cnt[e.tier | 0]++; });
    var tierShare = cnt[entry.tier | 0] / arr.length;
    var inTier = arr.filter(function (e) { return (e.tier | 0) === (entry.tier | 0); });
    var wsum = 0;
    inTier.forEach(function (e) { wsum += (e.weight || 1); });
    return tierShare * (entry.weight || 1) / (wsum || 1);
  }
  function probText(listKey, entry) {
    var p = entryProb(listKey, entry) * 100;
    return p > 0 ? "出现概率约 " + (p >= 1 ? p.toFixed(1) : p.toFixed(2)) + "%" : "";
  }
  function panelSpirit(sp, st) {
    var specs = [], html = [];
    var root = sp.root, orb = root ? (AV.ATTR_COLORS[root.attr] || [200, 200, 200]) : [200, 200, 200];
    html.push(panelHead(st, "第 " + st.n + " 抽"));
    html.push('<div class="panel-body">');
    html.push('<div class="orb-line">');
    specs.push({ orb: { attr: root ? root.attr : "无", tier: root ? root.tier : 0 }, w: 96, h: 96 });
    html.push('<canvas class="orb-cv" data-oi="0"></canvas>');
    html.push('<div class="orb-info"><div class="bigscore">' + esc(root ? root.name : "—") + "</div>" +
      '<div class="kv-v">属性 <b>' + esc(root ? root.attr : "—") + "</b>　品级 " + tierPill(root ? root.tier : 0) +
      "　" + esc(probText("spiritRoot", root)) + "</div>" +
      '<p class="kv-v" style="margin:6px 0 0">' + esc(root ? root.text : "—") + "</p></div>");
    html.push("</div>");
    html.push('<div class="coreblock" style="padding:12px 0 0">');
    html.push(entry("特殊体质", sp.physique && sp.physique.name, esc(sp.physique ? sp.physique.text : "") +
      (sp.physique ? '　<span class="tierpill">' + probText("physique", sp.physique) + "</span>" : ""), sp.physique ? sp.physique.tier : null));
    html.push(entry("本命神通", sp.art && sp.art.name, esc(sp.art ? sp.art.text : "") +
      (sp.art ? '　<span class="tierpill">' + probText("art", sp.art) + "</span>" : ""), sp.art ? sp.art.tier : null));
    html.push(entry("天赋", "天赋加成", esc(sp.boon ? sp.boon.text : ""), sp.boon ? sp.boon.tier : null));
    html.push("</div></div>");
    return { html: html.join(""), specs: specs, orb: { i: 0, attr: root ? root.attr : "无", tier: root ? root.tier : 0, color: orb } };
  }
  function panelPath(pa, st) {
    var specs = [], html = [];
    var tech = pa.technique, sect = pa.sect;
    html.push(panelHead(st, "第 " + st.n + " 抽"));
    html.push('<div class="panel-body">');
    html.push('<div class="kvs">');
    html.push(kv("山门", (sect ? "<b>" + esc(sect.name) + "</b>" + tierPill(sect.tier) +
      ' <span class="tierpill" style="background:' + esc(sect.robe) + ';color:#f8f1dc">服色 ' + esc(sect.robe) + "</span>" +
      "　" + esc(sect.align) + "道<br>" + esc(sect.text) : "—")));
    html.push(kv("修习功法", (tech ? "<b>" + esc(tech.name) + "</b>" + tierPill(tech.tier) +
      ' <span class="tierpill">' + esc(tech.school) + "门</span><br>" + esc(tech.text) : "—") + modTags(tech)));
    html.push(kv("修习条件", pa.conditions.length ? pa.conditions.map(function (c) {
      return "<b>" + esc(c.name) + "</b>·苛刻 " + c.strict + "：" + esc(c.text);
    }).join("<br>") : "不设条件。想用就用。"));
    html.push(kv("代价", pa.costs.length ? pa.costs.map(function (c) {
      return "<b>" + esc(c.name) + "</b>·沉重 " + c.severe + "：" + esc(c.text);
    }).join("<br>") : "没有代价。这才是最不该出现的东西。"));
    html.push(kv("异象", pa.omens.length ? pa.omens.map(function (o) { return "<b>" + esc(o.name) + "</b>：" + esc(o.text); }).join("<br>") : "出手时天地不惊。"));
    html.push(kv("结交之人", pa.companion ? "<b>" + esc(pa.companion.name) + "</b>：" + esc(pa.companion.text) : "—"));
    html.push(kv("难忘记忆", pa.memory ? esc(pa.memory.text) : "—"));
    html.push(kv("趣事", pa.anecdote ? esc(pa.anecdote.text) : "—"));
    html.push(kv("传奇事迹", pa.legend ? "<b>" + esc(pa.legend.name) + "</b>：" + esc(pa.legend.text) : "（这一位还没有能吹一辈子的事）"));
    html.push("</div>");
    html.push('<div class="combat" style="margin-top:14px;border-top:3px solid var(--ink);padding-top:12px">');
    specs.push({ radar: pa.combat, w: 132, h: 132 });
    html.push('<div class="radarwrap" data-radar="0"><canvas class="radar-cv" width="66" height="66"></canvas></div>');
    html.push('<div><div class="peak-line"><b>巅峰战力</b>　' + esc(pa.peak.realm) + "　" + esc(X.rankText(pa.peak.rank)) +
      "<br>六维合计 " + pa.power + " / 60　" + esc(pa.peak.line) + "</div>" +
      '<div class="dimlist" style="margin-top:8px">' + dimSegs(pa.combat) + "</div></div>");
    html.push("</div></div>");
    return { html: html.join(""), specs: specs };
  }
  function dimSegs(dims) {
    return X.DIMS.map(function (k) {
      var v = dims[k], segs = "";
      for (var i = 1; i <= 10; i++) segs += '<i class="seg' + (i <= v ? " on" : "") + (i <= v && v >= 8 ? " hi" : "") + '"></i>';
      return '<div class="dim"><span class="dim-k">' + k + '</span><span class="dim-bar">' + segs +
        '</span><span class="dim-v">' + v + "</span></div>";
    }).join("");
  }
  function panelBond(bo, st) {
    var specs = [], html = [];
    html.push(panelHead(st, "第 " + st.n + " 抽"));
    html.push('<div class="panel-body">');
    if (bo.count === 0) {
      html.push('<div class="kvs">' + kv("情缘", '<span class="bigscore">0</span> <small>段</small>　<b>' + esc(bo.tone) + "</b>") +
        kv("说明", esc(bo.note)) + "</div>");
    } else {
      var p = bo.partner;
      html.push('<div class="partner">');
      specs.push({ o: { basic: p, path: { sect: p.sect } }, w: 144, h: 192 });
      html.push('<div class="sprite-box">' + spriteTag(0, 144, 192) + '<div class="sprite-cap">对方 · ' +
        esc((p.race ? p.race.name : "—") + " · " + p.gender) + "</div></div>");
      html.push('<div class="kvs">');
      html.push(kv("情缘", '<span class="bigscore">' + bo.count + '</span> <small>段</small>　<b>' + esc(bo.tone) + "</b>"));
      if (bo.type) html.push(kv("恋情类型", '<span class="rtag k-' + esc(bo.type.kind) + '">' + esc(bo.type.name) + "</span>" + esc(bo.type.text)));
      html.push(kv("对方", "<b>" + esc(p.name) + "</b>　" + esc(p.race ? p.race.name : "—") + " · " + esc(p.gender) +
        (p.mark ? " · " + esc(p.mark.name) : "") + "<br>" + esc((p.hairColor ? p.hairColor.text.split("，")[0] + "，" : "") +
        (p.hairStyle ? p.hairStyle.name : "")) + (p.sect ? "　" + esc(p.sect.name) : "")));
      if (bo.roles && bo.roles.text) html.push(kv("攻受", '<b class="roles">' + esc(bo.roles.text) + "</b>"));
      if (bo.start) html.push(kv("缘起", esc(bo.start.text)));
      if (bo.end) html.push(kv("收束", esc(bo.end.text)));
      if (bo.moments && bo.moments.length) html.push(kv("相恋趣事", bo.moments.map(function (m) { return esc(m.text); }).join("<br>")));
      if (bo.others.length) html.push(kv("另几段", bo.others.map(function (o) {
        return esc(o.name + "（" + o.race + "·" + o.gender + "）");
      }).join("　")));
      html.push("</div></div>");
      if (bo.others.length) html.push('<div class="others">' + esc(bo.note) + "</div>");
    }
    html.push("</div>");
    return { html: html.join(""), specs: specs };
  }
  function panelEnding(en, p, st) {
    var html = [];
    html.push(panelHead(st, X.RARITY[p.rarityIdx].name + " · 1 in " + p.oneIn));
    html.push('<div class="panel-body">');
    html.push('<div class="kvs">');
    html.push(kv("结局", '<span class="bigscore" style="font-size:20px">' + esc(en.demise ? en.demise.text : "—") + "</span>" +
      (en.demise ? tierPill(en.demise.tier) : "")));
    html.push(kv("寿数", esc(en.note)));
    html.push("</div>");
    if (en.egg) {
      html.push('<div class="eggblock"><b>★ 彩蛋 · ' + esc(en.egg.name) + "</b><p>" + esc(en.egg.text) + "</p></div>");
    }
    html.push("</div>");
    return { html: html.join(""), specs: [] };
  }

  /* ================= 完整命格卡 ================= */
  function cardHTML(p) {
    var b = p.basic, sp = p.spirit, pa = p.path, bo = p.bond, en = p.ending;
    var rar = X.RARITY[p.rarityIdx];
    var specs = [], h = [];
    h.push('<article class="card r' + p.rarityIdx + '">');
    h.push('<div class="card-head"><span class="card-kicker">命 格 卡 · 完整传记</span>' +
      '<span class="rarity"><span class="card-mode">' + esc(X.MODES[p.mode || "mortal"].name) + "</span>" +
      '<span class="rarity-name">' + rar.name + '</span>' +
      '<span class="rarity-onein">1 in ' + esc(p.oneIn) + "</span></span></div>");
    h.push('<div class="hero">');
    specs.push({ o: p, w: 240, h: 320 });
    h.push('<div class="sprite-box">' + spriteTag(0, 240, 320) + '<div class="sprite-cap">' +
      esc((b.race ? b.race.name : "—") + " · " + b.gender + " · " + (b.mark ? b.mark.name : "无异征")) + "</div></div>");
    h.push('<div class="hero-id"><div class="card-name">' + esc(b.name) + "</div>" +
      (b.daoName ? '<div class="card-dao">道号 · ' + esc(b.daoName) + "</div>" : "") +
      '<div class="kv-v" style="margin-top:6px">' + esc(b.gender) + " · " + esc(b.race ? b.race.name : "—") +
      " · " + esc(b.mark ? b.mark.name : "无异征") + "<br>" +
      "颜值 <b>" + b.face.score.toFixed(1) + "</b> / 10　" + esc(b.face.note) + "<br>" +
      esc(b.profession ? b.profession.name + "（" + b.profession.class + "）" : "—") +
      "　" + esc(b.temperTag ? "性格 " + b.temperTag.name : "") + "<br>" +
      esc(b.hairColor ? b.hairColor.text.split("，")[0] : "") + "　" + esc(b.hairStyle ? b.hairStyle.name : "") +
      "　生于 " + esc(b.region ? b.region.text.split("，")[0] : "—") + "</div></div>");
    h.push("</div>");

    h.push('<div class="cblock"><h4>基础</h4><div class="kvs">' +
      kv("道途", b.pathway ? "<b>" + esc(b.pathway.name) + "</b>" + tierPill(b.pathway.tier) + "：" +
        esc(b.pathway.text) + traitsChips(b.pathway.traits) : "—") +
      kv("种族特质", traitsChips(b.race && b.race.traits)) +
      kv("身世", esc(b.origin ? b.origin.text : "—") + '<span class="plus">／</span>' + esc(b.encounter ? b.encounter.text : "—")) +
      kv("外貌", esc(b.lookForm ? b.lookForm.text : "—") + '<span class="plus">／</span>' + esc(b.lookAura ? b.lookAura.text : "—")) +
      kv("性格", esc(b.temperMain ? b.temperMain.text : "—") + '<span class="plus">／</span>' + esc(b.temperQuirk ? b.temperQuirk.text : "—")) +
      kv("性格标签", b.temperTag ? "<b>" + esc(b.temperTag.name) + "</b>：" + esc(b.temperTag.text) : "—") +
      kv("出身地", esc(b.region ? b.region.text : "—")) + "</div></div>");

    h.push('<div class="cblock"><h4>天赋</h4>');
    h.push('<div class="orb-line" style="margin-bottom:10px">');
    specs.push({ orb: { attr: sp.root ? sp.root.attr : "无", tier: sp.root ? sp.root.tier : 0 }, w: 96, h: 96 });
    h.push('<canvas class="orb-cv" data-si="1"></canvas><div class="orb-info"><b>' + esc(sp.root ? sp.root.name : "—") +
      "</b>" + (sp.root ? tierPill(sp.root.tier) : "") + '<p class="kv-v" style="margin:4px 0 0">' +
      esc(sp.root ? sp.root.text : "—") + "</p></div></div>");
    h.push('<div class="coreblock" style="padding:0">');
    h.push(entry("特殊体质", sp.physique && sp.physique.name, esc(sp.physique ? sp.physique.text : ""), sp.physique ? sp.physique.tier : null));
    h.push(entry("本命神通", sp.art && sp.art.name, esc(sp.art ? sp.art.text : ""), sp.art ? sp.art.tier : null));
    h.push(entry("天赋", "天赋加成", esc(sp.boon ? sp.boon.text : ""), sp.boon ? sp.boon.tier : null));
    h.push("</div></div>");

    h.push('<div class="cblock"><h4>修行</h4>');
    h.push('<div class="kvs">');
    h.push(kv("山门", pa.sect ? "<b>" + esc(pa.sect.name) + "</b>" + tierPill(pa.sect.tier) +
      ' <span class="tierpill" style="background:' + esc(pa.sect.robe) + ';color:#f8f1dc">服色</span>　' +
      esc(pa.sect.align) + "道<br>" + esc(pa.sect.text) : "—"));
    h.push(kv("功法", pa.technique ? "<b>" + esc(pa.technique.name) + "</b>" + tierPill(pa.technique.tier) +
      ' <span class="tierpill">' + esc(pa.technique.school) + "门</span><br>" + esc(pa.technique.text) : "—") + modTags(pa.technique));
    h.push(kv("条件", pa.conditions.length ? pa.conditions.map(function (c) { return "<b>" + esc(c.name) + "</b>：" + esc(c.text); }).join("<br>") : "不设条件。"));
    h.push(kv("代价", pa.costs.length ? pa.costs.map(function (c) { return "<b>" + esc(c.name) + "</b>：" + esc(c.text); }).join("<br>") : "没有代价。"));
    h.push(kv("异象", pa.omens.length ? pa.omens.map(function (o) { return "<b>" + esc(o.name) + "</b>：" + esc(o.text); }).join("<br>") : "出手时天地不惊。"));
    h.push(kv("道友", pa.companion ? "<b>" + esc(pa.companion.name) + "</b>：" + esc(pa.companion.text) : "—"));
    h.push(kv("记忆", pa.memory ? esc(pa.memory.text) : "—"));
    h.push(kv("趣事", pa.anecdote ? esc(pa.anecdote.text) : "—"));
    h.push(kv("传奇事迹", pa.legend ? "<b>" + esc(pa.legend.name) + "</b>：" + esc(pa.legend.text) : "（还没有能吹一辈子的事）"));
    h.push("</div>");
    h.push('<div class="combat" style="margin-top:12px;border-top:3px solid var(--ink);padding-top:12px">');
    specs.push({ radar: pa.combat });
    h.push('<div class="radarwrap" data-radar="1"><canvas class="radar-cv" width="66" height="66"></canvas></div>' +
      '<div><div class="peak-line"><b>巅峰战力</b>　' + esc(pa.peak.realm) + "　" + esc(X.rankText(pa.peak.rank)) +
      "<br>合计 " + pa.power + " / 60<br>" + esc(pa.peak.line) + "</div>" +
      '<div class="dimlist" style="margin-top:8px">' + dimSegs(pa.combat) + "</div></div>");
    h.push("</div></div>");

    h.push('<div class="cblock"><h4>情缘</h4>');
    if (bo.count === 0) {
      h.push('<div class="lonely-note"><b style="font-size:18px">' + esc(bo.tone) + "</b><br>" + esc(bo.note) + "</div>");
    } else {
      var pp = bo.partner;
      h.push('<div class="partner">');
      specs.push({ o: { basic: pp, path: { sect: pp.sect } }, w: 144, h: 192 });
      h.push('<div class="sprite-box">' + spriteTag(2, 144, 192) + '<div class="sprite-cap">对方 · ' +
        esc((pp.race ? pp.race.name : "—") + " · " + pp.gender) + "</div></div>");
      h.push('<div class="kvs">' +
        kv("情缘", '<b style="font-size:18px">' + bo.count + '</b> 段　' + esc(bo.tone)) +
        (bo.type ? kv("恋情类型", '<span class="rtag k-' + esc(bo.type.kind) + '">' + esc(bo.type.name) + "</span>" + esc(bo.type.text)) : "") +
        kv("对方", "<b>" + esc(pp.name) + "</b>　" + esc(pp.race ? pp.race.name : "—") + " · " + esc(pp.gender) + "<br>" +
          esc(pp.lookForm ? pp.lookForm.text : "") + "<br>" + esc(pp.lookAura ? pp.lookAura.text : "")) +
        (bo.roles && bo.roles.text ? kv("攻受", '<b class="roles">' + esc(bo.roles.text) + "</b>") : "") +
        (bo.start ? kv("缘起", esc(bo.start.text)) : "") + (bo.end ? kv("收束", esc(bo.end.text)) : "") +
        (bo.moments && bo.moments.length ? kv("相恋趣事", bo.moments.map(function (m) { return esc(m.text); }).join("<br>")) : "") +
        (bo.others.length ? kv("另几段", bo.others.map(function (o) { return esc(o.name + "（" + o.race + "·" + o.gender + "）"); }).join("　")) : "") +
        "</div></div>");
    }
    h.push("</div>");

    h.push('<div class="cblock"><h4>结局</h4><div class="kvs">' +
      kv("结局", "<b>" + esc(en.demise ? en.demise.text : "—") + "</b>" + (en.demise ? tierPill(en.demise.tier) : "")) +
      kv("寿数", esc(en.note)) +
      (en.egg ? kv("彩蛋", "★ <b>" + esc(en.egg.name) + "</b>") : "") + "</div>" +
      (en.egg ? '<div class="eggblock"><b>★ 彩蛋 · ' + esc(en.egg.name) + "</b><p>" + esc(en.egg.text) + "</p></div>" : "") +
      "</div>");

    h.push('<div class="card-foot"><div class="cblock" style="padding:0 0 10px"><p>' + esc(X.teaching(p)) + "</p></div>" +
      '<div class="card-seed">召唤码 ' + p.seed + " · 评分 " + p.score.toFixed(2) + "</div></div>");
    h.push("</article>");
    return { html: h.join(""), specs: specs };
  }

  /* ================= 六维像素雷达 ================= */
  function drawRadar(scope, dims) {
    var cv = el(".radar-cv", scope); if (!cv || !dims) return;
    var px = new Pix(cv, 66, 66), C = 33, MAXR = 26, keys = X.DIMS;
    var pts = keys.map(function (k, i) {
      var a = -Math.PI / 2 + i * Math.PI / 3, r = MAXR * Math.max(0.08, dims[k] / 10);
      return [C + Math.cos(a) * r, C + Math.sin(a) * r];
    });
    for (var ring = 1; ring <= 4; ring++) {
      var f = ring / 4, poly = [];
      for (var i = 0; i < 6; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 3;
        poly.push([C + Math.cos(a) * MAXR * f, C + Math.sin(a) * MAXR * f]);
      }
      for (var q = 0; q < poly.length; q++) {
        var A = poly[q], B = poly[(q + 1) % poly.length];
        px.line(A[0], A[1], B[0], B[1], rgba(RGB.ink3, 90));
      }
    }
    for (var i2 = 0; i2 < 6; i2++) {
      var a2 = -Math.PI / 2 + i2 * Math.PI / 3;
      px.line(C, C, C + Math.cos(a2) * MAXR, C + Math.sin(a2) * MAXR, rgba(RGB.ink3, 80));
    }
    var out = [];
    for (var i3 = 0; i3 < 6; i3++) { var aa = -Math.PI / 2 + i3 * Math.PI / 3; out.push([C + Math.cos(aa) * MAXR, C + Math.sin(aa) * MAXR]); }
    for (var y = 0; y < 66; y++) {
      var xs = [];
      for (var i4 = 0; i4 < pts.length; i4++) {
        var A2 = pts[i4], B2 = pts[(i4 + 1) % pts.length];
        if ((A2[1] <= y && B2[1] > y) || (B2[1] <= y && A2[1] > y)) xs.push(A2[0] + (y - A2[1]) / (B2[1] - A2[1]) * (B2[0] - A2[0]));
      }
      xs.sort(function (m, n) { return m - n; });
      for (var i5 = 0; i5 + 1 < xs.length; i5 += 2) {
        for (var x = Math.round(xs[i5]); x <= Math.round(xs[i5 + 1]); x++) px.p(x, y, rgba(RGB.beigeLo, 205));
      }
    }
    for (var q2 = 0; q2 < pts.length; q2++) {
      var A3 = pts[q2], B3 = pts[(q2 + 1) % pts.length];
      px.line(A3[0], A3[1], B3[0], B3[1], rgba(RGB.ink, 255));
    }
    for (var i6 = 0; i6 < 6; i6++) px.rect(Math.round(pts[i6][0]) - 1, Math.round(pts[i6][1]) - 1, 2, 2, rgba(RGB.accent, 255));
    // 轴标签用 HTML（宋体更清晰）：以画布中心为原点、用 px 定位到画布外侧的留白里。
    // 盒子里画布居中（左侧 26px、132 宽），所以中心是 26+66=92；R=80 保证任何轴都不会顶到盒边。
    var wrap = el(".radarwrap", scope);
    if (wrap && !el(".radar-lbl", wrap)) {
      var ccx = 26 + 66, ccy = 26 + 66, R = 80;
      keys.forEach(function (k, i) {
        var a = -Math.PI / 2 + i * Math.PI / 3;
        var lbl = document.createElement("span");
        lbl.className = "radar-lbl";
        lbl.textContent = k;
        lbl.style.left = (ccx + Math.cos(a) * R) + "px";
        lbl.style.top = (ccy + Math.sin(a) * R) + "px";
        wrap.appendChild(lbl);
      });
    }
    px.flush();
  }

  /* ================= 抽卡流程 ================= */
  var HOLD_MS = 400, AFTER_ENDING_MS = 900;
  var altar = $("altar"), hold = { on: false, t: 0, raf: 0 };
  var hint = $("altarHint"), idleTimers = [];
  var profile = null, freshKeys = [], summonCalls = 0, releaseCalls = 0;

  function startProfile(seed) {
    profile = X.blank(seed != null ? seed : (Math.random() * 4294967296) >>> 0, mode);
    $("stageSlot").innerHTML = "";
    freshKeys = [];
    renderSteps(profile);
    return profile;
  }
  function nextStage() {
    if (!profile) return null;
    for (var i = 0; i < X.STAGES.length; i++) {
      if (profile.done.indexOf(X.STAGES[i].key) < 0) return X.STAGES[i];
    }
    return null;
  }
  function stageIntensity(key, p) {
    if (key === "basic") return Math.min(2, (p.basic.race ? p.basic.race.tier : 0));
    if (key === "spirit") return Math.min(3, (p.spirit.root ? p.spirit.root.tier : 0));
    if (key === "path") return Math.min(3, (p.path.technique ? p.path.technique.tier : 0));
    if (key === "bond") return p.bond.count === 0 ? 1 : Math.min(4, p.bond.count + 1);
    return p.rarityIdx;
  }
  function stageHeadline(key, p) {
    if (key === "basic") return { name: p.basic.name, sub: (p.basic.race ? p.basic.race.name : "") + " · " + p.basic.gender + " · 颜值 " + p.basic.face.score.toFixed(1) };
    if (key === "spirit") return { name: p.spirit.root ? p.spirit.root.name : "灵根", sub: (p.spirit.physique ? "体质「" + p.spirit.physique.name + "」" : "") };
    if (key === "path") return { name: p.path.technique ? p.path.technique.name : "功法", sub: (p.path.sect ? p.path.sect.name : "") + " · " + p.path.peak.realm + " · " + X.rankText(p.path.peak.rank) };
    if (key === "bond") return { name: p.bond.count ? p.bond.count + " 段情缘" : "孤独一生", sub: p.bond.tone + " · 对方 " + (p.bond.partner ? p.bond.partner.name : "无") };
    return { name: X.RARITY[p.rarityIdx].name, sub: X.RARITY[p.rarityIdx].desc };
  }
  function makePanel(key, p) {
    var st = X.STAGES.filter(function (s) { return s.key === key; })[0];
    if (key === "basic") return panelBasic(p.basic, st);
    if (key === "spirit") return panelSpirit(p.spirit, st);
    if (key === "path") return panelPath(p.path, st);
    if (key === "bond") return panelBond(p.bond, st);
    return panelEnding(p.ending, p, st);
  }

  function doDraw() {
    var st = nextStage();
    if (!st) return;
    X.draw(profile, st.key);
    var savingBond = profile.done.length === X.STAGES.length;
    freshKeys = collect(profile);
    store.stats.summons++;
    var head = stageHeadline(st.key, profile);
    var tone = st.key === "ending" ? (RGB["r" + profile.rarityIdx] || RGB.beige) : st.tone;
    playShow(stageIntensity(st.key, profile), head.name, head.sub, tone, function () {
      var panel = makePanel(st.key, profile);
      var slot = $("stageSlot");
      var box = document.createElement("div");
      mount('<div class="panel">' + panel.html + "</div>", panel.specs, box);
      slot.appendChild(box.firstChild);
      mount2(box.firstChild, panel);
      renderSteps(profile);
      if (profile.rarityIdx >= 4 && st.key === "ending") toast("★ " + X.RARITY[profile.rarityIdx].name + " · " + profile.basic.name);
      else if (freshKeys.length > 5) toast("图鉴新收录 " + freshKeys.length + " 条");
      if (savingBond) {
        var rec = { ts: Date.now(), seed: profile.seed, name: profile.basic.name, mode: profile.mode,
          rarityIdx: profile.rarityIdx, oneIn: profile.oneIn,
          techName: profile.path.technique ? profile.path.technique.name : "—", profile: profile };
        store.history.unshift(rec);
        if (store.history.length > 150) store.history.length = 150;
        saveStore();
        renderFooter();
        setTimeout(function () { renderCard(profile); showView("card"); }, AFTER_ENDING_MS);
      }
    });
  }
  function mount2(scope, panel) {
    if (panel.orb) {
      var ocv = el(".orb-cv", scope);
      if (ocv) AV.paintOrb(ocv, panel.orb.attr, panel.orb.tier, panel.orb.color);
    }
    var rw = el(".radarwrap", scope);
    if (rw && panel.specs) {
      var rs = panel.specs.filter(function (s) { return s.radar; })[0];
      if (rs) drawRadar(scope, rs.radar);
    }
  }

  /* 按住法阵（400ms 聚气） */
  function hintSet(main, sub) { el(".ah-main", hint).textContent = main; el(".ah-sub", hint).textContent = sub; }
  function chargeStart() {
    if (showing || hold.on) return;
    if (view !== "summon") { showView("summon"); return; }
    if (!nextStage()) { toast("这一位已经抽满了，按「再抽一位」换个人"); return; }
    hold.on = true; hold.t = performance.now();
    sigil.reset(); altar.classList.remove("is-broken", "is-full");
    hintSet("聚气", "不要松手");
    var step = function (now) {
      var p = Math.min(1, (now - hold.t) / HOLD_MS);
      try {
        sigil.set(p, p >= 1); FX.charge(p, p >= 1);
      } catch (e) { showErr("聚气绘制", e); }
      if (p >= 1) {
        if (!altar.classList.contains("is-full")) { altar.classList.add("is-full"); hintSet("气满", "松手即抽"); FX.chargeEnd(true); }
        return;
      }
      hold.raf = requestAnimationFrame(step);
    };
    hold.raf = requestAnimationFrame(step);
  }
  function chargeRelease() {
    if (!hold.on) return;
    releaseCalls++;
    hold.on = false;
    cancelAnimationFrame(hold.raf);
    idleTimers.forEach(clearTimeout); idleTimers = [];
    // 满不满由墙钟判定：掉帧或后台标签页暂停 rAF 时，按住够久照样抽得出来
    var held = performance.now() - hold.t;
    var wasFull = altar.classList.contains("is-full") || held >= HOLD_MS;
    if (wasFull) {
      altar.classList.remove("is-full");
      sigil.set(1, true); FX.chargeEnd(true);
      hintSet("按住", "按住法阵约半秒，松手即抽");
      summonCalls++;
      doDraw();
    } else if (held > 110) {
      altar.classList.add("is-broken");
      idleTimers.push(setTimeout(function () { altar.classList.remove("is-broken"); }, 420));
      sigil.reset(); FX.chargeEnd(false);
      hintSet("溃散", "松得太早，灵力散了——再来");
      idleTimers.push(setTimeout(function () { hintSet("按住", "按住法阵约半秒，松手即抽"); }, 1900));
    } else {
      sigil.reset();
    }
  }
  altar.addEventListener("pointerdown", function (e) { e.preventDefault(); chargeStart(); });
  window.addEventListener("pointerup", chargeRelease);
  window.addEventListener("pointercancel", chargeRelease);
  window.addEventListener("blur", function () { chargeRelease(); });
  altar.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); chargeStart(); } });
  altar.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); chargeRelease(); } });
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeModal(); return; }
    if (e.key !== " " && e.code !== "Space") return;
    if (view === "card") { e.preventDefault(); startProfile(); showView("summon"); return; }
    if (view === "summon" && !hold.on) { e.preventDefault(); chargeStart(); }
  });
  window.addEventListener("keyup", function (e) {
    if ((e.key === " " || e.code === "Space") && hold.on) { e.preventDefault(); chargeRelease(); }
  });

  /* ================= 卡面视图 ================= */
  function renderCard(p) {
    var c = cardHTML(p);
    mount(c.html, c.specs, $("cardSlot"));
    var rw = el(".radarwrap", $("cardSlot"));
    var rs = c.specs.filter(function (s) { return s.radar; })[0];
    if (rw && rs) drawRadar($("cardSlot"), rs.radar);
    var ocv = el(".orb-cv", $("cardSlot"));
    var os = c.specs.filter(function (s) { return s.orb; })[0];
    if (ocv && os) AV.paintOrb(ocv, os.orb.attr, os.orb.tier, os.orb.color);
  }
  $("btn-again").addEventListener("click", function () { startProfile(); showView("summon"); });
  $("btn-restart").addEventListener("click", function () { startProfile(); toast("换一位：五段从头再来"); });
  $("btn-finish").addEventListener("click", function () { if (profile) { renderCard(profile); showView("card"); } });
  $("btn-back").addEventListener("click", function () { showView("summon"); });
  $("btn-keep").addEventListener("click", function () {
    if (!freshKeys.length) { toast("这一位没有新词条，都见过了"); return; }
    var lines = freshKeys.slice(0, 6).map(function (k) {
      var key = k.split(":")[0], id = k.split(":")[1];
      var e = (DATA[key] || []).filter(function (x) { return x.id === id; })[0];
      return e ? (e.name || e.text.slice(0, 8)) : k;
    });
    toast("新收录 " + freshKeys.length + " 条：" + lines.join("、") + (freshKeys.length > 6 ? " …" : ""), 3200);
  });
  $("btn-copy").addEventListener("click", function () {
    if (!profile) return;
    copyText(X.RARITY[profile.rarityIdx].name + " · 1 in " + profile.oneIn + "\n" + X.teaching(profile));
  });
  function copyText(txt) {
    var ok = function () { toast("传记已复制"); };
    var bad = function () { toast("复制失败，请手动选中卡面文字"); };
    function legacy() {
      try {
        var ta = document.createElement("textarea");
        ta.value = txt; ta.style.position = "fixed"; ta.style.top = "-999px";
        document.body.appendChild(ta); ta.select();
        var d = document.execCommand("copy");
        document.body.removeChild(ta); d ? ok() : bad();
      } catch (e) { bad(); }
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, legacy); else legacy();
  }

  /* ================= 图鉴 ================= */
  var codexTab = "basic";
  function renderCodex() {
    var metas = listMeta().filter(function (m) { return m.tracked; });
    var tabsBox = $("codexTabs"), body = $("codexBody");
    if (!tabsBox.dataset.built) {
      var groups = {};
      metas.forEach(function (m) { groups[m.group] = (groups[m.group] || 0) + m.count; });
      var tabs = ['<button class="navbtn' + (codexTab === "all" ? " is-on" : "") + '" data-tab="all">全部</button>'];
      Object.keys(GROUPS).forEach(function (g) {
        if (!groups[g]) return;
        tabs.push('<button class="navbtn' + (codexTab === g ? " is-on" : "") + '" data-tab="' + g + '">' +
          GROUPS[g] + " · " + groups[g] + "</button>");
      });
      tabsBox.innerHTML = tabs.join("");
      tabsBox.dataset.built = "1";
      els(".navbtn", tabsBox).forEach(function (b) {
        b.addEventListener("click", function () {
          els(".navbtn", tabsBox).forEach(function (o) { o.classList.remove("is-on"); });
          b.classList.add("is-on"); codexTab = b.getAttribute("data-tab"); renderCodex();
        });
      });
    }
    var got = codexCount(), tot = codexTotal();
    $("codexProgress").textContent = "已收录 " + got + " / " + tot + " 条（" + (tot ? (got / tot * 100).toFixed(1) : "0.0") + "%）";
    var use = metas.filter(function (m) { return codexTab === "all" || m.group === codexTab; });
    body.innerHTML = use.map(function (m) {
      var g = store.codex[m.key] ? Object.keys(store.codex[m.key]).length : 0, p = m.count ? g / m.count : 0;
      var cells = (DATA[m.key] || []).map(function (e) {
        var seen = !!(store.codex[m.key] && store.codex[m.key][e.id]);
        var label = e.name ? esc(e.name) : esc(e.text.length > 15 ? e.text.slice(0, 15) + "…" : e.text);
        return '<div class="cx ' + (seen ? "got" : "locked") + '"><span class="t">' + TIER_LABEL[e.tier | 0] + "</span>" +
          "<b>" + (seen ? label : "？？？") + "</b>" +
          (seen ? (e.name ? "<small>" + esc(e.text) + "</small>" : "") : "<small>还没见过</small>") + "</div>";
      }).join("");
      return '<div class="cxgroup"><div class="cxgroup-head"><h3>' + esc(m.label) + "</h3>" +
        '<span class="pct">' + g + " / " + m.count + "</span>" +
        '<span class="cxbar"><i style="width:' + (p * 100).toFixed(1) + '%"></i></span></div>' +
        '<div class="cxgrid">' + (cells || '<div class="cx locked"><b>（这一册还没有词条）</b></div>') + "</div></div>";
    }).join("");
  }

  /* ================= 记录 ================= */
  function renderHistory() {
    var box = $("historyBody");
    $("historyProgress").textContent = store.history.length
      ? ("最近 " + store.history.length + " 位 · 累计抽卡 " + store.stats.summons + " 段") : "还没有召唤过任何修士";
    if (!store.history.length) { box.innerHTML = '<p class="term-empty">按住法阵，从第一段开始抽吧。</p>'; return; }
    box.innerHTML = store.history.map(function (h, i) {
      var d = new Date(h.ts), rar = X.RARITY[h.rarityIdx] || X.RARITY[0];
      var b = h.profile && h.profile.basic, pa = h.profile && h.profile.path;
      return '<button class="hrow" data-i="' + i + '">' +
        '<span class="hdot" style="background:' + RCOL[h.rarityIdx] + '"></span>' +
        '<span class="hmain"><b>' + esc(h.name) + "</b>" +
        (b && b.daoName ? "<span>道号 " + esc(b.daoName) + "</span>" : "") +
        "<small>" + esc(X.MODES[(h.mode || (h.profile && h.profile.mode) || "mortal")].name) + " · " +
        esc(h.techName) + " · " + rar.name + " · 1 in " + esc(h.oneIn) +
        (pa && pa.peak ? " · " + esc(pa.peak.realm) : "") +
        (b ? " · " + esc(b.race ? b.race.name : "") : "") + "</small></span>" +
        '<span class="hright">' + d.toLocaleDateString() + "<br>" + d.toLocaleTimeString().slice(0, 5) + "</span></button>";
    }).join("");
    els(".hrow", box).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var h = store.history[+btn.getAttribute("data-i")];
        if (!h || !h.profile) return;
        profile = h.profile; freshKeys = [];
        renderCard(h.profile); showView("card");
      });
    });
  }
  function renderFooter() {
    var got = codexCount(), tot = codexTotal();
    $("footStat").textContent = store.stats.summons
      ? ("已抽 " + store.stats.summons + " 段 · 图鉴 " + got + "/" + tot + "（" + (tot ? (got / tot * 100).toFixed(1) : 0) + "%）")
      : "尚未召唤过任何修士";
  }

  /* ================= 存档导出导入 ================= */
  $("btn-export").addEventListener("click", function () {
    var payload = { app: "亿万种仙途", v: 2, exportedAt: new Date().toISOString(), codex: store.codex, history: store.history, stats: store.stats };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" });
    var a = document.createElement("a"), d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    a.href = URL.createObjectURL(blob);
    a.download = "xiuxian-summon-save-" + stamp + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast("存档已导出");
  });
  $("btn-import").addEventListener("click", function () { $("fileImport").click(); });
  $("fileImport").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      var doc;
      try { doc = JSON.parse(fr.result); } catch (err) { toast("这个文件不是存档 JSON"); return; }
      var added = 0, c = doc.codex || {};
      Object.keys(c).forEach(function (k) {
        if (!store.codex[k]) store.codex[k] = {};
        Object.keys(c[k]).forEach(function (id) { if (!store.codex[k][id]) { store.codex[k][id] = c[k][id]; added++; } });
      });
      var hs = Array.isArray(doc.history) ? doc.history : [], seen = {};
      store.history.forEach(function (h) { seen[h.seed + "|" + h.ts] = 1; });
      var merged = 0;
      hs.forEach(function (h) { if (h && h.profile && !seen[h.seed + "|" + h.ts]) { store.history.push(h); merged++; } });
      store.history.sort(function (a, b) { return b.ts - a.ts; });
      if (store.history.length > 150) store.history.length = 150;
      if (doc.stats && doc.stats.summons) store.stats.summons = Math.max(store.stats.summons, doc.stats.summons);
      saveStore(); renderFooter(); renderCodex(); renderHistory();
      toast("导入完成：新增 " + added + " 条词条、" + merged + " 条记录");
    };
    fr.readAsText(f, "utf-8");
    e.target.value = "";
  });
  $("btn-reset").addEventListener("click", function () {
    if (!window.confirm("清空图鉴、召唤记录与统计？不可撤销（建议先导出存档）。")) return;
    store.codex = {}; store.history = []; store.stats = { summons: 0 };
    try { Object.keys(LS).forEach(function (k) { localStorage.removeItem(LS[k]); }); } catch (e) { }
    renderFooter(); renderCodex(); renderHistory();
    toast("存档已清空");
  });

  /* ================= 弹窗 ================= */
  function closeModal() { els(".modal").forEach(function (m) { m.classList.remove("is-on"); m.setAttribute("aria-hidden", "true"); }); }
  $("btn-help").addEventListener("click", function () { $("modalHelp").classList.add("is-on"); $("modalHelp").setAttribute("aria-hidden", "false"); });
  els("[data-close]").forEach(function (b) { b.addEventListener("click", closeModal); });
  els(".modal").forEach(function (m) { m.addEventListener("click", function (e) { if (e.target === m) closeModal(); }); });

  /* ================= 像素小人画廊 / 形象验收 ================= */
  function allVariants() {
    var out = [], i;
    var styles = ["long_straight", "high_pony", "twin_buns", "topknot", "short", "braid", "half_up", "wild", "shaved", "bun_single"];
    var styleName = {};
    (DATA.hairStyle || []).forEach(function (e) { if (!styleName[e.style]) styleName[e.style] = e.name; });
    var hairCols = (DATA.hairColor || []);
    styles.forEach(function (st, k) {
      var hc = hairCols[(k * 3) % (hairCols.length || 1)];
      out.push({ label: "发型·" + (styleName[st] || st),
        sub: (hc ? hc.text.split("，")[0] : "") + " / " + st,
        o: { basic: { gender: "女", race: null, mark: null, hairColor: hc, hairStyle: { style: st } } } });
    });
    ["男", "女", "无", "双性人"].forEach(function (g) {
      out.push({ label: "性别·" + g, sub: "人族 / 高马尾", o: { basic: { gender: g, race: null, mark: null, hairColor: hairCols[5], hairStyle: { style: "high_pony" } } } });
    });
    var kinds = ["none", "fox_ears", "beast_ears", "horn", "dragon_horn", "tail", "wing", "scales", "odd_eye", "halo", "third_eye", "marks"];
    var markName = {};
    (DATA.mark || []).forEach(function (e) { if (!markName[e.kind]) markName[e.kind] = e.name; });
    kinds.forEach(function (kd) {
      out.push({ label: "异征·" + (markName[kd] || kd), sub: kd,
        o: { basic: { gender: "男", race: null, mark: { kind: kd, name: markName[kd] || kd, tier: 1 }, hairColor: hairCols[2], hairStyle: { style: "long_straight" } } } });
    });
    ["狐妖", "龙族", "兔妖", "鲛人", "天人族", "鬼修", "器灵", "山精野魅"].forEach(function (rn) {
      out.push({ label: "种族·" + rn, sub: "种族自带特征",
        o: { basic: { gender: "女", race: { name: rn, tier: 2 }, mark: { kind: "none", name: "无异征", tier: 0 }, hairColor: hairCols[1], hairStyle: { style: "half_up" } },
             path: { sect: { robe: "#6b7f8f", align: "正" } } } });
    });
    return out;
  }
  function renderGallery() {
    var v = allVariants();
    $("avatarStat").textContent = v.length + " 个形象组合 · 每个都是代码画的 24×32 像素";
    $("avatarGrid").innerHTML = v.map(function (x, i) {
      return '<div class="avcell"><canvas class="sprite-cv" data-si="' + i + '"></canvas><b>' + esc(x.label) + "</b><small>" + esc(x.sub) + "</small></div>";
    }).join("");
    var cvs = els(".avcell .sprite-cv");
    cvs.forEach(function (cv) {
      var x = v[+cv.getAttribute("data-si")];
      if (x) AV.paint(cv, x.o, 120, 160);
    });
  }
  /** 一张大图把所有形象排成网格，便于脚本逐格核对像素 */
  function renderSheet() {
    var v = allVariants(), cols = 10, CW = 26, CH = 34;
    var rows = Math.ceil(v.length / cols);
    var cv = $("avatarGrid");
    cv.classList.add("sheet-canvas");
    cv.innerHTML = '<canvas id="sheetCv" style="image-rendering:pixelated"></canvas><div id="sheetLabels" style="font:11px/1.7 monospace;color:#4b3d2a;padding-top:8px"></div>';
    var c = $("sheetCv");
    var k = 5;
    c.style.width = (cols * CW * k) + "px";
    c.style.height = (rows * CH * k) + "px";
    var sheet = new Pix(c, cols * CW, rows * CH);
    var scratch = new Pix(document.createElement("canvas"), 24, 32);
    v.forEach(function (x, i) {
      AV.drawInto(scratch, AV.spec(x.o));
      var ox = (i % cols) * CW + 1, oy = Math.floor(i / cols) * CH + 1;
      for (var y = 0; y < 32; y++) {
        for (var xx = 0; xx < 24; xx++) {
          var col = scratch.buf[y * 24 + xx];
          if (col) sheet.buf[(oy + y) * sheet.w + (ox + xx)] = col;
        }
      }
    });
    sheet.flush();
    $("sheetLabels").textContent = v.map(function (x, i) {
      return "[" + i + "] " + x.label + " / " + x.sub + "  → 格 " + (i % cols) + "," + Math.floor(i / cols);
    }).join("\n");
  }

  /* ================= 启动 ================= */
  var qs = new URLSearchParams(location.search);
  setMode(qs.get("mode") || "mortal");          // ?mode=great 直接进大能模式
  if (qs.has("noanim")) document.body.classList.add("no-anim");
  loadStore(); renderFooter(); renderSteps(null);

  window.addEventListener("error", function (e) {
    var b = $("errBox");
    if (!b) {
      b = document.createElement("div");
      b.id = "errBox";
      b.style.cssText = "position:fixed;left:0;bottom:0;z-index:99;max-width:100%;padding:4px 8px;background:#a8492b;color:#f8f1dc;font:12px/1.5 monospace";
      document.body.appendChild(b);
    }
    var info = e.message + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno;
    if (e.error) info += "  |  " + (e.error.stack || e.error.message || String(e.error));
    b.textContent += "[错误] " + info + "  ";
  });

  if (qs.has("selftest")) {
    var out = $("selftestOut"), n = parseInt(qs.get("selftest"), 10) || 20000;
    var storageOK = "未知";
    try { localStorage.setItem("xiuxian.probe", "1"); localStorage.removeItem("xiuxian.probe"); storageOK = "ok"; }
    catch (e) { storageOK = "被拒绝（" + (e && e.name) + "）"; }
    out.hidden = false;
    out.textContent = "=== 引擎自检 ===\n" + X.selftest(n) + "\n\n=== 词库 ===\n" +
      listMeta().map(function (m) { return m.key + " " + m.label + " " + m.count; }).join("\n") +
      "\n\n=== 环境 ===\nlocation=" + location.protocol + "\nlocalStorage=" + storageOK +
      "\n词库版本=" + (DATA.meta ? DATA.meta.builtAt : "—");
    out.style.cssText = "position:relative;z-index:9;white-space:pre-wrap;color:#e7dabb;background:#100d09;padding:16px;font:12px/1.6 monospace";
  }

  if (qs.has("avatar")) {
    showView("avatar");
    if (qs.get("avatar") === "sheet") renderSheet(); else renderGallery();
  } else if (qs.has("auto")) {
    autoRun(qs);
  } else if (qs.has("draw")) {
    // ?draw=<段名>&seed=N：抽到该段为止，留在召唤台（用于逐段截图验收）
    // 注意要排在 seed/profile 分支之前，否则 seed 会被「直接看整张卡」抢走
    var upto = qs.get("draw");
    var sd = parseInt(qs.get("seed"), 10) || 20261214;
    startProfile(sd);
    var idx = X.STAGES.map(function (st) { return st.key; }).indexOf(upto);
    if (idx < 0) idx = 0;
    for (var i2 = 0; i2 <= idx; i2++) {
      X.draw(profile, X.STAGES[i2].key);
      var pn = makePanel(X.STAGES[i2].key, profile);
      var bx = document.createElement("div");
      mount('<div class="panel">' + pn.html + "</div>", pn.specs, bx);
      $("stageSlot").appendChild(bx.firstChild);
      mount2(bx.firstChild, pn);
    }
    renderSteps(profile);
    showView("summon");
  } else if (qs.has("profile") || qs.has("card") || qs.has("seed")) {
    var s = qs.get("profile") || qs.get("card") || qs.get("seed");
    var seed = /^\d+$/.test(s) ? parseInt(s, 10) : X.hashSeed(s);
    profile = X.generateProfile(seed, mode);
    renderCard(profile); showView("card");
  } else if (qs.has("show")) {
    // ?show=N：停在某档稀有度的揭晓演出上（不自动收尾），用来单独截图检查演出层
    var sr = Math.max(0, Math.min(5, parseInt(qs.get("show"), 10) || 0));
    var bn = $("ovBanner"), beam = $("ovBeam");
    FX.setTone(RGB["r" + sr] || RGB.beige);
    FX.summon(sr);
    overlayOn(true);
    bn.style.color = RCOL[sr] || "#e7dabb";
    el(".ov-banner-name", bn).textContent = X.RARITY[sr].name;
    el(".ov-banner-desc", bn).textContent = X.RARITY[sr].desc;
    bn.classList.add("is-on");
    beam.style.opacity = sr ? "0.6" : "0";
    beam.style.transform = "translate(-50%,-50%) scaleY(" + (sr ? 1 : 0) + ")";
    el(".ov-skip").classList.add("is-on");
    $("overlay").onclick = null;
    showView("summon");
  } else if (qs.has("view")) {
    showView(qs.get("view"));
  } else {
    startProfile();
    showView("summon");
  }

  if (qs.has("probe")) {
    var pbox = $("selftestOut");
    pbox.hidden = false;
    setTimeout(function () {
      var card = el(".card"), slot = $("cardSlot"), sheet = el(".sheet"), steps = $("stepBar");
      var rect = function (e) { return e ? [e.getBoundingClientRect().x, e.getBoundingClientRect().y,
        e.getBoundingClientRect().width, e.getBoundingClientRect().height].map(Math.round).join(", ") : "-"; };
      var sprites = els(".sprite-cv").map(function (c) { return c.style.width + "×" + c.style.height; });
      pbox.textContent = [
        "url=" + location.search,
        "card rect = " + rect(card),
        "sheet rect = " + rect(sheet),
        "stepBar = " + (steps ? steps.children.length + " 个节点" : "-"),
        "stageSlot 面板 = " + els("#stageSlot .panel").length,
        "sprite 画布 = " + sprites.join(" / "),
        "sprite 位置 = " + els(".sprite-cv").map(function (c) { return rect(c); }).join(" / "),
        "panel 位置 = " + els("#stageSlot .panel").map(function (c) { return rect(c); }).join(" / "),
        (function () {
          // 六维雷达：轴标签必须完整落在雷达盒子内（盒子外会被卡片 overflow:hidden 裁掉）
          var wrappers = els(".radarwrap");
          if (!wrappers.length) return "radar 标签 = 未渲染";
          var res = [], bad = 0;
          wrappers.forEach(function (wr) {
            var b = wr.getBoundingClientRect();
            els(".radar-lbl", wr).forEach(function (l) {
              var r = l.getBoundingClientRect();
              var ok = r.left >= b.left - 0.5 && r.right <= b.right + 0.5 &&
                       r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5;
              if (!ok) bad++;
              res.push(l.textContent + (ok ? "✓" : "✗"));
            });
          });
          var dl = el(".dimlist");
          return "radar 标签 = " + res.join(" ") + " → " + (bad ? bad + " 个越界！" : "全部在盒内") +
            "  |  dimlist " + (dl ? (dl.scrollWidth > dl.clientWidth + 1 ?
              "横向溢出 " + dl.scrollWidth + ">" + dl.clientWidth : "不溢出") : "-");
        })(),
        $("sheetCv") ? ("sheet = " + rect($("sheetCv")) + " 格=26x34 scale=5 cols=10") : "sheet = -",
        "sigil = " + ($("sigilCv") ? $("sigilCv").width + " css " + getComputedStyle($("sigilCv")).width : "-"),
        "body scrollHeight = " + document.body.scrollHeight,
        "clientHeight = " + document.documentElement.clientHeight,
        "报错框 = " + ($("errBox") ? "有" : "无")
      ].join("\n");
      pbox.style.cssText = "position:relative;z-index:9;white-space:pre-wrap;color:#e7dabb;background:#100d09;padding:16px;font:12px/1.6 monospace";
    }, 1200);
  }

  /* ================= 端到端自检 ================= */
  function autoRun(qs) {
    var people = Math.max(1, Math.min(4, parseInt(qs.get("auto"), 10) || 1));
    var out = $("selftestOut");
    out.hidden = false;
    out.style.cssText = "position:relative;z-index:9;white-space:pre-wrap;color:#e7dabb;background:#100d09;padding:16px;font:12px/1.6 monospace";
    var log = ["=== 端到端自检（每人五段）==="];
    var s0 = { codex: codexCount(), hist: store.history.length, stats: store.stats.summons };
    var who = 0, seen = [], stageLog = [];
    // file:// 下 Chrome 会把跨源脚本抛的错吞成 "Script error."，自动流程里自己接住才有堆栈
    function guarded(tag, fn) {
      return function () {
        try { return fn.apply(this, arguments); }
        catch (e) {
          log.push("!! [" + tag + "] " + (e && e.stack ? e.stack : String(e)));
          out.textContent = log.join("\n");
        }
      };
    }

    function waitIdle(cb, tries) {
      tries = tries || 0;
      if (tries > 200) { log.push("!! 超时"); out.textContent = log.join("\n"); return; }
      if (!showing && view === "summon") { cb(); return; }
      setTimeout(function () { waitIdle(cb, tries + 1); }, 120);
    }
    function drawOne(cb) {
      var st = nextStage();
      if (!st) { cb(); return; }
      chargeStart();
      setTimeout(guarded("发出召唤", function () {
        chargeRelease();
        waitIdle(guarded("等演出结束", function () {
          var done = stageLog.length + 1;
          var extra = "";
          if (st.key === "basic") extra = profile.basic.name + " · " + profile.basic.gender + " · 颜值 " +
            profile.basic.face.score.toFixed(1) + " · " + (profile.basic.profession ? profile.basic.profession.name + "（" + profile.basic.profession.class + "）" : "") +
            " · " + (profile.basic.temperTag ? profile.basic.temperTag.name : "");
          if (st.key === "spirit") extra = (profile.spirit.root ? profile.spirit.root.name : "") + " · " + (profile.spirit.physique ? profile.spirit.physique.name : "");
          if (st.key === "path") extra = (profile.path.sect ? profile.path.sect.name : "") + " · " + (profile.path.technique ? profile.path.technique.name : "") +
            " · " + profile.path.peak.realm + " · " + X.rankText(profile.path.peak.rank) + " · 战力 " + profile.path.power;
          if (st.key === "bond") extra = profile.bond.count + " 段 · " + profile.bond.tone +
            (profile.bond.type ? " · " + profile.bond.type.name + "［" + profile.bond.type.kind + "］" : "") +
            (profile.bond.partner ? " · 对方 " + profile.bond.partner.name + "（" + profile.bond.partner.gender + "）" : "") +
            (profile.bond.roles && profile.bond.roles.text ? " · 攻受 " + profile.bond.roles.text : "");
          if (st.key === "ending") extra = (profile.ending.demise ? profile.ending.demise.text : "") + " · " + profile.ending.note +
            (profile.ending.egg ? " ★彩蛋「" + profile.ending.egg.name + "」" : "");
          stageLog.push("  第" + st.n + "抽 " + st.title + " → " + extra);
          drawOne(cb);
        }));
      }), HOLD_MS + 60);
    }
    function person(cb) {
      startProfile();
      showView("summon");
      stageLog = [];
      drawOne(guarded("一位抽完", function () {
        setTimeout(guarded("结算这一位", function () {
          who++;
          seen.push(X.RARITY[profile.rarityIdx].name + "(" + profile.path.power + ")");
          log.push("第 " + who + " 位：" + profile.basic.name + " / " + X.RARITY[profile.rarityIdx].name + " / 1 in " + profile.oneIn);
          log = log.concat(stageLog);
          if (who >= people) { saveStore(); setTimeout(report, 700); } else person(cb);
        }), 1100);
      }));
    }
    function report() {
      showView("history");
      setTimeout(guarded("汇总", function () {
        var raw = null;
        try { raw = localStorage.getItem(LS.codex); } catch (e) { }
        log.push("");
        log.push("模式：" + X.MODES[mode].name);
        log.push("起始：抽卡 " + s0.stats + " 段 · 记录 " + s0.hist + " 条 · 图鉴 " + s0.codex + " 条");
        log.push("结束：抽卡 " + store.stats.summons + " 段 · 记录 " + store.history.length + " 条 · 图鉴 " + codexCount() + " 条");
        log.push("净增：抽卡 " + (store.stats.summons - s0.stats) + " 段（应为 " + people * 5 + "）· 记录 " + (store.history.length - s0.hist) +
          " 条 · 新词条 " + (codexCount() - s0.codex) + " 条");
        log.push("调用计数：chargeRelease=" + releaseCalls + " summon=" + summonCalls + "（应各为 " + people * 5 + "）");
        log.push("稀有度：" + seen.join(" / "));
        log.push("卡面 DOM = " + (el("#cardSlot .card") ? el("#cardSlot .card").className : "缺失"));
        log.push("像素小人画布 = " + els(".sprite-cv").length + " 个");
        log.push("记录 DOM = " + els("#historyBody .hrow").length + " 行");
        log.push("localStorage = " + (raw ? "已写入 " + raw.length + " 字节" : "读取失败"));
        log.push("报错框 = " + ($("errBox") ? "有" : "无"));
        out.textContent = log.join("\n");
      }), 500);
    }
    setTimeout(guarded("启动第一位", function () { person(function () { }); }), 700);
  }
})();
