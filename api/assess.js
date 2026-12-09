// MIAO ASSESSMENT — máy chủ thi (tách riêng khỏi game). Lưu ở Upstash Redis đang dùng cho MIAOQUIZ, mọi khoá bắt đầu bằng "as:".
// KHÔNG đặt đề / đáp án vào kho mã (repo công khai). Cô nạp đề bằng tệp .json ở /assessment/teacher.html.
// Đăng nhập cô: dùng mã PIN báo cáo sẵn có; máy chủ hỏi Apps Script (action=report) rồi lấy luôn danh sách học viên.
const crypto = require('crypto');
const SCRIPT_URL = process.env.ASSESS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxBd1PLGjQsQLbFWhf8cOatvqfm14HnUqXMX8qf0cckuWYq6h8EcBaIo2Yt0CU-kXI6rg/exec';
const MIN = 60000, GRACE = 10000, MAX_PHOTO = 700000, MAX_AUDIO = 900000;

/* ---------- lưu trữ ---------- */
const MEM = global.__asMem || (global.__asMem = new Map());
function mem(c) {
  const [op, k, ...a] = c, g = d => { if (!MEM.has(k)) MEM.set(k, d); return MEM.get(k); };
  switch (op) {
    case 'GET': return MEM.has(k) ? MEM.get(k) : null;
    case 'SET': if (a.includes('NX') && MEM.has(k)) return null; MEM.set(k, String(a[0])); return 'OK';
    case 'DEL': return MEM.delete(k) ? 1 : 0;
    case 'INCR': { const v = +(MEM.get(k) || 0) + 1; MEM.set(k, String(v)); return v; }
    case 'HINCRBY': { const m = g(new Map()), v = +(m.get(String(a[0])) || 0) + +a[1]; m.set(String(a[0]), String(v)); return v; }
    case 'EXPIRE': return 1;
    case 'HSET': { const m = g(new Map()); for (let i = 0; i < a.length; i += 2) m.set(String(a[i]), String(a[i + 1])); return 1; }
    case 'HSETNX': { const m = g(new Map()); if (m.has(a[0])) return 0; m.set(a[0], String(a[1])); return 1; }
    case 'HGET': return MEM.has(k) && MEM.get(k).has(a[0]) ? MEM.get(k).get(a[0]) : null;
    case 'HMGET': return a.map(f => MEM.has(k) && MEM.get(k).has(f) ? MEM.get(k).get(f) : null);
    case 'HKEYS': return MEM.has(k) ? [...MEM.get(k).keys()] : [];
    case 'HDEL': return MEM.has(k) && MEM.get(k).delete(a[0]) ? 1 : 0;
    case 'HGETALL': return MEM.has(k) ? [...MEM.get(k)].flat() : [];
    case 'RPUSH': return g([]).push(a[0]);
    case 'LRANGE': return (MEM.get(k) || []).slice();
    case 'SADD': { const st = MEM.get(k) || new Set(); let n = 0; for (const x of a) if (!st.has(String(x))) { st.add(String(x)); n++; } MEM.set(k, st); return n; }
    case 'HEXISTS': return (MEM.get(k) || new Map()).has(String(a[0])) ? 1 : 0;
    case 'SCARD': return (MEM.get(k) || new Set()).size;
    case 'SISMEMBER': return (MEM.get(k) || new Set()).has(String(a[0])) ? 1 : 0;
    case 'SMEMBERS': return [...(MEM.get(k) || new Set())];
    default: throw new Error('lệnh ' + op);
  }
}
async function R(...cmds) {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/$/, '');
  const tk = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !tk) { if (process.env.VERCEL) throw new E(503, 'Chưa cấu hình Redis.'); return cmds.map(mem); }
  const r = await fetch(url + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('redis ' + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error('redis: ' + x.error); return x.result; });
}
class E extends Error { constructor(s, m, x) { super(m); this.s = s; this.x = x; } }
const J = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const H = f => { const o = {}; for (let i = 0; i < (f || []).length; i += 2) o[f[i]] = f[i + 1]; return o; };
const HJ = f => { const o = H(f); for (const k in o) o[k] = J(o[k]); return o; };
const rnd = n => crypto.randomBytes(n).toString('hex');
const code = () => Array.from(crypto.randomBytes(5), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const norm = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const pidOf = (n, c) => 'st' + crypto.createHash('sha1').update(norm(n) + '|' + norm(c)).digest('hex').slice(0, 10);
const K = (s, x) => 'as:s:' + s + ':' + x;
const qsOf = ex => ex.sections.flatMap(s => s.groups.flatMap(g => g.qs.map(q => ({ q, g, s }))));
const num = (v, lo, hi) => { v = Number(v); if (!isFinite(v)) throw new E(400, 'Số không hợp lệ.'); return Math.min(hi, Math.max(lo, v)); };

/* ---------- đồng hồ phía máy chủ ---------- */
// Trả {phase: wait|run|paused|done, i, left, end, starts[]}. Phần nghe phát loa chung chỉ chuyển khi cô bấm hoặc hết giờ.
function clock(S, p, att, now) {
  if (p.reopen && now < p.reopen) return { phase: 'run', i: S.mins.length - 1, left: p.reopen - now, reopened: true };
  const live = p.mode === 'live';
  const start = live ? (p.claimed || p.free ? S.start : 0) : att.start;
  if (!start) return { phase: 'wait', i: -1, left: 0 };
  if (att.sub) return { phase: 'done', i: S.mins.length, left: 0, end: att.sub };
  let hard = live ? (S.ended || 0) : (p.closeAt || 0), paused = false, t = start;
  if (live && S.pausedAt && (!hard || S.pausedAt < hard)) { if (!hard) { now = S.pausedAt; paused = true; } }
  for (let i = 0; i < S.mins.length; i++) {
    let d = S.mins[i] * MIN + ((p.extra || {})[i] || 0);
    if (live) { d += ((S.extra || {})[i] || 0) + ((S.pauseMs || {})[i] || 0); }
    const adv = (live && S.kinds[i] === 'listen' && S.listen === 'class') ? (S.adv || {})[i] : (att.adv || {})[i];
    const full = t + d, fin = Math.min(adv || Infinity, full, hard || Infinity);
    if (now < fin) return { phase: paused ? 'paused' : 'run', i, left: Math.min(full, hard || Infinity) - now, prev: t };
    t = fin;
  }
  return { phase: 'done', i: S.mins.length, left: 0, end: t };
}
async function loadS(sid) { const [m] = await R(['GET', K(sid, 'meta')]); if (!m) throw new E(404, 'Không tìm thấy kỳ thi.'); return J(m); }
const saveS = S => R(['SET', K(S.id, 'meta'), JSON.stringify(S)]);
async function loadExam(S) { const [m] = await R(['GET', K(S.id, 'exam')]); return J(m); }
async function loadAtt(sid, pid) {
  const [a] = await R(['HGETALL', K(sid, 't:' + pid)]); const h = H(a), o = { start: +h.start || 0, sub: +h.sub || 0, seen: +h.seen || 0, adv: {}, ev: +h.ev || 0, late: h.late ? J(h.late) : null };
  for (const k in h) if (/^adv\d+$/.test(k)) o.adv[k.slice(3)] = +h[k]; return o;
}

/* ---------- quy tắc pinyin ----------
   Cách ghi: 今天{Jīntiān}真{zhēn}冷{lěng}。   Pinyin là dữ liệu đề (luôn hiện): （　）{=chá}
   Benchmark: theo 新版HSK（1-6级）考试结构与样题示例 (CTI, 12/2025). q = câu hỏi / bài đọc, o = đáp án / ngân hàng từ. Học viên không bật/tắt được.
   Lời thoại phần nghe không in trên đề. HSK 3–6 không in pinyin, riêng HSK 3 Viết phần 1 có pinyin ở chỗ trống (dạng {=…}). */
const N = {}, Q = { q: 1 }, O = { o: 1 }, QO = { q: 1, o: 1 };
const PINYIN = {
  1: { L1: N, L2: O, L3: N, L4: O, R1: Q, R2: QO, R3: QO, R4: QO },
  2: { L1: N, L2: N, L3: O, R1: Q, R2: QO, R3: QO, R4: QO, W1: Q, W2: Q },
  3: { L1: N, L2: N, L3: N, R1: N, R2: N, R3: N, W1: N, W2: N },
  4: { L1: N, L2: N, R1: N, R2: N, R3: N, W1: N, W2: N },
  5: { L1: N, L2: N, R1: N, R2: N, R3: N, W1: N, W2: N },
  6: { L1: N, L2: N, L3: N, R1: N, R2: N, R3: N, W1: N, W2: N }
};
const GAP = { '2W2': 1, '3W1': 1 };                                               // dạng viết chữ theo pinyin: bắt buộc có {=pinyin}
const MODE = { none: N, q: Q, o: O, all: QO };                                    // Mastery: cô chọn khi tạo kỳ thi, mặc định không pinyin
const pyRule = (ex, s, g) => s.part === 'A' ? (PINYIN[(ex.hsk || {}).level] || {})[g.fmt] || N : MODE[g.py] || N;
const hidePy = (r, show) => r && (show ? r : r.replace(/\{[^=][^{}]*\}/g, ''));
const plain = r => r.replace(/（[\s　]*）\{=([^{}]+)\}/g, '（$1）').replace(/\{[^{}]*\}/g, '');
const bare = r => /[\u4e00-\u9fff]/.test(String(r || '').replace(/[\u4e00-\u9fff]+\{[^{}]+\}/g, ''));   // còn chữ Hán thiếu pinyin
function syncPy(x, strict) {
  for (const s of x.sections) for (const g of s.groups) {
    if (g.textr) g.text = plain(g.textr);
    [...(g.bank || []), ...g.qs.flatMap(q => q.o || [])].forEach(o => { if (o.r) o.t = plain(o.r); });
    g.qs.forEach(q => { if (q.r) q.p = plain(q.r); });
    if (s.part !== 'A') continue;
    const lv = (x.hsk || {}).level, rule = (PINYIN[lv] || {})[g.fmt];
    if (!rule) { if (strict) throw new E(400, 'Đề này chưa theo quy tắc pinyin HSK 3.0 (' + g.title + '). Cô dùng tệp đề bản mới nhất.'); continue; }
    for (const q of g.qs) {
      if (rule.q && bare(q.r || q.p)) throw new E(400, 'Câu ' + q.id + ': câu hỏi HSK ' + lv + ' dạng ' + g.fmt + ' phải có pinyin cho mọi chữ Hán.');
      if (rule.o && (q.o || g.bank || []).some(o => !o.i && bare(o.r || o.t))) throw new E(400, 'Câu ' + q.id + ': đáp án HSK ' + lv + ' dạng ' + g.fmt + ' phải có pinyin cho mọi chữ Hán.');
      if (GAP[lv + g.fmt] && !/\{=[^{}]+\}/.test(q.r || '')) throw new E(400, 'Câu ' + q.id + ': phần viết chữ phải giữ pinyin ở chỗ trống.');
    }
  }
  return x;
}

/* ---------- đề gửi cho học viên: không đáp án, không lời thoại ---------- */
async function paper(ex, i) {
  const s = ex.sections[i], need = new Set(), opt = show => o => { if (o.i) need.add(o.i); return o.r ? { r: hidePy(o.r, show) } : { t: o.t, p: o.p, i: o.i }; };
  const groups = s.groups.map(g => ({ ...g, ru: pyRule(ex, s, g) })).map(g => ({ title: g.title, ...(g.textr ? { textr: hidePy(g.textr, g.ru.q) } : { text: g.text }), bank: g.bank && g.bank.map(opt(g.ru.o)), qs: g.qs.map(q => {
    if (q.img) need.add(q.img);
    return { id: q.id, t: q.t, ...(q.r ? { r: hidePy(q.r, g.ru.q) } : { p: q.p, pp: q.pp }), img: q.img, o: q.o && q.o.map(opt(g.ru.o)), w: q.w, wr: q.wr && q.wr.map(w => hidePy(w, g.ru.o)), pts: q.pts };
  }) })).filter(g => g.qs.length);
  const ids = [...need], imgs = {};
  if (ids.length) (await R(['HMGET', 'as:img', ...ids]))[0].forEach((v, k) => { imgs[ids[k]] = v; });
  return { i, name: s.name, kind: s.kind, part: s.part, groups, imgs };
}

/* ---------- chấm ---------- */
const han = s => String(s || '').replace(/[\s。，,.！!？?、·]/g, '');
function score(ex, ans, g) {
  g = g || {}; const it = {}, agg = () => ({ got: 0, max: 0, n: 0, ok: 0 });
  const out = { A: { nghe: agg(), doc: agg() }, B: agg(), sk: {}, les: {}, gram: {}, pending: 0, answered: 0, total: 0 };
  for (const { q, s } of qsOf(ex)) {
    const a = ans[q.id], has = a != null && a !== '' && !(Array.isArray(a) && !a.length); let got = 0, st;
    const man = (g.marks || {})[q.id];
    out.total++; if (has) out.answered++;
    if (man != null) { got = man; st = 'man'; }
    else if (!has) st = 'blank';
    else if (q.t === 'mc') { got = +a === q.a ? q.pts : 0; st = 'auto'; }
    else if (q.t === 'order') { const v = han((Array.isArray(a) ? a : []).map(k => q.w[k]).join('')); if (q.ok.some(x => han(x) === v)) { got = q.pts; st = 'auto'; } else st = (a.length < q.w.length) ? 'auto' : 'review'; }
    else if (q.t === 'text') { if (q.ok.some(x => han(x) === han(a))) { got = q.pts; st = 'auto'; } else st = 'review'; }
    else st = 'review';
    if (st === 'review') out.pending++;
    it[q.id] = { got, st };
    const add = o => { o.got += got; o.max += q.pts; o.n++; if (got === q.pts) o.ok++; };
    if (s.part === 'A') add(out.A[q.sk] || (out.A[q.sk] = agg())); else { add(out.B); if (q.b) add(out.les[q.b] = out.les[q.b] || agg()); if (q.g) add(out.gram[q.g] = out.gram[q.g] || agg()); }
    add(out.sk[q.sk] = out.sk[q.sk] || agg());
  }
  const pc = o => o.max ? Math.round(o.got / o.max * 100) : null;
  const bl = pc(out.A.nghe), bd = pc(out.A.doc);
  out.bench = bl == null || bd == null ? null : { nghe: bl, doc: bd, total: bl + bd, max: 200 };
  out.mastery = pc(out.B);
  const sp = g.speak && g.speak.s; out.speak = sp && sp.every(x => x != null) ? sp.reduce((x, y) => x + y, 0) : null;
  out.items = it; return out;
}
const speakPart = g => { const s = g && g.speak && g.speak.s; return s && s.every(x => x != null) ? { phatam: Math.round(s[0] / 25 * 100), khaungu: Math.round((s[3] + s[4]) / 35 * 100) } : {}; };

/* ---------- cô giáo ---------- */
// PIN của cô chỉ giữ ở máy chủ, mã hoá, hết hạn cùng phiên đăng nhập (12 giờ); dùng để Apps Script gửi email kết quả
const sk = () => crypto.createHash('sha256').update('miao-mail|' + (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || 'dev')).digest();
const sealPin = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sk(), iv), x = Buffer.concat([c.update(t, 'utf8'), c.final()]); return 'p1.' + Buffer.concat([iv, c.getAuthTag(), x]).toString('base64'); };
const unsealPin = v => { try { if (!/^p1\./.test(v || '')) return null; const b = Buffer.from(v.slice(3), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', sk(), b.slice(0, 12)); d.setAuthTag(b.slice(12, 28)); return Buffer.concat([d.update(b.slice(28)), d.final()]).toString('utf8'); } catch (e) { return null; } };
async function teacherLogin(b, ip) {
  if ((J((await R(['GET', 'ac:cfg']))[0]) || {}).owner) throw new E(410, 'MIAOCHINESE đã chuyển sang tài khoản giáo viên chung. Cô đăng nhập ở MIAO TEACHER HUB (/teacher/).', { hub: '/teacher/' });
  const fk = 'as:fail:' + ip, [f] = await R(['GET', fk]);
  if (+f >= 10) throw new E(429, 'Nhập sai quá nhiều lần. Cô thử lại sau 15 phút.');
  const r = await fetch(SCRIPT_URL + '?' + new URLSearchParams({ action: 'report', pin: String(b.pin || '') }));
  const j = await r.json().catch(() => null);
  if (!j) throw new E(502, 'Không đọc được danh sách học viên từ Google Sheet.');
  if (!j.ok) { await R(['INCR', fk], ['EXPIRE', fk, 900]); throw new E(403, 'Mã PIN không đúng.'); }
  const roster = (j.students || []).filter(s => s.inRoster !== false && !/^(nghỉ|nghi)$/i.test(norm(s.status))).map(s => ({ name: s.student, cls: s.cls, group: s.group || '' }));
  const tk = rnd(24); await R(['SET', 'as:tk:' + tk, sealPin(String(b.pin || '')), 'EX', 43200], ['SET', 'as:roster', JSON.stringify(roster)]);
  return { token: tk };
}
function checkExam(x) {
  if (!x || x.format !== 'miao-assess-1' || !/^[\w-]{3,60}$/.test(x.id || '') || !Array.isArray(x.sections)) throw new E(400, 'Tệp đề không đúng định dạng.');
  const seen = new Set();
  for (const { q, g } of qsOf(x)) {
    if (!/^[\w-]{1,20}$/.test(q.id || '') || seen.has(q.id)) throw new E(400, 'Trùng hoặc thiếu mã câu: ' + q.id); seen.add(q.id);
    const n = (q.o || g.bank || []).length;
    if (!['mc', 'order', 'text', 'open'].includes(q.t) || !(q.pts > 0)) throw new E(400, 'Câu ' + q.id + ' sai dạng hoặc điểm.');
    if (q.t === 'mc' && !(Number.isInteger(q.a) && q.a >= 0 && q.a < n)) throw new E(400, 'Câu ' + q.id + ' chưa có đáp án hợp lệ.');
    if ((q.t === 'order' || q.t === 'text') && !(q.ok && q.ok.length)) throw new E(400, 'Câu ' + q.id + ' thiếu đáp án.');
  }
  return x;
}

/* ---------- phiên bản đề ----------
   as:exam:{id} bản đang dùng; as:ver:{id} (số bản → đề); as:hist:{id} nhật ký. Kỳ thi đã tạo giữ bản chụp riêng nên không bao giờ bị đổi. */
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, canon(v[k])])) : v;
const sig = (q, g) => { const { st, src, ...c } = q; return sha(JSON.stringify(canon([c, g.bank, g.textr || g.text, g.fmt]))); };
const hist = (id, by, ver, m, x) => R(['RPUSH', 'as:hist:' + id, JSON.stringify({ t: Date.now(), by, ver, m, ...x })]);
function diff(a, b) {                                                             // a cũ → b mới
  const A = {}, B = {}; qsOf(a).forEach(e => { A[e.q.id] = e; }); qsOf(b).forEach(e => { B[e.q.id] = e; });
  return { changed: Object.keys(B).filter(k => A[k] && sig(A[k].q, A[k].g) !== sig(B[k].q, B[k].g)), added: Object.keys(B).filter(k => !A[k]), removed: Object.keys(A).filter(k => !B[k]) };
}
// Giữ trạng thái duyệt của câu không đổi; giữ câu cô đã tự sửa nếu bản mới không sửa câu đó; chỉ câu đổi/mới quay về chờ duyệt.
function merge(old, x, force, patch) {
  const O = {}, kept = []; if (old) qsOf(old).forEach(e => { O[e.q.id] = e; });
  for (const { q, g } of qsOf(x)) {
    const s = sig(q, g), o = O[q.id];
    if (o && sig(o.q, o.g) === s) q.st = o.q.st;
    else if (o && !force && o.q.src === s) { for (const k of Object.keys(q)) delete q[k]; Object.assign(q, o.q); kept.push(q.id); }
    else if (q.st !== 'pending' && q.st !== 'off') q.st = 'draft';
    q.src = patch && o && sig(o.q, o.g) === s ? o.q.src : s;
  }
  return kept;
}

