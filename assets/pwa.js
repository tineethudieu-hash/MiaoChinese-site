/* MiaoChinese — PWA: đăng ký service worker, nhận diện thiết bị, lời mời cài đặt.
   Nạp ở mọi trang (defer). Lời mời cài đặt chỉ hiện ở trang chủ trên điện thoại/máy tính bảng. */
(function () {
  'use strict';
  if (/^\/(lessons|games)\//.test(location.pathname)) { var ma = document.createElement('script'); ma.src = '/assets/miao-audio.js'; document.head.appendChild(ma); }
  if (/^\/lessons\/bai\d+\.html/.test(location.pathname)) { var gl = document.createElement('script'); gl.src = '/assets/games-link.js'; document.head.appendChild(gl); }
  var ua = navigator.userAgent || '';
  var DISMISS_KEY = 'mc_install_dismissed_v1';
  var SNOOZE_DAYS = 14;

  function lsget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsset(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var inApp = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|MicroMessenger|; wv\)/i.test(ua);
  var inAppName = /Zalo/i.test(ua) ? 'Zalo' : /Messenger|FB_IAB|FBAN|FBAV|FBIOS/i.test(ua) ? 'Facebook/Messenger' : /Instagram/i.test(ua) ? 'Instagram' : /TikTok|musical_ly|Bytedance/i.test(ua) ? 'TikTok' : /Line\//i.test(ua) ? 'LINE' : /MicroMessenger/i.test(ua) ? 'WeChat' : inApp ? 'ứng dụng này' : '';
  var isIOSSafari = isIOS && !inApp && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua);
  var isMobile = isIOS || isAndroid || /Mobi/i.test(ua);

  function isStandalone() {
    try { if (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches) return true; } catch (e) {}
    return window.navigator.standalone === true;
  }

  var deferred = null, listeners = [];
  function emit() { listeners.forEach(function (f) { try { f(api); } catch (e) {} }); }

  var api = {
    isIOS: isIOS, isAndroid: isAndroid, isIOSSafari: isIOSSafari, isMobile: isMobile,
    inApp: inApp, inAppName: inAppName,
    isStandalone: isStandalone,
    canPrompt: function () { return !!deferred; },
    installedNow: false,
    /* Chỉ gọi khi trình duyệt thật sự hỗ trợ (beforeinstallprompt). Trả về 'accepted' | 'dismissed' | 'unavailable'. */
    prompt: function () {
      if (!deferred) return Promise.resolve('unavailable');
      var d = deferred; deferred = null; emit();
      d.prompt();
      return d.userChoice.then(function (c) { return c && c.outcome || 'dismissed'; }, function () { return 'dismissed'; });
    },
    onChange: function (f) { listeners.push(f); },
    dismiss: function () { lsset(DISMISS_KEY, String(Date.now())); },
    dismissedRecently: function () { var t = +lsget(DISMISS_KEY) || 0; return t && (Date.now() - t) < SNOOZE_DAYS * 864e5; }
  };
  window.MiaoPWA = api;

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', function () { deferred = null; api.installedNow = true; emit(); hideInvite(); });

  if (isStandalone()) document.documentElement.classList.add('mc-standalone');

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(function () {});
    });
  }

  /* ---------- lời mời cài đặt (chỉ trang chủ, điện thoại/máy tính bảng) ---------- */
  var invite = null;
  function hideInvite() { if (invite) { invite.classList.remove('on'); setTimeout(function () { invite && invite.remove(); invite = null; }, 300); } }

  function showInvite() {
    if (invite || isStandalone() || api.dismissedRecently()) return;
    invite = document.createElement('div');
    invite.className = 'mc-invite';
    invite.setAttribute('role', 'dialog');
    invite.setAttribute('aria-label', 'Cài đặt MiaoChinese');
    invite.innerHTML =
      '<img src="/assets/brand/miao-icon.png" alt="">' +
      '<div class="mc-invite-t"><b>Học tiếng Trung chỉ với một chạm!</b>' +
      '<span>Thêm MiaoChinese vào màn hình chính để ôn bài mọi lúc, mọi nơi.</span>' +
      '<div class="mc-invite-b"><button type="button" class="mc-btn mc-btn-gold" data-a="go">📲 Cài đặt ngay</button>' +
      '<button type="button" class="mc-btn mc-btn-ghost" data-a="later">Để sau</button></div></div>';
    document.body.appendChild(invite);
    invite.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'later') { api.dismiss(); hideInvite(); return; }
      if (api.canPrompt()) {
        api.prompt().then(function (r) { if (r === 'dismissed') api.dismiss(); hideInvite(); });
      } else {
        location.href = '/cai-dat.html';
      }
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { invite && invite.classList.add('on'); }); });
  }

  var path = location.pathname.replace(/index\.html$/, '');
  if (path === '/' && isMobile) {
    window.addEventListener('load', function () { setTimeout(showInvite, 2500); });
  }
})();
