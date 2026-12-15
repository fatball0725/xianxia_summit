/* ============================================================
   像素绘制原语：低分辨率画布 + 整数倍放大
   ui.js（法阵/粒子/雷达）与 avatar.js（像素小人）共用
   ============================================================ */
(function (g) {
  "use strict";

  function Pix(cv, w, h) {
    cv.width = w; cv.height = h;
    this.cv = cv; this.ctx = cv.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.w = w; this.h = h;
    this.img = this.ctx.createImageData(w, h);
    this.buf = new Uint32Array(this.img.data.buffer);
  }
  Pix.rgba = function (c, a) {
    var al = Math.max(0, Math.min(255, a == null ? 255 : a));
    return (al << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  };
  Pix.hex = function (s) {           // "#rrggbb" → [r,g,b]，容错
    if (typeof s !== "string") return [200, 200, 200];
    var m = s.replace("#", "");
    if (m.length === 3) m = m[0] + m[0] + m[1] + m[1] + m[2] + m[2];
    if (!/^[0-9a-fA-F]{6}$/.test(m)) return [200, 200, 200];
    return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
  };
  Pix.shade = function (c, k) {      // 明暗调整：k<1 变暗，k>1 变亮
    return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
  };

  Pix.prototype.clear = function () { this.buf.fill(0); };
  Pix.prototype.fill = function (c) { this.buf.fill(c); };
  Pix.prototype.p = function (x, y, c) {
    x = x | 0; y = y | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.buf[y * this.w + x] = c;
  };
  Pix.prototype.get = function (x, y) {
    x = x | 0; y = y | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.buf[y * this.w + x];
  };
  Pix.prototype.hline = function (x, y, len, c) { for (var i = 0; i < len; i++) this.p(x + i, y, c); };
  Pix.prototype.vline = function (x, y, len, c) { for (var i = 0; i < len; i++) this.p(x, y + i, c); };
  Pix.prototype.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.p(x + i, y + j, c);
  };
  Pix.prototype.box = function (x, y, w, h, c) {
    this.hline(x, y, w, c); this.hline(x, y + h - 1, w, c);
    this.vline(x, y, h, c); this.vline(x + w - 1, y, h, c);
  };
  Pix.prototype.line = function (x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    while (true) {
      this.p(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  };
  /** 粗线段：以线宽 w 画（沿法线方向并列多条） */
  Pix.prototype.thick = function (x0, y0, x1, y1, w, c) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / L, ny = dx / L;
    for (var i = 0; i < (w || 1); i++) {
      var o = i - (w - 1) / 2;
      this.line(x0 + nx * o, y0 + ny * o, x1 + nx * o, y1 + ny * o, c);
    }
  };
  Pix.prototype.circle = function (cx, cy, r, c) {
    var x = r, y = 0, e = 1 - r;
    while (x >= y) {
      this.p(cx + x, cy + y, c); this.p(cx + y, cy + x, c);
      this.p(cx - y, cy + x, c); this.p(cx - x, cy + y, c);
      this.p(cx - x, cy - y, c); this.p(cx - y, cy - x, c);
      this.p(cx + y, cy - x, c); this.p(cx + x, cy - y, c);
      y++;
      if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
    }
  };
  Pix.prototype.disc = function (cx, cy, r, c) {
    for (var y = -r; y <= r; y++) {
      var w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
      this.hline(cx - w, cy + y, 2 * w + 1, c);
    }
  };
  Pix.prototype.ellipseRing = function (cx, cy, rx, ry, c) {
    for (var a = 0; a < 6.2832; a += 0.03) this.p(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, c);
  };
  /* 符文位图：map 形如 ["01110","10001",...]，scale 为每个点位放大倍数。
     ui.js 的粒子演出用它画飘落的符文；avatar.js 也可以拿它画纹样。 */
  Pix.prototype.rune = function (x, y, map, c, scale) {
    scale = scale || 1;
    for (var j = 0; j < map.length; j++) {
      for (var i = 0; i < map[j].length; i++) {
        if (map[j].charAt(i) === "1") this.rect(x + i * scale, y + j * scale, scale, scale, c);
      }
    }
  };
  Pix.prototype.flush = function () { this.ctx.putImageData(this.img, 0, 0); };

  g.Pix = Pix;
})(typeof globalThis !== "undefined" ? globalThis : this);