/* ---------- âm thanh: lưu theo nội dung lời nghe, dùng chung giữa các bản đề; riêng tư trong Redis ----------
   as:au[k] = bản đang dùng (giọng AI phải có ok: cô đã duyệt), as:au[k#n] = bản mới chờ duyệt. Học viên và kỳ thi chỉ dùng bản đã duyệt. */
const V = require('./_voice.js'), AU = require('./_budget.js')({ R, E, J, H }), TU = require('./_tune.js');
const audKey = q => sha(JSON.stringify(q.tr)), lisQ = ex => qsOf(ex).filter(({ q }) => q.tr).map(e => e.q), good = m => !!m && (m.src !== 'gemini' || !!m.ok);
const pendOf = (A, k) => A[k + '#n'] ? k + '#n' : A[k] && !good(A[k]) ? k : null;
const chunks = (f, m) => Array.from({ length: m.n }, (_, i) => (m.c || f) + ':' + i);
// Bản bị thay hoặc bị bỏ được cất ở as:auv[k] để khôi phục: tối đa 6 bản, luôn giữ bản gốc (chưa chỉnh tốc độ) mới nhất
async function keepAud(f, m) { if (!m) return; const k = f.replace('#n', ''), [v] = await R(['HGET', 'as:auv', k]), L = J(v) || []; L.push({ ...m, c: m.c || f }); while (L.length > 6) { const b = L.map(x => !x.rate).lastIndexOf(true), i = L.findIndex((x, i) => i !== b); await R(...chunks('', L[i]).map(c => ['HDEL', 'as:auc', c])); L.splice(i, 1); } await R(['HSET', 'as:auv', k, JSON.stringify(L)], ['HDEL', 'as:au', f]); }
const readAud = async (f, m) => (await R(...chunks(f, m).map(c => ['HGET', 'as:auc', c]))).join(''), asks = q => q.tr.findIndex(t => /^问/.test(t[1])) > 0;
async function tuneAud(x, rate) {                                                 // chỉnh tốc độ từ bản gốc, không gọi API; bản mới chờ duyệt, bản cũ giữ nguyên
  const k = audKey(x.q), [a, b, v] = await R(['HGET', 'as:au', k], ['HGET', 'as:au', k + '#n'], ['HGET', 'as:auv', k]), cur = J(b) || J(a), o = [...(J(v) || []), J(a), J(b)].filter(m => m && m.src === 'gemini' && !m.rate).sort((p, q) => q.t - p.t)[0]; if (!o || !cur || cur.src !== 'gemini') return null; if (cur.rate === rate) return cur;
  const s = await TU.decode(Buffer.from((await readAud(k, o)).split(',').pop(), 'base64')), m = TU.tune(s.x, s.sr, rate, asks(x.q)), e = await V.encode(m), r = { cfg: o.cfg, rate, from: o.dur, dur: Math.round(m.dur * 10) / 10, lufs: m.lufs, clip: m.clip, gap: m.gap };
  await putAud(x.q, 'data:' + e.type + ';base64,' + e.buf.toString('base64'), 'gemini', r); return r;
}
const SAMPLE = { key: 'as:tune:20261208b', ex: 'final-16-22-A', rate: 1.18, ids: ['m2', 'm3'] };  // hai câu còn sót khi cô bấm áp dụng cho cả đề. Chạy một lần.
async function sample() {
  if (!(await R(['SET', SAMPLE.key, '1', 'NX']))[0]) return; const out = {}; try { for (const x of await audState(SAMPLE.ex)) if (SAMPLE.ids.includes(x.q.id)) { const r = await tuneAud(x, SAMPLE.rate); out[x.q.id] = r && [r.from, r.dur, r.lufs, r.gap].join(' '); } if (Object.keys(out).length) await hist(SAMPLE.ex, 'Hệ thống', undefined, 'Chỉnh mẫu tốc độ 1,18 cho ' + SAMPLE.ids.join(', ')); }
  catch (e) { out.error = String(e.message).slice(0, 200); await R(['DEL', SAMPLE.key]); } return out;
}
async function putAud(q, data, src, x) {                                          // giọng AI → chờ duyệt; bản cô tự thu → dùng ngay
  const k = audKey(q), f = src === 'gemini' ? k + '#n' : k, c = rnd(8), n = Math.ceil(data.length / 700000), [o] = await R(['HGET', 'as:au', f]); for (let i = 0; i < n; i++) await R(['HSET', 'as:auc', c + ':' + i, data.slice(i * 700000, (i + 1) * 700000)]);
  await keepAud(f, J(o)); await R(['HSET', 'as:au', f, JSON.stringify({ n, c, src, ...x, t: Date.now() })]);
}
async function getAud(exId, q, pend) {
  const k = audKey(q), [a, b, old] = await R(['HGET', 'as:au', k], ['HGET', 'as:au', k + '#n'], ['HGET', 'as:aud:' + exId, q.id]), A = { [k]: J(a), [k + '#n']: J(b) }, f = pend ? pendOf(A, k) : good(A[k]) ? k : null;
  if (!f) return pend ? null : old; return (await R(...chunks(f, A[f]).map(c => ['HGET', 'as:auc', c]))).join('');
}
async function audIds(ex) { const [a, o] = await R(['HGETALL', 'as:au'], ['HKEYS', 'as:aud:' + ex.id]), A = HJ(a); return lisQ(ex).filter(q => good(A[audKey(q)]) || o.includes(q.id)).map(q => q.id); }
async function moveAud(ex) { const [o] = await R(['HKEYS', 'as:aud:' + ex.id]); for (const q of lisQ(ex)) if (o.includes(q.id)) { const d = await getAud(ex.id, q); await putAud(q, d, 'co'); await R(['HDEL', 'as:aud:' + ex.id, q.id]); } }
const styleOf = (q, lv) => lv <= 2 ? V.STYLE.x : q.tr.length === 1 && !/[。？！，]/.test(q.tr[0][1]) ? V.STYLE.w : lv <= 4 ? V.STYLE.d : V.STYLE.l, lvOf = ex => (ex.hsk || {}).level || 1;
const cfgOf = (q, lv) => sha(V.MODEL + JSON.stringify(V.VOICE) + styleOf(q, lv)).slice(0, 12);
// Trạng thái từng câu nghe của mọi đề: need = chưa có bản nào. Đổi Style không tự tạo lại audio đề đã có. Câu trùng lời nghe chỉ tính một lần.
async function audState(one) {
  const [l, af] = await R(one ? ['GET', 'as:exam:' + one] : ['HKEYS', 'as:exams'], ['HGETALL', 'as:au']), A = HJ(af), exs = one ? [J(l)] : l.length ? (await R(...l.map(i => ['GET', 'as:exam:' + i]))).map(J) : [], seen = {}, out = [];
  for (const ex of exs.filter(Boolean)) { const [o] = await R(['HKEYS', 'as:aud:' + ex.id]), lv = lvOf(ex); for (const q of lisQ(ex)) { const k = audKey(q), cfg = cfgOf(q, lv), p = pendOf(A, k), m = A[k]; if (q.st === 'off' || seen[k]) continue; seen[k] = 1;
    const ok = good(m) || o.includes(q.id); out.push({ ex: ex.id, lv, q, try: k.slice(0, 16) + cfg, ok, pend: !!p, dur: (A[p || k] || {}).dur, au: A[p || k], need: !p && !ok, est: AU.est(q.tr, styleOf(q, lv)) }); } }
  return out;
}
async function makeAud(x, ms) {                                                   // tạo một câu, luôn lưu dạng chờ duyệt
  const lock = 'as:ttslock:' + audKey(x.q); if (!(await R(['SET', lock, '1', 'NX', 'EX', 70]))[0]) throw new E(409, 'Câu này đang được tạo.', { hold: 1, busy: 1 });
  try { await AU.once(x.try, async () => {
    const i = x.q.tr.findIndex(t => /^问/.test(t[1])), P = i > 0 ? [x.q.tr.slice(0, i), x.q.tr.slice(i)] : [x.q.tr], M = [], n = x.q.tr.reduce((s, t) => s + (t[1].match(/[一-鿿]/g) || []).length, 0), t0 = Date.now();
    for (const p of P) M.push(V.master(await AU.pay(p, styleOf(x.q, x.lv), ms && Math.max(10000, ms - (Date.now() - t0)))));
    const sr = M[0].sr, gap = Math.round(sr * 1.2), s = new Float32Array(M.reduce((t, p) => t + p.s.length + gap, -gap)); let at = 0; for (const p of M) { for (let k = 0; k < p.s.length; k++) s[at + k] = p.s[k] / 32767; at += p.s.length + gap; } const m = TU.tune(s, sr, 1, M.length > 1);
    if (m.dur < 0.25 || m.dur > Math.max(6, n * 1.6 + x.q.tr.length * 3)) throw new Error('Độ dài bất thường (' + m.dur.toFixed(1) + ' giây)');
    const e = await V.encode(m); await putAud(x.q, 'data:' + e.type + ';base64,' + e.buf.toString('base64'), 'gemini', { cfg: cfgOf(x.q, x.lv), dur: Math.round(m.dur * 10) / 10, lufs: m.lufs, clip: m.clip }); }); }
  finally { await R(['DEL', lock]); }
}

