/* ============================================================
   亿万种仙途 · 生成引擎（纯逻辑，不碰 DOM）
   五段抽卡：基础信息 → 灵根天赋 → 山门功法 → 情缘 → 结局
   每一段用「种子 + 段名」派生的独立随机源：
   所以可以一段段抽，也可以整体复现，且与抽取顺序无关。
   ============================================================ */
(function (g) {
  "use strict";

  var D = null;
  function data() {
    if (!D) D = (typeof g.XIUXIAN_DATA !== "undefined" ? g.XIUXIAN_DATA : null);
    if (!D) throw new Error("缺少词库：请先加载 data.js（用 tools/build_data.py 生成）");
    return D;
  }
  function list(key) { return data()[key] || []; }

  /* ---------------- 随机数 ---------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    var h = 2166136261 >>> 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function makeRng(seed) {
    var r = mulberry32((typeof seed === "number" && isFinite(seed) ? seed : (Math.random() * 4294967296)) >>> 0);
    r.pick = function (a) { return a[Math.floor(r() * a.length)]; };
    r.range = function (a, b) { return a + r() * (b - a); };
    r.int = function (a, b) { return Math.floor(a + r() * (b - a + 1)); };
    r.chance = function (p) { return r() < p; };
    return r;
  }

  /* ---------------- 抽样 ---------------- */
  function weightedPick(rng, arr) {
    if (!arr || !arr.length) return null;
    var total = 0, i;
    for (i = 0; i < arr.length; i++) total += (arr[i].weight || 1);
    var x = rng() * total;
    for (i = 0; i < arr.length; i++) { x -= (arr[i].weight || 1); if (x <= 0) return arr[i]; }
    return arr[arr.length - 1];
  }
  /** 目标曲线：默认由词库自身的 tier 分布算出来，作者写多少就抽多少 */
  var curveCache = {};
  function curve(key, forced) {
    if (forced) return forced;
    if (curveCache[key]) return curveCache[key];
    var arr = list(key), hist = [0, 0, 0, 0, 0, 0], i;
    for (i = 0; i < arr.length; i++) hist[arr[i].tier | 0]++;
    var total = arr.length || 1;
    var c = hist.map(function (n) { return n / total; });
    curveCache[key] = c;
    return c;
  }
  function tieredPick(rng, arr, c) {
    if (!arr || !arr.length) return null;
    var x = rng(), acc = 0, tier = 0, i;
    for (i = 0; i < c.length; i++) { acc += c[i]; tier = i; if (x < acc) break; }
    var pool = arr.filter(function (e) { return (e.tier | 0) === tier; });
    if (!pool.length) {
      for (var d = 1; d < 6 && !pool.length; d++) pool = arr.filter(function (e) { return Math.abs((e.tier | 0) - tier) <= d; });
      if (!pool.length) pool = arr;
    }
    return weightedPick(rng, pool);
  }
  function pickByScale(rng, arr, key, target, slack) {
    if (!arr || !arr.length) return null;
    slack = slack == null ? 1 : slack;
    var pool = arr.filter(function (e) { return Math.abs((e[`${key}`] | 0) - target) <= slack; });
    if (!pool.length) {
      pool = arr.slice().sort(function (a, b) { return Math.abs((a[key] | 0) - target) - Math.abs((b[key] | 0) - target); });
      var best = Math.abs((pool[0][key] | 0) - target);
      pool = pool.filter(function (e) { return Math.abs((e[key] | 0) - target) === best; });
    }
    return weightedPick(rng, pool);
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function avgKey(arr, key) {
    if (!arr || !arr.length) return 0;
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += (arr[i][key] | 0);
    return s / arr.length;
  }
  function avgTier(arr) {
    if (!arr || !arr.length) return 0;
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += (arr[i].tier | 0);
    return s / arr.length;
  }

  /* ---------------- 固定表 ---------------- */
  var STAGES = [
    { key: "basic",  n: 1, title: "基础信息",     hint: "长相 · 种族 · 性别",     tone: [231, 218, 187] },
    { key: "spirit", n: 2, title: "灵根与天赋",   hint: "灵根 · 特殊体质 · 本命神通", tone: [90, 160, 200] },
    { key: "path",   n: 3, title: "山门与功法",   hint: "山门 · 功法 · 道友 · 记忆 · 巅峰战力", tone: [217, 178, 106] },
    { key: "bond",   n: 4, title: "情缘",         hint: "有过几次 · 和谁",        tone: [224, 138, 134] },
    { key: "ending", n: 5, title: "结局",         hint: "怎么收场",               tone: [122, 63, 138] }
  ];
  var DIMS = ["法力", "战技", "神通", "心性", "气运", "道行"];
  var DIM_HINT = {
    "法力": "灵力的多寡与恢复",
    "战技": "打起来的手法与经验",
    "神通": "术法的花样与上限",
    "心性": "道心的稳与狠",
    "气运": "运气，以及别人愿不愿意帮你",
    "道行": "综合修为：活得久、走得远"
  };
  var GENDER = [
    { text: "男", weight: 44 },
    { text: "女", weight: 44 },
    { text: "无", weight: 7 },
    { text: "双性人", weight: 5 }
  ];
  var FACE_NOTE = [
    [9.4, "绝色：走过的地方会安静半息"],
    [8.4, "出众：一眼就能从人群里挑出来"],
    [7.2, "清秀：耐看，越看越顺眼"],
    [5.8, "耐看：说不上惊艳，但不容易忘"],
    [4.2, "普通：丢进人堆里就找不着了"],
    [2.8, "平庸：见过三次还记不住脸"],
    [0.0, "不好形容：有人觉得好看，有人半夜会想起那张脸"]
  ];
  var MARK_BONUS = { odd_eye: 0.7, halo: 1.2, third_eye: 0.8, wing: 0.8, fox_ears: 0.5, beast_ears: 0.2, dragon_horn: 0.4, horn: 0.2, scales: 0.1, tail: 0.1, marks: 0.2, none: 0 };
  var PEAK_TITLE = [
    [14, "炼气", "连山门的大门都没能真正推开"],
    [20, "筑基", "在自家山门里算个人物"],
    [26, "金丹", "一方地界上没人愿意惹"],
    [32, "元婴", "宗门要靠他撑场面"],
    [38, "化神", "一州之内排得上号"],
    [44, "炼虚", "几州之内，名字能止小儿夜啼"],
    [50, "合体", "天下能数出名字的那几个人之一"],
    [56, "大乘", "当世前列，山门因他改过一次地图"],
    [200, "渡劫", "离天道只差一道雷，所有人都在等他失败"]
  ];
  var RARITY = [
    { key: "fan",  name: "凡品", desc: "芸芸众生里最不起眼的一个，但故事是真的。" },
    { key: "ling", name: "灵品", desc: "有一点点不寻常，够 TA 在人间过得不一样。" },
    { key: "xuan", name: "玄品", desc: "放在任何一个宗门里，都是要重点记一笔的人。" },
    { key: "di",   name: "地品", desc: "一方气运所钟，百年未必出一个。" },
    { key: "tian", name: "天品", desc: "万里挑一，连天象都愿意为 TA 让一步。" },
    { key: "xian", name: "仙品", desc: "你不该抽到这个。按设定，这本该是传说。" }
  ];
  var THRESHOLDS = [4.70, 6.05, 7.00, 7.63, 8.73];

  /* ---------------- 文本工具 ---------------- */
  function oneInN(n) {
    n = Math.max(2, Math.round(n));
    if (n < 10000) return String(n);
    if (n < 100000000) { var w = n / 10000; return (w < 100 ? w.toFixed(1) : String(Math.round(w))) + "万"; }
    var y = n / 100000000;
    return (y < 100 ? y.toFixed(1) : String(Math.round(y))) + "亿";
  }
  function rankText(n) {
    n = Math.max(1, Math.round(n));
    return "天下第 " + oneInN(n) + (n < 10000 ? " 位" : " 名");
  }

  /* ================= 第一抽：基础信息 ================= */
  function drawBasic(seed) {
    var rng = makeRng(seed ^ hashSeed("basic"));
    var race = tieredPick(rng, list("race"), curve("race"));
    var mark = tieredPick(rng, list("mark"), curve("mark"));
    var hairColor = weightedPick(rng, list("hairColor"));
    var hairStyle = weightedPick(rng, list("hairStyle"));
    var gender = weightedPick(rng, GENDER);

    var faceRaw = 3.0 + (race ? race.tier : 0) * 0.5 + (MARK_BONUS[mark && mark.kind] || 0) + rng.range(0.4, 4.6);
    var score = clamp(Math.round(faceRaw * 10) / 10, 1.0, 10.0);
    var note = FACE_NOTE.filter(function (row) { return score >= row[0]; })[0][1];

    var surname = weightedPick(rng, list("surname"));
    var given = weightedPick(rng, list("givenName"));
    var daoName = rng.chance(0.6) ? weightedPick(rng, list("daoName")) : null;

    return {
      name: (surname ? surname.text : "无名") + (given ? given.text : ""),
      daoName: daoName ? daoName.text : null,
      gender: gender ? gender.text : "不辨",
      race: race, mark: mark, hairColor: hairColor, hairStyle: hairStyle,
      face: { score: score, note: note },
      region: weightedPick(rng, list("region")),
      origin: weightedPick(rng, list("origin")),
      encounter: weightedPick(rng, list("encounter")),
      lookForm: weightedPick(rng, list("lookForm")),
      lookAura: weightedPick(rng, list("lookAura")),
      temperMain: weightedPick(rng, list("temperMain")),
      temperQuirk: weightedPick(rng, list("temperQuirk")),
      parts: { surname: surname, givenName: given, daoName: daoName }
    };
  }

  /* ================= 第二抽：灵根与天赋 ================= */
  function drawSpirit(seed) {
    var rng = makeRng(seed ^ hashSeed("spirit"));
    return {
      root: tieredPick(rng, list("spiritRoot"), curve("spiritRoot")),
      physique: tieredPick(rng, list("physique"), curve("physique")),
      art: tieredPick(rng, list("art"), curve("art")),
      boon: tieredPick(rng, list("boon"), curve("boon"))
    };
  }

  /* ================= 第三抽：山门与功法 ================= */
  function drawPath(seed, basic, spirit) {
    var rng = makeRng(seed ^ hashSeed("path"));
    var tech = tieredPick(rng, list("technique"), curve("technique"));
    var T = tech ? tech.tier : 1;

    var sect = tieredPick(rng, list("sect"), curve("sect"));
    // noSect 的功法容不下山门：改成散修
    if (tech && (tech.flags || []).indexOf("noSect") >= 0) {
      var free = list("sect").filter(function (s) { return (s.tier | 0) <= 1; });
      sect = free.length ? weightedPick(rng, free) : sect;
    }

    var conditions = [], costs = [], omens = [];
    var nCond = clamp(Math.round(T / 1.7 + rng.range(-0.65, 0.85)), 0, 3);
    var nCost = clamp(Math.round(T / 1.9 + rng.range(-0.7, 0.7)), 0, 3);
    var strictTarget = clamp(Math.round(T * 0.72 + rng.range(-0.2, 1.7)), 0, 5);
    var severeTarget = clamp(Math.round(T * 0.7 + rng.range(-0.3, 1.6)), 0, 5);
    for (var i = 0; i < nCond; i++) {
      var c1 = pickByScale(rng, list("condition"), "strict", strictTarget, 1);
      if (c1 && conditions.indexOf(c1) < 0) conditions.push(c1);
    }
    for (var j = 0; j < nCost; j++) {
      var c2 = pickByScale(rng, list("cost"), "severe", severeTarget, 1);
      if (c2 && costs.indexOf(c2) < 0) costs.push(c2);
    }
    var nOmen = rng.chance(0.22) ? 0 : (rng.chance(0.72) ? 1 : 2);
    for (var k = 0; k < nOmen; k++) {
      var o = tieredPick(rng, list("omen"), curve("omen"));
      if (o && omens.indexOf(o) < 0) omens.push(o);
    }

    var companion = tieredPick(rng, list("companion"), curve("companion"));
    var memory = tieredPick(rng, list("memory"), curve("memory"));

    // ---- 巅峰战力六维 ----
    var rootT = spirit.root ? spirit.root.tier : 1;
    var physT = spirit.physique ? spirit.physique.tier : 1;
    var artT = spirit.art ? spirit.art.tier : 1;
    var boonT = spirit.boon ? spirit.boon.tier : 1;
    var markT = basic.mark ? basic.mark.tier : 0;
    var two_ = function () { return rng.range(-1.2, 1.2); };
    var combat = {
      "法力": 2 + rootT * 0.9 + physT * 0.45 + two_() * 1.4 + rng.range(0, 2.2),
      "战技": 2 + artT * 0.8 + T * 0.9 + two_() * 1.4 + rng.range(0, 2.2),
      "神通": 2 + artT * 1.0 + rootT * 0.6 + two_() * 1.3 + rng.range(0, 2.0),
      "心性": 2 + boonT * 0.4 + two_() * 2.0 + rng.range(0, 3.4),
      "气运": 2 + markT * 0.45 + boonT * 0.5 + two_() * 1.8 + rng.range(0, 3.2),
      "道行": 2 + T * 1.0 + rootT * 0.5 + physT * 0.5 + two_() * 1.2 + rng.range(0, 1.8)
    };
    if (tech && (tech.flags || []).indexOf("noRomance") >= 0) combat["心性"] += 1.4;
    var mods = (tech && tech.mods) || {};
    DIMS.forEach(function (k) { if (mods[k]) combat[k] += mods[k]; });
    DIMS.forEach(function (k) { combat[k] = clamp(Math.round(combat[k]), 1, 10); });

    var power = DIMS.reduce(function (a, k) { return a + combat[k]; }, 0);
    var peak = PEAK_TITLE.filter(function (row) { return power < row[0]; })[0] || PEAK_TITLE[PEAK_TITLE.length - 1];
    var rank = Math.pow(2, (60 - power) / 3.2);
    return {
      sect: sect, technique: tech,
      conditions: conditions, costs: costs, omens: omens,
      companion: companion, memory: memory,
      combat: combat, power: power,
      peak: { realm: peak[1], rank: rank, note: peak[2],
              line: (tech ? "靠「" + tech.name + "」立下名声，" : "") + peak[2] }
    };
  }

  /* ================= 第四抽：情缘 ================= */
  function partner(rng) {
    var race = tieredPick(rng, list("race"), curve("race"));
    var mark = tieredPick(rng, list("mark"), curve("mark"));
    var surname = weightedPick(rng, list("surname"));
    var given = weightedPick(rng, list("givenName"));
    return {
      name: (surname ? surname.text : "无名") + (given ? given.text : ""),
      gender: weightedPick(rng, GENDER).text,
      race: race, mark: mark,
      hairColor: weightedPick(rng, list("hairColor")),
      hairStyle: weightedPick(rng, list("hairStyle")),
      sect: tieredPick(rng, list("sect"), curve("sect")),
      lookForm: weightedPick(rng, list("lookForm")),
      lookAura: weightedPick(rng, list("lookAura"))
    };
  }
  function drawBond(seed, basic, path) {
    var rng = makeRng(seed ^ hashSeed("bond"));
    var tech = path && path.technique;
    var noRomance = !!(tech && (tech.flags || []).indexOf("noRomance") >= 0);
    var mods = (tech && tech.mods) || {};

    var roll = rng();
    var base = roll < 0.3 ? 0 : (roll < 0.6 ? 1 : (roll < 0.84 ? 2 : (roll < 0.95 ? 3 : 4)));
    var count = clamp(base + (mods["情缘"] || 0), 0, 5);
    if (noRomance) count = 0;

    var main = count > 0 ? partner(rng) : null;
    var others = [];
    for (var i = 1; i < count; i++) {
      var p = partner(rng);
      others.push({ name: p.name, race: p.race ? p.race.name : "—", gender: p.gender });
    }
    var tone = noRomance ? "无情道：情缘一栏永远是空的"
      : count === 0 ? "孤独一生"
      : count === 1 ? (rng.chance(0.5) ? "一心一意" : "有缘无分")
      : count <= 3 ? "聚散几回" : "情债缠身";
    return {
      count: count, lonely: count === 0, tone: tone, noRomance: noRomance,
      partner: main, others: others,
      start: count > 0 ? weightedPick(rng, list("romanceStart")) : null,
      end: count > 0 ? weightedPick(rng, list("romanceEnd")) : null,
      note: noRomance ? "此道修成之后，无论遇见谁，情缘那一栏都不会再有数字。"
        : count === 0 ? "一辈子没动过心，也没被人动过心。"
        : "有过 " + count + " 段" + (others.length ? "，其中 " + others.length + " 段连名字都没留下。" : "。")
    };
  }

  /* ================= 第五抽：结局 ================= */
  function drawEnding(seed, basic, path, spirit) {
    var rng = makeRng(seed ^ hashSeed("ending"));
    var demise = tieredPick(rng, list("demise"), curve("demise"));
    var power = (path && path.power) || 20;
    var realm = (path && path.peak && path.peak.realm) || "炼气";
    var age = clamp(Math.round(Math.pow(power, 1.55) * rng.range(0.6, 1.5) + 20), 17, 4000);
    return {
      demise: demise, age: age, realm: realm,
      note: "享年 " + age + " 岁 · " + realm
    };
  }

  /* ================= 稀有度：整个传记一起算 ================= */
  function profileScore(p, rng) {
    var s = 0;
    var t = p.path && p.path.technique, r = p.spirit && p.spirit.root,
        f = p.spirit && p.spirit.physique, a = p.spirit && p.spirit.art,
        b = p.spirit && p.spirit.boon, m = p.basic && p.basic.mark,
        ra = p.basic && p.basic.race, d = p.ending && p.ending.demise;
    if (t) s += 1.00 * t.tier;
    if (r) s += 0.60 * r.tier;
    if (f) s += 0.70 * f.tier;
    if (a) s += 0.45 * a.tier;
    if (b) s += 0.20 * b.tier;
    if (m) s += 0.20 * m.tier;
    if (ra) s += 0.15 * ra.tier;
    if (d) s += 0.30 * d.tier;
    if (p.path) {
      s -= 0.45 * avgKey(p.path.conditions, "strict");
      s -= 0.60 * avgKey(p.path.costs, "severe");
    }
    if (rng) s += (rng() - 0.5) * 0.8;
    return s;
  }
  function rarityOf(score) {
    for (var i = 0; i < THRESHOLDS.length; i++) if (score < THRESHOLDS[i]) return i;
    return RARITY.length - 1;
  }

  /* ================= 组装 ================= */
  function blank(seed) {
    return { v: 2, seed: seed >>> 0, basic: null, spirit: null, path: null, bond: null, ending: null,
             rarityIdx: 0, score: 0, oneIn: "1", done: [] };
  }
  function draw(profile, key) {
    var s = profile.seed;
    if (key === "basic") profile.basic = drawBasic(s);
    else if (key === "spirit") profile.spirit = drawSpirit(s);
    else if (key === "path") profile.path = drawPath(s, profile.basic, profile.spirit || {});
    else if (key === "bond") profile.bond = drawBond(s, profile.basic, profile.path);
    else if (key === "ending") profile.ending = drawEnding(s, profile.basic, profile.path, profile.spirit);
    else throw new Error("未知的抽卡段：" + key);
    if (profile.done.indexOf(key) < 0) profile.done.push(key);
    if (profile.done.length === STAGES.length) finish(profile);
    return profile;
  }
  function finish(profile) {
    var rng = makeRng(profile.seed ^ hashSeed("rarity"));
    var score = profileScore(profile, rng);
    profile.score = score;
    profile.rarityIdx = rarityOf(score);
    profile.oneIn = oneInN(Math.pow(2, 0.9 + 2.6 * Math.max(0, score)));
  }
  function generateProfile(seed) {
    var p = blank(typeof seed === "number" ? seed : (Math.random() * 4294967296) >>> 0);
    STAGES.forEach(function (st) { draw(p, st.key); });
    return p;
  }

  /* ---------------- 图鉴：这份传记贡献了哪些词条 ---------------- */
  function codexEntries(p) {
    var out = [];
    function add(key, e) { if (e && e.id) out.push({ key: key, id: e.id }); }
    var b = p.basic || {}, sp = p.spirit || {}, pa = p.path || {}, bo = p.bond || {}, en = p.ending || {};
    ["race", "mark", "hairColor", "hairStyle", "region", "origin", "encounter",
     "lookForm", "lookAura", "temperMain", "temperQuirk"].forEach(function (k) { add(k, b[k]); });
    if (b.parts) { add("surname", b.parts.surname); add("givenName", b.parts.givenName); add("daoName", b.parts.daoName); }
    ["root", "physique", "art", "boon"].forEach(function (k) {
      add({ root: "spiritRoot", physique: "physique", art: "art", boon: "boon" }[k], sp[k]);
    });
    add("sect", pa.sect); add("technique", pa.technique);
    (pa.conditions || []).forEach(function (e) { add("condition", e); });
    (pa.costs || []).forEach(function (e) { add("cost", e); });
    (pa.omens || []).forEach(function (e) { add("omen", e); });
    add("companion", pa.companion); add("memory", pa.memory);
    add("romanceStart", bo.start); add("romanceEnd", bo.end);
    add("demise", en.demise);
    return out;
  }

  /* ---------------- 一段话总述（复制用） ---------------- */
  function teaching(p) {
    var b = p.basic || {}, sp = p.spirit || {}, pa = p.path || {}, bo = p.bond || {}, en = p.ending || {};
    var bits = [];
    bits.push((b.name || "无名") + (b.daoName ? "（道号" + b.daoName + "）" : "") + "，" + (b.gender || "—") + "，" +
      (b.race ? b.race.name : "—") + "，" + (b.region ? b.region.text.split("，")[0] : "—") + "人。");
    bits.push("颜值 " + (b.face ? b.face.score.toFixed(1) : "—") + "/10（" + (b.face ? b.face.note.split("：")[0] : "—") + "），" +
      (b.hairColor ? b.hairColor.text.split("，")[0] : "—") + "，" + (b.hairStyle ? b.hairStyle.name : "—") +
      "，" + (b.mark ? b.mark.name : "无异征") + "。");
    if (sp.root) bits.push("灵根「" + sp.root.name + "」：" + sp.root.text + "。");
    if (sp.physique) bits.push("体质「" + sp.physique.name + "」：" + sp.physique.text + "。");
    if (sp.art) bits.push("本命神通「" + sp.art.name + "」：" + sp.art.text + "。");
    if (pa.sect) bits.push("拜入" + pa.sect.name + "：" + pa.sect.text + "。");
    if (pa.technique) bits.push("修「" + pa.technique.name + "」：" + pa.technique.text + "。");
    if (sp.boon) bits.push("天赋：" + sp.boon.text + "。");
    if (pa.conditions && pa.conditions.length) bits.push("修习条件：" + pa.conditions.map(function (c) { return c.text; }).join("；") + "。");
    if (pa.costs && pa.costs.length) bits.push("代价：" + pa.costs.map(function (c) { return c.text; }).join("；") + "。");
    if (pa.omens && pa.omens.length) bits.push("出手时：" + pa.omens.map(function (o) { return o.text; }).join("；") + "。");
    if (pa.companion) bits.push("结交「" + pa.companion.name + "」：" + pa.companion.text + "。");
    if (pa.memory) bits.push("难忘：" + pa.memory.text + "。");
    if (pa.combat) bits.push("巅峰：" + (pa.peak ? pa.peak.realm : "—") + "，" + DIMS.map(function (k) { return k + " " + pa.combat[k]; }).join(" · ") + "。");
    bits.push("情缘：" + (bo.tone || "—") + "。");
    bits.push("结局：" + (en.demise ? en.demise.text : "无从查考") + (en.note ? "（" + en.note + "）" : "") + "。");
    return bits.join("");
  }

  /* ---------------- 自检 ---------------- */
  function pad(s, w) { s = String(s); while (s.length < w) s += " "; return s; }
  function selftest(n) {
    n = n || 20000;
    var lines = [], hist = [0, 0, 0, 0, 0, 0], oneInBy = [[], [], [], [], [], []];
    var bad = {}, examples = [], noRomanceChecked = 0, noRomanceOK = 0, genderHist = {};
    for (var i = 0; i < n; i++) {
      var p;
      try { p = generateProfile(1000 + i * 2654435761 % 4294967296); }
      catch (e) { lines.push("x 生成抛错 @" + i + "：" + e.message); break; }
      var chk = function (cond, tag) { if (!cond) bad[tag] = (bad[tag] || 0) + 1; };
      chk(p.basic && p.basic.name && p.basic.gender && p.basic.race && p.basic.hairColor && p.basic.hairStyle && p.basic.mark, "basic");
      chk(p.basic && p.basic.hairColor && /^#[0-9a-f]{6}$/.test(p.basic.hairColor.color || ""), "hairColorHex");
      chk(p.basic && p.basic.hairStyle && p.basic.hairStyle.style, "hairStyleCode");
      chk(p.basic && p.basic.face && p.basic.face.score >= 1 && p.basic.face.score <= 10, "face");
      chk(p.spirit && p.spirit.root && p.spirit.physique && p.spirit.art, "spirit");
      chk(p.path && p.path.technique && p.path.sect && p.path.companion && p.path.memory, "path");
      chk(p.path && p.path.combat && DIMS.every(function (k) {
        var v = p.path.combat[k]; return v >= 1 && v <= 10 && (v | 0) === v;
      }), "combat");
      chk(p.path && p.path.power >= 6 && p.path.power <= 60, "power");
      chk(p.bond && typeof p.bond.count === "number", "bond");
      chk(p.ending && p.ending.demise, "ending");
      chk(p.done.length === STAGES.length, "stages");
      // 无情道必须真的把情缘归零
      if (p.path.technique.flags && p.path.technique.flags.indexOf("noRomance") >= 0) {
        noRomanceChecked++;
        if (p.bond.count === 0) noRomanceOK++;
      }
      genderHist[p.basic.gender] = (genderHist[p.basic.gender] || 0) + 1;
      hist[p.rarityIdx]++;
      oneInBy[p.rarityIdx].push(Math.pow(2, 0.9 + 2.6 * Math.max(0, p.score)));
      if (p.rarityIdx >= 4 && examples.length < 3) {
        examples.push(p.basic.name + "（" + p.basic.race.name + "·" + p.path.technique.name + " / 1 in " + p.oneIn + "）");
      }
    }
    var total = n;
    lines.push("样本 " + total + " 份传记，字段异常 " + Object.keys(bad).length + " 类");
    lines.push("");
    var target = [45, 27, 14, 8, 4.5, 1.5];
    lines.push("稀有度分布（目标 45/27/14/8/4.5/1.5 %）：");
    for (var r = 0; r < 6; r++) {
      var pct = hist[r] / total * 100;
      var avg = oneInBy[r].length ? oneInBy[r].reduce(function (a, b) { return a + b; }, 0) / oneInBy[r].length : 0;
      lines.push("  " + RARITY[r].name + "  " + pad(pct.toFixed(2), 7) + "%  目标 " + pad(String(target[r]), 6) +
        "  1 in 中位量级 " + oneInN(avg));
    }
    var warn = [];
    for (var r2 = 0; r2 < 6; r2++) {
      var p2 = hist[r2] / total * 100;
      if (Math.abs(p2 - target[r2]) > Math.max(1.2, target[r2] * 0.3)) warn.push(RARITY[r2].name + " 偏差 " + (p2 - target[r2]).toFixed(2) + "%");
    }
    lines.push(warn.length ? "调参提醒：" + warn.join("，") : "分布符合目标，无需调参");
    lines.push("");
    lines.push("无情道归零情缘：" + noRomanceOK + " / " + noRomanceChecked +
      (noRomanceChecked && noRomanceOK === noRomanceChecked ? "（不变量成立）" : "（不变量被破坏！）"));
    lines.push("性别分布：" + Object.keys(genderHist).map(function (k) { return k + " " + (genderHist[k] / total * 100).toFixed(1) + "%"; }).join(" · "));
    var badKeys = Object.keys(bad);
    lines.push(badKeys.length ? "字段异常：" + badKeys.map(function (k) { return k + "=" + bad[k]; }).join("，") : "字段检查：五段字段齐全，六维 1-10 整数，发色为合法 hex，发型代号合法");
    lines.push("");
    lines.push("高稀有样例：" + (examples.length ? examples.join("；") : "（本批未出现）"));
    return lines.join("\n");
  }

  g.XIUXIAN = {
    data: data,
    makeRng: makeRng,
    hashSeed: hashSeed,
    STAGES: STAGES,
    DIMS: DIMS,
    DIM_HINT: DIM_HINT,
    RARITY: RARITY,
    GENDER: GENDER,
    blank: blank,
    draw: draw,
    generateProfile: generateProfile,
    generate: generateProfile,
    profileScore: profileScore,
    rarityOf: rarityOf,
    oneInN: oneInN,
    rankText: rankText,
    codexEntries: codexEntries,
    teaching: teaching,
    selftest: selftest,
    __setData: function (d) { D = d; curveCache = {}; },
    __thresholds: function (t) { if (t) THRESHOLDS = t; return THRESHOLDS; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
