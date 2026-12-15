/* ============================================================
   像素小人：由「种族 / 异征 / 发色 / 发型 / 性别 / 山门服色」生成
   24×32 逻辑像素，整数倍放大。头发真的用发色 hex，狐妖真的有耳有尾。
   ============================================================ */
(function (g) {
  "use strict";
  var Pix = g.Pix;

  /* ---- 种族默认形象（名字 → 肤色与天生特征）。表格在代码里，词库不用改 ---- */
  var RACE_FEATURES = {
    "人族":     { skin: "#f0c9a0" },
    "妖族":     { skin: "#f3d9bd", beastEars: 1, tail: 1 },
    "狐妖":     { skin: "#f7e0cf", foxEars: 1, tail: 1 },
    "龙族":     { skin: "#e9d3a6", dragonHorn: 1, scales: 1 },
    "龙裔":     { skin: "#e3cfa8", dragonHorn: 1, scales: 1 },
    "灵族":     { skin: "#e2f0ea", halo: 1 },
    "鬼修":     { skin: "#cdd5d2", oddEye: 1 },
    "器灵":     { skin: "#c9ced8", scales: 1 },
    "山精野魅": { skin: "#d7e2bd", beastEars: 1 },
    "巫祝一脉": { skin: "#e8c8a8", marks: 1 },
    "天人族":   { skin: "#f7e6cd", halo: 1, wing: 1 },
    "鲛人":     { skin: "#d0e5eb", tail: 1, scales: 1 },
    "羽民":     { skin: "#eee9de", wing: 1 },
    "半妖":     { skin: "#f1d5b8", beastEars: 1 },
    "石胎":     { skin: "#cdc7bd", scales: 1 },
    "尸解仙":   { skin: "#d9d9cd", oddEye: 1 },
    "谪仙":     { skin: "#f5ebd7", thirdEye: 1, halo: 1 },
    "无相族":   { skin: "#e9e9f2", oddEye: 1 },
    "兔妖":     { skin: "#f6ded0", beastEars: 1 }
  };
  var MARK_FLAGS = {
    none: {}, fox_ears: { foxEars: 1 }, beast_ears: { beastEars: 1 },
    horn: { smallHorn: 1 }, dragon_horn: { dragonHorn: 1 }, tail: { tail: 1 },
    wing: { wing: 1 }, scales: { scales: 1 }, odd_eye: { oddEye: 1 },
    halo: { halo: 1 }, third_eye: { thirdEye: 1 }, marks: { marks: 1 }
  };
  var DEFAULT_SKIN = [240, 201, 160];
  var PLAIN_ROBE = [200, 189, 163];

  var INK = [32, 25, 18];
  var HAIR_FALLBACK = [42, 40, 48];
  var BONE = [232, 224, 204], BONE_D = [196, 184, 158];
  var SCALE = [127, 174, 156], PINK = [224, 138, 134];
  var GOLD = [217, 178, 106], JADE = [55, 103, 75];
  var WING = [238, 242, 246];
  var ACCENT = [168, 73, 43];

  /** 从词库条目 / 生成的资料里抽出画小人需要的全部参数 */
  function spec(o) {
    o = o || {};
    var basic = o.basic || o;                     // 完整传记 或 只有基础信息的对象
    var race = basic.race || null;
    var mark = basic.mark || null;
    var hairColor = basic.hairColor || null;
    var hairStyle = basic.hairStyle || null;
    var sect = (o.path && o.path.sect) || basic.sect || null;

    var rf = (race && RACE_FEATURES[race.name]) || {};
    var mf = (mark && MARK_FLAGS[mark.kind]) || {};
    var f = {};
    ["foxEars", "beastEars", "smallHorn", "dragonHorn", "tail", "wing", "scales", "oddEye", "halo", "thirdEye", "marks"]
      .forEach(function (k) { f[k] = !!(rf[k] || mf[k]); });

    var hair = Pix.hex(hairColor && hairColor.color) || HAIR_FALLBACK;
    var skin = Pix.hex(rf.skin);
    if (!rf.skin) skin = DEFAULT_SKIN.slice();
    var robe = Pix.hex(sect && sect.robe);
    if (!sect || !sect.robe) robe = PLAIN_ROBE.slice();

    return {
      skin: skin,
      hair: hair,
      hairDark: Pix.shade(hair, 0.72),
      hairLight: Pix.shade(hair, 1.32),
      robe: robe,
      robeDark: Pix.shade(robe, 0.74),
      sash: (basic.gender === "女" ? ACCENT : Pix.shade(robe, 0.55)),
      style: (hairStyle && hairStyle.style) || "topknot",
      gender: basic.gender || "不辨",
      face: (basic.face && basic.face.score) || 6,
      feats: f,
      hasSect: !!(sect && sect.robe),
      align: (sect && sect.align) || "中"
    };
  }

  /* ---------------- 身体 ---------- */
  function body(px, s) {
    var female = s.gender === "女";
    var neutral = s.gender === "无" || s.gender === "双性人";
    var wide = !female;                                     // 男 / 双性人 / 无 肩更宽一点
    var robe = Pix.rgba(s.robe, 255), rd = Pix.rgba(s.robeDark, 255);
    var sash = Pix.rgba(s.sash, 255);

    // 脖子与肩
    px.rect(11, 15, 2, 1, Pix.rgba(s.skin, 255));
    px.hline(8, 16, 8, robe);
    // 上身
    px.rect(8, 17, 8, 3, robe);
    // 袖子与手臂
    var ax = wide ? 6 : 7;
    px.rect(ax, 17, 2, 7, robe); px.rect(24 - ax - 2, 17, 2, 7, robe);
    px.rect(ax, 24, 2, 2, Pix.rgba(s.skin, 255)); px.rect(24 - ax - 2, 24, 2, 2, Pix.rgba(s.skin, 255));
    // 袍身（下摆渐宽）
    px.rect(7, 20, 10, 3, robe);
    px.rect(6, 23, 12, 4, robe);
    px.rect(5, 27, 14, 2, rd);
    // 衣襟
    px.line(10, 16, 11, 19, rd); px.line(13, 16, 12, 19, rd);
    // 腰带
    px.hline(7, 21, 10, sash);
    if (s.gender === "双性人") {                      // 双色腰带：中性表达，不画身体细节
      for (var i = 0; i < 5; i++) px.p(7 + i, 21, sash);
      for (var j = 0; j < 5; j++) px.p(12 + j, 21, Pix.rgba(JADE, 255));
    }
    if (s.gender === "无") px.hline(7, 21, 10, rd);
    // 下摆开衩
    px.vline(11, 23, 4, rd); px.vline(12, 23, 4, rd);
    // 鞋
    var fx = wide ? 7 : 8;
    px.rect(fx, 29, 3, 2, Pix.rgba(INK, 255)); px.rect(24 - fx - 3, 29, 3, 2, Pix.rgba(INK, 255));
  }

  /* ---------------- 头 ---------- */
  function head(px, s) {
    var skin = Pix.rgba(s.skin, 255);
    px.hline(9, 6, 6, skin);
    px.rect(8, 7, 8, 6, skin);
    px.hline(9, 13, 6, skin);
    px.hline(10, 14, 4, skin);
    px.p(7, 10, skin); px.p(7, 11, skin);              // 人耳
    px.p(16, 10, skin); px.p(16, 11, skin);
  }

  /* ---------------- 头发 ---------- */
  function hair(px, s) {
    var hc = Pix.rgba(s.hair, 255), hd = Pix.rgba(s.hairDark, 255), hl = Pix.rgba(s.hairLight, 255);
    var st = s.style;
    var back = [], front = [];

    // 各发型的「垂在身后」部分
    if (st === "high_pony") {
      px.thick(14, 4, 18, 9, 2, hc); px.thick(18, 9, 19, 15, 2, hc);
      px.p(19, 16, hd);
      front.push(function () { px.rect(11, 3, 3, 2, hc); px.p(12, 1, hl); px.p(12, 2, hd); });
    } else if (st === "bun_single") {
      px.rect(12, 3, 4, 3, hc); px.p(13, 2, hl);
    } else if (st === "long_straight") {
      px.vline(17, 8, 18, hc); px.vline(6, 8, 18, hc);
      px.p(18, 26, hd); px.p(5, 26, hd);
      front.push(function () { px.vline(17, 10, 14, hc); px.vline(6, 10, 14, hc); px.p(5, 25, hd); px.p(18, 25, hd); });
    } else if (st === "braid") {
      for (var y = 8; y < 24; y += 2) { px.p(17, y, hc); px.p(18, y, hc); px.p(17, y + 1, hd); px.p(18, y + 1, hd); }
    } else if (st === "half_up") {
      px.vline(17, 8, 7, hc); px.vline(6, 8, 7, hc);
      front.push(function () { px.rect(11, 3, 3, 2, hc); });
    } else if (st === "wild") {
      px.p(7, 4, hc); px.p(8, 3, hc); px.p(11, 2, hc); px.p(14, 3, hc); px.p(16, 4, hc);
      px.vline(18, 9, 9, hc); px.vline(5, 9, 9, hc);
    }
    if (s.feats.tail) {                                 // 尾巴跟随发色
      px.thick(17, 21, 20, 25, 2, hc); px.thick(20, 25, 22, 29, 2, hc);
      px.p(22, 30, hl);
    }
    if (s.feats.wing) {
      var wc = Pix.rgba(WING, 190);
      px.thick(6, 11, 2, 14, 2, wc); px.thick(2, 14, 5, 19, 2, wc);
      px.thick(17, 11, 21, 14, 2, wc); px.thick(21, 14, 18, 19, 2, wc);
    }

    // 头顶（发冠）：先画两侧与顶部，让耳朵/角可以压在下面
    if (st !== "shaved") {
      px.hline(9, 5, 6, hc);
      px.rect(8, 5, 8, 3, hc);
      px.hline(9, 8, 6, hd);                            // 刘海
      px.hline(10, 6, 4, hl);                           // 高光
    } else {
      px.p(10, 6, hd); px.p(13, 6, hd);                 // 剃度：留几根发茬
    }
    front.forEach(function (fn) { fn(); });

    // 中分/齐刘海的差异
    if (st === "short") { px.p(8, 9, hc); px.p(15, 9, hc); }
    if (st === "twin_buns") {
      px.disc(8, 4, 2, hc); px.disc(15, 4, 2, hc);
      px.p(7, 3, hl); px.p(16, 3, hl);
    }
    if (st === "topknot") {
      px.rect(10, 3, 4, 2, hc); px.p(12, 2, hl);
      px.line(9, 4, 14, 3, Pix.rgba(ACCENT, 255));      // 木簪
    }
    if (st === "wild") {
      px.p(9, 4, hc); px.p(12, 3, hc); px.p(15, 4, hc);
    }
  }

  /* ---------------- 天生特征（耳/角/鳞/瞳） ---------- */
  function features(px, s) {
    var hc = Pix.rgba(s.hair, 255);
    if (s.feats.foxEars) {                              // 狐耳：跟着发色，内耳一点粉
      px.p(7, 4, hc); px.p(8, 3, hc); px.p(8, 4, hc); px.p(9, 4, hc);
      px.p(16, 4, hc); px.p(15, 3, hc); px.p(15, 4, hc); px.p(14, 4, hc);
      px.p(8, 4, Pix.rgba(PINK, 255)); px.p(15, 4, Pix.rgba(PINK, 255));
    }
    if (s.feats.beastEars) {
      px.rect(8, 3, 2, 2, hc); px.rect(14, 3, 2, 2, hc);
      px.p(9, 4, Pix.rgba(PINK, 255)); px.p(14, 4, Pix.rgba(PINK, 255));
    }
    if (s.feats.smallHorn) {
      px.thick(9.5, 4, 8.2, 1, 2, Pix.rgba(BONE, 255)); px.p(8, 0, Pix.rgba(BONE_D, 255));
      px.thick(14.5, 4, 15.8, 1, 2, Pix.rgba(BONE, 255)); px.p(16, 0, Pix.rgba(BONE_D, 255));
    }
    if (s.feats.dragonHorn) {
      px.thick(9.5, 4, 8.2, 1, 2, Pix.rgba(BONE, 255)); px.p(7, 2, Pix.rgba(BONE, 255)); px.p(8, 0, Pix.rgba(BONE_D, 255));
      px.thick(14.5, 4, 15.8, 1, 2, Pix.rgba(BONE, 255)); px.p(17, 2, Pix.rgba(BONE, 255)); px.p(16, 0, Pix.rgba(BONE_D, 255));
    }
  }

  /* ---------------- 轮廓：给整个剪影描一圈墨线 ---------------- */
  function outline(px, alpha) {
    var w = px.w, h = px.h, c = Pix.rgba(INK, alpha == null ? 210 : alpha);
    var add = [];
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (px.get(x, y) !== 0) continue;
        if ((x > 0 && px.get(x - 1, y)) || (x < w - 1 && px.get(x + 1, y)) ||
            (y > 0 && px.get(x, y - 1)) || (y < h - 1 && px.get(x, y + 1))) add.push([x, y]);
      }
    }
    for (var i = 0; i < add.length; i++) px.p(add[i][0], add[i][1], c);
  }

  /* ---------------- 脸与装饰（画在最上层） ---------- */
  function face(px, s) {
    var ink = Pix.rgba(INK, 255);
    var odd = s.feats.oddEye;
    px.p(10, 10, odd ? Pix.rgba(JADE, 255) : ink);
    px.p(13, 10, odd ? Pix.rgba(GOLD, 255) : ink);
    px.p(10, 9, Pix.rgba(s.hairDark, 255)); px.p(13, 9, Pix.rgba(s.hairDark, 255));   // 眉
    px.p(11, 12, Pix.rgba(Pix.shade(INK, 1.6), 255)); px.p(12, 12, Pix.rgba(Pix.shade(INK, 1.6), 255));
    if (s.face >= 8.4) { px.p(9, 11, Pix.rgba(PINK, 200)); px.p(14, 11, Pix.rgba(PINK, 200)); }  // 颜值高：脸红
    if (s.feats.scales) { px.p(9, 13, Pix.rgba(SCALE, 255)); px.p(14, 13, Pix.rgba(SCALE, 255)); px.p(10, 12, Pix.rgba(SCALE, 220)); px.p(13, 12, Pix.rgba(SCALE, 220)); }
    if (s.feats.marks) { px.p(10, 13, Pix.rgba(ACCENT, 220)); px.p(13, 13, Pix.rgba(ACCENT, 220)); px.p(11, 9, Pix.rgba(ACCENT, 200)); }
    if (s.feats.thirdEye) { px.p(11, 7, Pix.rgba(ACCENT, 255)); px.p(12, 7, Pix.rgba(ACCENT, 255)); px.p(11, 6, Pix.rgba(ACCENT, 200)); px.p(12, 6, Pix.rgba(ACCENT, 200)); }
    if (s.feats.halo) {
      var hc = Pix.rgba(GOLD, 175);
      px.ellipseRing(11.5, 3.2, 5.2, 1.7, hc);
    }
    if (s.align === "魔") px.p(12, 21, Pix.rgba(ACCENT, 230));   // 魔宗：腰带上一枚暗记
  }

  /* ---------------- 组装 ---------- */
  function drawInto(px, s) {
    px.clear();
    body(px, s);        // 先身体（尾巴/翅膀这类背后元素已在 hair() 里先画）
    head(px, s);
    features(px, s);
    hair(px, s);
    outline(px, 215);
    face(px, s);
  }

  /** 直接在画布上画，并把 CSS 尺寸设成整数倍（保证像素是方的） */
  function paint(canvas, o, maxW, maxH) {
    if (!canvas) return null;
    var s = spec(o);
    var k = Math.max(1, Math.floor(Math.min((maxW || 240) / 24, (maxH || 320) / 32)));
    canvas.style.width = (24 * k) + "px";
    canvas.style.height = (32 * k) + "px";
    var px = new Pix(canvas, 24, 32);
    drawInto(px, s);
    px.flush();
    return s;
  }

  /** 灵根珠：属性配色 + 品级越高越亮 */
  function paintOrb(canvas, attr, tier, color) {
    if (!canvas) return;
    var px = new Pix(canvas, 24, 24);
    var base = color || ATTR_COLORS[attr] || [200, 200, 200];
    var alpha = 90 + (tier | 0) * 33;
    px.disc(12, 12, 7, Pix.rgba(base, alpha));
    px.circle(12, 12, 8, Pix.rgba(Pix.shade(base, 1.25), Math.min(255, alpha + 60)));
    px.disc(12, 12, 3, Pix.rgba(Pix.shade(base, 1.5), Math.min(255, alpha + 90)));
    // 品级越高，环越多
    for (var i = 0; i < (tier | 0); i++) px.circle(12, 12, 9 + i, Pix.rgba(base, 120 - i * 12));
    px.flush();
  }
  var ATTR_COLORS = {
    "金": [214, 190, 120], "木": [90, 160, 110], "水": [86, 132, 196], "火": [198, 84, 56],
    "土": [166, 132, 88], "雷": [146, 106, 200], "冰": [150, 205, 225], "风": [130, 190, 150],
    "暗": [110, 92, 150], "光": [236, 220, 160], "无": [176, 176, 176]
  };

  g.XIUXIAN_AVATAR = {
    spec: spec,
    drawInto: drawInto,
    paint: paint,
    paintOrb: paintOrb,
    RACE_FEATURES: RACE_FEATURES,
    MARK_FLAGS: MARK_FLAGS,
    ATTR_COLORS: ATTR_COLORS
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
