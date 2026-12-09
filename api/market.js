// Vercel Serverless Function: máy chủ game MIAOMARKET (水果市场大挑战) — dùng chung Redis (Upstash) với MIAOQUIZ.
// Phòng chơi realtime bằng polling. Mọi thao tác ghi giỏ hàng dùng HINCRBY (nguyên tử); thanh toán dùng HSETNX nên chỉ trừ tiền MỘT lần.
// Cấu hình giống api/quiz.js: KV_REST_API_URL + KV_REST_API_TOKEN (hoặc UPSTASH_REDIS_REST_*); tuỳ chọn QUIZ_TEACHER_PIN.
// Không có Redis (chạy thử trên máy): dùng bộ nhớ tạm.
const crypto = require('crypto');
let memCmd;
try { memCmd = require('./quiz.js')._memCmd; } catch (e) { memCmd = null; }

const FRUITS = [
  { id: 'apple', cn: '苹果', py: 'píngguǒ', vi: 'táo', p: 5.5 },
  { id: 'orange', cn: '橘子', py: 'júzi', vi: 'quýt', p: 3.5 },
  { id: 'grape', cn: '葡萄', py: 'pútao', vi: 'nho', p: 8 },
  { id: 'banana', cn: '香蕉', py: 'xiāngjiāo', vi: 'chuối', p: 4.5 },
  { id: 'watermelon', cn: '西瓜', py: 'xīguā', vi: 'dưa hấu', p: 10 },
  { id: 'pear', cn: '梨子', py: 'lízi', vi: 'lê', p: 6 },
  { id: 'peach', cn: '桃子', py: 'táozi', vi: 'đào', p: 7.5 },
  { id: 'strawberry', cn: '草莓', py: 'cǎoméi', vi: 'dâu tây', p: 12 },
  { id: 'avocado', cn: '牛油果', py: 'niúyóuguǒ', vi: 'bơ', p: 15 },
  { id: 'durian', cn: '榴莲', py: 'liúlián', vi: 'sầu riêng', p: 25 }
];
const FID = FRUITS.map(f => f.id);
const FBY = Object.fromEntries(FRUITS.map(f => [f.id, f]));
const NUM = { 1: ['一', 'yì'], 2: ['两', 'liǎng'], 3: ['三', 'sān'], 4: ['四', 'sì'], 5: ['五', 'wǔ'] };
const TEAM_NAMES = ['Đội Táo 🍎', 'Đội Cam 🍊', 'Đội Nho 🍇', 'Đội Chuối 🍌'];
const TTL = 6 * 3600, MAX_PLAYERS = 80, CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PTS = { div1: 50, div2: 30, mission: 10, guess: 15, left10: 2 };
const NMISSION = 3;

// ---------- lưu trữ ----------
function getStore() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/$/, '');
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (url && token) {
    const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    return { kind: 'redis', async pipe(cmds) {
      const r = await fetch(url + '/pipeline', { method: 'POST', headers: H, body: JSON.stringify(cmds) });
      if (!r.ok) throw new Error('redis ' + r.status);
      const j = await r.json();
      return j.map(x => { if (x && x.error) throw new Error('redis: ' + x.error); return x.result; });
    } };
  }
  if (process.env.VERCEL || !memCmd) return null;
  return { kind: 'memory', async pipe(cmds) { return cmds.map(memCmd); } };
}
const kMeta = c => 'mm:' + c + ':meta', kP = c => 'mm:' + c + ':p', kCart = (c, t) => 'mm:' + c + ':cart:' + t;
const kOrd = c => 'mm:' + c + ':ord', kGs = c => 'mm:' + c + ':gs';
const toObj = flat => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const pj = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const rnd = n => crypto.randomInt(n);
const shuffle = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const pick = a => a[rnd(a.length)];
const code5 = () => { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[rnd(CODE_CHARS.length)]; return s; };
const normName = n => String(n || '').normalize('NFC').replace(/\s+/g, ' ').trim();