/* ---------- nạp đề tự động ----------
   Khoá X25519 dùng một lần do máy chủ tự sinh. tools/assess-push.js mã hoá đề bằng khoá công khai → api/_examdrop.js → máy chủ nạp dạng CHỜ DUYỆT → huỷ khoá.
   Chỉ người có quyền đẩy mã lên repo mới đặt được đề vào hộp thư; đường này chỉ tạo/cập nhật đề nháp, không duyệt, không đụng kỳ thi hay điểm. */
let DROP = []; try { DROP = require('./_examdrop.js'); } catch (e) {}
const kidOf = x => crypto.createHash('sha256').update(x).digest('hex').slice(0, 10);
const kdf = (priv, pub) => Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: priv, publicKey: pub }), '', 'miao-exam-drop', 32));
const pubKey = x => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x }, format: 'jwk' });
function seal(x, text) {
  const e = crypto.generateKeyPairSync('x25519'), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', kdf(e.privateKey, pubKey(x)), iv);
  const d = Buffer.concat([c.update(require('zlib').gzipSync(text, { level: 9 })), c.final()]); return { kid: kidOf(x), e: e.publicKey.export({ format: 'jwk' }).x, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), d: d.toString('base64') };
}
async function dropKey() {
  let [k] = await R(['GET', 'as:dropkey']);
  if (!k) { await R(['SET', 'as:dropkey', JSON.stringify(crypto.generateKeyPairSync('x25519').privateKey.export({ format: 'jwk' })), 'NX']); [k] = await R(['GET', 'as:dropkey']); } return J(k);
}
async function syncDrop(list) {
  const out = []; list = list || DROP; if (!list.length) return out;
  const [df] = await R(['HGETALL', 'as:dropdone']), done = HJ(df);
  for (const m of list) {
    const id = sha(m.d); if (done[id]) { out.push(done[id]); continue; }
    const [lock] = await R(['SET', 'as:droplock', '1', 'NX', 'EX', 60]); if (!lock) { out.push({ error: 'busy' }); continue; }
    try {
      const [k] = await R(['GET', 'as:dropkey']), key = J(k); if (!key || kidOf(key.x) !== m.kid) { out.push({ error: 'key_mismatch' }); continue; }
      const c = crypto.createDecipheriv('aes-256-gcm', kdf(crypto.createPrivateKey({ key, format: 'jwk' }), pubKey(m.e)), Buffer.from(m.iv, 'base64')); c.setAuthTag(Buffer.from(m.tag, 'base64'));
      const items = J(require('zlib').gunzipSync(Buffer.concat([c.update(Buffer.from(m.d, 'base64')), c.final()])).toString()), res = [];
      for (const i of items) if (i.patch) {                                          // chỉ gửi các câu cần sửa: ghép vào bản đang dùng
        const [cur] = await R(['GET', 'as:exam:' + i.id]); if (!cur) throw new Error('Không có đề ' + i.id); i.exam = J(cur); delete i.exam.rev; if (i.imgs) i.exam.imgs = i.imgs;
        for (const n of i.patch) { const e = qsOf(i.exam).find(e => e.q.id === n.id); if (!e) throw new Error('Không có câu ' + n.id); const { st, src, ...c } = n; Object.assign(e.q, c); }
      }
      items.forEach(i => syncPy(checkExam(i.exam), true));                          // sai một đề thì không nạp gì
      for (const i of items) res.push(await T._import(i.exam, { by: 'Claude', note: i.note, archive: i.archive, patch: !!i.patch }));
      const r = { t: Date.now(), res }; await R(['HSET', 'as:dropdone', id, JSON.stringify(r)], ['DEL', 'as:dropkey']); out.push(r);
    } catch (e) { out.push({ error: String(e.message).slice(0, 200) }); }
    finally { await R(['DEL', 'as:droplock']); }
  }
  return out;
}
// danh sách kỳ thi kèm mốc bắt đầu / kết thúc để lọc (Sắp diễn ra, Đang diễn ra, Đã kết thúc)
async function sesList(Sx, Ex) {
  const L = Object.values(Sx).filter(Boolean).sort((a, b) => b.created - a.created); if (!L.length) return [];
  const M = (await R(...L.map(x => ['GET', K(x.id, 'meta')]))).map(J);
  return L.map((x, i) => { const S = M[i] || {}, e = Ex[S.exam] || {}; return { ...x, start: S.start || 0, ended: S.ended || 0, test: !!S.test, arch: S.arch || 0, del: S.del || 0, level: x.level || e.level || '', hsk: x.hsk || (S.hsk || {}).level || '', exam: S.exam }; });
}
const G = {                                                                       // GET công khai: không có nội dung đề, đáp án hay dữ liệu học viên
  async key() { const k = await dropKey(); return { pub: k.x, kid: kidOf(k.x) }; },
  async sync() {
    const drop = await syncDrop(), [e] = await R(['HGETALL', 'as:exams']), exams = [], st = await audState();   // tạo audio: gọi /api/audio-run sau bước này
    for (const x of Object.values(HJ(e))) { const a = st.filter(s => s.ex === x.id); exams.push({ id: x.id, ver: x.ver, count: x.count, listening: a.length, audioApproved: a.filter(s => s.ok).length, audioPending: a.filter(s => s.pend).length, audioNeed: a.filter(s => s.need).length }); }
    return { drop, exams, versions: Object.fromEntries(await Promise.all(exams.map(async x => [x.id, (await R(['HKEYS', 'as:ver:' + x.id]))[0]]))) };
  }
};
const T = {
  async home() {
    await syncDrop();
    const [e, s, r, au] = await R(['HGETALL', 'as:exams'], ['HGETALL', 'as:sessions'], ['GET', 'as:roster'], ['HGETALL', 'as:au']), A = HJ(au);
    return { exams: Object.values(HJ(e)).map(x => ({ ...x, audio: (x.lis || []).filter(k => good(A[k])).length, pend: (x.lis || []).filter(k => pendOf(A, k)).length, lis: (x.lis || []).length })), tts: !!process.env.GEMINI_API_KEY, sessions: await sesList(HJ(s), HJ(e)), roster: J(r) || [] };
  },
  async import(b) {
    syncPy(checkExam(b.exam), true); const [old] = await R(['GET', 'as:exam:' + b.exam.id]);
    if (old && !b.replace) throw new E(409, 'Đề này đã có. Nạp lại sẽ tạo phiên bản cập nhật: chỉ câu thay đổi phải duyệt lại, kỳ thi đã tạo không đổi.', { exists: true });
    return { ok: true, ...(await T._import(b.exam, { by: 'Cô (nạp tệp)' })) };
  },
  // archive: chỉ cất vào lịch sử, không đụng bản đang dùng
  async _import(x, { by, note, archive, patch }) {
    const im = x.imgs || {}; delete x.imgs; const rev = Number(x.rev) || 0, [o] = await R(['GET', 'as:exam:' + x.id]), old = J(o), now = Date.now();
    const ks = Object.keys(im).filter(k => /^i[0-9a-f]{12}$/.test(k) && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(im[k]));
    for (let i = 0; i < ks.length; i += 10) await R(['HSET', 'as:img', ...ks.slice(i, i + 10).flatMap(k => [k, im[k]])]);
    if (archive) { merge(null, x, true); x.ver = rev; x.created = x.updated = now; const [n] = await R(['HSETNX', 'as:ver:' + x.id, String(rev), JSON.stringify(x)]); if (n) await hist(x.id, by, rev, note || 'Lưu vào lịch sử phiên bản'); return { id: x.id, archived: rev }; }
    if (old) await moveAud(old);
    const kept = merge(old, x, false, patch), d = old ? diff(old, x) : { changed: [], added: qsOf(x).map(e => e.q.id), removed: [] }, same = old && !d.changed.length && !d.added.length && !d.removed.length;
    x.ver = same && old.ver >= rev ? old.ver : Math.max(old ? old.ver + 1 : 1, rev); x.created = (old && old.created) || now; x.updated = now;
    if (old) await R(['HSETNX', 'as:ver:' + x.id, String(old.ver), o]);
    await R(['HSET', 'as:ver:' + x.id, String(x.ver), JSON.stringify(x)]); await T._put(x);
    await hist(x.id, by, x.ver, note || (old ? same ? 'Nạp lại, nội dung không đổi' : 'Cập nhật đề' : 'Tạo đề'), { ...(old ? d : {}), n: qsOf(x).length, kept });
    return { id: x.id, ver: x.ver, changed: d.changed.length, added: d.added.length, removed: d.removed.length, kept: kept.length };
  },
  async versions(b) { const [h, k] = await R(['LRANGE', 'as:hist:' + b.id, 0, -1], ['HKEYS', 'as:ver:' + b.id]); return { hist: h.map(J).reverse(), vers: k.map(Number).sort((x, y) => y - x) }; },
  async compare(b) {
    const [a, c] = await R(['HGET', 'as:ver:' + b.id, String(b.ver)], ['GET', 'as:exam:' + b.id]); if (!a || !c) throw new E(404, 'Không có phiên bản này.');
    const A = J(a), C = J(c), d = diff(A, C), f = (x, id) => { const e = qsOf(x).find(e => e.q.id === id); return e && { q: e.q, bank: e.g.bank, title: e.g.title }; };
    return { ver: A.ver, now: C.ver, ...d, rows: [...d.changed, ...d.added, ...d.removed].map(id => ({ id, old: f(A, id), cur: f(C, id) })) };
  },
  async restore(b) {
    const [a, c] = await R(['HGET', 'as:ver:' + b.id, String(b.ver)], ['GET', 'as:exam:' + b.id]); if (!a || !c) throw new E(404, 'Không có phiên bản này.');
    const x = J(a), old = J(c); await moveAud(old); merge(old, x, true); const d = diff(old, x); x.ver = old.ver + 1; x.created = old.created; x.updated = Date.now();
    await R(['HSETNX', 'as:ver:' + x.id, String(old.ver), c], ['HSET', 'as:ver:' + x.id, String(x.ver), JSON.stringify(x)]); await T._put(x); await hist(x.id, 'Cô', x.ver, 'Khôi phục từ bản ' + b.ver, d); return { ok: true, ver: x.ver };
  },
  async genaudio(b) { const x = (await audState(b.id)).find(x => x.q.id === b.q); if (!x) throw new E(404, 'Không có câu nghe này, hoặc câu trùng lời với câu khác trong đề.'); try { await makeAud(x); } catch (e) { if (e instanceof E) throw e; throw new E(502, String(e.message).slice(0, 300)); } await hist(b.id, 'Cô', undefined, 'Tạo giọng câu ' + b.q + ' (chờ duyệt)'); return { made: 1 }; },
  // Chỉnh tốc độ: b.q một câu, hoặc tất cả (gọi lại tới khi left = 0)
  async tune(b) {
    const rate = num(b.rate, 1, 1.4), end = Date.now() + 25000; let n = 0, left = 0; for (const x of (await audState(b.id)).filter(x => !b.q || x.q.id === b.q)) { if (!x.au || x.au.src !== 'gemini' || x.au.rate === rate) continue; if (Date.now() > end) { left++; continue; } if (await tuneAud(x, rate)) n++; }
    if (n) await hist(b.id, 'Cô', undefined, 'Chỉnh tốc độ ' + rate + ' cho ' + n + ' câu nghe (chờ duyệt)'); return { n, left };
  },
  async audback(b) {                                                            // khôi phục bản đã cất (b.t = thời điểm tạo) → chờ duyệt
    const x = (await audState(b.id)).find(x => x.q.id === b.q), k = x && audKey(x.q), [v] = await R(['HGET', 'as:auv', k || '']), L = J(v) || [], i = L.findIndex(m => m.t === b.t); if (i < 0) throw new E(404, 'Không có bản này.');
    const [m] = L.splice(i, 1), [o] = await R(['HGET', 'as:au', k + '#n'], ['HSET', 'as:auv', k, JSON.stringify(L)]); delete m.ok; if (o) await keepAud(k + '#n', J(o)); await R(['HSET', 'as:au', k + '#n', JSON.stringify({ ...m, ...(m.src === 'gemini' ? {} : { back: 1 }) })]); await hist(b.id, 'Cô', undefined, 'Khôi phục giọng cũ câu ' + b.q + ' (chờ duyệt)'); return { ok: true };
  },
  async audiook(b) {                                                            // duyệt: bản mới thay bản cũ. b.no = bỏ bản mới, hệ thống không tự tạo lại
    const st = (await audState(b.id)).filter(x => x.pend && (b.all || x.q.id === b.q)), [af] = await R(['HGETALL', 'as:au']), A = HJ(af); let n = 0;
    for (const x of st) { const k = audKey(x.q), f = pendOf(A, k), m = A[f]; n++; if (b.no) { await keepAud(f, m); await AU.tries.hold(x.try); continue; } if (f !== k && A[k]) await keepAud(k, A[k]); await R(['HSET', 'as:au', k, JSON.stringify({ ...m, c: m.c || f, ok: Date.now() })], ...(f === k ? [] : [['HDEL', 'as:au', f]])); }
    if (n) await hist(b.id, 'Cô', undefined, (b.no ? 'Bỏ ' : 'Duyệt ') + n + ' giọng đọc'); return { n };
  },
  async _put(x) {
    const c = { ok: 0, draft: 0, pending: 0, off: 0 }; qsOf(x).forEach(({ q }) => { c[q.st] = (c[q.st] || 0) + 1; });
    await R(['SET', 'as:exam:' + x.id, JSON.stringify(x)], ['HSET', 'as:exams', x.id, JSON.stringify({ id: x.id, title: x.title, level: x.level, created: x.created, updated: x.updated, lis: lisQ(x).filter(q => q.st !== 'off').map(q => audKey(q)), form: x.form, range: x.range, hsk: x.hsk, ver: x.ver, count: c, pg: x.sections.flatMap((s, i) => s.part === 'B' ? s.groups.map((g, j) => ({ k: i + ':' + j, title: g.title, py: !!(g.textr || g.qs.some(q => q.r || q.wr || (q.o || []).some(o => o.r))) })).filter(g => g.py) : []), mins: x.sections.map(s => ({ name: s.name, min: s.min, kind: s.kind })) })]);
    return { ok: true, id: x.id };
  },
  async exam(b) {
    const [m, af, vf] = await R(['GET', 'as:exam:' + b.id], ['HGETALL', 'as:au'], ['HGETALL', 'as:auv']), VS = HJ(vf); if (!m) throw new E(404, 'Không có đề.');
    const x = J(m), au = await audIds(x), A = HJ(af), ai = lisQ(x).filter(q => (A[audKey(q)] || {}).src === 'gemini').map(q => q.id), pend = lisQ(x).filter(q => pendOf(A, audKey(q))).map(q => q.id), ids = new Set(); qsOf(x).forEach(({ q, g }) => { [q.img, ...(q.o || []).map(o => o.i), ...(g.bank || []).map(o => o.i)].forEach(i => i && ids.add(i)); }); (x.speaking ? x.speaking.sets : []).forEach(s => s.img && ids.add(s.img));
    const imgs = {}, L = [...ids]; if (L.length) (await R(['HMGET', 'as:img', ...L]))[0].forEach((v, i) => { imgs[L[i]] = v; });
    const au1 = m => m && { t: m.t, rate: m.rate, dur: m.dur, src: m.src }, av = Object.fromEntries(lisQ(x).map(q => { const k = audKey(q); return [q.id, { cur: good(A[k]) ? au1(A[k]) : null, pend: au1(A[pendOf(A, k)]), old: (VS[k] || []).map(au1) }]; }));
    return { exam: x, imgs, audio: au, pend, av, ai, tts: !!process.env.GEMINI_API_KEY };
  },
  async review(b) {                                                             // duyệt / loại / sửa câu
    const [m] = await R(['GET', 'as:exam:' + b.id]); if (!m) throw new E(404, 'Không có đề.'); const x = J(m); if (b.edit) { await moveAud(x); await R(['HSETNX', 'as:ver:' + x.id, String(x.ver), m]); }
    for (const { q, g } of qsOf(x)) {
      if (b.all ? q.st === 'draft' : q.id === b.q) {
        if (b.edit) {
          const d = b.edit;
          for (const k of ['r', 'p', 'pp', 'model', 'ex']) if (typeof d[k] === 'string') q[k] = d[k].slice(0, 2000);
          if (d.o && q.o) q.o = q.o.map((o, i) => o.i ? o : { t: String((d.o[i] || o).t), p: (d.o[i] || o).p, ...((d.o[i] || o).r ? { r: String((d.o[i] || o).r) } : {}) });
          if (d.a != null) q.a = +d.a; if (d.ok) q.ok = d.ok.map(String).filter(Boolean);
          if (d.tr && q.tr) { q.tr = d.tr.map(t => [t[0] === 'm' ? 'm' : 'f', String(t[1])]); }
          q.st = 'draft';
        } else q.st = ['ok', 'off', 'draft'].includes(b.st) ? b.st : q.st;
      }
    }
    if (b.edit) { syncPy(checkExam(x)); x.ver++; x.updated = Date.now(); await R(['HSET', 'as:ver:' + x.id, String(x.ver), JSON.stringify(x)]); await hist(x.id, 'Cô', x.ver, 'Sửa câu ' + b.q, { changed: [b.q] }); }
    else await hist(x.id, 'Cô', x.ver, (b.st === 'ok' ? 'Duyệt ' : b.st === 'off' ? 'Loại ' : 'Đổi trạng thái ') + (b.all ? 'tất cả câu chờ duyệt' : 'câu ' + b.q));
    return T._put(x);
  },
  async audio(b) {
    if (!/^data:audio\/[\w.+-]+(;[^,]*)?;base64,[A-Za-z0-9+/=]+$/.test(b.data || '') || b.data.length > MAX_AUDIO) throw new E(400, 'Tệp âm thanh không hợp lệ hoặc quá lớn (tối đa khoảng 650 KB).');
    const q = lisQ(J((await R(['GET', 'as:exam:' + b.id]))[0]) || { sections: [] }).find(q => q.id === b.q); if (!q) throw new E(404, 'Không có câu nghe này.');
    await putAud(q, b.data, 'co'); const f = audKey(q) + '#n', [p] = await R(['HGET', 'as:au', f], ['HDEL', 'as:aud:' + b.id, b.q]); await keepAud(f, J(p)); return { ok: true };
  },
  async audioget(b) {
    if (b.t) { const q = lisQ(J((await R(['GET', 'as:exam:' + b.id]))[0]) || { sections: [] }).find(q => q.id === b.q), m = q && (J((await R(['HGET', 'as:auv', audKey(q)]))[0]) || []).find(m => m.t === b.t); return { data: m ? await readAud('', m) : null }; }
    const ex = b.sid ? await loadExam({ id: b.sid }) : J((await R(['GET', 'as:exam:' + b.id]))[0]), q = ex && lisQ(ex).find(q => q.id === b.q); return { data: q ? await getAud(b.id, q, !!b.pend) : null }; },
  async _needAudio(ex) { const k = await audIds(ex); return ex.sections.filter(s => s.kind === 'listen').flatMap(s => s.groups.flatMap(g => g.qs)).filter(q => !k.includes(q.id)).length; },
  async create(b) {
    const [m, rs] = await R(['GET', 'as:exam:' + b.id], ['GET', 'as:roster']); if (!m) throw new E(404, 'Không có đề.');
    const ex = J(m), left = qsOf(ex).filter(({ q }) => q.st === 'draft').length;
    if (left) throw new E(409, 'Còn ' + left + ' câu chưa duyệt. Cô duyệt hoặc loại hết rồi mới tạo kỳ thi.');
    ex.sections.forEach((s, i) => s.groups.forEach((g, j) => { if (s.part === 'B') g.py = MODE[(b.py || {})[i + ':' + j]] ? b.py[i + ':' + j] : 'none'; }));
    ex.sections.forEach(s => { s.groups.forEach(g => { g.qs = g.qs.filter(q => q.st === 'ok'); }); s.groups = s.groups.filter(g => g.qs.length); });
    const orig = ex.sections, keep = orig.map((s, i) => i).filter(i => orig[i].groups.length); ex.sections = keep.map(i => orig[i]);
    if (!ex.sections.length) throw new E(409, 'Đề không còn câu nào.');
    const listen = b.listen === 'own' ? 'own' : 'class', miss = await T._needAudio(ex);
    if (miss && listen === 'class' && !b.machine) throw new E(409, 'Còn ' + miss + ' câu nghe chưa có audio được duyệt. Cô duyệt audio trước, hoặc đồng ý dùng giọng máy của thiết bị cho các câu này.', { machine: miss });
    if (miss && listen === 'own') throw new E(409, 'Nghe cá nhân cần có âm thanh: còn ' + miss + ' câu chưa có bản được duyệt. Cô duyệt audio hoặc ghi âm ở trang duyệt đề, hoặc chọn phát loa chung.');
    const roster = J(rs) || [], want = new Set(b.pids || []), ps = roster.filter(r => want.has(pidOf(r.name, r.cls)));
    if (!ps.length) throw new E(400, 'Chưa chọn học viên.');
    const id = rnd(6); let room; for (let i = 0; i < 9 && !room; i++) { const c = code(); if ((await R(['SET', 'as:room:' + c, id, 'NX', 'EX', 172800]))[0]) room = c; }
    if (!room) throw new E(500, 'Không tạo được mã phòng, cô thử lại.');
    const S = { id, room, title: String(b.title || ex.title).slice(0, 120), exam: ex.id, ver: ex.ver, form: ex.form, range: ex.range, hsk: ex.hsk, machine: !!miss, cls: [...new Set(ps.map(p => p.cls))].join(', '), listen, mins: keep.map((k, i) => num((b.mins || [])[k] || orig[k].min, 1, 240)), kinds: ex.sections.map(s => s.kind), names: ex.sections.map(s => s.name), created: Date.now(), start: 0, ended: 0, test: !!b.test, ...(b.lt ? { lt: ltSan(b.lt) } : {}) };
    const cmds = [['SET', K(id, 'meta'), JSON.stringify(S)], ['SET', K(id, 'exam'), JSON.stringify(ex)], ['HSET', 'as:sessions', id, JSON.stringify({ id, title: S.title, cls: S.cls, created: S.created, n: ps.length, test: S.test, exam: ex.id, level: ex.level || '', hsk: (ex.hsk || {}).level })]];
    for (const p of ps) { const pid = pidOf(p.name, p.cls), key = rnd(12); cmds.push(['HSET', K(id, 'p'), pid, JSON.stringify({ pid, name: p.name, cls: p.cls, key, mode: 'live' })], ['SET', 'as:k:' + key, id + '|' + pid]); }
    await R(...cmds); await T._log(id, 'Tạo kỳ thi, ' + ps.length + ' học viên'); return { id };
  },
  _log: (id, m) => R(['RPUSH', K(id, 'log'), JSON.stringify({ t: Date.now(), m })]),
  async session(b) {
    const S = await loadS(b.sid), now = Date.now(), ex = b.full ? await loadExam(S) : null;
    const [pf, cf, gf, lg] = await R(['HGETALL', K(S.id, 'p')], ['HGETALL', K(S.id, 'claim')], ['HGETALL', K(S.id, 'g')], ['LRANGE', K(S.id, 'log'), 0, -1]);
    const P = Object.values(HJ(pf)), C = H(cf), G = HJ(gf), rows = [];
    const ar = P.length ? await R(...P.flatMap(p => [['HGETALL', K(S.id, 't:' + p.pid)], [b.full ? 'HGETALL' : 'HKEYS', K(S.id, 'a:' + p.pid)]])) : [];
    P.forEach((p, i) => {
      const h = H(ar[i * 2]), att = { start: +h.start || 0, sub: +h.sub || 0, adv: {} }; for (const k in h) if (/^adv\d+$/.test(k)) att.adv[k.slice(3)] = +h[k];
      p.claimed = !!C[p.pid]; const c = clock(S, p, att, now), row = { ...p, clock: c, seen: +h.seen || 0, ready: !!h.ready, ev: +h.ev || 0, late: h.late ? Object.keys(J(h.late)).length : 0, n: b.full ? 0 : ar[i * 2 + 1].length, g: G[p.pid] || {} };
      if (b.full) { const an = HJ(ar[i * 2 + 1]); row.n = Object.keys(an).length; row.res = c.phase === 'done' && row.n ? score(ex, an, G[p.pid]) : null; row.st = rowSt(ex, row); row.need = row.res ? needOf(ex, row.res, row.g) : []; row.used = c.end ? c.end - (p.mode === 'live' ? S.start : att.start) : 0; }
      rows.push(row);
    });
    return { S, now, rows, log: lg.map(J), total: ex ? qsOf(ex).length : undefined };
  },
  async control(b) {
    const S = await loadS(b.sid), now = Date.now(), i = Number(b.i) || 0; let m;
    if (b.do === 'start') { if (S.start) return { ok: true }; S.start = now; m = 'Bắt đầu thi'; }
    else if (b.do === 'pause') { if (!S.start || S.pausedAt || S.ended) return { ok: true }; S.pausedAt = now; m = 'Tạm dừng'; }
    else if (b.do === 'resume') {
      if (!S.pausedAt) return { ok: true };
      // Lùi mốc: coi như cả phòng bắt đầu muộn hơn đúng khoảng tạm dừng (kể cả mốc chuyển phần đã ghi).
      const d = now - S.pausedAt, [cf] = await R(['HGETALL', K(S.id, 'claim')]); S.start += d; for (const k in S.adv || {}) S.adv[k] += d; delete S.pausedAt;
      const ps = Object.keys(H(cf)), hs = ps.length ? await R(...ps.map(p => ['HGETALL', K(S.id, 't:' + p)])) : [], c = [];
      hs.forEach((f, j) => { const h = H(f); if (h.start) return; for (const k in h) if (/^adv\d+$/.test(k)) c.push(['HSET', K(S.id, 't:' + ps[j]), k, +h[k] + d]); }); if (c.length) await R(...c);
      m = 'Tiếp tục (dừng ' + Math.round(d / 1000) + ' giây)';
    }
    else if (b.do === 'next') { if (S.pausedAt) throw new E(409, 'Phòng đang tạm dừng.'); S.adv = S.adv || {}; if (!S.adv[i]) S.adv[i] = now; m = 'Kết thúc sớm: ' + S.names[i]; }
    else if (b.do === 'extend') {
      const ms = num(b.min, 1, 120) * MIN;
      if (b.pid) { const p = await T._p(S, b.pid); const att = await loadAtt(S.id, b.pid); const [cl] = await R(['HGET', K(S.id, 'claim'), b.pid]); p.claimed = !!cl; const c = clock(S, p, att, now); delete p.claimed;
        if (c.phase === 'wait') throw new E(409, 'Học viên này chưa bắt đầu làm bài.');
        if (c.phase === 'done' || c.reopened) { p.reopen = Math.max(now, p.reopen || 0) + ms; await R(['HDEL', K(S.id, 't:' + b.pid), 'sub']); m = 'Mở lại phần cuối ' + b.min + ' phút cho ' + p.name; }
        else { p.extra = p.extra || {}; p.extra[c.i] = (p.extra[c.i] || 0) + ms; if (p.closeAt) p.closeAt += ms; m = 'Gia hạn ' + b.min + ' phút cho ' + p.name; }
        await T._sp(S, p); await T._log(S.id, m); return { ok: true }; }
      if (!S.start || S.ended || !(i >= 0 && i < S.mins.length)) throw new E(409, 'Kỳ thi không ở trạng thái đang làm.');
      S.extra = S.extra || {}; S.extra[i] = (S.extra[i] || 0) + ms; m = 'Gia hạn cả lớp ' + b.min + ' phút: ' + S.names[i];
    }
    else if (b.do === 'machine') { S.machine = true; m = 'Cô đồng ý dùng giọng máy của thiết bị cho câu nghe thiếu audio'; }
    else if (b.do === 'lock') { S.locked = !S.locked; m = S.locked ? 'Khoá phòng' : 'Mở khoá phòng'; }
    else if (b.do === 'end') { if (!S.ended) S.ended = S.pausedAt || now; m = 'Kết thúc phần thi trên lớp'; }
    else if (b.do === 'release') { const p = await T._p(S, b.pid), old = p.key; p.key = rnd(12); p.free = true; await R(['HDEL', K(S.id, 'claim'), b.pid], ['DEL', 'as:k:' + old], ['SET', 'as:k:' + p.key, S.id + '|' + p.pid]); await T._sp(S, p); await T._log(S.id, 'Cho ' + p.name + ' vào lại bằng thiết bị khác'); return { ok: true }; }
    else throw new E(400, 'Lệnh không hợp lệ.');
    await saveS(S); await T._log(S.id, m); return { ok: true };
  },
  async _p(S, pid) { const [v] = await R(['HGET', K(S.id, 'p'), String(pid)]); if (!v) throw new E(404, 'Không thấy học viên trong kỳ thi.'); return J(v); },
  _sp: (S, p) => R(['HSET', K(S.id, 'p'), p.pid, JSON.stringify(p)]),
  async assign(b) {
    const S = await loadS(b.sid), ex = await loadExam(S), o = Date.parse(b.openAt), c = Date.parse(b.closeAt), tot = S.mins.reduce((x, y) => x + y, 0) * MIN;
    if (!(c > o) || c < Date.now()) throw new E(400, 'Thời gian mở / hết hạn chưa đúng.'); if (c - o < tot && !b.allowLate) throw new E(400, 'Khoảng mở bài ngắn hơn thời lượng làm bài.');
    const miss = await T._needAudio(ex); if (miss) throw new E(409, 'Thi tại nhà cần âm thanh phần nghe: còn ' + miss + ' câu chưa có bản được duyệt. Cô duyệt audio hoặc ghi âm ở trang duyệt đề trước.');
    const [rs, cf] = await R(['GET', 'as:roster'], ['HGETALL', K(S.id, 'claim')]), C = H(cf); let n = 0; const skip = [];
    for (const pid of b.pids || []) {
      let p; try { p = await T._p(S, pid); } catch (e) { const r = (J(rs) || []).find(r => pidOf(r.name, r.cls) === pid); if (!r) continue; p = { pid, name: r.name, cls: r.cls, key: rnd(12) }; await R(['SET', 'as:k:' + p.key, S.id + '|' + pid]); }
      const att = await loadAtt(S.id, pid); if (att.start || (p.mode === 'live' && (C[pid] || p.free) && S.start)) { skip.push(p.name); continue; }
      Object.assign(p, { mode: 'assigned', openAt: o, closeAt: c, allowLate: !!b.allowLate }); await T._sp(S, p); n++;
    }
    await T._log(S.id, 'Giao bài tại nhà cho ' + n + ' học viên'); return { n, skip };
  },
  async work(b) {
    const S = await loadS(b.sid), ex = await loadExam(S), p = await T._p(S, b.pid), [a, g, ph] = await R(['HGETALL', K(S.id, 'a:' + p.pid)], ['HGET', K(S.id, 'g'), p.pid], ['HGETALL', K(S.id, 'ph:' + p.pid)]), an = HJ(a), att = await loadAtt(S.id, p.pid);
    const ids = new Set(); qsOf(ex).forEach(({ q, g }) => [q.img, ...(q.o || g.bank || []).map(o => o.i)].forEach(i => i && ids.add(i))); ((ex.speaking || {}).sets || []).forEach(s => s.img && ids.add(s.img));
    const L = [...ids], imgs = {}; if (L.length) (await R(['HMGET', 'as:img', ...L]))[0].forEach((v, i) => { imgs[L[i]] = v; });
    return { S, p, exam: ex, ans: an, g: J(g) || {}, photos: H(ph), late: att.late, res: score(ex, an, J(g)), imgs };
  },
  async late(b) { const att = await loadAtt(b.sid, b.pid); if (att.late) { const k = Object.keys(att.late); await R(...k.map(q => ['HSET', K(b.sid, 'a:' + b.pid), q, JSON.stringify(att.late[q])]), ['HDEL', K(b.sid, 't:' + b.pid), 'late']); await T._log(b.sid, 'Chấp nhận ' + k.length + ' câu gửi muộn do mất mạng'); } return { ok: true }; },
  async grade(b) {
    const S = await loadS(b.sid), p = await T._p(S, b.pid), ex = await loadExam(S), g = b.g || {}, [old] = await R(['HGET', K(S.id, 'g'), p.pid]), o = J(old) || {}, by = {}; qsOf(ex).forEach(({ q }) => { by[q.id] = q; });
    if (g.marks) { o.marks = {}; for (const k in g.marks) if (by[k] && g.marks[k] !== '' && g.marks[k] != null) o.marks[k] = num(g.marks[k], 0, by[k].pts); }
    if (g.speak) o.speak = { set: String(g.speak.set || ''), s: [25, 20, 20, 20, 15].map((m, i) => (g.speak.s || [])[i] === '' || (g.speak.s || [])[i] == null ? null : num(g.speak.s[i], 0, m)), err: (g.speak.err || []).slice(0, 4).map(x => String(x).slice(0, 600)) };
    for (const k of ['level', 'comment', 'strong', 'weak', 'next', 'place']) if (typeof g[k] === 'string') o[k] = g[k].slice(0, 1500);
    if (o.pub) o.upd = Date.now();                                             // sửa sau khi công bố: học viên thấy thông báo kết quả đã cập nhật
    await R(['HSET', K(S.id, 'g'), p.pid, JSON.stringify(o)]); return { ok: true };
  },
  async publish(b) {
    const S = await loadS(b.sid), p = await T._p(S, b.pid), ex = await loadExam(S), [a, g, cl] = await R(['HGETALL', K(S.id, 'a:' + p.pid)], ['HGET', K(S.id, 'g'), p.pid], ['HGET', K(S.id, 'claim'), p.pid]), o = J(g) || {}, an = HJ(a);
    if (b.on) {
      p.claimed = !!cl; if (clock(S, p, await loadAtt(S.id, p.pid), Date.now()).phase !== 'done') throw new E(409, 'Học viên chưa nộp bài.');
      if (!Object.keys(an).length) throw new E(409, 'Bài không có câu trả lời nào. Có thể do lỗi kỹ thuật, cô kiểm tra trước; hệ thống không tự chấm 0.');
      const r = score(ex, an, o), miss = needOf(ex, r, o);
      if (miss.length && !b.partial) throw new E(409, 'Chưa đủ: ' + miss.join(', ') + '.', { partial: true });
      if (o.pub) o.upd = Date.now(); else o.pubAt = Date.now(); o.pub = miss.length ? 'partial' : 'full';
    } else delete o.pub;
    await R(['HSET', K(S.id, 'g'), p.pid, JSON.stringify(o)]); await T._log(S.id, (b.on ? 'Công bố kết quả: ' : 'Thu hồi kết quả: ') + p.name); return { ok: true, pub: o.pub || null };
  },
  async analysis(b) {
    const S = await loadS(b.sid), ex = await loadExam(S), d = await T.session({ sid: b.sid, full: 1 }), rs = d.rows.filter(r => r.res);
    return { n: rs.length, items: qsOf(ex).map(({ q, s, g }) => ({ id: q.id, part: s.part, b: q.b, g: q.g, title: g.title, p: q.p || (q.tr || []).map(t => t[1]).join(' '), key: q.t === 'mc' ? ((q.o || g.bank)[q.a].t || 'hình ' + 'ABCDE'[q.a]) : (q.ok || [q.model])[0], ok: rs.filter(r => r.res.items[q.id].got === q.pts).length, wait: rs.filter(r => r.res.items[q.id].st === 'review').length })) };
  },
  async backup(b) { const S = await loadS(b.sid), d = await T.session({ sid: b.sid, full: 1 }), ex = await loadExam(S), out = []; for (const r of d.rows) { const [a] = await R(['HGETALL', K(S.id, 'a:' + r.pid)]); const { key, ...x } = r; out.push({ ...x, ans: HJ(a) }); } return { S, exam: ex, rows: out, log: d.log }; }
};

