// Vercel Serverless Function: máy chủ cho game "Ôn nhanh Bài 23" (kiểu Kahoot, quét QR để vào phòng).
// Trạng thái lưu ở Redis (Upstash). Cấu hình trên Vercel (một trong hai cặp biến):
//   KV_REST_API_URL + KV_REST_API_TOKEN        (tạo tự động khi thêm Upstash Redis từ Vercel Marketplace)
//   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// Tuỳ chọn: QUIZ_TEACHER_PIN (đặt thì giáo viên phải nhập PIN mới tạo được phòng), QUIZ_TIME_LIMIT_MS (mặc định 20000).
// Chạy thử trên máy (không có Redis): dùng bộ nhớ tạm, chỉ để kiểm thử.
const BANK = require('./_quizbank.js');   // { "23": {level, title, qs:[{t,p,pp,o,op,a,zh,py,why,img?}]} } — tạo bởi tools/build_quiz_bank.py
const MAXQ = 15;                           // mỗi lượt chơi tối đa 15 câu
const GROUP = { chonnghia: 0, hinh: 0, chondungcau: 1, mautcau: 1, nguphap: 2, docthieu: 3 };
const DUR = Math.max(1000, parseInt(process.env.QUIZ_TIME_LIMIT_MS || '20000', 10));
const TTL = 6 * 3600;
const MAX_PLAYERS = 120;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// ---------- lưu trữ ----------
const MEM = global.__quizMem || (global.__quizMem = { kv: new Map(), h: new Map() });
function memCmd(c) {
  const [op, key, ...a] = c; const O = String(op).toUpperCase();
  const hm = () => { if (!MEM.h.has(key)) MEM.h.set(key, new Map()); return MEM.h.get(key); };
  switch (O) {
    case 'GET': return MEM.kv.has(key) ? MEM.kv.get(key) : null;
    case 'SET': MEM.kv.set(key, a[0]); return 'OK';
    case 'SETNX': if (MEM.kv.has(key)) return 0; MEM.kv.set(key, a[0]); return 1;
    case 'EXPIRE': return 1;
    case 'HSETNX': { const m = hm(); if (m.has(a[0])) return 0; m.set(a[0], a[1]); return 1; }
    case 'HSET': hm().set(a[0], a[1]); return 1;
    case 'HGET': return hm().has(a[0]) ? hm().get(a[0]) : null;
    case 'HDEL': { const m = hm(); return m.delete(a[0]) ? 1 : 0; }
    case 'HLEN': return MEM.h.has(key) ? MEM.h.get(key).size : 0;
    case 'HGETALL': { const out = []; if (MEM.h.has(key)) for (const [k, v] of MEM.h.get(key)) out.push(k, v); return out; }
    case 'HINCRBY': { const m = hm(); const v = (parseInt(m.get(a[0]) || '0', 10) + parseInt(a[1], 10)); m.set(a[0], String(v)); return v; }
    default: throw new Error('lệnh không hỗ trợ ' + O);
  }
}
function getStore() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/$/, '');
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (url && token) {
    const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    return {
      kind: 'redis',
      async pipe(cmds) {
        const r = await fetch(url + '/pipeline', { method: 'POST', headers: H, body: JSON.stringify(cmds) });
        if (!r.ok) throw new Error('redis ' + r.status);
        const j = await r.json();
        return j.map(x => { if (x && x.error) throw new Error('redis: ' + x.error); return x.result; });
      }
    };
  }
  if (process.env.VERCEL) return null;               // trên Vercel mà chưa cấu hình Redis
  return { kind: 'memory', async pipe(cmds) { return cmds.map(memCmd); } };
}