// ---------- tiền: tính bằng "phân" (fen). Số lượng tính theo nửa cân (半斤) để hỗ trợ bước 0,5 ----------
const unitFen = (meta, f) => Math.round(meta.prices[f] * 100) / 2;               // phân / nửa cân
function totalFen(meta, items) { let t = 0; for (const f of FID) t += (items[f] || 0) * unitFen(meta, f); return Math.round(t); }
const cleanItems = raw => { const o = {}; for (const f of FID) { const v = parseInt((raw || {})[f] || '0', 10); if (v > 0) o[f] = v; } return o; };

// ---------- nhiệm vụ: sinh từ một "giỏ mẫu" khả thi nên luôn hoàn thành được trong ngân sách ----------
function witness(meta) {
  const B = meta.budget * 100, reserve = Math.min(1000, Math.floor(B / 3));
  for (let k = 0; k < 400; k++) {
    const kinds = shuffle(FID).slice(0, 2 + rnd(3)), it = {};
    kinds.forEach(f => { it[f] = (1 + rnd(3)) * 2; });
    if (totalFen(meta, it) <= B - reserve) return { it, reserve };
  }
  return null;
}
function makeMissions(meta) {
  const w = witness(meta);
  if (!w) return [];
  const kinds = Object.keys(w.it), pool = [];
  kinds.forEach(f => { const n = w.it[f] / 2; if (n <= 3) pool.push({ k: 'qty', f, n }); });
  pool.push({ k: 'kinds', n: kinds.length });
  const avoid = shuffle(FID.filter(f => !w.it[f]));
  if (avoid.length) pool.push({ k: 'avoid', f: avoid.includes('durian') && rnd(2) ? 'durian' : avoid[0] });
  if (B_left(meta, w.it) >= 10) pool.push({ k: 'left', n: 10 });
  // tối đa 1 nhiệm vụ mỗi loại, riêng "qty" có thể 2
  const out = [], used = {};
  shuffle(pool).forEach(m => { if (out.length >= NMISSION) return; const c = used[m.k] || 0; if (c >= (m.k === 'qty' ? 2 : 1)) return; used[m.k] = c + 1; out.push(m); });
  return out.map(mText);
}
const B_left = (meta, it) => Math.floor((meta.budget * 100 - totalFen(meta, it)) / 100);
function mText(m) {
  if (m.k === 'qty') { const f = FBY[m.f], n = NUM[m.n]; return Object.assign({}, m, { zh: '买' + n[0] + '斤' + f.cn + '。', py: 'Mǎi ' + n[1] + ' jīn ' + f.py + '.' }); }
  if (m.k === 'kinds') { const n = NUM[m.n]; return Object.assign({}, m, { zh: '买' + n[0] + '种水果。', py: 'Mǎi ' + n[1] + ' zhǒng shuǐguǒ.' }); }
  if (m.k === 'avoid') { const f = FBY[m.f]; return Object.assign({}, m, { zh: '不买' + f.cn + '。', py: 'Bù mǎi ' + f.py + '.' }); }
  return Object.assign({}, m, { zh: '买水果，至少剩下十块钱。', py: 'Mǎi shuǐguǒ, zhìshǎo shèngxià shí kuài qián.' });
}
function mDone(m, order) {
  if (!order || !Object.keys(order.items).length) return false;
  if (m.k === 'qty') return order.items[m.f] === m.n * 2;
  if (m.k === 'kinds') return Object.keys(order.items).length === m.n;
  if (m.k === 'avoid') return !order.items[m.f];
  if (m.k === 'left') return order.left >= 1000;
  return false;
}