/* ---------- học viên ---------- */
async function me(k) {
  if (!/^[0-9a-f]{24}$/.test(k || '')) throw new E(401, 'Link không hợp lệ.');
  const [v] = await R(['GET', 'as:k:' + k]); if (!v) throw new E(401, 'Phiên này đã được chuyển sang thiết bị khác hoặc không còn hiệu lực.');
  const [sid, pid] = v.split('|'), S = await loadS(sid); if (S.del) throw new E(410, 'Kỳ thi này đã được giáo viên xoá.'); const [pv, cl] = await R(['HGET', K(sid, 'p'), pid], ['HGET', K(sid, 'claim'), pid]), p = J(pv); p.claimed = !!cl;
  return { S, p, att: await loadAtt(sid, pid) };
}
const U = {
  async join(b) {
    const room = String(b.room || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), [sid] = await R(['GET', 'as:room:' + room]); if (!sid) throw new E(404, 'Không thấy phòng thi này. Em kiểm tra lại mã.');
    const S = await loadS(sid); if (S.ended) throw new E(409, 'Kỳ thi trên lớp đã kết thúc.');
    const [pf] = await R(['HGETALL', K(sid, 'p')]), p = Object.values(HJ(pf)).find(p => norm(p.name) === norm(b.name) && norm(p.cls) === norm(b.cls));
    if (!p) throw new E(403, 'Tên và lớp này không có trong danh sách dự thi. Em gõ đúng họ tên như khi vào web ôn tập, hoặc báo cô.');
    if (p.mode !== 'live') throw new E(409, 'Em được giao bài làm tại nhà. Em mở link riêng cô đã gửi nhé.');
    const [cl] = await R(['HGET', K(sid, 'claim'), p.pid]); if (S.locked && !cl && !p.free) throw new E(409, 'Phòng thi đã khoá. Em báo cô nhé.');
    const [ok] = await R(['HSETNX', K(sid, 'claim'), p.pid, Date.now()]); if (!ok) throw new E(409, 'Tên này đã vào phòng ở một thiết bị khác. Nếu là em, nhờ cô bấm “Cho vào lại”.');
    return { key: p.key };
  },
  async state(b) {
    const { S, p, att } = await me(b.k), now = Date.now(), c = clock(S, p, att, now);
    const cm = [['HSET', K(S.id, 't:' + p.pid), 'seen', now, ...(b.ready ? ['ready', 1] : []), ...(b.ev ? ['ev', att.ev + 1] : [])]]; await R(...cm);
    if (p.mode === 'live' && !p.claimed && !S.start) await R(['HSETNX', K(S.id, 'claim'), p.pid, now]);
    const tot = S.mins.reduce((x, y) => x + y, 0) * MIN;
    const out = { now, title: S.title, range: S.range, name: p.name, cls: p.cls, mode: p.mode, listen: p.mode === 'live' ? S.listen : 'own', secs: S.names.map((n, i) => ({ name: n, min: S.mins[i], kind: S.kinds[i] })), phase: c.phase, i: c.i, left: c.left, openAt: p.openAt, closeAt: p.closeAt };
    if (p.mode === 'assigned' && c.phase === 'wait') out.can = now < p.openAt ? 'early' : now >= p.closeAt ? 'over' : (now + tot > p.closeAt && !p.allowLate) ? 'short' : 'ok';
    if (p.mode === 'live' && c.phase === 'wait' && S.ended) out.absent = true;
    if (c.phase === 'run' && b.have !== c.i) { const ex = await loadExam(S); out.paper = await paper(ex, c.i); const [a, ph] = await R(['HGETALL', K(S.id, 'a:' + p.pid)], ['HKEYS', K(S.id, 'ph:' + p.pid)]); out.ans = HJ(a); out.photos = ph; }
    if (c.phase === 'done') { const [g] = await R(['HGET', K(S.id, 'g'), p.pid]); out.pub = (J(g) || {}).pub || null; }
    if (p.mode === 'live' && S.listen === 'class' && S.kinds[c.i] === 'listen' && (c.phase === 'run' || c.phase === 'paused')) { const [v] = await R(['GET', K(S.id, 'lq')]), q = J(v); if (q && q.i === c.i) out.lq = { no: q.no, of: q.of, ph: q.ph, left: q.left ? Math.max(0, q.left - (now - q.at)) : 0 }; }
    return out;
  },
  async begin(b) {
    const { S, p } = await me(b.k), s = await U.state({ k: b.k, have: -9 }); if (p.mode !== 'assigned') throw new E(409, 'Em chờ cô bắt đầu nhé.');
    if (s.phase === 'wait') { if (s.can !== 'ok') throw new E(409, 'Hiện chưa thể bắt đầu bài thi.'); await R(['HSETNX', K(S.id, 't:' + p.pid), 'start', Date.now()]); } return { ok: true };
  },
  async save(b) {
    const { S, p, att } = await me(b.k), now = Date.now(), ex = await loadExam(S), c = clock(S, p, att, now), c0 = clock(S, p, { ...att, sub: 0 }, now - GRACE);
    const cur = new Set(), ok = [], late = {}; [c, c0].forEach(x => { if (x.phase === 'run' || x.phase === 'paused') (ex.sections[x.i] || { groups: [] }).groups.forEach(g => g.qs.forEach(q => cur.add(q.id))); }); if (att.sub) cur.clear();
    const all = {}; qsOf(ex).forEach(({ q }) => { all[q.id] = q; });
    for (const id in b.ans || {}) { const q = all[id]; let v = b.ans[id]; if (!q) continue;
      if (q.t === 'mc') { v = Number(v); if (!Number.isInteger(v) || v < 0 || v > 9) continue; } else if (q.t === 'order') { if (!Array.isArray(v) || new Set(v).size !== v.length || v.some(x => !(Number.isInteger(x) && x >= 0 && x < q.w.length))) continue; } else v = String(v).slice(0, 2000);
      if (cur.has(id)) ok.push(id, JSON.stringify(v)); else late[id] = v; }
    const cm = []; if (ok.length) cm.push(['HSET', K(S.id, 'a:' + p.pid), ...ok]);
    if (Object.keys(late).length && !att.sub && c.phase !== 'wait') cm.push(['HSET', K(S.id, 't:' + p.pid), 'late', JSON.stringify({ ...(att.late || {}), ...late })]);
    if (cm.length) await R(...cm); return { saved: ok.filter((x, i) => !(i % 2)), late: Object.keys(late), phase: c.phase, i: c.i, left: c.left };
  },
  async photo(b) {
    const { S, p, att } = await me(b.k), ex = await loadExam(S), e = qsOf(ex).find(x => x.q.id === b.q), open = [0, GRACE].some(d => { const c = clock(S, p, att, Date.now() - d); return (c.phase === 'run' || c.phase === 'paused') && e && ex.sections[c.i] === e.s; });
    if (att.sub || !open || e.q.t !== 'open') throw new E(409, 'Phần này đã hết giờ.');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.data || '') || b.data.length > MAX_PHOTO) throw new E(400, 'Ảnh không hợp lệ hoặc quá lớn.');
    const [old] = await R(['HGET', K(S.id, 'a:' + p.pid), b.q]); await R(['HSET', K(S.id, 'ph:' + p.pid), b.q, b.data], ['HSET', K(S.id, 'a:' + p.pid), b.q, JSON.stringify(J(old) || '[ảnh]')]); return { ok: true };
  },
  async advance(b) {
    const { S, p, att } = await me(b.k), now = Date.now(), c = clock(S, p, att, now); if (c.phase !== 'run' || c.i !== b.i) return { ok: true };
    const last = c.i === S.mins.length - 1; if (!last && p.mode === 'live' && S.kinds[c.i] === 'listen' && S.listen === 'class') throw new E(409, 'Phần nghe do cô điều khiển.');
    if (last) { if (p.reopen) { const q = await T._p(S, p.pid); delete q.reopen; await T._sp(S, q); } await R(['HSETNX', K(S.id, 't:' + p.pid), 'sub', now]); } else await R(['HSETNX', K(S.id, 't:' + p.pid), 'adv' + c.i, now]);
    return { ok: true };
  },
  async sound(b) {
    const { S, p, att } = await me(b.k), ex = await loadExam(S), c = clock(S, p, att, Date.now()), e = qsOf(ex).find(x => x.q.id === b.q);
    if (c.phase !== 'run' || !e || ex.sections[c.i] !== e.s || (p.mode === 'live' && S.listen === 'class')) throw new E(409, 'Chưa tới phần nghe này.');
    const d = await getAud(S.exam, e.q); if (!d) throw new E(404, 'Thiếu âm thanh, em báo cô nhé.'); return { data: d };
  },
  async result(b) {
    const { S, p, att } = await me(b.k), [a, gv] = await R(['HGETALL', K(S.id, 'a:' + p.pid)], ['HGET', K(S.id, 'g'), p.pid]), g = J(gv) || {}; if (!g.pub) throw new E(403, 'Cô chưa công bố kết quả.');
    return report(S, p, await loadExam(S), HJ(a), g, att, S.show);
  }
};
function report(S, p, ex, an, g, att, show) {
  const r = score(ex, an, g); return { cnt: tally(ex, r), wrong: show ? wrongOf(ex, an, r) : undefined, show: !!show, upd: g.upd || 0, title: S.title, name: p.name, cls: p.cls, code: p.pid, date: (p.mode === 'live' ? S.start : att.start) || S.created, range: S.range, mode: p.mode, hsk: S.hsk, bench: r.bench, mastery: r.mastery, pending: r.pending, speak: r.speak, sk: r.sk, sp: speakPart(g), les: r.les, gram: r.gram, pub: g.pub, level: g.level, comment: g.comment, strong: g.strong, weak: g.weak, next: g.next, place: g.place, err: (g.speak || {}).err };
}
T.report = async b => { const w = await T.work(b); return report(w.S, w.p, w.exam, w.ans, w.g, await loadAtt(b.sid, b.pid), w.S.show); };

