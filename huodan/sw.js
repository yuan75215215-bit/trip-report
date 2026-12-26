/* 把页面存一份在手机里，没信号也能打开。
   有信号时总是先拿网上最新的；4 秒还没拿到，或者没信号，就用手机里存的那份。 */
var CACHE = "trip-pages-huodan-1";
var PAGES = ["./", "./opencv/finder.js"];
var HELPC = "trip-pages-huodan-cv-1", HELP = new URL("./opencv/opencv.js", self.registration.scope).href; // 换了 OpenCV 文件就把 cv-1 改成 cv-2
var KNOWN = PAGES.map(function (p) { return new URL(p, self.registration.scope).href; });

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(KNOWN.map(function (u) {
      return fetch(new Request(u, { cache: "reload" })).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("trip-pages-huodan-") === 0 && k !== CACHE && k !== HELPC; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var u = new URL(e.request.url); u.search = ""; u.hash = "";
  var key = u.href.replace(/index\.html$/, "");
  if (key === HELP) { // OpenCV：下载一次就存在手机里，以后不再下载
    e.respondWith(caches.open(HELPC).then(function (c) { return c.match(key).then(function (saved) {
      return saved || fetch(e.request).then(function (r) { if (r.ok) c.put(key, r.clone()); return r; });
    }); }));
    return;
  }
  if (KNOWN.indexOf(key) < 0) return;
  var fresh = fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { return c.put(key, copy); }); }
    return r;
  });
  e.waitUntil(fresh.catch(function () {}));
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (saved) {
    if (!saved) return fresh;
    return Promise.race([
      fresh.then(function (r) { return r.ok ? r : saved; }, function () { return saved; }),
      new Promise(function (ok) { setTimeout(function () { ok(saved); }, 4000); })
    ]);
  }));
});
