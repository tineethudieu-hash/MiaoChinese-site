/* MIAO TEACHER HUB 教师中心 — phiên đăng nhập chung và thanh điều hướng cho mọi trang quản trị.
   Gắn vào <head> của trang quản trị: <script src="/assets/teacher-shell.js" data-shell="1"></script>
   Chưa đăng nhập thì chuyển về /teacher/ rồi quay lại đúng trang. Quyền thật được kiểm ở máy chủ (api/_auth.js). */
(function () {
  var K = 'mc_hub', me = document.currentScript, page = me && me.getAttribute('data-shell');
  function get() { try { var x = JSON.parse(localStorage.getItem(K) || 'null'); if (x && x.tk && x.exp > Date.now()) return x; } catch (e) {} return null; }
  var s = get();
  var H = window.MiaoHub = {
    s: s, tk: s && s.tk,
    set: function (x) { try { localStorage.setItem(K, JSON.stringify(x)); sessionStorage.setItem('as_tk', x.tk); } catch (e) {} H.s = x; H.tk = x.tk; },
    clear: function () { try { localStorage.removeItem(K); sessionStorage.removeItem('as_tk'); } catch (e) {} H.s = null; H.tk = null; },
    login: function () { H.clear(); location.href = '/teacher/?next=' + encodeURIComponent(location.pathname + location.search + location.hash); },
    logout: function () { var t = H.tk; H.clear(); var go = function () { location.href = '/teacher/'; }; if (!t) return go(); fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'logout', tk: t }) }).then(go, go); },
    report: function () { return fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'report', tk: H.tk }) }).then(function (r) { return r.json(); }).then(function (j) { return j.error ? { ok: false, error: j.error } : j; }); },   // sổ học viên cho game, không cần PIN
    can: function (m) { var u = H.s && H.s.user; return !!u && (u.role === 'owner' || (u.perms || []).indexOf(m) >= 0); }
  };
  if (s) { try { sessionStorage.setItem('as_tk', s.tk); } catch (e) {} }
  if (!page) return;
  if (!s) { if (page !== 'hub') H.login(); return; }
  var NAV = [['/teacher/', '🏠', 'Tổng quan', ''], ['/teacher/#classes', '🏫', 'Lớp học', 'students'], ['/teacher/#students', '👩‍🎓', 'Học viên', 'students'], ['/teacher/#lessons', '📘', 'Bài học', 'students textlab games'],
    ['/assessment/teacher.html', '📝', 'Assessment', 'assess'], ['/reflection/teacher.html', '🌱', 'Reflection', 'reflect'], ['/reflection/teacher.html#rev', '⭐', 'Stories', 'stories'], ['/textlab/manager.html', '🎙️', 'Audio Manager', 'audio'],
    ['/textlab/manager.html#lesson', '🎧', 'Text Lab', 'textlab'], ['/teacher/#games', '🎮', 'Classroom Games', 'games'], ['/teacher/#reports', '📊', 'Báo cáo', 'students'], ['/teacher/#settings', '⚙️', 'Cài đặt', '']];
  var css = '.mh-side{position:fixed;left:0;top:0;bottom:0;width:224px;background:#FFFDF7;border-right:1px solid #EADFC0;z-index:50;display:flex;flex-direction:column;font-family:"Times New Roman",Tinos,serif;transition:width .2s;overflow-y:auto}' +
    '.mh-side .mh-hd{display:flex;align-items:center;gap:8px;padding:12px 12px 8px}.mh-side .mh-hd img{width:40px;height:auto}.mh-side .mh-hd b{font-size:16px;line-height:1.1}.mh-side .mh-hd small{display:block;font-weight:400;color:#7A5A06}' +
    '.mh-side a,.mh-side button{display:flex;align-items:center;gap:10px;padding:9px 14px;margin:1px 8px;border-radius:10px;color:#111;text-decoration:none;font:17px "Times New Roman",Tinos,serif;border:0;background:none;cursor:pointer;min-height:40px;text-align:left;justify-content:flex-start;font-weight:400}' +
    '.mh-side a:hover,.mh-side button:hover{background:#FFF3D6}.mh-side a.on{background:#111;color:#FFF8E8}.mh-side .ic{width:24px;text-align:center;flex:none}.mh-side .sp{flex:1}.mh-side .who{padding:8px 16px;color:#5B5547;font-size:14px}' +
    'body.mh{padding-left:224px}body.mh.mh-mini{padding-left:64px}body.mh-mini .mh-side{width:64px}body.mh-mini .mh-side .tx,body.mh-mini .mh-side .who,body.mh-mini .mh-side .mh-hd b{display:none}' +
    '.mh-burger{display:none;position:fixed;left:8px;bottom:12px;z-index:60;width:52px;height:52px;border-radius:50%;border:2px solid #111;background:#F4C542;font-size:24px}' +
    '@media (max-width:820px){body.mh,body.mh.mh-mini{padding-left:0}.mh-side{transform:translateX(-100%);width:240px;box-shadow:0 0 30px rgba(0,0,0,.2)}body.mh-open .mh-side{transform:none}body.mh-mini .mh-side .tx,body.mh-mini .mh-side .who,body.mh-mini .mh-side .mh-hd b{display:initial}.mh-burger{display:block}}' +
    '@media print{.mh-side,.mh-burger{display:none!important}body.mh,body.mh.mh-mini{padding-left:0}}';
  function draw() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var here = location.pathname + location.hash, cur = NAV.filter(function (n) { return n[0] === here; })[0] || NAV.filter(function (n) { return n[0] === location.pathname; })[0];
    var nav = document.createElement('nav'); nav.className = 'mh-side'; nav.setAttribute('aria-label', 'MIAO TEACHER HUB');
    var h = '<div class="mh-hd"><img src="/assets/brand/miao-icon.png" alt=""><b>MIAO TEACHER HUB<small class="zh">教师中心</small></b></div>';
    NAV.forEach(function (n) { var ok = !n[3] || n[3].split(' ').some(H.can); if (ok) h += '<a href="' + n[0] + '" class="' + (n === cur ? 'on' : '') + '" title="' + n[2] + '"><span class="ic">' + n[1] + '</span><span class="tx">' + n[2] + '</span></a>'; });
    h += '<span class="sp"></span><div class="who">' + ((s.user && s.user.name) || '') + '</div><button type="button" data-mh="mini" title="Thu gọn / mở rộng"><span class="ic">↔</span><span class="tx">Thu gọn</span></button><button type="button" data-mh="out"><span class="ic">🚪</span><span class="tx">Đăng xuất</span></button>';
    nav.innerHTML = h; document.body.insertBefore(nav, document.body.firstChild); document.body.classList.add('mh');
    try { if (localStorage.getItem('mc_hub_mini') === '1') document.body.classList.add('mh-mini'); } catch (e) {}
    var bg = document.createElement('button'); bg.className = 'mh-burger'; bg.type = 'button'; bg.setAttribute('aria-label', 'Mở menu'); bg.textContent = '☰'; document.body.appendChild(bg);
    bg.onclick = function () { document.body.classList.toggle('mh-open'); };
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-mh]'); if (!b) { if (e.target.closest('a')) document.body.classList.remove('mh-open'); return; } if (b.dataset.mh === 'out') H.logout(); else { var m = document.body.classList.toggle('mh-mini'); try { localStorage.setItem('mc_hub_mini', m ? '1' : '0'); } catch (x) {} } });
    addEventListener('hashchange', function () { var here2 = location.pathname + location.hash; nav.querySelectorAll('a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === here2 || (a.getAttribute('href') === location.pathname && !NAV.some(function (n) { return n[0] === here2; }))); }); });
  }
  if (document.body) draw(); else document.addEventListener('DOMContentLoaded', draw);
})();
