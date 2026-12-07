/* MIAOMARKET · 水果市场大挑战 — thư viện dùng chung cho trang cô (host.html) và trang học sinh (index.html).
   Âm thanh tự tạo bằng WebAudio (không file nhạc ngoài, không bản quyền). Nhạc nền ưu tiên phát trên máy giáo viên. */
(function (g) {
  var FRUITS = [
    { id: 'apple', cn: '苹果', py: 'píngguǒ', vi: 'táo', p: 5.5 }, { id: 'orange', cn: '橘子', py: 'júzi', vi: 'quýt', p: 3.5 },
    { id: 'grape', cn: '葡萄', py: 'pútao', vi: 'nho', p: 8 }, { id: 'banana', cn: '香蕉', py: 'xiāngjiāo', vi: 'chuối', p: 4.5 },
    { id: 'watermelon', cn: '西瓜', py: 'xīguā', vi: 'dưa hấu', p: 10 }, { id: 'pear', cn: '梨子', py: 'lízi', vi: 'lê', p: 6 },
    { id: 'peach', cn: '桃子', py: 'táozi', vi: 'đào', p: 7.5 }, { id: 'strawberry', cn: '草莓', py: 'cǎoméi', vi: 'dâu tây', p: 12 },
    { id: 'avocado', cn: '牛油果', py: 'niúyóuguǒ', vi: 'bơ', p: 15 }, { id: 'durian', cn: '榴莲', py: 'liúlián', vi: 'sầu riêng', p: 25 }];
  var BY = {}; FRUITS.forEach(function (f) { BY[f.id] = f; });
  var IMG = function (id) { return '/img/market/' + id + '.png'; };
  function money(fen) { var v = fen / 100; return (Math.round(v * 100) / 100).toString(); }
  function jin(units) { var v = units / 2; return v.toString(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- API ---------- */
  function api(a, data) {
    return fetch('/api/market', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a: a }, data || {})) })
      .then(function (r) { return r.json().catch(function () { return { error: 'bad_json' }; }); });
  }
  function state(room, pid, host) {
    return fetch('/api/market?a=state&room=' + encodeURIComponent(room) + (pid ? '&pid=' + encodeURIComponent(pid) : '') + (host ? '&host=' + encodeURIComponent(host) : ''), { cache: 'no-store' })
      .then(function (r) { return r.json(); });
  }

  /* ---------- số tiền bằng tiếng Trung (cho phần luyện nói) ---------- */
  var D = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'], DP = ['', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
  function num(n) {
    if (n < 10) return [D[n], DP[n]];
    if (n === 10) return ['十', 'shí'];
    if (n < 20) return ['十' + D[n - 10], 'shí' + DP[n - 10]];
    var t = Math.floor(n / 10), o = n % 10;
    return [D[t] + '十' + D[o], DP[t] + 'shí' + DP[o]];
  }
  function priceZh(p) {
    var y = Math.floor(p + 1e-9), j = Math.round((p - y) * 10), a = num(y);
    return j ? [a[0] + '块' + D[j], a[1] + ' kuài ' + DP[j]] : [a[0] + '块', a[1] + ' kuài'];
  }
  function dialog(f, price) {
    var P = priceZh(price), cheap = price >= 2 ? Math.round((price - 0.5) * 10) / 10 : price, C = priceZh(cheap), tot = priceZh(Math.round(cheap * 2 * 10) / 10);
    var cp = C[0].replace('块', '块') + '吧。';
    return [
      { who: 'S', zh: '你买什么？', py: 'Nǐ mǎi shénme?' },
      { who: 'B', opts: [['我买' + f.cn + '。', 'Wǒ mǎi ' + f.py + '.'], ['我什么买？', 'Wǒ shénme mǎi?'], ['你买' + f.cn + '。', 'Nǐ mǎi ' + f.py + '.']], a: 0 },
      { who: 'B', opts: [[f.cn + '怎么买？', f.py + ' zěnme mǎi?'], [f.cn + '一斤多少钱？', f.py + ' yì jīn duōshao qián?'], [f.cn + '多少一斤钱？', f.py + ' duōshao yì jīn qián?']], a: 1 },
      { who: 'S', zh: P[0] + '。', py: cap(P[1]) + '.' },
      { who: 'B', opts: [['太便宜了！' + cp, 'Tài piányi le! ' + cap(C[1]) + ' ba.'], ['太贵了！' + cp, 'Tài guì le! ' + cap(C[1]) + ' ba.'], ['太贵了' + C[0] + '。', 'Tài guì le ' + C[1] + '.']], a: 1 },
      { who: 'S', zh: '你要几斤？', py: 'Nǐ yào jǐ jīn?' },
      { who: 'B', opts: [['我要二斤。', 'Wǒ yào èr jīn.'], ['我要两斤。', 'Wǒ yào liǎng jīn.'], ['我要几斤。', 'Wǒ yào jǐ jīn.']], a: 1 },
      { who: 'B', opts: [['多少一共钱？', 'Duōshao yígòng qián?'], ['一共几钱？', 'Yígòng jǐ qián?'], ['一共多少钱？', 'Yígòng duōshao qián?']], a: 2 },
      { who: 'S', zh: '一共' + tot[0] + '。', py: 'Yígòng ' + tot[1] + '.' }
    ];
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- âm thanh ---------- */
  var KEY = 'miaomarket_audio', S = { music: true, sfx: true, vol: 0.7 };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) S = Object.assign(S, sv); } catch (e) {}
  var ctx = null, master, mg, sg, timer = null, step = 0, nextT = 0, playing = false;
  function ensure() {
    if (ctx) return ctx; var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); mg = ctx.createGain(); sg = ctx.createGain();
    var comp = ctx.createDynamicsCompressor(); mg.connect(master); sg.connect(master); master.connect(comp); comp.connect(ctx.destination); apply(); return ctx;
  }
  function apply() { if (!ctx) return; var t = ctx.currentTime; master.gain.setTargetAtTime(S.vol, t, 0.03); mg.gain.setTargetAtTime(S.music ? 0.45 : 0, t, 0.05); sg.gain.setTargetAtTime(S.sfx ? 1 : 0, t, 0.03); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function tone(dest, t, m, dur, type, vol, slide) {
    var o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(mtof(m), t);
    if (slide) o.frequency.exponentialRampToValueAtTime(mtof(m + slide), t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  /* nhạc chợ: giai điệu ngũ cung C-D-E-G-A, nhịp swing, bass + tiếng "marimba" */
  var MEL = [[0, 4, 7, 9, 7, 4, 2, 4], [0, 2, 4, 7, 9, 7, 4, 2], [4, 7, 9, 12, 9, 7, 4, 7], [9, 7, 4, 2, 0, 2, 4, 0]];
  var BASS = [0, 5, 7, 0];
  function sched() {
    if (!ctx || !playing) return;
    while (nextT < ctx.currentTime + 0.4) {
      var bar = Math.floor(step / 8) % 4, k = step % 8, t = nextT, m = MEL[bar][k];
      tone(mg, t, 72 + m, 0.22, 'triangle', 0.28);
      if (k % 2 === 0) tone(mg, t, 48 + BASS[bar] + (k === 4 ? 7 : 0), 0.3, 'sine', 0.5);
      if (k === 2 || k === 6) tone(mg, t, 84 + m, 0.12, 'square', 0.05);
      nextT += (k % 2 === 0 ? 0.2 : 0.14); step++;
    }
    timer = setTimeout(sched, 120);
  }
  var A = {
    unlock: function () { var c = ensure(); if (c && c.state === 'suspended') c.resume(); },
    music: function (on) { var c = ensure(); if (!c) return; if (on && !playing) { playing = true; nextT = c.currentTime + 0.1; step = 0; sched(); } if (!on) { playing = false; clearTimeout(timer); } },
    isMusic: function () { return playing; },
    set: function (o) { Object.assign(S, o); save(); apply(); if ('music' in o && !S.music) { /* chỉ tắt tiếng, giữ vòng lặp */ } },
    get: function () { return Object.assign({}, S); },
    coin: function () { if (!ensure()) return; var t = ctx.currentTime; tone(sg, t, 88, 0.09, 'square', 0.12); tone(sg, t + 0.07, 95, 0.25, 'square', 0.12); },
    pop: function () { if (!ensure()) return; var t = ctx.currentTime; tone(sg, t, 76, 0.1, 'sine', 0.3, 8); },
    unpop: function () { if (!ensure()) return; var t = ctx.currentTime; tone(sg, t, 72, 0.1, 'sine', 0.25, -8); },
    pay: function () { if (!ensure()) return; var t = ctx.currentTime; [84, 88, 91, 96].forEach(function (m, i) { tone(sg, t + i * 0.08, m, 0.2, 'square', 0.1); }); tone(sg, t + 0.4, 100, 0.5, 'triangle', 0.2); },
    warn: function () { if (!ensure()) return; var t = ctx.currentTime; tone(sg, t, 50, 0.18, 'sawtooth', 0.15, -3); tone(sg, t + 0.2, 46, 0.3, 'sawtooth', 0.15, -3); },
    ding: function () { if (!ensure()) return; var t = ctx.currentTime; tone(sg, t, 91, 0.35, 'triangle', 0.25); tone(sg, t + 0.12, 96, 0.5, 'triangle', 0.2); },
    win: function () { if (!ensure()) return; var t = ctx.currentTime; [72, 76, 79, 84, 79, 84, 88, 91].forEach(function (m, i) { tone(sg, t + i * 0.13, m, 0.3, 'triangle', 0.25); }); tone(sg, t + 1.1, 96, 1.2, 'triangle', 0.25); },
    tick: function () { if (!ensure()) return; tone(sg, ctx.currentTime, 90, 0.05, 'square', 0.06); }
  };
  g.MM = { FRUITS: FRUITS, BY: BY, IMG: IMG, money: money, jin: jin, esc: esc, api: api, state: state, num: num, priceZh: priceZh, dialog: dialog, audio: A };
})(window);