// ---------- điểm ----------
function scoreAll(meta, orders, guesses) {
  const T = meta.teams, rows = T.map(t => {
    const o = orders[t.id] || { items: {}, total: 0, left: meta.budget * 100 };
    const kinds = Object.keys(o.items).length;
    const ms = t.missions.map(m => ({ zh: m.zh, py: m.py, ok: mDone(m, o) }));
    const g = guesses[t.id] || {}; let gOk = 0, gTotal = 0; const gd = [];
    T.forEach(r => { if (r.id === t.id) return; const x = g[r.id] || {}; gTotal += 2;
      const okF = x.fav === r.fav, okD = x.dis === r.dis; if (okF) gOk++; if (okD) gOk++;
      gd.push({ team: r.name, guessFav: x.fav || null, guessDis: x.dis || null, fav: r.fav, dis: r.dis, okF, okD }); });
    return { id: t.id, name: t.name, members: t.members.map(p => meta.pn[p] || p), kinds, items: o.items, total: o.total, left: o.left,
      missions: ms, mOk: ms.filter(m => m.ok).length, gOk, gTotal, guesses: gd, fav: t.fav, dis: t.dis,
      parts: { div: 0, mis: 0, gue: gOk * PTS.guess, left: Math.floor(o.left / 1000) * PTS.left10 } };
  });
  rows.forEach(r => { r.parts.mis = r.mOk * PTS.mission; });
  // đa dạng: xếp hạng thi đấu; hạng 1 +50, hạng 2 +30; đồng hạng chia điểm của hạng; 1 đội: +50 nếu mua ≥1 loại
  const sorted = rows.slice().sort((a, b) => b.kinds - a.kinds);
  sorted.forEach((r, i) => { r.divRank = i > 0 && sorted[i - 1].kinds === r.kinds ? sorted[i - 1].divRank : i + 1; });
  rows.forEach(r => { r.parts.div = r.kinds < 1 ? 0 : (rows.length === 1 || r.divRank === 1) ? PTS.div1 : r.divRank === 2 ? PTS.div2 : 0; });
  rows.forEach(r => { r.score = r.parts.div + r.parts.mis + r.parts.gue + r.parts.left; });
  rows.sort((a, b) => b.score - a.score || b.mOk - a.mOk || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i > 0 && rows[i - 1].score === r.score && rows[i - 1].mOk === r.mOk ? rows[i - 1].rank : i + 1; });
  return rows;
}