/* ---------- kết quả: trạng thái chấm, số câu đúng sai, câu sai kèm giải thích ---------- */
function needOf(ex, r, g) { const m = []; if (r.pending) m.push(r.pending + ' câu chờ chấm'); if (ex.speaking && r.speak == null) m.push('chưa có điểm nói'); if (!(g || {}).level) m.push('chưa xác nhận trình độ'); return m; }
// wait: chưa làm · run: đang làm · empty: nộp trống · todo: chưa chấm · grading: đang chấm · ready: đã chấm, chờ công bố · pub: đã công bố
function rowSt(ex, r) {
  const c = r.clock; if (c.phase !== 'done') return c.phase === 'wait' ? 'wait' : 'run'; if (!r.n) return 'empty'; const g = r.g || {}; if (g.pub) return 'pub';
  if (r.res && !needOf(ex, r.res, g).length) return 'ready'; return (g.marks && Object.keys(g.marks).length) || g.speak || g.level || g.comment ? 'grading' : 'todo';
}
function tally(ex, r) { const o = { ok: 0, wrong: 0, blank: 0, wait: 0, total: 0 }; for (const { q } of qsOf(ex)) { const it = r.items[q.id]; o.total++; if (it.st === 'review') o.wait++; else if (it.st === 'blank') o.blank++; else if (it.got >= q.pts) o.ok++; else o.wrong++; } o.acc = o.total ? Math.round(o.ok / o.total * 100) : 0; return o; }
const unpy = t => plain(String(t || ''));
const optT = (q, g, i) => { const o = (q.o || g.bank || [])[i]; return o == null ? '' : 'ABCDEFGH'[i] + (o.t ? '. ' + unpy(o.t) : ' (hình)'); };
function wrongOf(ex, an, r) {
  const out = []; ex.sections.forEach(s => { let n = 0; s.groups.forEach(g => g.qs.forEach(q => { n++; const it = r.items[q.id], a = an[q.id]; if (!it || it.st === 'review' || it.got >= q.pts) return;
    const ans = a == null || a === '' ? '' : q.t === 'mc' ? optT(q, g, +a) : q.t === 'order' ? (Array.isArray(a) ? a.map(k => q.w[k]).join('') : '') : String(a);
    out.push({ sec: s.name, no: n, q: unpy(q.r) || q.p || '', tr: s.kind === 'listen' && q.tr ? q.tr.map(t => t[1]).join(' ') : undefined, ans, key: q.t === 'mc' ? optT(q, g, q.a) : unpy((q.ok || [q.model])[0]), ex: q.ex || '' }); })); });
  return out;
}

