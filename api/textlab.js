// MIAO AUDIO MANAGER + MIAO TEXT LAB. Khoá Redis "tl:" (tách hẳn kho đề thi "as:"). Học viên chỉ nhận bài đã công bố và audio đã duyệt; không gọi AI khi học viên nghe.
const { R, E, J, H, HJ, sha, rnd, norm, SCRIPT_URL, AU, audState, makeAud, sample } = require('./assess.js').lib, V = require('./_voice.js'), DATA = require('../textlab/lessons.json');
const CH = 700000, MAXUP = 4000000, ACTS = ['listen', 'shadow', 'role', 'dict1', 'dict2', 'dict3', 'read', 'retell'], PILOT = [16, 22]; // PILOT: bài thử nghiệm; bài khác chỉ tự tạo audio khi cô bật “mở rộng” (au:set.expand)
async function lessons() {                                                        // dữ liệu bài + bài khóa cô tự nhập
  const [t] = await R(['HGETALL', 'tl:text']), L = JSON.parse(JSON.stringify(DATA));
  for (const x of Object.values(HJ(t))) { L[x.b] = L[x.b] || { level: x.b <= 15 ? 1 : 2, title: 'Bài ' + x.b, words: [], ex: [], texts: [] }; L[x.b].texts.push(x); } return L;
}
function items(L) {                                                               // mỗi từ / câu / lượt thoại là một audio riêng; mã theo nội dung nên không tạo trùng trong bài
  const o = []; for (const b in L) { const l = L[b], add = (type, id, t, w, x) => o.push({ id, b: +b, level: l.level, type, t, w, ...x });
    l.words.forEach(w => add('w', 'b' + b + '-w-' + sha(w.t).slice(0, 8), w.t, 'f')); l.ex.forEach(e => add('e', 'b' + b + '-e-' + sha(e.t).slice(0, 8), e.t, 'f'));
    l.texts.forEach(x => x.lines.forEach((n, i) => add(x.kind, x.id + '-' + (i + 1), n.t, x.chars[n.c] || 'f', { text: x.title, who: n.c }))); } return o;
}
const conf = (it, o) => ({ voice: (o && o.voice) || V.VOICE[it.w], style: (o && o.style) || V.STYLE[it.type] });
const sum = (it, c) => sha(JSON.stringify([it.t, c.voice, c.style, V.MODEL])).slice(0, 12);
function status(it, a, o, f, q) {
  a = a || {}; const c = conf(it, o), stale = r => r.t !== it.t || (r.src !== 'up' && r.sum !== sum(it, c));
  if (q) return q; if (a.new && !stale(a.new)) return 'pending'; if (f) return 'failed'; if (a.new) return 'update'; if (a.cur) return stale(a.cur) ? 'update' : 'ok'; return 'none';
}
async function putBlob(buf, type) { const id = rnd(12), d = buf.toString('base64'), n = Math.ceil(d.length / CH); for (let i = 0; i < n; i++) await R(['SET', 'tl:b:' + id + ':' + i, d.slice(i * CH, (i + 1) * CH)]); await R(['HSET', 'tl:blob', id, JSON.stringify({ n, type })]); return id; }
async function getBlob(id) { const [m] = await R(['HGET', 'tl:blob', id]), x = J(m); if (!x) return null; return { type: x.type, buf: Buffer.from((await R(...Array.from({ length: x.n }, (_, i) => ['GET', 'tl:b:' + id + ':' + i]))).join(''), 'base64') }; }
async function delBlob(id) { if (!id) return; const [m] = await R(['HGET', 'tl:blob', id]), x = J(m); if (x) await R(['HDEL', 'tl:blob', id], ['HDEL', 'tl:pub', id], ...Array.from({ length: x.n }, (_, i) => ['DEL', 'tl:b:' + id + ':' + i])); }
const drop = async r => { if (r) { await delBlob(r.f); await delBlob(r.wav); } };
async function store(it, wav, meta) {                                             // kiểm tra → xử lý → lưu dạng chờ duyệt; không đụng bản đang dùng
  const m = V.master(wav), sec = m.dur, n = (it.t.match(/[一-鿿]/g) || []).length; if (sec < 0.25 || sec > Math.max(6, n * 1.6 + 4)) throw new Error('Độ dài bất thường (' + sec.toFixed(1) + ' giây), có thể đọc thiếu hoặc thừa');
  const e = await V.encode(m), [av] = await R(['HGET', 'tl:a', it.id]), a = J(av) || {}, old = a.new;
  a.new = { t: it.t, ...meta, f: await putBlob(e.buf, e.type), wav: e.type === 'audio/wav' || !PILOT.includes(it.b) ? null : await putBlob(wav, 'audio/wav'), type: e.type, dur: Math.round(sec * 100) / 100, lufs: m.lufs, clip: m.clip, at: Date.now(), ver: Math.max((a.cur || {}).ver || 0, (a.prev || {}).ver || 0, (old || {}).ver || 0) + 1 };
  await R(['HSET', 'tl:a', it.id, JSON.stringify(a)], ['HDEL', 'tl:fail', it.id]); await drop(old); return a.new;
}
const PAUSE = true;                                                               // tạm dừng trong lúc đổi nhịp đọc
const tryKey = (it, c) => 'tl' + it.id + sum(it, c);
async function make(it, o, ms, lane) {                                                  // tạo một câu; lỗi chung của Google (hết lượt, ngân sách) không ghi là lỗi của câu
  const c = conf(it, o), w = c.voice === V.VOICE.m ? 'm' : 'f', [lock] = await R(['SET', 'tl:lock:' + it.id, '1', 'NX', 'EX', 60]); if (!lock) throw new E(409, 'Câu này đang được tạo.', { hold: 1, busy: 1 });
  try { return await AU.once(tryKey(it, c), async () => store(it, await AU.pay([[w, it.t]], c.style, ms, lane), { voice: c.voice, style: c.style, model: V.MODEL, sum: sum(it, c), src: 'ai' })); }
  catch (e) { if (!e.hold && !(e.x && e.x.hold)) await R(['HSET', 'tl:fail', it.id, String(e.message).slice(0, 300)]); throw e; } finally { await R(['DEL', 'tl:lock:' + it.id]); }
}
/* ---------- hàng đợi tự động: 1. đề thi  2. Text Lab bài thử nghiệm  3. bài còn lại (khi cô cho mở rộng) ---------- */
async function plan() {
  const ex = await audState(), [a, o, f] = await R(['HGETALL', 'tl:a'], ['HGETALL', 'tl:o'], ['HGETALL', 'tl:fail']), A = HJ(a), O = HJ(o), F = H(f), tr = await AU.tries.all(), rep = await AU.report(), J2 = [];
  const g = n => ({ name: n, total: 0, made: 0, pending: 0, approved: 0, missing: 0, hold: 0 }), G = { exam: g('Đề thi'), pilot: g('Text Lab bài thử nghiệm (' + PILOT.join(', ') + ')'), rest: g('Text Lab các bài khác') };
  const put = (grp, pend, ok, need, k, e, go, lane = rep.set.paid ? 'paid' : 'free') => { const x = G[grp]; x.total++; if (pend || ok) x.made++; else x.missing++; if (pend) x.pending++; else if (ok) x.approved++; if (!need) return; if (+tr[k] >= 2) x.hold++; else if (grp !== 'rest' || rep.set.expand) J2.push({ p: ['exam', 'pilot', 'rest'].indexOf(grp) + (+tr[k] > 0 ? 0.5 : 0), e, lane, lab: grp !== 'exam', go: ms => go(ms, lane) }); };
  for (const x of ex) put('exam', x.pend, x.ok, x.need, x.try, x.est, ms => makeAud(x, ms), 'paid');
  for (const i of items(await lessons())) { const x = A[i.id] || {}, c = conf(i, O[i.id]), s = status(i, x, O[i.id]); put(PILOT.includes(i.b) ? 'pilot' : 'rest', !!x.new && x.new.t === i.t, !!x.cur && x.cur.t === i.t, s !== 'ok' && s !== 'pending', tryKey(i, c), AU.est([[i.w, i.t]], c.style), (ms, l) => make(i, O[i.id], ms, l)); }
  return { jobs: J2.sort((x, y) => x.p - y.p), G, rep };
}
const capped = (p, j) => p.rep.room < (j ? j.e.usd : 0) * 1.5 || p.rep.room <= 0, ready = (p, j) => p.rep[j.lane].key && !p.rep[j.lane].block && !(j.lane === 'paid' && capped(p, j));
function alerts(p) {                                                              // trang quản lý và tác vụ nhắc hằng ngày cùng đọc danh sách này
  const r = p.rep, o = [], add = (id, text) => o.push({ id, text }), lab = p.jobs.filter(j => j.lane === 'free').length, t = k => Object.values(p.G).reduce((s, g) => s + g[k], 0);
  if (r.spent.pct >= 90) add('p90', 'Đã dùng ' + r.spent.pct + '% tổng ngân sách.'); else if (r.spent.pct >= 70) add('p70', 'Đã dùng ' + r.spent.pct + '% tổng ngân sách.');
  const nx = p.jobs.find(j => j.lane === 'paid'); if (nx && capped(p, nx)) add('stop', 'Tác vụ trả phí đã dừng vì chạm giới hạn ngân sách.');
  for (const l of ['paid', 'free']) { const b = r[l].block; if (b && ['key', 'credit'].includes(b.why)) add(l + b.why, (l === 'paid' ? 'Khóa trả phí: ' : 'Khóa miễn phí: ') + b.text); } if (r.paid.block && r.paid.block.free) add('notier', 'Google vẫn tính khóa trả phí là gói miễn phí: Billing chưa gắn đúng project của khóa, hoặc chưa cập nhật xong.');
  if (lab && !r.free.key) add('nofree', lab + ' audio bài học đang chờ khóa miễn phí.');
  if (p.G.exam.total && !p.G.exam.missing && !p.G.exam.hold && !p.jobs.some(j => j.lane === 'paid')) add('examdone', 'Audio đề thi đã tạo đủ. Chưa có việc nào khác cần Billing.'); if (t('total') && !t('missing') && !p.jobs.length) add('alldone', 'Đã tạo đủ toàn bộ audio. Cô có thể cân nhắc tắt Billing.'); return o;
}
async function dash(p) {
  p = p || await plan(); const t = k => Object.values(p.G).reduce((s, g) => s + g[k], 0), [l] = await R(['GET', 'au:lock']), sum = (L, k) => L.reduce((s, j) => s + j.e[k], 0), Z = p.jobs.filter(j => j.lane === 'paid'), W = p.jobs.filter(j => j.lane === 'free');
  return { running: !!l, ...Object.fromEntries(['total', 'made', 'pending', 'approved', 'missing', 'hold'].map(k => [k, t(k)])), groups: Object.values(p.G), queue: { left: p.jobs.length, ready: p.jobs.filter(j => ready(p, j)).length, sec: Math.round(sum(p.jobs, 'sec')), paid: Z.length, paidUsd: sum(Z, 'usd'), free: W.length, freeUsd: sum(W, 'usd'), days: Math.ceil(W.length / p.rep.free.limit) }, alerts: alerts(p), ...p.rep };
}
// Google giới hạn 10 lượt mỗi phút (gói trả phí bậc 1): các lượt bắt đầu cách nhau 6,7 giây
async function run(ms) {                                                          // một lượt chạy; gọi lại bao nhiêu lần cũng không tạo trùng
  const t0 = Date.now(), p = await plan(), out = { done: 0, failed: 0 }; if (PAUSE || !p.rep.set.auto || !p.jobs.some(j => ready(p, j))) return { ...out, ...(await dash(p)) };
  const [lock] = await R(['SET', 'au:lock', '1', 'NX', 'EX', 75]); if (!lock) return { ...out, busy: true, ...(await dash(p)) };
  try { const q = await plan(), down = {}, jobs = q.jobs.slice(), GAP = process.env.VERCEL ? 6700 : 0; let next = +(await R(['GET', 'au:next']))[0] || 0; const work = async () => { for (let j; (j = jobs.shift());) { if (down[j.lane] || !ready(q, j)) continue; const used = Date.now() - t0, s = await AU.set(); if (used > ms || !s.auto || PAUSE) break; if (j.lab && j.lane === 'paid' && !s.paid) continue;
    if (GAP) { const at = Math.max(Date.now(), next); next = at + GAP; if (at - t0 > ms) break; await new Promise(r => setTimeout(r, at - Date.now())); await R(['SET', 'au:next', next]); if (down[j.lane]) continue; }
    try { await j.go(Math.min(45000, 55000 - (Date.now() - t0))); out.done++; } catch (e) { const x = e.x || {}; if (x.busy) continue; if (e.hold || x.hold) { out.stop = String(e.message).slice(0, 300); down[j.lane] = 1; continue; } out.failed++; out.err = String(e.message).slice(0, 200); if (await AU.block(j.lane)) down[j.lane] = 1; } } };
    await Promise.all(Array.from({ length: jobs[0].lane === 'paid' ? 3 : 1 }, work)); const s = await AU.set(); if (s.paid && s.once && !(await plan()).jobs.some(j => j.lab)) await AU.save({ paid: false }); }
  finally { await R(['DEL', 'au:lock']); } return { ...out, ...(await dash()) };
}
// Chạy một lượt rồi tự gọi lượt kế tiếp; chuỗi đứt thì lịch hẹn trên Vercel (vercel.json) hoặc trang Audio Manager chạy tiếp
async function tick(n) {
  const tu = await sample(), r = { tune: tu, ...(await run(33000)) }; if (process.env.VERCEL && n < 200 && r.done && r.queue.ready && r.set.auto) await fetch('https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'miaochinese-site.vercel.app') + '/api/audio-run?n=' + (n + 1), { signal: AbortSignal.timeout(1500) }).catch(() => {}); return r;
}
// Số đo từng câu nghe để kiểm tra kỹ thuật, không có nội dung
const exam = async () => ({ exam: (await audState()).map(x => [x.q.id, x.ok ? 'ok' : x.pend ? 'pending' : 'none', x.dur, x.au && x.au.lufs, x.au && x.au.clip, 'x' + ((x.au || {}).rate || 1), 'nghỉ ' + ((x.au || {}).gap || ''), x.dur && Math.round(x.q.tr.reduce((s, t) => s + (t[1].match(/[一-鿿]/g) || []).length, 0) / x.dur * 10) / 10].join(' ')) });
const find = async id => { const it = items(await lessons()).find(i => i.id === id); if (!it) throw new E(404, 'Không có nội dung này.'); return it; };
const T = {
  async list() {
    const L = await lessons(), [a, o, f, p, t] = await R(['HGETALL', 'tl:a'], ['HGETALL', 'tl:o'], ['HGETALL', 'tl:fail'], ['HGETALL', 'tl:live'], ['HKEYS', 'tl:text']), A = HJ(a), O = HJ(o), F = H(f);
    return { items: items(L).map(i => ({ ...i, ...conf(i, O[i.id]), st: status(i, A[i.id], O[i.id], F[i.id]), err: F[i.id], cur: (A[i.id] || {}).cur, new: (A[i.id] || {}).new, prev: (A[i.id] || {}).prev })), lessons: Object.keys(L).map(b => ({ b: +b, level: L[b].level, title: L[b].title, live: !!H(p)[b], texts: L[b].texts.map(x => ({ id: x.id, title: x.title, own: t.includes(x.id) })) })), key: !!process.env.GEMINI_API_KEY, mp3: !!(await V.lame()), model: V.MODEL };
  },
  async gen(b) {
    const it = await find(b.id), [o, a] = await R(['HGET', 'tl:o', it.id], ['HGET', 'tl:a', it.id]), c = conf(it, J(o)), s = status(it, J(a), J(o));
    if (!b.force && (s === 'ok' || s === 'pending')) return { skip: true, st: s };
    try { return { st: 'pending', new: await make(it, J(o), 0, b.paid || (await AU.set()).paid ? 'paid' : 'free') }; } catch (e) { const ask = !b.paid && !(e.x || {}).busy && (e.hold || (e.x || {}).hold); if (e instanceof E) throw new E(e.s, e.message, { ...e.x, ask }); throw new E(e.hold ? 409 : 502, String(e.message).slice(0, 300), { hold: !!e.hold, ask }); }   // ask: luồng miễn phí không chạy được, cô tự quyết có dùng tiền cho câu này không
  },
  dash: () => dash(),
  async set(b) { await AU.save(b); if (b.resume) await AU.resume(); return dash(); },
  async upload(b) { const it = await find(b.id); if (!b.data || b.data.length > MAXUP) throw new E(400, 'Tệp quá lớn.'); try { return { new: await store(it, Buffer.from(String(b.data).split(',').pop(), 'base64'), { voice: 'Tệp cô tải lên', src: 'up' }) }; } catch (e) { throw new E(400, e.message); } },
  async config(b) { const it = await find(b.id), v = { ...(Object.values(V.VOICE).includes(b.voice) && b.voice !== V.VOICE[it.w] ? { voice: b.voice } : {}), ...(b.style && b.style.trim() !== V.STYLE[it.type] ? { style: String(b.style).trim().slice(0, 1500) } : {}) }; await R(Object.keys(v).length ? ['HSET', 'tl:o', it.id, JSON.stringify(v)] : ['HDEL', 'tl:o', it.id]); return { ok: true }; },
  async approve(b) {
    const all = items(await lessons()), out = { n: 0 }; for (const id of (b.ids || []).slice(0, 300)) { const it = all.find(i => i.id === id), [av] = await R(['HGET', 'tl:a', id]), a = J(av); if (!it || !a || !a.new || a.new.t !== it.t) continue;
      const old = a.prev; a.prev = a.cur; a.cur = a.new; delete a.new; const wav = a.cur.wav; a.cur.wav = null; await R(['HSET', 'tl:a', id, JSON.stringify(a)], ['HSET', 'tl:pub', a.cur.f, 1]); await delBlob(wav); await drop(old); out.n++; } return out;
  },
  async reject(b) { const [av] = await R(['HGET', 'tl:a', String(b.id)]), a = J(av); if (a && a.new) { const n = a.new; delete a.new; if (n.sum) await AU.tries.hold('tl' + b.id + n.sum); await R(['HSET', 'tl:a', b.id, JSON.stringify(a)]); await drop(n); } return { ok: true }; },
  async restore(b) { const [av] = await R(['HGET', 'tl:a', String(b.id)]), a = J(av); if (!a || !a.prev) throw new E(404, 'Không có bản cũ.'); const c = a.cur; a.cur = a.prev; a.prev = c; await R(['HSET', 'tl:a', b.id, JSON.stringify(a)]); return { ok: true }; },
  async file(b) { const x = await getBlob(String(b.f)); if (!x) throw new E(404, 'Không có tệp.'); return { data: 'data:' + x.type + ';base64,' + x.buf.toString('base64') }; },
  async live(b) { const n = String(+b.b), L = (await lessons())[n]; if (!L) throw new E(404, 'Không có bài.'); if (b.on && !L.texts.length) throw new E(409, 'Bài này mới có từ vựng, chưa có bài khóa.'); await R(b.on ? ['HSET', 'tl:live', n, Date.now()] : ['HDEL', 'tl:live', n]); return { ok: true }; },
  async text(b) {                                                                 // cô tự nhập bài khóa: lines [{c,t,r,vi}]
    if (b.del) { await R(['HDEL', 'tl:text', String(b.del)]); return { ok: true }; }
    const x = b.text || {}, n = +x.b; if (!(n >= 1 && n <= 200) || !x.title || !(x.lines || []).length || x.lines.length > 60) throw new E(400, 'Thiếu số bài, tên bài hoặc nội dung.');
    const L = x.lines.map(l => ({ c: String(l.c).slice(0, 20), r: String(l.r).slice(0, 600), t: String(l.r).replace(/\{[^{}]*\}/g, '').slice(0, 300), vi: String(l.vi || '').slice(0, 400) })); const bad = L.find(l => /[一-鿿]/.test(l.r.replace(/[一-鿿]+\{[^{}]+\}/g, ''))); if (bad) throw new E(400, 'Còn chữ thiếu pinyin: ' + bad.r);
    const t = { id: 'own' + n + '-' + rnd(3), b: n, kind: x.kind === 'p' ? 'p' : 'd', title: String(x.title).slice(0, 80), vi: String(x.vi || '').slice(0, 120), chars: Object.fromEntries([...new Set(L.map(l => l.c))].map(c => [c, (x.chars || {})[c] === 'm' ? 'm' : 'f'])), lines: L, qs: [], story: [] }; await R(['HSET', 'tl:text', t.id, JSON.stringify(t)]); return { id: t.id };
  },
  async progress() { const [p] = await R(['HGETALL', 'tl:prog']); return { rows: Object.values(HJ(p)) }; },
  lesson: b => lesson(b.b, true)
};
async function lesson(b, all) {
  const L = await lessons(), n = String(+b), l = L[n], [live, a] = await R(['HGET', 'tl:live', n], ['HGETALL', 'tl:a']); if (!l || (!live && !all)) throw new E(404, 'Bài này chưa được công bố.'); const A = HJ(a), au = {};
  for (const i of items({ [n]: l })) { const x = A[i.id] || {}, r = all && x.new && x.new.t === i.t ? x.new : x.cur; if (r && r.t === i.t) au[i.id] = { f: r.f, d: r.dur }; }
  return { b: +n, ...l, audio: au, ids: Object.fromEntries(items({ [n]: l }).map(i => [i.type + '|' + (i.text ? i.id : i.t), i.id])), live: !!live };
}
async function student(b) { const [v] = await R(['GET', 'tl:tk:' + String(b.k || '')]); const s = J(v); if (!s) throw new E(401, 'Em đăng nhập lại nhé.'); return s; }
const U = {
  async index() { const L = await lessons(), [p] = await R(['HKEYS', 'tl:live']); return { lessons: p.filter(b => L[b]).map(b => ({ b: +b, title: L[b].title, level: L[b].level })).sort((x, y) => x.b - y.b) }; },
  async login(b) {
    const j = await (await fetch(SCRIPT_URL + '?' + new URLSearchParams({ action: 'login', student: String(b.s || ''), cls: String(b.c || '') }))).json().catch(() => null); if (!j) throw new E(502, 'Chưa kết nối được danh sách lớp, em thử lại.'); if (!j.ok) throw new E(403, j.error || 'Không thấy tên này.');
    const k = rnd(16); await R(['SET', 'tl:tk:' + k, JSON.stringify({ s: j.student, c: j.cls, allowed: j.allowed }), 'EX', 43200]); return { k, s: j.student, c: j.cls, allowed: j.allowed };
  },
  async lesson(b) { const s = await student(b); if (+b.b > s.allowed) throw new E(403, 'Bài ' + (+b.b) + ' chưa mở cho lớp của em.'); const l = await lesson(b.b), [p] = await R(['HGET', 'tl:prog', sha(norm(s.s) + '|' + norm(s.c) + '|' + +b.b)]); return { ...l, prog: (J(p) || {}).acts || {} }; },
  async log(b) {
    const s = await student(b), n = +b.b, l = (await lessons())[n]; if (!l || !ACTS.includes(b.act)) throw new E(400, 'Không hợp lệ.'); const k = sha(norm(s.s) + '|' + norm(s.c) + '|' + n), [v] = await R(['HGET', 'tl:prog', k]), p = J(v) || { s: s.s, c: s.c, b: n, level: l.level, acts: {}, ms: 0, open: [] };
    const a = p.acts[b.act] = p.acts[b.act] || { n: 0, done: 0 }; a.n++; a.done = Math.max(a.done, Math.min(100, Math.max(0, +b.done || 0))); if (b.score != null) { a.last = Math.min(100, Math.max(0, +b.score || 0)); a.best = Math.max(a.best || 0, a.last); }
    if (Array.isArray(b.wrong)) a.wrong = b.wrong.slice(0, 20).map(x => String(x).slice(0, 120)); if (Array.isArray(b.open)) p.open = [...b.open.slice(0, 10).map(x => ({ q: String(x.q).slice(0, 120), a: String(x.a).slice(0, 300), t: Date.now() })), ...p.open].slice(0, 30);
    p.ms += Math.min(7200000, Math.max(0, +b.ms || 0)); p.at = Date.now(); await R(['HSET', 'tl:prog', k, JSON.stringify(p)]); return { acts: p.acts };
  }
};
const main = async (req, res) => {
  const send = (s, o) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://x').searchParams, f = q.get('f');
      if (f) { const [p] = await R(['HGET', 'tl:pub', f]), x = p && await getBlob(f); if (!x) return send(404, { error: 'Không có audio.' }); res.statusCode = 200; res.setHeader('Content-Type', x.type); res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable'); return res.end(x.buf); }
      return send(200, q.get('a') === 'index' ? await U.index() : { key: !!process.env.GEMINI_API_KEY, encoder: await V.encode({ s: Int16Array.from({ length: 24000 }, (_, i) => 8000 * Math.sin(i / 20)), sr: 24000 }).then(e => e.type + ' ' + e.buf.length + ' ' + e.buf.slice(0, 2).toString('hex')), model: V.MODEL, items: items(DATA).length });
    }
    let b = req.body; if (typeof b === 'string') b = J(b); b = b || {}; const a = String(b.a || ''), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (a.startsWith('t.')) { const tk = String(b.tk || ''); if (!/^[0-9a-f]{48}$/.test(tk) || !(await R(['GET', 'as:tk:' + tk]))[0]) return send(401, { error: 'Cô đăng nhập lại nhé.' }); if (!own(T, a.slice(2))) return send(400, { error: 'Lệnh không hợp lệ.' }); return send(200, await T[a.slice(2)](b)); }
    if (own(U, a)) return send(200, await U[a](b)); send(400, { error: 'Lệnh không hợp lệ.' });
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message, ...(e.x || {}) }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi, thử lại sau ít giây.' }); }
};
module.exports = Object.assign(main, { tick, exam });
