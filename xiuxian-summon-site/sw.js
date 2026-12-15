/* ============================================================
   亿万种仙途 · Service Worker
   让手机上「加到主屏幕」之后可以离线游玩。
   策略：
     · 页面请求：先问网络，失败再回缓存（离线也能开）
     · 资源请求：先给缓存，同时后台更新（第二次打开就是新的）
   改了内容想立刻生效：把 CACHE 版本号 +1，或等下次打开自动更新。
   ============================================================ */
var CACHE = "xiuxian-v3";   /* v3：手机端六维/字号修复后强制刷新旧缓存；以后再改内容就 +1 */
var ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./pix.js",
  "./engine.js",
  "./avatar.js",
  "./ui.js",
  "./data.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/favicon-32.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* 有文件缺失也不该拦住安装 */ })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var isPage = req.mode === "navigate" || url.pathname === "/" ||
               url.pathname.endsWith("/") || url.pathname.endsWith(".html");

  if (isPage) {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