/* ---------- phát nghe tự động trên lớp ----------
   Máy cô phát toàn bộ: lời mở đầu, số câu, mỗi câu N lần, thời gian trả lời, chuyển câu, chuyển phần, lời kết thúc.
   Thời gian mặc định (giây) theo đề cuối khoá 16–22, cô chỉnh trước khi bắt đầu; 1,2 giây trước 问 nằm sẵn trong audio câu hỏi. */
const LT0 = { num: 0.5, rep: 1, ans: 8, sec: 4, part: 1, plays: 2 };
const ltSan = x => { x = x || {}; const o = {}, r = { num: [0, 5], rep: [0, 10], ans: [0, 60], sec: [0, 20], part: [0, 10], plays: [1, 3] }; for (const k in r) if (x[k] != null && x[k] !== '') o[k] = Math.round(num(x[k], r[k][0], r[k][1]) * 10) / 10; if (o.plays) o.plays = Math.round(o.plays); return o; };
const ltOf = S => ({ ...LT0, ...(S.lt || {}) });
const ANN = require('./_ann.js'), SITE = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'miaochinese-site.vercel.app');
Object.assign(T, {
  async listening(b) {
    const S = await loadS(b.sid), ex = await loadExam(S), k = await audIds(ex), lt = ltOf(S), L = ex.sections.map((s, i) => i).filter(i => ex.sections[i].kind === 'listen'), [lq] = await R(['GET', K(S.id, 'lq')]);
    const secs = ex.sections.map((s, i) => ({ i, name: s.name, kind: s.kind, qs: s.kind === 'listen' ? s.groups.flatMap(g => g.qs.map(q => ({ id: q.id, title: g.title, tr: q.tr, aud: k.includes(q.id) }))) : [], ...(s.kind === 'listen' ? { steps: ANN.steps(s, { first: L[0] === i, last: L[L.length - 1] === i, plays: lt.plays }) } : {}) }));
    return { machine: S.machine !== false, secs, exam: S.exam, lt, def: LT0, lq: J(lq), ann: await ANN.lookup(R, secs.flatMap(x => (x.steps || []).map(s => s.t))) };
  },
  async lt(b) { const S = await loadS(b.sid); S.lt = b.reset ? {} : { ...(S.lt || {}), ...ltSan(b.lt) }; await saveS(S); await T._log(S.id, 'Cài đặt phát nghe: ' + JSON.stringify(ltOf(S))); return { lt: ltOf(S) }; },
  // máy cô báo vị trí đang phát để màn hình học viên hiện số câu và đồng hồ trả lời
  async lq(b) { const S = await loadS(b.sid); if (b.off) { await R(['DEL', K(S.id, 'lq')]); return { ok: true }; } const v = { i: num(b.i, 0, 99), no: num(b.no || 0, 0, 999), of: num(b.of || 0, 0, 999), ph: String(b.ph || '').slice(0, 10), left: Math.round(num(b.left || 0, 0, 600000)), at: Date.now() }; await R(['SET', K(S.id, 'lq'), JSON.stringify(v), 'EX', 86400]); return { ok: true }; },
  async anns() { return { items: Object.entries(await ANN.lookup(R, ANN.all())).map(([t, x]) => ({ t, ...x })) }; },

  /* ---------- công bố hàng loạt: tài khoản MIAOCHINESE, email hoặc cả hai ---------- */
  async pubMany(b) {
    const S = await loadS(b.sid), ex = await loadExam(S), d = await T.session({ sid: S.id, full: 1 }), want = b.all ? null : new Set(b.pids || []), ok = [], skip = [], now = Date.now(), cmds = [];
    if (b.show != null && !!b.show !== !!S.show) { S.show = !!b.show; await saveS(S); await T._log(S.id, S.show ? 'Cho học viên xem đáp án và giải thích câu sai' : 'Không cho học viên xem đáp án'); }
    const why = r => ({ wait: 'chưa làm bài', run: 'đang làm bài', empty: 'bài trống, cô kiểm tra trước (không tự chấm 0)', todo: 'chưa chấm (' + r.need.join(', ') + ')', grading: 'chưa đủ: ' + r.need.join(', ') }[r.st]);
    for (const r of d.rows) {
      if (want && !want.has(r.pid)) continue;
      if (r.st === 'pub') { if (want) { const g = { ...r.g, upd: now }; cmds.push(['HSET', K(S.id, 'g'), r.pid, JSON.stringify(g)]); ok.push({ pid: r.pid, name: r.name, again: 1 }); } continue; }
      if (r.st !== 'ready') { if (want || !['wait'].includes(r.st)) skip.push({ pid: r.pid, name: r.name, why: why(r) }); continue; }
      cmds.push(['HSET', K(S.id, 'g'), r.pid, JSON.stringify({ ...r.g, pub: 'full', pubAt: now })]); ok.push({ pid: r.pid, name: r.name });
    }
    if (cmds.length) { await R(...cmds); await T._log(S.id, 'Công bố ' + ok.length + ' kết quả' + (b.via && b.via !== 'acc' ? ' (kèm email)' : '')); }
    const mail = ok.length && (b.via === 'mail' || b.via === 'both') ? await T._mail(S, ok.map(x => x.pid), b.tk) : null;
    return { ok, skip, mail };
  },
  async mails(b) {                                                                  // email học viên / phụ huynh, lưu để dùng lại
    const ok = e => !e || /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e);
    if (b.set) { const c = []; for (const x of b.set.slice(0, 300)) { const st = String(x.st || '').trim().toLowerCase(), par = String(x.par || '').trim().toLowerCase(); if (!ok(st) || !ok(par)) throw new E(400, 'Email chưa đúng: ' + (ok(st) ? par : st)); c.push(st || par ? ['HSET', 'as:mail', String(x.pid), JSON.stringify({ st, par })] : ['HDEL', 'as:mail', String(x.pid)]); } if (c.length) await R(...c); }
    const [m] = await R(['HGETALL', 'as:mail']), M = HJ(m), out = {}; let lg = {}; if (b.sid) lg = HJ((await R(['HGETALL', K(b.sid, 'mail')]))[0]);
    for (const pid of b.pids || Object.keys(M)) out[pid] = { ...(M[pid] || { st: '', par: '' }), log: lg[pid] || null }; return { mails: out };
  },
  async mailRetry(b) { const S = await loadS(b.sid), [lg, gf] = await R(['HGETALL', K(S.id, 'mail')], ['HGETALL', K(S.id, 'g')]), L = HJ(lg), G = HJ(gf), pids = (b.pids || Object.keys(L).filter(p => L[p] && !L[p].ok)).filter(p => (G[p] || {}).pub); if (!pids.length) throw new E(409, 'Không có email lỗi cần gửi lại.'); return { mail: await T._mail(S, pids, b.tk, L) }; },
  async _mail(S, pids, tk, only) {                                                  // only: nhật ký lần trước, khi gửi lại chỉ gửi các địa chỉ bị lỗi
    const [tv, mv, pf, gf] = await R(['GET', 'as:tk:' + tk], ['HGETALL', 'as:mail'], ['HGETALL', K(S.id, 'p')], ['HGETALL', K(S.id, 'g')]), pin = unsealPin(tv), M = HJ(mv), P = HJ(pf), G = HJ(gf), ex = await loadExam(S), sent = [], fail = [], log = [];
    for (const pid of pids) {
      const p = P[pid], g = G[pid] || {}, all = [...new Set([(M[pid] || {}).st, (M[pid] || {}).par].filter(Boolean))], prev = only && only[pid], done0 = prev && prev.sent ? prev.sent.filter(a => all.includes(a)) : [], to = all.filter(a => !done0.includes(a)); if (!p) continue; const bad = [];
      let err = !all.length ? 'chưa có email' : !to.length ? null : !pin ? 'cô đăng xuất rồi đăng nhập lại để bật gửi email' : !g.pub ? 'chưa công bố' : null;
      if (!err) {
        const [a] = await R(['HGETALL', K(S.id, 'a:' + pid)]), r = report(S, p, ex, HJ(a), g, await loadAtt(S.id, pid)), e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const html = `<div style="font-family:'Times New Roman',serif;font-size:16px;color:#222"><p><b>MIAOCHINESE</b> · ${g.upd ? 'Kết quả đã được cập nhật' : 'Kết quả kiểm tra'}</p><p>Học viên: <b>${e(p.name)}</b> · Lớp ${e(p.cls)}<br>${e(S.title)}</p><p>HSK Benchmark: <b>${r.bench ? r.bench.total + '/' + r.bench.max : '—'}</b>${r.bench ? ' (Nghe ' + r.bench.nghe + ', Đọc ' + r.bench.doc + ')' : ''}<br>MIAO Mastery: <b>${r.mastery == null ? '—' : r.mastery + '/100'}</b><br>Speaking: <b>${r.speak == null ? 'chờ thi nói' : r.speak + '/100'}</b><br>Đúng ${r.cnt.ok}/${r.cnt.total} câu (${r.cnt.acc}%)</p>${g.level ? `<p>Trình độ tham chiếu: ${e(g.level)}</p>` : ''}${g.comment ? `<p>Nhận xét: ${e(g.comment)}</p>` : ''}${g.weak ? `<p>Cần cải thiện: ${e(g.weak)}</p>` : ''}<p><a href="${SITE}/assessment/?k=${p.key}">Xem báo cáo đầy đủ</a> (link riêng của học viên, vui lòng không chia sẻ).</p><p style="color:#666;font-size:13px">Kết quả đánh giá nội bộ của MIAOCHINESE, tham chiếu khung HSK 3.0, không thay thế chứng chỉ HSK chính thức.</p></div>`;
        for (const a of to) { let e2 = null; try { const res = await fetch(SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'mail', pin, to: a, subject: 'MIAOCHINESE · ' + (g.upd ? 'Cập nhật kết quả: ' : 'Kết quả: ') + S.title + ' · ' + p.name, html }), redirect: 'follow', signal: AbortSignal.timeout(20000) }), t = await res.text(), j = J(t);
            if (!j) e2 = /denied/.test(t) ? 'Apps Script chưa có chức năng gửi email: cô cập nhật mã Apps Script theo hướng dẫn' : 'Apps Script không trả lời đúng'; else if (!j.ok) e2 = String(j.error || 'gửi không được').slice(0, 200);
          } catch (x) { e2 = 'không kết nối được Google, thử lại sau'; } if (e2) { bad.push(a); err = a + ': ' + e2; } else done0.push(a); }
      } else bad.push(...to);
      const rec = { at: Date.now(), to: all, sent: done0, bad, ok: !err, err: err || undefined }; log.push(['HSET', K(S.id, 'mail'), pid, JSON.stringify(rec)]); (err ? fail : sent).push({ pid, name: p.name, to: err ? bad : done0, err: err || undefined });
    }
    if (log.length) await R(...log); if (sent.length || fail.length) await T._log(S.id, 'Email kết quả: gửi được ' + sent.length + ', lỗi ' + fail.length); return { sent, fail };
  },

  /* ---------- quản lý kỳ thi: lưu trữ, thùng rác, sửa, nhân bản ---------- */
  async sstat(b) {                                                                  // số liệu từng kỳ thi cho bộ lọc
    const out = {}; for (const sid of (b.ids || []).slice(0, 60)) { try { const S = await loadS(sid), ex = await loadExam(S), d = await T.session({ sid, full: 1 }), c = { n: 0, sub: 0, wait: 0, run: 0, empty: 0, todo: 0, grading: 0, ready: 0, pub: 0 }; for (const r of d.rows) { c.n++; c[r.st]++; if (r.clock.phase === 'done') c.sub++; } out[sid] = c; void ex; } catch (e) { out[sid] = null; } } return { stat: out };
  },
  async sman(b) {
    const ids = (b.ids || []).slice(0, 100), todo = b.do, done = [], refuse = [], now = Date.now(); if (!['arch', 'unarch', 'del', 'restore', 'test', 'untest'].includes(todo)) throw new E(400, 'Lệnh không hợp lệ.');
    for (const sid of ids) {
      let S; try { S = await loadS(sid); } catch (e) { continue; }
      if (todo === 'del') { const d = await T.session({ sid }), run = d.rows.filter(r => r.clock.phase === 'run' || r.clock.phase === 'paused'); if ((S.start && !S.ended) || run.length) { refuse.push({ id: sid, title: S.title, why: 'đang diễn ra' + (run.length ? ' (' + run.length + ' học viên đang làm bài)' : '') + ', cô kết thúc kỳ thi trước' }); continue; } S.del = now; }
      else if (todo === 'restore') delete S.del; else if (todo === 'arch') S.arch = now; else if (todo === 'unarch') delete S.arch; else S.test = todo === 'test';
      const [ev] = await R(['HGET', 'as:sessions', sid]), e = { ...(J(ev) || { id: sid, title: S.title, cls: S.cls, created: S.created }), arch: S.arch || 0, del: S.del || 0, test: !!S.test };
      await saveS(S); await R(['HSET', 'as:sessions', sid, JSON.stringify(e)]); await T._log(sid, { arch: 'Lưu trữ kỳ thi', unarch: 'Bỏ lưu trữ', del: 'Chuyển vào thùng rác (dữ liệu vẫn giữ)', restore: 'Khôi phục từ thùng rác', test: 'Đánh dấu kỳ thi thử', untest: 'Bỏ đánh dấu kỳ thi thử' }[todo]); done.push(sid);
    }
    return { done, refuse };
  },
  async sedit(b) {
    const S = await loadS(b.sid), [ev] = await R(['HGET', 'as:sessions', S.id]), e = J(ev) || {};
    if (b.title != null) { const t = String(b.title).trim().slice(0, 120); if (!t) throw new E(400, 'Tên kỳ thi trống.'); S.title = e.title = t; }
    if (b.test != null) S.test = e.test = !!b.test;
    if (b.mins) { if (S.start) throw new E(409, 'Kỳ thi đã bắt đầu, không đổi thời lượng được. Cô dùng Gia hạn trong phòng thi.'); S.mins = S.mins.map((m, i) => num(b.mins[i] || m, 1, 240)); }
    await saveS(S); await R(['HSET', 'as:sessions', S.id, JSON.stringify(e)]); await T._log(S.id, 'Sửa thông tin kỳ thi'); return { ok: true };
  },
  async sdup(b) { const S = await loadS(b.sid), [pf] = await R(['HGETALL', K(S.id, 'p')]); return { exam: S.exam, title: S.title.replace(/( \(bản sao\))*$/, '') + ' (bản sao)', listen: S.listen, mins: S.mins, test: !!S.test, lt: S.lt || null, pids: Object.keys(H(pf)) }; }
});

