/* MiaoChinese — service worker
   Nguyên tắc an toàn:
   - KHÔNG đụng tới: yêu cầu khác GET, khác tên miền (Google Apps Script, Google Sheet…),
     /api/*, âm thanh/video và yêu cầu có Range (để âm thanh phát bình thường).
   - Trang HTML, JS, CSS, JSON: lấy từ mạng trước (luôn có bài mới nhất), chỉ dùng bản lưu khi mất mạng.
   - Hình ảnh, font: dùng bản lưu cho nhanh và cập nhật ngầm.
   - Đổi CACHE_VERSION khi muốn xóa sạch bộ nhớ đệm cũ. */
var CACHE_VERSION = 'mc-2026-12-05-1';
var PAGES = 'mc-pages-' + CACHE_VERSION;
var STATIC = 'mc-static-' + CACHE_VERSION;
var PRECACHE = ['/', '/offline.html', '/cai-dat.html', '/assets/brand.css', '/assets/fonts.css', '/assets/pwa.css', '/assets/pwa.js',
  '/assets/brand/miao-icon.png', '/assets/brand/miao-logo.png', '/assets/brand/miao-wordmark.png', '/icons/icon-192.png'];
var NETWORK_TIMEOUT = 7000;
var MAX_STATIC = 250;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(PAGES).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('mc-') === 0 && k !== PAGES && k !== STATIC; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) { if (e.data === 'skipWaiting') self.skipWaiting(); });

function isStaticAsset(url, req) {
  return req.destination === 'image' || req.destination === 'font' || /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname);
}

function networkFirst(req) {
  return caches.open(PAGES).then(function (cache) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        cache.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) { if (hit && !done) { done = true; resolve(hit); } });
      }, NETWORK_TIMEOUT);
      fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(function () {});
        clearTimeout(timer);
        if (!done) { done = true; resolve(res); }
      }).catch(function () {
        clearTimeout(timer);
        cache.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
          if (done) return;
          done = true;
          if (hit) return resolve(hit);
          if (req.mode === 'navigate') return cache.match('/offline.html').then(function (o) { resolve(o || Response.error()); });
          resolve(Response.error());
        });
      });
    });
  });
}

function trim(cache) {
  cache.keys().then(function (keys) { if (keys.length > MAX_STATIC) { for (var i = 0; i < keys.length - MAX_STATIC; i++) cache.delete(keys[i]); } });
}

function staleWhileRevalidate(req) {
  return caches.open(STATIC).then(function (cache) {
    return caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') { cache.put(req, res.clone()).then(function () { trim(cache); }).catch(function () {}); }
        return res;
      }).catch(function () { return hit || Response.error(); });
      return hit || net;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname === '/sw.js') return;
  if (req.headers.has('range') || req.destination === 'audio' || req.destination === 'video' || /\.(mp3|m4a|wav|ogg|mp4|webm)$/i.test(url.pathname)) return;
  if (isStaticAsset(url, req)) { e.respondWith(staleWhileRevalidate(req)); return; }
  e.respondWith(networkFirst(req));
});