function lessonList() {
  return Object.keys(BANK).map(Number).sort((a, b) => a - b).map(b => ({ b, title: BANK[b].title, level: BANK[b].level, n: BANK[b].qs.length }));
}
function shuffle(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = require('crypto').randomInt(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; }
// Rút ngẫu nhiên tối đa 15 câu không trùng, xen kẽ nhiều dạng (từ vựng / mẫu câu / ngữ pháp / đọc hiểu), mỗi câu xáo thứ tự A–D
function pickQuestions(b) {
  const L = BANK[b], seen = new Set(), groups = [[], [], [], []];
  shuffle(L.qs.map((q, i) => i)).forEach(i => {
    const q = L.qs[i], key = q.zh + '|' + q.o[q.a];
    if (seen.has(key)) return; seen.add(key);
    groups[GROUP[q.t] != null ? GROUP[q.t] : 1].push(i);
  });
  const out = []; let g = 0;
  while (out.length < MAXQ && groups.some(x => x.length)) { const x = groups[g % 4]; if (x.length) out.push(x.pop()); g++; }
  return shuffle(out).map(i => { const q = L.qs[i], perm = shuffle([0, 1, 2, 3]); return { i, p: perm, c: perm.indexOf(q.a) }; });
}
function qView(meta, qi) {
  const pk = meta.pick[qi], q = BANK[meta.b].qs[pk.i];
  const v = { p: q.p, pp: q.pp || '', o: pk.p.map(k => q.o[k]), op: pk.p.map(k => (q.op || [])[k] || ''), ol: q.ol || 'han', t: q.t };
  if (q.img) v.img = q.img;
  return v;
}
const kMeta = c => 'quiz:' + c + ':meta', kP = c => 'quiz:' + c + ':p', kA = (c, q) => 'quiz:' + c + ':a:' + q;
const kS = c => 'quiz:' + c + ':s', kC = c => 'quiz:' + c + ':c', kT = c => 'quiz:' + c + ':t';
const rand = n => { let s = ''; const b = require('crypto').randomBytes(n); for (let i = 0; i < n; i++) s += CODE_CHARS[b[i] % CODE_CHARS.length]; return s; };
const toObj = flat => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const pj = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const normName = n => String(n || '').normalize('NFC').replace(/\s+/g, ' ').trim();

function points(remainingMs) {                       // 500 + làm tròn(500 × giây còn lại / 20)
  const bonus = Math.max(0, Math.min(500, Math.round(500 * remainingMs / DUR)));
  return 500 + bonus;
}

async function loadMeta(st, room) {
  const [m] = await st.pipe([['GET', kMeta(room)]]);
  return m ? JSON.parse(m) : null;
}
function derive(meta, now, nAns, nPlayers) {
  if (meta.status === 'lobby') return { phase: 'lobby', remaining: DUR };
  if (meta.status === 'final') return { phase: 'final', remaining: 0 };
  const remaining = meta.qs[meta.q] + DUR - now;
  const done = nPlayers > 0 && nAns >= nPlayers;
  const locked = meta.lock === meta.q;
  return { phase: (remaining > 0 && !done && !locked) ? 'question' : 'reveal', remaining: Math.max(0, remaining) };
}

function board(players, S, C, T) {
  const rows = Object.keys(players).map(pid => ({
    pid, name: (pj(players[pid]) || {}).name || pid,
    score: parseInt(S[pid] || '0', 10), correct: parseInt(C[pid] || '0', 10), ms: parseInt(T[pid] || '0', 10)
  }));
  rows.sort((a, b) => b.score - a.score || b.correct - a.correct || a.ms - b.ms || a.name.localeCompare(b.name));
  rows.forEach((r, i) => r.rank = i + 1);
  return rows;
}

async function stateOf(st, room, pid, host) {
  const now = Date.now();
  const meta = await loadMeta(st, room);
  if (!meta) return { status: 404, body: { error: 'no_room' } };
  const isHost = !!host && host === meta.host;
  const q = meta.q;
  const cmds = [['HGETALL', kP(room)], ['HGETALL', kS(room)], ['HGETALL', kC(room)], ['HGETALL', kT(room)]];
  if (q >= 0 && meta.status !== 'lobby') cmds.push(['HGETALL', kA(room, q)]);
  const r = await st.pipe(cmds);
  const players = toObj(r[0]), S = toObj(r[1]), C = toObj(r[2]), T = toObj(r[3]);
  const ans = r[4] ? toObj(r[4]) : {};
  const nP = Object.keys(players).length, nA = Object.keys(ans).length;
  const d = derive(meta, now, nA, nP);
  const out = { room, phase: d.phase, q, total: meta.pick.length, dur: DUR, remaining: d.remaining, now, players: nP, answered: nA,
    lesson: { b: meta.b, level: meta.lv, title: BANK[meta.b].title } };
  if (d.phase !== 'lobby' && q >= 0 && q < meta.pick.length) out.question = qView(meta, q);
  if (isHost) out.names = Object.keys(players).map(k => (pj(players[k]) || {}).name || k);
  const needBoard = d.phase === 'reveal' || d.phase === 'final';
  let rows = null;
  if (needBoard) rows = board(players, S, C, T);
  if (d.phase === 'reveal' || (d.phase === 'final' && q >= 0)) {
    if (d.phase === 'reveal') {
      const pk = meta.pick[q], Q = BANK[meta.b].qs[pk.i], counts = [0, 0, 0, 0];
      Object.values(ans).forEach(v => { const a = pj(v); if (a && a.c >= 0 && a.c < 4) counts[a.c]++; });
      out.reveal = { correct: pk.c, why: Q.why, zh: Q.zh, py: Q.py, counts };
    }
    out.top = rows.slice(0, isHost ? 10 : 5).map(x => ({ name: x.name, score: x.score, correct: x.correct, rank: x.rank }));
    if (d.phase === 'final' && isHost) out.top = rows.map(x => ({ name: x.name, score: x.score, correct: x.correct, rank: x.rank }));
  }
  if (pid && players[pid]) {
    const me = { name: (pj(players[pid]) || {}).name, score: parseInt(S[pid] || '0', 10), correct: parseInt(C[pid] || '0', 10) };
    if (rows) { const row = rows.find(x => x.pid === pid); if (row) me.rank = row.rank; }
    const a = ans[pid] ? pj(ans[pid]) : null;
    if (a) { me.choice = a.c; if (d.phase !== 'question') { me.pts = a.p; me.ok = a.k; } }
    out.me = me;
    if (d.phase === 'final') {
      if (!rows) rows = board(players, S, C, T);
      out.top = out.top || rows.slice(0, 5).map(x => ({ name: x.name, score: x.score, correct: x.correct, rank: x.rank }));
    }
  } else if (pid) out.me = null;
  return { status: 200, body: out };
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const q = Object.assign({}, req.query || {}, Object.fromEntries(url.searchParams));
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    body = body || {};
    const a = String(body.a || q.a || '');
    const st = getStore();
    if (a === 'config') return send(res, 200, { configured: !!st, kind: st && st.kind, pin: !!process.env.QUIZ_TEACHER_PIN, dur: DUR, max: MAXQ });
    if (a === 'lessons') return send(res, 200, { lessons: lessonList(), max: MAXQ });
    if (!st) return send(res, 503, { error: 'not_configured' });
    const now = Date.now();

    if (a === 'create') {
      if (process.env.QUIZ_TEACHER_PIN && String(body.pin || '') !== String(process.env.QUIZ_TEACHER_PIN) && !(await hubOk(body.tk))) return send(res, 403, { error: 'bad_pin' });
      const b = parseInt(body.b, 10), lv = parseInt(body.lv, 10);
      if (!BANK[b]) return send(res, 404, { error: 'no_lesson' });
      const avail = (lv === BANK[b].level) ? BANK[b].qs.length : 0;      // câu của đúng bài + đúng Level
      if (!avail) return send(res, 409, { error: 'no_questions', level: BANK[b].level });
      const pick = pickQuestions(b);
      for (let i = 0; i < 12; i++) {
        const code = rand(5), host = require('crypto').randomBytes(16).toString('hex');
        const meta = { code, host, b, lv, pick, status: 'lobby', q: -1, qs: [], created: now };
        const [ok] = await st.pipe([['SETNX', kMeta(code), JSON.stringify(meta)]]);
        if (ok === 1) { await st.pipe([['EXPIRE', kMeta(code), TTL]]); return send(res, 200, { room: code, host, total: pick.length, avail }); }
      }
      return send(res, 500, { error: 'no_code' });
    }

    const room = String(body.room || q.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!room) return send(res, 400, { error: 'no_room' });

    if (a === 'state') { const r = await stateOf(st, room, String(q.pid || ''), String(q.host || '')); return send(res, r.status, r.body); }

    const meta = await loadMeta(st, room);
    if (!meta) return send(res, 404, { error: 'no_room' });

    if (a === 'join') {
      const name = normName(body.name);
      if (!name || name.length > 20) return send(res, 400, { error: 'bad_name' });
      const pid = name.toLowerCase();
      const [n] = await st.pipe([['HLEN', kP(room)]]);
      const [isNew] = await st.pipe([['HSETNX', kP(room), pid, JSON.stringify({ name, t: now })]]);
      if (isNew === 1 && n >= MAX_PLAYERS) { await st.pipe([['HDEL', kP(room), pid]]); return send(res, 409, { error: 'full' }); }
      if (isNew === 1) await st.pipe([['EXPIRE', kP(room), TTL]]);
      const [cur] = await st.pipe([['HGET', kP(room), pid]]);
      return send(res, 200, { room, pid, name: (pj(cur) || {}).name || name, resumed: isNew !== 1, status: meta.status });
    }

    if (a === 'answer') {
      const pid = String(body.pid || ''), qi = parseInt(body.q, 10), c = parseInt(body.c, 10);
      if (!(c >= 0 && c < 4) || meta.status !== 'question' || meta.q !== qi) return send(res, 200, { ok: false, reason: 'closed' });
      const [pl, nP, nA] = await st.pipe([['HGET', kP(room), pid], ['HLEN', kP(room)], ['HLEN', kA(room, qi)]]);
      if (!pl) return send(res, 403, { error: 'no_player' });
      const remaining = meta.qs[qi] + DUR - now;
      if (remaining <= 0 || nA >= nP || meta.lock === qi) return send(res, 200, { ok: false, reason: 'late' });
      const correct = meta.pick[qi].c === c;
      const pts = correct ? points(remaining) : 0;
      const rec = { c, t: now, p: pts, k: correct };
      const [fresh] = await st.pipe([['HSETNX', kA(room, qi), pid, JSON.stringify(rec)]]);
      if (fresh !== 1) { const [old] = await st.pipe([['HGET', kA(room, qi), pid]]); return send(res, 200, { ok: false, reason: 'dup', choice: (pj(old) || {}).c }); }
      await st.pipe([['EXPIRE', kA(room, qi), TTL]]);
      if (correct) await st.pipe([['HINCRBY', kS(room), pid, pts], ['HINCRBY', kC(room), pid, 1], ['HINCRBY', kT(room), pid, now - meta.qs[qi]],
        ['EXPIRE', kS(room), TTL], ['EXPIRE', kC(room), TTL], ['EXPIRE', kT(room), TTL]]);
      return send(res, 200, { ok: true, received: now });
    }

    if (a === 'start' || a === 'next' || a === 'lock') {
      if (String(body.host || '') !== meta.host) return send(res, 403, { error: 'not_host' });
      const [nP, nA] = await st.pipe([['HLEN', kP(room)], ['HLEN', kA(room, Math.max(0, meta.q))]]);
      const d = derive(meta, now, nA, nP);
      if (a === 'start') {
        if (meta.status !== 'lobby') return send(res, 200, { ok: true });
        meta.status = 'question'; meta.q = 0; meta.qs = [now];
      } else if (a === 'lock') {
        if (meta.status !== 'question' || d.phase !== 'question') return send(res, 200, { ok: true });
        meta.lock = meta.q;
      } else {
        if (meta.status !== 'question' || d.phase !== 'reveal') return send(res, 200, { ok: true });
        if (meta.q + 1 >= meta.pick.length) { meta.status = 'final'; }
        else { meta.q += 1; meta.qs[meta.q] = now; meta.lock = -1; }
      }
      await st.pipe([['SET', kMeta(room), JSON.stringify(meta)], ['EXPIRE', kMeta(room), TTL]]);
      return send(res, 200, { ok: true, status: meta.status, q: meta.q });
    }
    return send(res, 400, { error: 'bad_action' });
  } catch (e) {
    return send(res, 500, { error: 'server', detail: String(e && e.message || e).slice(0, 200) });
  }
};
module.exports.points = points;
module.exports._memCmd = memCmd;

async function hubOk(tk) { try { await require('./_auth.js').gate(require('./assess.js').lib.R, tk, 'games'); return true; } catch (e) { return false; } }   // phiên MIAO TEACHER HUB thay cho PIN