// kết quả kiểm tra thực tế của một học viên qua mọi kỳ thi (dùng cho hành trình học tập của MIAO REFLECTION; tách riêng với điểm tự đánh giá)
async function resultsOf(pid, onlyPub) {
  const [sv] = await R(['HGETALL', 'as:sessions']), L = Object.values(HJ(sv)).filter(x => x && !x.del); if (!L.length) return [];
  const ps = await R(...L.map(x => ['HGET', K(x.id, 'p'), pid])), out = [];
  for (let i = 0; i < L.length; i++) { const p = J(ps[i]); if (!p) continue; try { const S = await loadS(L[i].id), [a, gv] = await R(['HGETALL', K(S.id, 'a:' + pid)], ['HGET', K(S.id, 'g'), pid]), g = J(gv) || {}; if (onlyPub && !g.pub) continue; const an = HJ(a); if (!Object.keys(an).length) continue;
    const r = report(S, p, await loadExam(S), an, g, await loadAtt(S.id, pid)); out.push({ sid: S.id, title: S.title, date: r.date, test: !!S.test, bench: r.bench, mastery: r.mastery, speak: r.speak, acc: r.cnt.acc, level: g.level || '', comment: g.comment || '', pub: g.pub || null }); } catch (e) {} }
  return out.sort((a, b) => a.date - b.date);
}
/* ---------- tài khoản MIAOCHINESE của học viên: xem mọi kết quả đã công bố, không cần mã kỳ thi ---------- */
async function mtok(k) { if (!/^[0-9a-f]{32}$/.test(k || '')) throw new E(401, 'Em đăng nhập lại nhé.'); const [v] = await R(['GET', 'as:mt:' + k]); if (!v) throw new E(401, 'Em đăng nhập lại nhé.'); return J(v); }
Object.assign(U, {
  async mlogin(b) {
    const j = await (await fetch(SCRIPT_URL + '?' + new URLSearchParams({ action: 'login', student: String(b.s || ''), cls: String(b.c || '') }))).json().catch(() => null); if (!j) throw new E(502, 'Chưa kết nối được danh sách lớp, em thử lại.'); if (!j.ok) throw new E(403, j.error || 'Không thấy tên này.');
    const k = rnd(16); await R(['SET', 'as:mt:' + k, JSON.stringify({ s: j.student, c: j.cls, pid: pidOf(j.student, j.cls) }), 'EX', 43200]); return { k, s: j.student, c: j.cls };
  },
  async mine(b) {
    const m = await mtok(b.k), [sv] = await R(['HGETALL', 'as:sessions']), L = Object.values(HJ(sv)).filter(x => x && !x.del); if (!L.length) return { list: [], s: m.s, c: m.c };
    const r = await R(...L.flatMap(x => [['HGET', K(x.id, 'p'), m.pid], ['HGET', K(x.id, 'g'), m.pid], ['HGET', K(x.id, 'seen'), m.pid]]));
    const list = L.map((x, i) => ({ x, p: J(r[i * 3]), g: J(r[i * 3 + 1]) || {}, seen: +r[i * 3 + 2] || 0 })).filter(o => o.p && o.g.pub).map(o => ({ sid: o.x.id, title: o.x.title, date: o.x.created, pub: o.g.pub, at: o.g.pubAt || 0, upd: o.g.upd || 0, fresh: o.seen < Math.max(o.g.pubAt || 0, o.g.upd || 0) })).sort((a, b) => b.date - a.date);
    return { list, s: m.s, c: m.c };
  },
  async mrep(b) {
    const m = await mtok(b.k), S = await loadS(String(b.sid || '')); if (S.del) throw new E(404, 'Không có kết quả này.'); const [pv, gv, a] = await R(['HGET', K(S.id, 'p'), m.pid], ['HGET', K(S.id, 'g'), m.pid], ['HGETALL', K(S.id, 'a:' + m.pid)]), p = J(pv), g = J(gv) || {};
    if (!p || !g.pub) throw new E(404, 'Cô chưa công bố kết quả này.'); await R(['HSET', K(S.id, 'seen'), m.pid, Date.now()]); return report(S, p, await loadExam(S), HJ(a), g, await loadAtt(S.id, m.pid), S.show);
  }
});


