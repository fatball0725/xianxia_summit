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
  /** 目标曲线：默认由词库自身的 tier 分布算出来，再按模式上下偏置。
      w>1 往高阶偏（大能），w<1 往低阶偏（普通人）。 */
  var curveCache = {};
  var MODES = {
    mortal: { name: "普通人", w: 0.45, rankK: 2.4, rankBase: 64, egg: 0.02,
              hint: "大多数人生来普通：灵根驳杂、没有山门，能活到寿终就算好命" },
    great:  { name: "大能", w: 2.2, rankK: 3.9, rankBase: 64, egg: 0.04,
              hint: "万里挑一的强者：灵根、山门、功法都落在最上面那一小撮里" }
  };
  function modeOf(m) { return MODES[m] ? m : "mortal"; }
  function curve(key, mode) {
    var mk = modeOf(mode), ck = key + "|" + mk;
    if (curveCache[ck]) return curveCache[ck];
    var arr = list(key), hist = [0, 0, 0, 0, 0, 0], i;
    for (i = 0; i < arr.length; i++) hist[arr[i].tier | 0]++;
    var w = MODES[mk].w, total = arr.length || 1;
    var raw = hist.map(function (n, t) { return (n / total) * Math.pow(w, t); });
    var sum = raw.reduce(function (a, b) { return a + b; }, 0) || 1;
    curveCache[ck] = raw.map(function (x) { return x / sum; });
    return curveCache[ck];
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
  /* 情缘对象的性别：异性占绝大多数（否则「异性恋」这个词就没意义了） */
  var PARTNER_GENDER = {
    "男": [["女", 80], ["男", 16], ["无", 2], ["双性人", 2]],
    "女": [["男", 80], ["女", 16], ["无", 2], ["双性人", 2]],
    "无": [["男", 30], ["女", 30], ["无", 20], ["双性人", 20]],
    "双性人": [["男", 35], ["女", 35], ["双性人", 15], ["无", 15]]
  };
  function partnerGenderFor(cg, rng) {
    var arr = PARTNER_GENDER[cg] || PARTNER_GENDER["男"], total = 0, i;
    for (i = 0; i < arr.length; i++) total += arr[i][1];
    var x = rng() * total;
    for (i = 0; i < arr.length; i++) { x -= arr[i][1]; if (x <= 0) return arr[i][0]; }
    return arr[0][0];
  }
  /** 同性伴侣标攻受；其余不标 */
  function romanceRoles(charName, partnerName, charGender, partnerGender, rng) {
    var same = (charGender === partnerGender) && (charGender === "男" || charGender === "女");
    if (!same) return null;
    var r = rng();
    if (r < 0.16) return { mode: "互攻", top: null, text: "互攻" };
    if (r < 0.58) return { mode: "char-top", top: "char", text: charName + "（攻）× " + partnerName + "（受）" };
    return { mode: "partner-top", top: "partner", text: partnerName + "（攻）× " + charName + "（受）" };
  }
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
  /* 修炼曲线：直接加在「修为」roll 上，决定同一批词条能走多高 */
  var GROWTH_BONUS = { fast: 0.9, slow_start: -0.7, steady: 0, peak: 1.5, slow: -1.1 };
  /** 境界修正：同一个战力，不同曲线走到的境界不同（妖族前期慢后期反超，剑修一路最难） */
  function growthShift(growth, power) {
    switch (growth) {
      case "fast": return 1.2;
      case "slow_start": return power < 40 ? -2.0 : 1.2;
      case "slow": return -2.5;
      case "peak": return 2.0;
      default: return 0;
    }
  }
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
  /* 稀有度：六档。两个模式各有一套阈值——普通人偶尔出一个「命格异数」，
     大能里则天品/仙品才常见，否则「仙品」两个字就没有意义了。 */
  var THRESHOLDS_BY_MODE = {
    mortal: [1.91, 2.79, 3.55, 4.33, 5.11],       // 62 / 21 / 10 / 4.5 / 1.8 / 0.7 %
    great:  [8.00, 9.05, 9.95, 11.00, 12.00]      // 5 / 12 / 21 / 27 / 22 / 13 %
  };
  var TARGETS = {
    mortal: [62, 21, 10, 4.5, 1.8, 0.7],
    great:  [5, 12, 21, 27, 22, 13]
  };

  /* ---------------- 文本工具 ---------------- */
  function oneInN(n) {
    n = Math.max(2, Math.round(n));
    if (n < 10000) return String(n);
    if (n < 100000000) { var w = n / 10000; return (w < 100 ? w.toFixed(1) : String(Math.round(w))) + "万"; }
    var y = n / 100000000;
    return (y < 100 ? y.toFixed(1) : String(Math.round(y))) + "亿";
  }
  function rankText(n, mode) {
    n = Math.max(1, Math.round(n));
    var suffix = n < 10000 ? " 位" : " 名";
    return "天下第 " + oneInN(n) + suffix;
  }

  /* ================= 第一抽：基础信息 ================= */
  function stageRng(seed, mode, key) { return makeRng((seed ^ hashSeed(mode || "mortal") ^ hashSeed(key)) >>> 0); }
  function drawBasic(seed, mode) {
    var rng = stageRng(seed, mode, "basic");
    // 种族按「人口比例」抽（人族权重在词库里写得极高），不按阶
    var race = weightedPick(rng, list("race"));
    var rtr = (race && race.traits) || {};
    // 道途：走哪条道（剑修是其中最特殊的一条）
    var pathway = weightedPick(rng, list("pathway"));
    var ptraits = (pathway && pathway.traits) || {};
    var profession = weightedPick(rng, list("profession"));
    var mark = tieredPick(rng, list("mark"), curve("mark", mode));
    var hairColor = weightedPick(rng, list("hairColor"));
    var hairStyle = weightedPick(rng, list("hairStyle"));
    // 性格标签：种族/道途有「大部分是这种性格」的，就大概率顺着来
    var prefer = [].concat(rtr.temper || [], ptraits.temper || []);
    var pref = prefer.length ? list("temperTag").filter(function (e) { return prefer.indexOf(e.name) >= 0; }) : [];
    var temperTag = (pref.length && rng.chance(0.72)) ? weightedPick(rng, pref) : weightedPick(rng, list("temperTag"));
    var gender = weightedPick(rng, GENDER);

    var faceRaw = 3.0 + (race ? race.tier : 0) * 0.45 + (rtr.face || 0) + (ptraits.face || 0)
      + (MARK_BONUS[mark && mark.kind] || 0) + (modeOf(mode) === "great" ? 0.7 : 0) + rng.range(0.4, 4.6);
    var score = clamp(Math.round(faceRaw * 10) / 10, 1.0, 10.0);
    var note = FACE_NOTE.filter(function (row) { return score >= row[0]; })[0][1];

    var surname = weightedPick(rng, list("surname"));
    var given = weightedPick(rng, list("givenName"));
    var daoName = rng.chance(0.6) ? weightedPick(rng, list("daoName")) : null;

    return {
      name: (surname ? surname.text : "无名") + (given ? given.text : ""),
      daoName: daoName ? daoName.text : null,
      gender: gender ? gender.text : "不辨",
      race: race, pathway: pathway, profession: profession,
      mark: mark, hairColor: hairColor, hairStyle: hairStyle,
      temperTag: temperTag,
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
  function drawSpirit(seed, mode) {
    var rng = stageRng(seed, mode, "spirit");
    return {
      root: tieredPick(rng, list("spiritRoot"), curve("spiritRoot", mode)),
      physique: tieredPick(rng, list("physique"), curve("physique", mode)),
      art: tieredPick(rng, list("art"), curve("art", mode)),
      boon: tieredPick(rng, list("boon"), curve("boon", mode))
    };
  }

  /* ================= 第三抽：山门与功法 ================= */
  function drawPath(seed, basic, spirit, mode) {
    var rng = stageRng(seed, mode, "path");
    var mo = MODES[modeOf(mode)];
    var ptraits = (basic && basic.pathway && basic.pathway.traits) || {};
    // 道途会锁定功法的门派：剑修只会抽到剑门功法
    var techPool = list("technique");
    if (basic && basic.pathway && basic.pathway.school) {
      var bySchool = techPool.filter(function (e) { return e.school === basic.pathway.school; });
      if (bySchool.length >= 3) techPool = bySchool;
    }
    var tech = tieredPick(rng, techPool, curve("technique", mode));
    var T = tech ? tech.tier : 1;

    var sect = tieredPick(rng, list("sect"), curve("sect", mode));
    // noSect 的功法容不下山门：改成散修
    if (tech && (tech.flags || []).indexOf("noSect") >= 0) {
      var free = list("sect").filter(function (s) { return (s.tier | 0) <= 1; });
      sect = free.length ? weightedPick(rng, free) : sect;
    }
    // 抽到下九流职业的人，多半没有正经山门
    if (basic && basic.profession && basic.profession.class === "下九流" && rng.chance(0.55)) {
      var free2 = list("sect").filter(function (s) { return (s.tier | 0) <= 1; });
      if (free2.length) sect = weightedPick(rng, free2);
    }

    var conditions = [], costs = [], omens = [];
    var nCond = clamp(Math.round(T / 1.7 + rng.range(-0.65, 0.85)) + (ptraits.growth === "slow" ? 1 : 0), 0, 3);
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
      var o = tieredPick(rng, list("omen"), curve("omen", mode));
      if (o && omens.indexOf(o) < 0) omens.push(o);
    }

    var companion = tieredPick(rng, list("companion"), curve("companion", mode));
    var memory = tieredPick(rng, list("memory"), curve("memory", mode));
    var anecdote = tieredPick(rng, list("anecdote"), curve("anecdote", mode));
    // 传奇事迹：大能必有；普通人偶尔也有一件能吹一辈子的事
    var legend = null;
    if (modeOf(mode) === "great") {
      legend = tieredPick(rng, list("legend"), curve("legend", mode));
    } else if (rng.chance(0.25)) {
      var small = list("legend").filter(function (e) { return (e.tier | 0) <= 2; });
      legend = small.length ? weightedPick(rng, small) : null;
    }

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
    // 种族特质 + 道途特质的六维修正
    var rtr = (basic && basic.race && basic.race.traits) || {};
    [rtr, ptraits].forEach(function (tr) {
      if (tr && tr.dims) DIMS.forEach(function (k) { if (tr.dims[k]) combat[k] += tr.dims[k]; });
    });
    DIMS.forEach(function (k) { combat[k] = clamp(Math.round(combat[k]), 1, 10); });

    var power = DIMS.reduce(function (a, k) { return a + combat[k]; }, 0);
    var realmPower = power + growthShift(rtr.growth, power) + growthShift(ptraits.growth, power);
    var peak = PEAK_TITLE.filter(function (row) { return realmPower < row[0]; })[0] || PEAK_TITLE[PEAK_TITLE.length - 1];
    // 排名按模式换一套尺子：普通人动辄几万名开外，大能才进前百
    var rank = Math.pow(2, (mo.rankBase - power) / mo.rankK);
    return {
      sect: sect, technique: tech,
      conditions: conditions, costs: costs, omens: omens,
      companion: companion, memory: memory, anecdote: anecdote, legend: legend,
      combat: combat, power: power,
      peak: { realm: peak[1], rank: rank, note: peak[2],
              line: (legend ? "平生最出名的一件事：" + legend.text + "。" : (tech ? "靠「" + tech.name + "」讨生活。" : "")) }
    };
  }

  /* ================= 第四抽：情缘 ================= */
  function partner(rng, mode, charGender) {
    var race = weightedPick(rng, list("race"));
    var mark = tieredPick(rng, list("mark"), curve("mark", mode));
    var surname = weightedPick(rng, list("surname"));
    var given = weightedPick(rng, list("givenName"));
    return {
      name: (surname ? surname.text : "无名") + (given ? given.text : ""),
      gender: partnerGenderFor(charGender || "男", rng),
      race: race, mark: mark,
      hairColor: weightedPick(rng, list("hairColor")),
      hairStyle: weightedPick(rng, list("hairStyle")),
      sect: tieredPick(rng, list("sect"), curve("sect", mode)),
      lookForm: weightedPick(rng, list("lookForm")),
      lookAura: weightedPick(rng, list("lookAura"))
    };
  }
  function drawBond(seed, basic, path, mode) {
    var rng = stageRng(seed, mode, "bond");
    var tech = path && path.technique;
    var noRomance = !!(tech && (tech.flags || []).indexOf("noRomance") >= 0);
    var mods = (tech && tech.mods) || {};

    var roll = rng();
    var base = roll < 0.3 ? 0 : (roll < 0.6 ? 1 : (roll < 0.84 ? 2 : (roll < 0.95 ? 3 : 4)));
    var count = clamp(base + (mods["情缘"] || 0), 0, 5);
    // 道途的情缘倾向：剑修「非无情即风流」，佛修/鬼道 情缘极少
    var prm = (basic && basic.pathway && basic.pathway.romance) || "normal";
    var romanceNote = "";
    if (prm === "extreme") {
      if (rng.chance(0.5)) {
        count = 0; noRomance = true;
        romanceNote = "剑修的老毛病：剑练到极处，情缘那一栏就空了。";
      } else {
        count = 3 + rng.int(0, 2);
        romanceNote = "剑修的老毛病：一身情债，走到哪儿都有人等。";
      }
    } else if (prm === "few") {
      count = Math.min(count, 1);
      if (count > 0) romanceNote = "这一门讲清心，情缘只留得下一段。";
    } else if (prm === "none") {
      count = 0;
    }
    if (noRomance) count = 0;

    var charName = (basic && basic.name) || "无名";
    var charGender = (basic && basic.gender) || "男";
    var main = count > 0 ? partner(rng, mode, charGender) : null;
    var others = [];
    for (var i = 1; i < count; i++) {
      var p = partner(rng, mode, charGender);
      others.push({ name: p.name, race: p.race ? p.race.name : "—", gender: p.gender });
    }
    // 恋情类型 / 相恋趣事（1-2 件）/ 同性标攻受
    var type = count > 0 ? tieredPick(rng, list("romanceType"), curve("romanceType", mode)) : null;
    var moments = [];
    if (count > 0) {
      var nM = rng.chance(0.42) ? 2 : 1;
      for (var k = 0; k < nM; k++) {
        var mo = tieredPick(rng, list("romanceMoment"), curve("romanceMoment", mode));
        if (mo && moments.indexOf(mo) < 0) moments.push(mo);
      }
    }
    var roles = main ? romanceRoles(charName, main.name, charGender, main.gender, rng) : null;
    var sameSex = !!(main && charGender === main.gender && (charGender === "男" || charGender === "女"));
    var tone = noRomance ? "无情道：情缘一栏永远是空的"
      : count === 0 ? "孤独一生"
      : count === 1 ? (rng.chance(0.5) ? "一心一意" : "有缘无分")
      : count <= 3 ? "聚散几回" : "情债缠身";
    return {
      count: count, lonely: count === 0, tone: tone, noRomance: noRomance,
      partner: main, others: others, sameSex: sameSex, roles: roles,
      type: type, moments: moments,
      start: count > 0 ? weightedPick(rng, list("romanceStart")) : null,
      end: count > 0 ? weightedPick(rng, list("romanceEnd")) : null,
      note: (romanceNote ? romanceNote + " " : "") + (noRomance ? "此道修成之后，无论遇见谁，情缘那一栏都不会再有数字。"
        : count === 0 ? "一辈子没动过心，也没被人动过心。"
        : "有过 " + count + " 段" + (others.length ? "，其中 " + others.length + " 段连名字都没留下。" : "。"))
    };
  }

  /* ================= 第五抽：结局 ================= */
  function drawEnding(seed, basic, path, spirit, mode) {
    var rng = stageRng(seed, mode, "ending");
    // 暴毙风险来自种族 + 道途：越危险，结局越容易走到「战死/走火入魔/尸骨无存」那一档，寿数也更短
    var rtr = (basic && basic.race && basic.race.traits) || {};
    var ptraits = (basic && basic.pathway && basic.pathway.traits) || {};
    var risk = (rtr.risk || 0) + (ptraits.risk || 0);
    var dv = curve("demise", mode).slice();
    if (risk > 0) {
      dv = dv.map(function (p, t) { return p * (1 + risk * 0.07 * t); });
      var sum = dv.reduce(function (a, b) { return a + b; }, 0) || 1;
      dv = dv.map(function (p) { return p / sum; });
    }
    var demise = tieredPick(rng, list("demise"), dv);
    var power = (path && path.power) || 20;
    var realm = (path && path.peak && path.peak.realm) || "炼气";
    var age = clamp(Math.round(Math.pow(power, 1.55) * rng.range(0.6, 1.5) * Math.max(0.35, 1 - risk * 0.11) + 20), 17, 4000);
    // 彩蛋：极稀有，抽中就是一段离谱的元叙事
    var egg = rng.chance(MODES[modeOf(mode)].egg) ? weightedPick(rng, list("egg")) : null;
    return {
      demise: demise, age: age, realm: realm, egg: egg, risk: risk,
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
    if (p.path && p.path.legend) s += 0.22 * p.path.legend.tier;
    if (p.path) {
      s -= 0.45 * avgKey(p.path.conditions, "strict");
      s -= 0.60 * avgKey(p.path.costs, "severe");
    }
    if (rng) s += (rng() - 0.5) * 0.8;
    return s;
  }
  function rarityOf(score, mode) {
    var t = THRESHOLDS_BY_MODE[modeOf(mode)] || THRESHOLDS_BY_MODE.mortal;
    for (var i = 0; i < t.length; i++) if (score < t[i]) return i;
    return RARITY.length - 1;
  }

  /* ================= 组装 ================= */
  function blank(seed, mode) {
    return { v: 2, seed: seed >>> 0, mode: modeOf(mode),
             basic: null, spirit: null, path: null, bond: null, ending: null,
             rarityIdx: 0, score: 0, oneIn: "1", done: [] };
  }
  function draw(profile, key) {
    var s = profile.seed, mo = profile.mode || "mortal";
    if (key === "basic") profile.basic = drawBasic(s, mo);
    else if (key === "spirit") profile.spirit = drawSpirit(s, mo);
    else if (key === "path") profile.path = drawPath(s, profile.basic, profile.spirit || {}, mo);
    else if (key === "bond") profile.bond = drawBond(s, profile.basic, profile.path, mo);
    else if (key === "ending") profile.ending = drawEnding(s, profile.basic, profile.path, profile.spirit, mo);
    else throw new Error("未知的抽卡段：" + key);
    if (profile.done.indexOf(key) < 0) profile.done.push(key);
    if (profile.done.length === STAGES.length) finish(profile);
    return profile;
  }
  function finish(profile) {
    var rng = makeRng(profile.seed ^ hashSeed("rarity"));
    var score = profileScore(profile, rng);
    profile.score = score;
    profile.rarityIdx = rarityOf(score, profile.mode);
    profile.oneIn = oneInN(Math.pow(2, 0.9 + 2.6 * Math.max(0, score)));
  }
  function generateProfile(seed, mode) {
    var p = blank(typeof seed === "number" ? seed : (Math.random() * 4294967296) >>> 0, mode);
    STAGES.forEach(function (st) { draw(p, st.key); });
    return p;
  }

  /* ---------------- 图鉴：这份传记贡献了哪些词条 ---------------- */
  function codexEntries(p) {
    var out = [];
    function add(key, e) { if (e && e.id) out.push({ key: key, id: e.id }); }
    var b = p.basic || {}, sp = p.spirit || {}, pa = p.path || {}, bo = p.bond || {}, en = p.ending || {};
    ["race", "pathway", "profession", "mark", "hairColor", "hairStyle", "region", "origin", "encounter",
     "lookForm", "lookAura", "temperMain", "temperTag", "temperQuirk"].forEach(function (k) { add(k, b[k]); });
    if (b.parts) { add("surname", b.parts.surname); add("givenName", b.parts.givenName); add("daoName", b.parts.daoName); }
    ["root", "physique", "art", "boon"].forEach(function (k) {
      add({ root: "spiritRoot", physique: "physique", art: "art", boon: "boon" }[k], sp[k]);
    });
    add("sect", pa.sect); add("technique", pa.technique);
    (pa.conditions || []).forEach(function (e) { add("condition", e); });
    (pa.costs || []).forEach(function (e) { add("cost", e); });
    (pa.omens || []).forEach(function (e) { add("omen", e); });
    add("companion", pa.companion); add("memory", pa.memory);
    add("anecdote", pa.anecdote); add("legend", pa.legend);
    add("romanceStart", bo.start); add("romanceEnd", bo.end);
    add("romanceType", bo.type);
    (bo.moments || []).forEach(function (m) { add("romanceMoment", m); });
    add("demise", en.demise); add("egg", en.egg);
    return out;
  }

  /* ---------------- 一段话总述（复制用） ---------------- */
  function teaching(p) {
    var b = p.basic || {}, sp = p.spirit || {}, pa = p.path || {}, bo = p.bond || {}, en = p.ending || {};
    var bits = [];
    bits.push((b.name || "无名") + (b.daoName ? "（道号" + b.daoName + "）" : "") + "，" + (b.gender || "—") + "，" +
      (b.race ? b.race.name : "—") + "，" + (b.region ? b.region.text.split("，")[0] : "—") + "人。");
    if (b.profession) bits.push("职业：" + b.profession.name + "（" + b.profession.class + "）——" + b.profession.text + "。");
    if (b.pathway) bits.push("道途「" + b.pathway.name + "」：" + b.pathway.text +
      (b.pathway.traits && b.pathway.traits.tags ? "（" + b.pathway.traits.tags.join("、") + "）" : "") + "。");
    if (b.race && b.race.traits && b.race.traits.tags) bits.push("种族特质：" + b.race.traits.tags.join("、") + "。");
    bits.push("颜值 " + (b.face ? b.face.score.toFixed(1) : "—") + "/10（" + (b.face ? b.face.note.split("：")[0] : "—") + "），" +
      (b.hairColor ? b.hairColor.text.split("，")[0] : "—") + "，" + (b.hairStyle ? b.hairStyle.name : "—") +
      "，" + (b.mark ? b.mark.name : "无异征") + "。");
    if (b.temperTag) bits.push("性格：" + b.temperTag.name + "——" + b.temperTag.text + "。");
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
    if (pa.anecdote) bits.push("趣事：" + pa.anecdote.text + "。");
    if (pa.legend) bits.push("传奇事迹：「" + pa.legend.name + "」" + pa.legend.text + "。");
    if (pa.combat) bits.push("巅峰：" + (pa.peak ? pa.peak.realm : "—") + "，" + DIMS.map(function (k) { return k + " " + pa.combat[k]; }).join(" · ") + "。");
    bits.push("情缘：" + (bo.tone || "—") + (bo.type ? "（" + bo.type.name + "：" + bo.type.text + "）" : "") + "。");
    if (bo.moments && bo.moments.length) bits.push("相恋：" + bo.moments.map(function (m) { return m.text; }).join("；") + "。");
    if (bo.roles && bo.roles.text) bits.push("攻受：" + bo.roles.text + "。");
    bits.push("结局：" + (en.demise ? en.demise.text : "无从查考") + (en.note ? "（" + en.note + "）" : "") + "。");
    if (en.egg) bits.push("★ 彩蛋：「" + en.egg.name + "」" + en.egg.text + "。");
    return bits.join("");
  }

  /* ---------------- 自检 ---------------- */
  function pad(s, w) { s = String(s); while (s.length < w) s += " "; return s; }
  function median(arr) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
  }
  function runMode(mode, n) {
    var lines = [], hist = [0, 0, 0, 0, 0, 0], oneInBy = [[], [], [], [], [], []];
    var bad = {}, examples = [], noRomanceChecked = 0, noRomanceOK = 0;
    var genderHist = {}, profHist = {}, raceHist = {}, ranks = [], eggs = 0, legends = 0;
    var couples = 0, oppSex = 0, sameSex = 0, rolesOK = 0, typeOK = 0, momentOK = 0;
    var jianx = 0, jianxSchool = 0, jianxRomance = 0, longYI = 0, pathHist = {};
    for (var i = 0; i < n; i++) {
      var p;
      try { p = generateProfile(1000 + i * 2654435761 % 4294967296, mode); }
      catch (e) { lines.push("x 生成抛错 @" + i + "：" + (e && e.stack ? e.stack : e.message)); break; }
      var chk = function (cond, tag) { if (!cond) bad[tag] = (bad[tag] || 0) + 1; };
      var b = p.basic || {}, sp = p.spirit || {}, pa = p.path || {}, bo = p.bond || {}, en = p.ending || {};
      chk(p.mode === mode, "mode");
      chk(b.name && b.gender && b.race && b.profession && b.profession.class && b.temperTag && b.mark, "basic");
      chk(b.pathway && b.pathway.traits && (b.pathway.traits.tags || []).length >= 1, "pathway");
      chk(b.race && b.race.traits && (b.race.traits.tags || []).length >= 1, "raceTraits");
      chk(b.hairColor && /^[0-9a-f]{6}$/.test((b.hairColor.color || "").replace("#", "")), "hairColorHex");
      chk(b.hairStyle && b.hairStyle.style, "hairStyleCode");
      chk(b.face && b.face.score >= 1 && b.face.score <= 10, "face");
      chk(sp.root && sp.physique && sp.art, "spirit");
      chk(pa.technique && pa.sect && pa.companion && pa.memory && pa.anecdote, "path");
      chk(pa.combat && DIMS.every(function (k) { var v = pa.combat[k]; return v >= 1 && v <= 10 && (v | 0) === v; }), "combat");
      chk(pa.power >= 6 && pa.power <= 60, "power");
      chk(typeof bo.count === "number", "bond");
      chk(en.demise, "ending");
      chk(p.done.length === STAGES.length, "stages");
      if (pa.technique.flags && pa.technique.flags.indexOf("noRomance") >= 0) {
        noRomanceChecked++; if (bo.count === 0) noRomanceOK++;
      }
      if (en.egg) eggs++;
      if (pa.legend) legends++;
      // 情缘：异性占比、同性标攻受、恋情类型与相恋趣事
      if (bo.count > 0 && bo.partner) {
        couples++;
        if (bo.type) typeOK++;
        if (bo.moments && bo.moments.length) momentOK++;
        if ((b.gender === "男" || b.gender === "女")) {
          if (bo.partner.gender === b.gender) { sameSex++; if (bo.roles && bo.roles.text) rolesOK++; }
          else oppSex++;
        }
      }
      // 剑修：功法必须是剑门，情缘必须「非无情即风流」
      pathHist[b.pathway.name] = (pathHist[b.pathway.name] || 0) + 1;
      if (b.race.name === "龙裔") longYI++;
      if (b.pathway.name === "剑修") {
        jianx++;
        if (pa.technique.school === "剑") jianxSchool++;
        if (bo.count === 0 || bo.count >= 3) jianxRomance++;
      }
      genderHist[b.gender] = (genderHist[b.gender] || 0) + 1;
      profHist[b.profession.class] = (profHist[b.profession.class] || 0) + 1;
      raceHist[b.race.name] = (raceHist[b.race.name] || 0) + 1;
      ranks.push(pa.peak.rank);
      hist[p.rarityIdx]++;
      oneInBy[p.rarityIdx].push(Math.pow(2, 0.9 + 2.6 * Math.max(0, p.score)));
      if (p.rarityIdx >= 4 && examples.length < 3) {
        examples.push(b.name + "（" + b.race.name + "·" + b.profession.name + "·" + pa.technique.name + " / 1 in " + p.oneIn + "）");
      }
    }
    var total = n, target = TARGETS[modeOf(mode)] || TARGETS.mortal;
    lines.push("=== 模式：" + MODES[modeOf(mode)].name + "（" + n + " 份传记，字段异常 " + Object.keys(bad).length + " 类）===");
    lines.push("稀有度分布（目标 45/27/14/8/4.5/1.5 %）：");
    for (var r = 0; r < 6; r++) {
      var pct = hist[r] / total * 100;
      var avg = oneInBy[r].length ? oneInBy[r].reduce(function (a, b2) { return a + b2; }, 0) / oneInBy[r].length : 0;
      lines.push("  " + RARITY[r].name + "  " + pad(pct.toFixed(2), 7) + "%  目标 " + pad(String(target[r]), 6) +
        "  1 in 中位量级 " + oneInN(avg));
    }
    var warn = [];
    for (var r2 = 0; r2 < 6; r2++) {
      var p2 = hist[r2] / total * 100;
      if (Math.abs(p2 - target[r2]) > Math.max(1.5, target[r2] * 0.35)) warn.push(RARITY[r2].name + " 偏差 " + (p2 - target[r2]).toFixed(2) + "%");
    }
    lines.push(warn.length ? "  调参提醒：" + warn.join("，") : "  分布合理");
    lines.push("人族占比：" + ((raceHist["人族"] || 0) / total * 100).toFixed(1) + "%　" +
      "职业：" + Object.keys(profHist).map(function (k) { return k + " " + (profHist[k] / total * 100).toFixed(0) + "%"; }).join(" · "));
    lines.push("排名中位数：" + rankText(median(ranks)) + "　传奇事迹：" + (legends / total * 100).toFixed(1) + "%　彩蛋：" + (eggs / total * 100).toFixed(2) + "%");
    lines.push("情缘：" + (couples / total * 100).toFixed(1) + "% 的人有过情缘　异性 " +
      (couples ? (oppSex / (oppSex + sameSex) * 100).toFixed(1) : "0") + " / 同性 " +
      (couples ? (sameSex / (oppSex + sameSex) * 100).toFixed(1) : "0") + "%" +
      "　恋情类型 " + typeOK + "　相恋趣事 " + momentOK + "　同性标攻受 " + rolesOK + "/" + sameSex);
    lines.push("道途：" + Object.keys(pathHist).map(function (k) { return k + " " + (pathHist[k] / total * 100).toFixed(0) + "%"; }).join(" · "));
    lines.push("剑修：功法走剑门 " + jianxSchool + "/" + jianx + "　情缘非无情即风流 " + jianxRomance + "/" + jianx +
      "　龙裔 " + (longYI / total * 100).toFixed(1) + "%（约 1/" + (longYI ? (total / longYI).toFixed(1) : "∞") + "）");
    lines.push("性别：" + Object.keys(genderHist).map(function (k) { return k + " " + (genderHist[k] / total * 100).toFixed(1) + "%"; }).join(" · "));
    lines.push("无情道归零情缘：" + noRomanceOK + " / " + noRomanceChecked +
      (noRomanceChecked && noRomanceOK === noRomanceChecked ? "（不变量成立）" : "（不变量被破坏！）"));
    var badKeys = Object.keys(bad);
    lines.push(badKeys.length ? "字段异常：" + badKeys.map(function (k) { return k + "=" + bad[k]; }).join("，")
      : "字段检查：五段字段齐全，六维 1-10 整数，发色为合法 hex，发型/异征/职业代号合法");
    if (examples.length) lines.push("高稀有样例：" + examples.join("；"));
    return lines;
  }
  function selftest(n) {
    n = n || 20000;
    return runMode("mortal", n).concat([""], runMode("great", Math.max(2000, Math.round(n / 3)))).join("\n");
  }

  g.XIUXIAN = {
    data: data,
    makeRng: makeRng,
    hashSeed: hashSeed,
    STAGES: STAGES,
    MODES: MODES,
    modeOf: modeOf,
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
    __thresholds: function (t, mode) {
      var mk = modeOf(mode);
      if (t) THRESHOLDS_BY_MODE[mk] = t;
      return THRESHOLDS_BY_MODE[mk];
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
