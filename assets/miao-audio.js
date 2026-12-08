/* Giọng đọc MIAO (Sulafat, Charon) cho trang bài học, flashcard và game. Trang vẫn gọi speechSynthesis như cũ;
   câu nào đã có audio cô duyệt thì phát audio đó, chưa có hoặc mất mạng thì dùng giọng của máy. Không gọi AI khi học viên bấm nghe. */
(function () {
  var S = window.speechSynthesis; if (!S || S._miao || !/^\/(lessons|games)\//.test(location.pathname)) return;
  var FIX = { '打的': '打滴', '教我们': '交我们', '老师教': '老师交', '数钱': '属钱' }, M = {}, au = new Audio(), cur = null, ok = false, sp = S.speak.bind(S), cn = S.cancel.bind(S);
  function key(s) { s = String(s || '').replace(/[（(].*?[）)]/g, '').replace(/[^一-鿿0-9A-Za-z]/g, ''); for (var k in FIX) s = s.split(k).join(FIX[k]); return s; }
  function fire(u, t) { try { u.dispatchEvent(new Event(t)); } catch (e) {} }
  function stop() { var u = cur; cur = null; if (u) { au.pause(); fire(u, 'end'); } }
  function speak(u) {
    var f = /^zh/i.test(u.lang || '') && M[key(u.text)]; if (!f) return sp(u);
    stop(); cn(); cur = u; ok = true; function back() { if (cur !== u) return; cur = null; sp(u); }
    au.onended = function () { if (cur === u) { cur = null; fire(u, 'end'); } }; au.onerror = back; au.onplaying = function () { if (cur === u) fire(u, 'start'); };
    au.src = '/api/textlab?f=' + f; var p = au.play(); if (p && p.catch) p.catch(back);
  }
  try { S.speak = speak; S.cancel = function () { stop(); cn(); }; S._miao = 1; } catch (e) { return; }
  if (S.speak !== speak) return;
  /* Safari chỉ cho phát sau lần chạm đầu: mở khoá sẵn để game tự phát được */
  function unlock() { document.removeEventListener('pointerup', unlock, true); if (ok || cur) return; au.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; var p = au.play(); if (p && p.catch) p.catch(function () {}); }
  document.addEventListener('pointerup', unlock, true);
  fetch('/api/textlab?a=voice').then(function (r) { return r.json(); }).then(function (j) { M = j || {}; }).catch(function () {});
})();