module.exports = async (req, res) => {
  const send = (s, o) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'GET') { const a = new URL(req.url, 'http://x').searchParams.get('a'); if (Object.prototype.hasOwnProperty.call(G, a || '')) return send(200, await G[a]()); }
    if (req.method !== 'POST') return send(405, { error: 'POST' });
    let b = req.body; if (typeof b === 'string') b = J(b); b = b || {};
    const a = String(b.a || ''), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) && k[0] !== '_';
    if (a === 'tlogin') return send(200, await teacherLogin(b, String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'x').split(',')[0].trim()));
    if (a[0] === 't' && a[1] === '.') {
      try { await AUTH.gate(R, b.tk, 'assess'); } catch (x) { return send(x.s || 401, { error: x.message }); }
      const f = a.slice(2); if (!own(T, f)) return send(400, { error: 'Lệnh không hợp lệ.' });
      const out = await T[f](b); if (f === 'home') out.roster = out.roster.map(r => ({ ...r, pid: pidOf(r.name, r.cls) })); return send(200, out);
    }
    if (own(U, a)) return send(200, await U[a](b));
    send(400, { error: 'Lệnh không hợp lệ.' });
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message, ...(e.x || {}) }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi, thử lại sau ít giây.' }); }
};

const AUTH = require('./_auth.js');
Object.assign(module.exports, { seal, kidOf, syncDrop, check: x => syncPy(checkExam(x), true), lib: { R, E, J, H, HJ, sha, rnd, norm, SCRIPT_URL, AU, audState, makeAud, sample, pidOf, resultsOf, sealPin, unsealPin } });