// ---------- phản hồi ----------
function send(res, status, body) {
  res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
async function loadMeta(st, room) { const [m] = await st.pipe([['GET', kMeta(room)]]); return m ? JSON.parse(m) : null; }
async function saveMeta(st, meta) { await st.pipe([['SET', kMeta(meta.code), JSON.stringify(meta)], ['EXPIRE', kMeta(meta.code), TTL]]); }

async function readOrders(st, meta) { const [o] = await st.pipe([['HGETALL', kOrd(meta.code)]]); const r = toObj(o), out = {}; Object.keys(r).forEach(k => { out[k] = pj(r[k]); }); return out; }
async function makeOrder(st, meta, team, by) {          // idempotent: chỉ lần ghi đầu tiên có hiệu lực
  const [cart] = await st.pipe([['HGETALL', kCart(meta.code, team)]]);
  let items = cleanItems(toObj(cart)); const B = meta.budget * 100;
  while (totalFen(meta, items) > B) {                  // an toàn: chỉ xảy ra nếu có thao tác đồng thời cực hiếm
    const f = Object.keys(items).sort((a, b) => unitFen(meta, b) - unitFen(meta, a))[0]; items[f]--; if (items[f] <= 0) delete items[f];
  }
  const total = totalFen(meta, items), rec = { items, total, left: B - total, t: Date.now(), by: by || 'auto' };
  const [ok] = await st.pipe([['HSETNX', kOrd(meta.code), team, JSON.stringify(rec)]]);
  if (ok === 1) await st.pipe([['EXPIRE', kOrd(meta.code), TTL]]);
  return ok === 1;
}
// chuyển pha lười (lazy): shop → reveal khi hết giờ hoặc mọi đội đã thanh toán; reveal → final khi mọi đội đã đoán xong
async function advance(st, meta) {
  const now = Date.now(); let ch = false;
  if (meta.status === 'shop') {
    let ord = await readOrders(st, meta);
    if (now >= meta.endAt || meta.teams.every(t => ord[t.id])) {
      for (const t of meta.teams) if (!ord[t.id]) await makeOrder(st, meta, t.id, 'auto');
      meta.status = 'reveal'; meta.revealAt = now; ch = true;
    }
  }
  if (meta.status === 'reveal' && meta.teams.length >= 2) {
    const [g] = await st.pipe([['HGETALL', kGs(meta.code)]]); const gs = toObj(g);
    if (meta.teams.every(t => gs[t.id])) { meta.status = 'final'; ch = true; }
  }
  if (ch) await saveMeta(st, meta);
  return meta;
}

async function stateOf(st, room, pid, host) {
  let meta = await loadMeta(st, room);
  if (!meta) return { status: 404, body: { error: 'no_room' } };
  meta = await advance(st, meta);
  const isHost = !!host && host === meta.host, now = Date.now();
  const [pl] = await st.pipe([['HGETALL', kP(room)]]); const players = toObj(pl);
  const out = { room, phase: meta.status, now, budget: meta.budget, prices: meta.prices, step: meta.step, minutes: meta.minutes, mode: meta.mode, endAt: meta.endAt || 0 };
  if (meta.status === 'lobby') {
    out.players = Object.keys(players).map(k => ({ pid: k, name: (pj(players[k]) || {}).name || k }));
    out.nPlayers = out.players.length;
    if (pid) out.me = players[pid] ? { name: (pj(players[pid]) || {}).name } : null;
    return { status: 200, body: out };
  }
  const ord = await readOrders(st, meta);
  out.teams = meta.teams.map(t => ({ id: t.id, name: t.name, members: t.members.map(p => meta.pn[p] || p), ordered: !!ord[t.id] }));
  const view = o => o && { items: o.items, total: o.total, left: o.left };
  if (meta.status === 'reveal' || meta.status === 'final') out.baskets = meta.teams.map(t => Object.assign({ id: t.id, name: t.name }, view(ord[t.id]) || { items: {}, total: 0, left: meta.budget * 100 }));
  if (meta.status === 'final') {
    const [g] = await st.pipe([['HGETALL', kGs(room)]]); const gs = {}; const gr = toObj(g); Object.keys(gr).forEach(k => { gs[k] = pj(gr[k]); });
    out.board = scoreAll(meta, ord, gs);
  }
  if (meta.status === 'reveal') { const [g] = await st.pipe([['HGETALL', kGs(room)]]); out.guessed = Object.keys(toObj(g)); }
  if (pid && meta.teamOf[pid]) {
    const t = meta.teams.find(x => x.id === meta.teamOf[pid]);
    const [cart] = await st.pipe([['HGETALL', kCart(room, t.id)]]); const items = cleanItems(toObj(cart));
    const total = totalFen(meta, items);
    out.me = { name: meta.pn[pid], team: { id: t.id, name: t.name, members: t.members.map(p => meta.pn[p] || p) }, cart: items, total, left: meta.budget * 100 - total,
      order: view(ord[t.id]) || null, fav: t.fav, dis: t.dis };
    out.me.missions = t.missions.map(m => ({ zh: m.zh, py: m.py, ok: ord[t.id] ? mDone(m, ord[t.id]) : null }));
    if (meta.status !== 'shop') { const [g] = await st.pipe([['HGET', kGs(room), t.id]]); out.me.guess = pj(g) || null; }
  } else if (pid) out.me = players[pid] ? { name: (pj(players[pid]) || {}).name, out: true } : null;
  return { status: 200, body: out };
}

function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  return body || {};
}
function cleanPrices(inp) {
  const p = {}; for (const f of FRUITS) { let v = Number(inp && inp[f.id]); if (!isFinite(v) || v <= 0) v = f.p; v = Math.round(Math.min(999, Math.max(0.5, v)) * 10) / 10; p[f.id] = v; }
  return p;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const q = Object.assign({}, req.query || {}, Object.fromEntries(url.searchParams));
  const body = readBody(req), a = String(body.a || q.a || '');
  const st = getStore();
  if (a === 'config') return send(res, 200, { configured: !!st, kind: st && st.kind, pin: !!process.env.QUIZ_TEACHER_PIN, fruits: FRUITS, pts: PTS });
  if (!st) return send(res, 503, { error: 'not_configured' });
  const now = Date.now();

  if (a === 'create') {
    if (process.env.QUIZ_TEACHER_PIN && String(body.pin || '') !== String(process.env.QUIZ_TEACHER_PIN) && !(await hubOk(body.tk))) return send(res, 403, { error: 'bad_pin' });
    const budget = Math.round(Math.min(10000, Math.max(10, Number(body.budget) || 100)));
    const minutes = Math.min(30, Math.max(1, Math.round(Number(body.minutes) || 5)));
    const step = Number(body.step) === 0.5 ? 1 : 2, mode = body.mode === 'teams' ? 'teams' : 'solo', nTeams = Math.min(4, Math.max(2, parseInt(body.nTeams, 10) || 2));
    for (let i = 0; i < 12; i++) {
      const code = code5(), host = crypto.randomBytes(16).toString('hex');
      const meta = { code, host, status: 'lobby', budget, minutes, step, mode, nTeams, prices: cleanPrices(body.prices), created: now, teams: [], teamOf: {}, pn: {} };
      const [ok] = await st.pipe([['SETNX', kMeta(code), JSON.stringify(meta)]]);
      if (ok === 1) { await st.pipe([['EXPIRE', kMeta(code), TTL]]); return send(res, 200, { room: code, host }); }
    }
    return send(res, 500, { error: 'no_code' });
  }

  const room = String(body.room || q.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (!room) return send(res, 400, { error: 'no_room' });
  if (a === 'state') { const r = await stateOf(st, room, String(q.pid || ''), String(q.host || '')); return send(res, r.status, r.body); }
  let meta = await loadMeta(st, room);
  if (!meta) return send(res, 404, { error: 'no_room' });

  if (a === 'join') {
    const name = normName(body.name);
    if (!name || name.length > 20) return send(res, 400, { error: 'bad_name' });
    const pid = name.toLowerCase();
    const [n] = await st.pipe([['HLEN', kP(room)]]);
    const [isNew] = await st.pipe([['HSETNX', kP(room), pid, JSON.stringify({ name, t: now })]]);
    if (isNew === 1 && meta.status !== 'lobby') { await st.pipe([['HDEL', kP(room), pid]]); return send(res, 409, { error: 'started' }); }
    if (isNew === 1 && n >= MAX_PLAYERS) { await st.pipe([['HDEL', kP(room), pid]]); return send(res, 409, { error: 'full' }); }
    if (isNew === 1) await st.pipe([['EXPIRE', kP(room), TTL]]);
    return send(res, 200, { room, pid, name, resumed: isNew !== 1, status: meta.status });
  }

  if (a === 'cart') {
    meta = await advance(st, meta);
    const pid = String(body.pid || ''), f = String(body.fruit || ''), d = parseInt(body.d, 10) > 0 ? 1 : -1, team = meta.teamOf[pid];
    if (!team || !FBY[f]) return send(res, 403, { error: 'no_player' });
    if (meta.status !== 'shop') return send(res, 200, { ok: false, reason: 'closed' });
    const [ordered] = await st.pipe([['HGET', kOrd(room), team]]);
    if (ordered) return send(res, 200, { ok: false, reason: 'ordered' });
    const u = d * meta.step, key = kCart(room, team);
    const [nv] = await st.pipe([['HINCRBY', key, f, u]]);
    if (nv < 0) { await st.pipe([['HINCRBY', key, f, -u]]); return send(res, 200, { ok: false, reason: 'zero' }); }
    const [cart] = await st.pipe([['HGETALL', key], ['EXPIRE', key, TTL]]);
    const items = cleanItems(toObj(cart)), total = totalFen(meta, items);
    if (d > 0 && total > meta.budget * 100) { await st.pipe([['HINCRBY', key, f, -u]]); return send(res, 200, { ok: false, reason: 'budget' }); }
    return send(res, 200, { ok: true });
  }

  if (a === 'checkout') {
    const pid = String(body.pid || ''), team = meta.teamOf[pid];
    if (!team) return send(res, 403, { error: 'no_player' });
    if (meta.status !== 'shop') return send(res, 200, { ok: false, reason: 'closed' });
    const [cart] = await st.pipe([['HGETALL', kCart(room, team)]]);
    if (!Object.keys(cleanItems(toObj(cart))).length) return send(res, 200, { ok: false, reason: 'empty' });
    const first = await makeOrder(st, meta, team, pid);
    await advance(st, meta);
    return send(res, 200, { ok: true, first });
  }

  if (a === 'guess') {
    meta = await advance(st, meta);
    const pid = String(body.pid || ''), team = meta.teamOf[pid];
    if (!team) return send(res, 403, { error: 'no_player' });
    if (meta.status !== 'reveal') return send(res, 200, { ok: false, reason: 'closed' });
    const g = {}, src = body.g || {};
    meta.teams.forEach(r => { if (r.id === team) return; const x = src[r.id] || {}; g[r.id] = { fav: FBY[x.fav] ? x.fav : null, dis: FBY[x.dis] ? x.dis : null }; });
    await st.pipe([['HSET', kGs(room), team, JSON.stringify(g)], ['EXPIRE', kGs(room), TTL]]);
    await advance(st, meta);
    return send(res, 200, { ok: true });
  }

  if (a === 'start' || a === 'reveal' || a === 'finish' || a === 'kick') {
    if (String(body.host || '') !== meta.host) return send(res, 403, { error: 'not_host' });
    if (a === 'kick') { if (meta.status === 'lobby') await st.pipe([['HDEL', kP(room), String(body.pid || '')]]); return send(res, 200, { ok: true }); }
    if (a === 'start') {
      if (meta.status !== 'lobby') return send(res, 200, { ok: true, status: meta.status });
      const [pl] = await st.pipe([['HGETALL', kP(room)]]); const all = toObj(pl);
      const skip = new Set((body.absent || []).map(String));
      const ids = Object.keys(all).filter(p => !skip.has(p));
      if (!ids.length) return send(res, 409, { error: 'no_players' });
      const mode = body.mode === 'teams' ? 'teams' : body.mode === 'solo' ? 'solo' : meta.mode;
      let n = Math.min(4, Math.max(2, parseInt(body.nTeams, 10) || meta.nTeams));
      meta.mode = mode; meta.pn = {}; ids.forEach(p => { meta.pn[p] = (pj(all[p]) || {}).name || p; });
      if (body.budget) meta.budget = Math.round(Math.min(10000, Math.max(10, Number(body.budget))));
      if (body.prices) meta.prices = cleanPrices(body.prices);
      if (body.minutes) meta.minutes = Math.min(30, Math.max(1, Math.round(Number(body.minutes))));
      if (body.step) meta.step = Number(body.step) === 0.5 ? 1 : 2;
      const groups = [];
      if (mode === 'teams') { n = Math.min(n, ids.length); for (let i = 0; i < n; i++) groups.push([]); shuffle(ids).forEach((p, i) => groups[i % n].push(p)); }
      else ids.forEach(p => groups.push([p]));
      meta.teams = groups.map((mem, i) => ({ id: 't' + (i + 1), name: mode === 'teams' ? TEAM_NAMES[i] : meta.pn[mem[0]], members: mem, missions: makeMissions(meta), fav: null, dis: null }));
      meta.teams.forEach(t => { const f = pick(FID); t.fav = f; t.dis = pick(FID.filter(x => x !== f)); t.members.forEach(p => { meta.teamOf[p] = t.id; }); });
      meta.status = 'shop'; meta.startedAt = now; meta.endAt = now + meta.minutes * 60000;
      await saveMeta(st, meta);
      await st.pipe([['HSET', kP(room), '_', '{}'], ['HDEL', kP(room), '_']]);
      for (const p of Object.keys(all)) if (!meta.teamOf[p]) await st.pipe([['HSET', kP(room), p, JSON.stringify(Object.assign(pj(all[p]) || {}, { out: true }))]]);
      return send(res, 200, { ok: true, status: 'shop', teams: meta.teams.length });
    }
    if (a === 'reveal') {
      if (meta.status === 'shop') { meta.endAt = now; await saveMeta(st, meta); meta = await advance(st, meta); }
      return send(res, 200, { ok: true, status: meta.status });
    }
    if (a === 'finish') {
      if (meta.status === 'reveal') { meta.status = 'final'; await saveMeta(st, meta); }
      return send(res, 200, { ok: true, status: meta.status });
    }
  }
  return send(res, 400, { error: 'bad_action' });
}

module.exports = async (req, res) => {
  try { await handle(req, res); }
  catch (e) { send(res, 500, { error: 'server', detail: String(e && e.message || e).slice(0, 200) }); }
};
module.exports._scoreAll = scoreAll; module.exports._makeMissions = makeMissions; module.exports.FRUITS = FRUITS;

async function hubOk(tk) { try { await require('./_auth.js').gate(require('./assess.js').lib.R, tk, 'games'); return true; } catch (e) { return false; } }   // phiên MIAO TEACHER HUB thay cho PIN
