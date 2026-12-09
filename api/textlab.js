// MIAO AUDIO MANAGER + MIAO TEXT LAB. Khoá Redis "tl:" (tách hẳn kho đề thi "as:"). Học viên chỉ nhận bài đã công bố và audio đã duyệt; không gọi AI khi học viên nghe.
const { R, E, J, H, HJ, sha, rnd, norm, SCRIPT_URL, AU, audState, makeAud, sample } = require('./assess.js').lib, V = require('./_voice.js'), DATA = require('../textlab/lessons.json');
const TU = require('./_tune.js'), FL = require('./_float.js'), ANN = require('./_ann.js'), { site, key: vkey } = require('./_site.js'), CH = 700000, MAXUP = 4000000, ACTS = ['listen', 'shadow', 'role', 'dict1', 'dict2', 'dict3', 'read', 'retell'], PILOT = [16, 22];
const GATE = 'final-16-22-A', GRANT_USD = 800000;                                // GATE: audio bài học chỉ chạy sau khi cô duyệt đủ audio đề này. GRANT_USD: mức tiền tối đa (micro-USD) cho 1.285 audio bài học cô đã đồng ý ngày 08/12/2026, khoảng 21.600 đồng
async function lessons() {                                                        // dữ liệu Text Lab + bài khóa cô tự nhập + mọi từ, câu mà trang bài học cần đọc (tự rà lessons/bai*.html)
  const [t, fo] = await R(['HGETALL', 'tl:text'], ['HGETALL', 'fl:o']), L = JSON.parse(JSON.stringify(DATA)), at = (b, x) => L[b] = L[b] || { level: b <= 15 ? 1 : b <= 30 ? 2 : 3, title: 'Bài ' + b, words: [], ex: [], texts: [], ...x };
  for (const x of Object.values(HJ(t))) at(x.b).texts.push(x);
  const have = new Set(), S = site(); for (const b in L) { [...L[b].words, ...L[b].ex].forEach(x => have.add(vkey(x.t))); L[b].texts.forEach(x => x.lines.forEach(n => have.add(vkey(n.t)))); }
  for (const b in S) { const l = at(+b, { title: S[b].title }); l.site = S[b].items.filter(x => { const k = vkey(x.t); return have.has(k) ? false : have.add(k); }); }
  if (process.env.AU_ANN !== '0') at(0, { level: 0, title: 'Lời dẫn phần nghe đề thi (dùng chung)', site: ANN.all().map(t => ({ type: 'x', t })) });             // số câu 第N题 và lời mở đầu, kết thúc phần nghe
  for (const q of FL.extra(HJ(fo))) { const k = vkey(q.s), l = at(q.b); if (!have.has(k)) { have.add(k); (l.site = l.site || []).push({ type: 'e', t: q.s }); } }                  // câu MIAO FLOAT cô đã duyệt
  return L;
}
function items(L) {                                                               // mỗi từ / câu / lượt thoại là một audio riêng; mã theo nội dung nên không tạo trùng
  const o = []; for (const b in L) { const l = L[b], add = (type, id, t, w, x) => o.push({ id, b: +b, level: l.level, type, t, w, ...x }), one = (type, t, x) => add(type, 'b' + b + '-' + type + '-' + sha(t).slice(0, 8), t, 'f', x);
    l.words.forEach(w => one('w', w.t)); l.ex.forEach(e => one('e', e.t));
    l.texts.forEach(x => x.lines.forEach((n, i) => add(x.kind, x.id + '-' + (i + 1), n.t, x.chars[n.c] || 'f', { text: x.title, who: n.c }))); (l.site || []).forEach(x => one(x.type, x.t, { site: 1 })); } return o;
}
const conf = (it, o) => ({ voice: (o && o.voice) || V.VOICE[it.w], style: (o && o.style) || V.STYLE[it.type], cs: o && o.style ? sha(o.style).slice(0, 8) : undefined });
// Đổi Style chung không làm audio đã có bị coi là cũ; chỉ đổi lời, đổi giọng hoặc Style riêng của câu
function status(it, a, o, f, q) {
  a = a || {}; const c = conf(it, o), stale = r => r.t !== it.t || (r.src !== 'up' && (r.voice !== c.voice || r.cs !== c.cs));
  if (q) return q; if (a.new && !stale(a.new)) return 'pending'; if (f) return 'failed'; if (a.new) return 'update'; if (a.cur) return stale(a.cur) ? 'update' : 'ok'; return 'none';
}
async function putBlob(buf, type) { const id = rnd(12), d = buf.toString('base64'), n = Math.ceil(d.length / CH); for (let i = 0; i < n; i++) await R(['SET', 'tl:b:' + id + ':' + i, d.slice(i * CH, (i + 1) * CH)]); await R(['HSET', 'tl:blob', id, JSON.stringify({ n, type })]); return id; }
async function getBlob(id) { const [m] = await R(['HGET', 'tl:blob', id]), x = J(m); if (!x) return null; return { type: x.type, buf: Buffer.from((await R(...Array.from({ length: x.n }, (_, i) => ['GET', 'tl:b:' + id + ':' + i]))).join(''), 'base64') }; }
async function delBlob(id) { if (!id) return; const [m] = await R(['HGET', 'tl:blob', id]), x = J(m); if (x) await R(['HDEL', 'tl:blob', id], ['HDEL', 'tl:pub', id], ...Array.from({ length: x.n }, (_, i) => ['DEL', 'tl:b:' + id + ':' + i])); }
const drop = async r => { if (r) for (const f of new Set([r.f, r.wav, r.base])) await delBlob(f); };
async function store(it, wav, meta) {                                             // kiểm tra → xử lý → lưu dạng chờ duyệt; không đụng bản đang dùng
  const w = V.readWav(wav), m = TU.tune(w.x, w.sr, 1, false), sec = m.dur, n = (it.t.match(/[一-鿿]/g) || []).length; if (sec < 0.25 || sec > Math.max(6, n * 1.6 + 4)) throw new Error('Độ dài bất thường (' + sec.toFixed(1) + ' giây), có thể đọc thiếu hoặc thừa');
  const e = await V.encode(m), [av] = await R(['HGET', 'tl:a', it.id]), a = J(av) || {}, old = a.new;
  a.new = { t: it.t, ...meta, f: await putBlob(e.buf, e.type), type: e.type, dur: Math.round(sec * 100) / 100, lufs: m.lufs, clip: m.clip, at: Date.now(), ver: Math.max((a.cur || {}).ver || 0, (a.prev || {}).ver || 0, (old || {}).ver || 0) + 1 };
  await R(['HSET', 'tl:a', it.id, JSON.stringify(a)], ['HDEL', 'tl:fail', it.id]); await drop(old); return a.new;
}
const tryKey = (it, c) => 'tl' + it.id + sha(JSON.stringify([it.t, c.voice, c.cs])).slice(0, 10), meta = c => ({ voice: c.voice, cs: c.cs, src: 'ai' }), spend = (b, w) => w.cost ? R(['HINCRBY', 'au:les', b, w.cost], ['HINCRBY', 'au:tot', 'lab', w.cost]) : 0;
async function make(it, o, ms, lane) {                                            // tạo một câu; lỗi chung của Google (hết lượt, ngân sách) không ghi là lỗi của câu
  const c = conf(it, o), w = c.voice === V.VOICE.m ? 'm' : 'f', [lock] = await R(['SET', 'tl:lock:' + it.id, '1', 'NX', 'EX', 60]); if (!lock) throw new E(409, 'Câu này đang được tạo.', { hold: 1, busy: 1 });
  try { return await AU.once(tryKey(it, c), async () => { const r = await AU.pay([[w, it.t]], c.style, ms, lane); await spend(it.b, r); return store(it, r, meta(c)); }); }
  catch (e) { if (!e.hold && !(e.x && e.x.hold)) await R(['HSET', 'tl:fail', it.id, String(e.message).slice(0, 300)]); throw e; } finally { await R(['DEL', 'tl:lock:' + it.id]); }
}
/* Gộp nhiều từ hoặc câu vào một lượt gọi rồi cắt theo khoảng lặng (hạn mức Google tính theo lượt). Cắt không chắc chắn thì bỏ, các mục đó được tạo riêng từng câu. */
const inner = t => /[，。？！、；：].*[一-鿿]/.test(t);                              // câu có chỗ ngắt ở giữa: khoảng nghỉ ngắn dễ cắt nhầm; luồng trả phí tạo riêng để khỏi tốn tiền cho khoảng lặng dài
const BATCH = { w: 10, e: 5, d: 5, p: 5 };
function split(x, sr, T) {
  const S = TU.spans(x, sr, 0.12), n = T.length; if (S.length < n) return null; const G = S.slice(1).map((s, i) => ({ i: i + 1, g: (s[0] - S[i][1]) / sr })).sort((a, b) => b.g - a.g), cut = G.slice(0, n - 1), rest = G[n - 1]; if (cut.length && (cut[n - 2].g < 0.3 || (rest && cut[n - 2].g < rest.g * 1.25))) return null;
  const C = [0, ...cut.map(c => c.i).sort((a, b) => a - b), S.length], P = T.map((t, k) => [S[C[k]][0], S[C[k + 1] - 1][1]]), han = t => (t.match(/[一-鿿]/g) || []).length, V2 = P.map((p, k) => (p[1] - p[0]) / sr / (han(T[k]) + 0.6)), med = V2.slice().sort((a, b) => a - b)[n >> 1];
  if (V2.some(v => v < 0.08 || v > 0.75 || v < med * 0.5 || v > med * 1.9)) return null; const pad = Math.round(sr * 0.06); return P.map(p => x.slice(Math.max(0, p[0] - pad), Math.min(x.length, p[1] + pad)));
}
async function makeBatch(L, ms, lane) {
  const t = L[0].type, short = t === 'w' || L.every(i => !inner(i.t)), c = conf(L[0]), K = L.map(i => tryKey(i, conf(i))), tag = short ? '<short pause>' : '<long pause>', text = L.map(i => /[。？！]$/.test(i.t) ? i.t : i.t + '。').join('\n' + tag + '\n'); let w;
  try { w = await AU.pay([[L[0].w, text]], c.style + ' Read each line once, in order, as a separate item, with a clear silent pause between lines.', ms, lane, L.length * (short ? 0.8 : 2)); } catch (e) { if (!e.hold && !(e.x && e.x.hold)) for (const k of K) await AU.tries.up(k); throw e; }
  await spend(L[0].b, w); const r = V.readWav(w), P = split(r.x, r.sr, L.map(i => i.t));
  if (!P) { await R(['INCR', 'au:nosplit'], ...L.map(i => ['HSET', 'au:solo', i.id, 1])); throw new Error('Không cắt chắc chắn được nhóm ' + L.length + ' mục, sẽ tạo riêng từng mục'); }
  await R(['DEL', 'au:nosplit']); let n = 0; for (let i = 0; i < L.length; i++) try { await store(L[i], V.toWav(Buffer.from(Int16Array.from(P[i], v => Math.max(-1, Math.min(1, v)) * 32767).buffer), r.sr), meta(c)); await AU.tries.clear(K[i]); n++; } catch (e) { await AU.tries.up(K[i]); await R(['HSET', 'au:solo', L[i].id, 1]); } return n;
}
/* ---------- hàng đợi tự động: 1. đề thi  2. Bài 16–23  3. Bài 1–15  4. bài khác và bài mới ---------- */
const rank = b => b >= 16 && b <= 23 ? 1 : b <= 15 ? 2 : 3;
async function plan() {
  const ex = await audState(), [a, o, f, so, ns, lc, ls] = await R(['HGETALL', 'tl:a'], ['HGETALL', 'tl:o'], ['HGETALL', 'tl:fail'], ['HGETALL', 'au:solo'], ['GET', 'au:nosplit'], ['HGETALL', 'au:les'], ['HGET', 'au:tot', 'lab']), A = HJ(a), O = HJ(o), F = H(f), SO = H(so), LC = H(lc), tr = await AU.tries.all(), rep = await AU.report(), Q = [], Ls = await lessons();
  const g = (name, x) => ({ name, total: 0, made: 0, pending: 0, approved: 0, missing: 0, hold: 0, err: 0, usd: 0, ...x }), G = { exam: g('Đề thi') };
  const put = (x, pend, ok, err) => { x.total++; if (pend || ok) x.made++; else x.missing++; if (pend) x.pending++; else if (ok) x.approved++; if (err) x.err++; };
  for (const x of ex) { put(G.exam, x.pend, x.ok); if (!x.need) continue; if (+tr[x.try] >= 2) G.exam.hold++; else Q.push({ p: +tr[x.try] > 0 ? 0.5 : 0, n: 1, e: x.est, lane: 'paid', go: ms => makeAud(x, ms) }); }
  let grp = {}; const own = rep.set.paid && !rep.set.once, gr = rep.set.paid && rep.set.once && (+ls || 0) < GRANT_USD, flush = k => { const L = grp[k]; delete grp[k]; if (!L) return; const { p, lane } = L[0], e = L.reduce((s, x) => ({ sec: s.sec + x.e.sec, usd: s.usd + x.e.usd }), { sec: 0, usd: 0 }); Q.push({ p, n: L.length, e, lane, lab: 1, gr: lane === 'paid' && !own, b: L[0].i.b, go: async ms => L.length === 1 ? (await make(L[0].i, O[L[0].i.id], ms, lane), 1) : makeBatch(L.map(x => x.i), ms, lane) }); };
  for (const i of items(Ls)) {
    const l = Ls[i.b], x = A[i.id] || {}, c = conf(i, O[i.id]), s = status(i, x, O[i.id]), gk = 'b' + i.b, t = +tr[tryKey(i, c)] || 0, G1 = G[gk] = G[gk] || g('Bài ' + i.b, { b: i.b, level: l.level, title: l.title, usd: +LC[i.b] || 0 }); put(G1, !!x.new && x.new.t === i.t, !!x.cur && x.cur.t === i.t, s === 'none' && F[i.id]);
    if (s === 'ok' || s === 'pending') continue; if (t >= 2) { G1.hold++; continue; } if (i.b === 0) { Q.push({ p: 0.2, n: 1, e: AU.est([[i.w, i.t]], c.style), lane: 'paid', b: 0, go: async ms => (await make(i, O[i.id], ms, 'paid'), 1) }); continue; }   // lời dẫn đề thi: ưu tiên như audio đề thi if (!PILOT.includes(i.b) && !rep.set.expand) continue;
    const lane = own || gr ? 'paid' : 'free', j = { i, lane, p: rank(i.b) + (t ? 0.5 : 0), e: AU.est([[i.w, i.t]], c.style) }, solo = t || SO[i.id] || (lane === 'paid' && i.type !== 'w' && inner(i.t)) || c.cs || c.voice !== V.VOICE[i.w] || !BATCH[i.type] || +ns >= 3 || process.env.AU_BATCH === '0', k = solo ? i.id : [i.b, i.type, i.w, lane, i.type !== 'w' && inner(i.t)].join(); (grp[k] = grp[k] || []).push(j); if (solo || grp[k].length >= BATCH[i.type]) flush(k);
  }
  Object.keys(grp).forEach(flush); return { jobs: Q.sort((x, y) => x.p - y.p || (x.b || 0) - (y.b || 0)), G, rep, gate: ex.some(x => x.ex === GATE && !x.ok) };
}
const capped = (p, j) => p.rep.room < (j ? j.e.usd : 0) * 1.5 || p.rep.room <= 0, ready = (p, j) => p.rep[j.lane].key && !p.rep[j.lane].block && !(j.lab && p.gate) && !(j.lane === 'paid' && capped(p, j)), cnt = L => L.reduce((s, j) => s + j.n, 0);
function alerts(p) {                                                              // trang quản lý và tác vụ nhắc hằng ngày cùng đọc danh sách này
  const r = p.rep, o = [], add = (id, text) => o.push({ id, text }), lab = cnt(p.jobs.filter(j => j.lane === 'free')), t = k => Object.values(p.G).reduce((s, g) => s + g[k], 0);
  if (p.gate) add('gate', 'Audio bài học sẽ tự chạy sau khi cô duyệt đủ audio đề thi cuối khóa Bài 16–22.');
  if (r.spent.pct >= 90) add('p90', 'Đã dùng ' + r.spent.pct + '% tổng ngân sách.'); else if (r.spent.pct >= 70) add('p70', 'Đã dùng ' + r.spent.pct + '% tổng ngân sách.');
  const nx = p.jobs.find(j => j.lane === 'paid'); if (nx && capped(p, nx)) add('stop', 'Tác vụ trả phí đã dừng vì chạm giới hạn ngân sách.');
  for (const l of ['paid', 'free']) { const b = r[l].block; if (b && ['key', 'credit'].includes(b.why)) add(l + b.why, (l === 'paid' ? 'Khóa trả phí: ' : 'Khóa miễn phí: ') + b.text); } if (r.paid.block && r.paid.block.free) add('notier', 'Google vẫn tính khóa trả phí là gói miễn phí: Billing chưa gắn đúng project của khóa, hoặc chưa cập nhật xong.');
  if (lab && !r.free.key) add('nofree', lab + ' audio bài học đang chờ khóa miễn phí.');
  if (p.G.exam.total && !p.G.exam.missing && !p.G.exam.hold && !p.jobs.some(j => j.lane === 'paid')) add('examdone', 'Audio đề thi đã tạo đủ. Chưa có việc nào khác cần Billing.'); if (t('total') && !t('missing') && !p.jobs.length) add('alldone', 'Đã tạo đủ toàn bộ audio. Cô có thể cân nhắc tắt Billing.'); return o;
}
async function dash(p) {
  p = p || await plan(); const t = k => Object.values(p.G).reduce((s, g) => s + g[k], 0), [l] = await R(['GET', 'au:lock']), sum = (L, k) => L.reduce((s, j) => s + j.e[k], 0), Z = p.jobs.filter(j => j.lane === 'paid'), W = p.jobs.filter(j => j.lane === 'free');
  return { running: !!l, ...Object.fromEntries(['total', 'made', 'pending', 'approved', 'missing', 'hold', 'err'].map(k => [k, t(k)])), queue: { left: cnt(p.jobs), ready: cnt(p.jobs.filter(j => ready(p, j))), calls: p.jobs.length, sec: Math.round(sum(p.jobs, 'sec')), paid: cnt(Z), paidUsd: sum(Z, 'usd'), free: cnt(W), freeUsd: sum(W, 'usd'), days: Math.ceil(W.length / p.rep.free.limit) }, alerts: alerts(p), ...p.rep, groups: Object.values(p.G) };
}
// Google giới hạn 10 lượt mỗi phút (gói trả phí bậc 1): các lượt bắt đầu cách nhau 6,7 giây; luồng miễn phí 21 giây
async function run(ms) {                                                          // một lượt chạy; gọi lại bao nhiêu lần cũng không tạo trùng
  const t0 = Date.now(), p = await plan(), out = { done: 0, failed: 0 }; if (!p.rep.set.auto || !p.jobs.some(j => ready(p, j))) return { ...out, ...(await dash(p)) };
  const [lock] = await R(['SET', 'au:lock', '1', 'NX', 'EX', 75]); if (!lock) return { ...out, busy: true, ...(await dash(p)) };
  try {
    const q = await plan(), down = {}, jobs = q.jobs.filter(j => ready(q, j)), slow = !!process.env.VERCEL; let next = +(await R(['GET', 'au:next']))[0] || 0;
    const work = async () => { for (let j; (j = jobs.shift());) {
      if (down[j.lane]) continue; const s = await AU.set(); if (Date.now() - t0 > ms || !s.auto) break; if (j.lab && j.lane === 'paid' && !(s.paid && (!j.gr || s.once))) continue;
      if (j.lab && j.n > 1 && +(await R(['GET', 'au:nosplit']))[0] >= 3) continue;
      if (slow) { const at = Math.max(Date.now(), next); next = at + (j.lane === 'free' ? 21000 : 6700); if (at - t0 > ms) break; await new Promise(r => setTimeout(r, at - Date.now())); await R(['SET', 'au:next', next]); if (down[j.lane]) continue; }
      try { const n = await j.go(Math.min(45000, 55000 - (Date.now() - t0))); out.done += n || 1; } catch (e) { const x = e.x || {}; if (x.busy) continue; if (e.hold || x.hold) { out.stop = String(e.message).slice(0, 300); down[j.lane] = 1; continue; } out.failed++; out.err = String(e.message).slice(0, 200); if (await AU.block(j.lane)) down[j.lane] = 1; } } };
    await Promise.all(Array.from({ length: jobs[0] && jobs[0].lane === 'paid' ? 3 : 1 }, work)); const s = await AU.set(); if (s.paid && s.once && !(await plan()).jobs.some(j => j.gr)) await AU.save({ paid: false });
  } finally { await R(['DEL', 'au:lock']); } return { ...out, ...(await dash()) };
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
    return { styles: V.STYLE, items: items(L).map(i => { const a = A[i.id] || {}, c = conf(i, O[i.id]), z = r => r && { f: r.f, dur: r.dur, rate: r.rate, ver: r.ver, src: r.src, clip: r.clip || undefined }; return { ...i, voice: c.voice, ...(c.cs ? { style: c.style } : {}), st: status(i, a, O[i.id], F[i.id]), err: F[i.id], cur: z(a.cur), new: z(a.new), prev: z(a.prev) }; }), lessons: Object.keys(L).map(b => ({ b: +b, level: L[b].level, title: L[b].title, live: !!H(p)[b], texts: L[b].texts.map(x => ({ id: x.id, title: x.title, own: t.includes(x.id) })) })), key: !!process.env.GEMINI_API_KEY, mp3: !!(await V.lame()), model: V.MODEL };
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
      const old = a.prev; a.prev = a.cur; a.cur = a.new; delete a.new; const junk = [a.cur.wav, a.cur.base].filter(f => f && f !== a.cur.f); delete a.cur.wav; delete a.cur.base; await R(['HSET', 'tl:a', id, JSON.stringify(a)], ['HSET', 'tl:pub', a.cur.f, 1]); for (const f of junk) await delBlob(f); await drop(old); out.n++; } return out;
  },
  // Duyệt tất cả audio đang chờ trên toàn website, không theo bộ lọc. Chỉ bản đã tạo xong, có tệp hợp lệ, và chưa có bản đã duyệt (bản đã duyệt giữ nguyên).
  // Không gọi API tạo audio. Làm theo lô trong ~20 giây; trả left > 0 thì gọi tiếp.
  async approveAll(b) {
    const all = items(await lessons()), A = HJ((await R(['HGETALL', 'tl:a']))[0]), ok = [], keep = [], bad = [];
    for (const it of all) { const a = A[it.id]; if (!a || !a.new || a.new.t !== it.t) continue; if (a.cur) { keep.push(it.id); continue; } (a.new.f ? ok : bad).push(it.id); }
    if (ok.length) { const ex = await R(...ok.map(id => ['HEXISTS', 'tl:blob', A[id].new.f])); for (let i = ok.length - 1; i >= 0; i--) if (!+ex[i]) bad.push(ok.splice(i, 1)[0]); }
    if (b.dry) return { n: ok.length, keep: keep.length, bad: bad.length };
    const end = Date.now() + 20000; let n = 0; for (let k = 0; k < ok.length && Date.now() < end; k += 50) n += (await T.approve({ ids: ok.slice(k, k + 50) })).n;
    return { n, left: Math.max(0, ok.length - n), keep: keep.length, bad: bad.length };
  },
  async reject(b) { const [av] = await R(['HGET', 'tl:a', String(b.id)]), a = J(av); if (a && a.new) { const n = a.new; delete a.new; const it = items(await lessons()).find(i => i.id === b.id), [o] = await R(['HGET', 'tl:o', String(b.id)]); if (it) await AU.tries.hold(tryKey(it, conf(it, J(o)))); await R(['HSET', 'tl:a', b.id, JSON.stringify(a)]); await drop(n); } return { ok: true }; },
  // Chỉnh tốc độ giữ cao độ từ bản gốc, không gọi API. Bản mới chờ duyệt. Gọi lại tới khi left = 0
  async tune(b) {
    const rate = Math.min(1.4, Math.max(1, +b.rate || 1)), end = Date.now() + 25000; let n = 0, left = 0;
    for (const id of (b.ids || []).slice(0, 2000)) { if (Date.now() > end) { left++; continue; } const [av] = await R(['HGET', 'tl:a', String(id)]), a = J(av), r = a && (a.new || a.cur); if (!r || r.src !== 'ai' || (r.rate || 1) === rate) continue;
      const src = r.wav || r.base || r.f, x = await getBlob(src); if (!x) continue; const d = await TU.decode(x.buf), m = TU.tune(d.x, d.sr, rate, false), e = await V.encode(m), base = a.new ? src : await putBlob(x.buf, x.type), { wav, ...rest } = r;
      a.new = { ...rest, base, rate, f: await putBlob(e.buf, e.type), type: e.type, dur: Math.round(m.dur * 100) / 100, lufs: m.lufs, clip: m.clip, at: Date.now(), ver: ((a.cur || {}).ver || 0) + 1 }; const gone = r !== a.cur && r.f !== base ? r.f : null; await R(['HSET', 'tl:a', id, JSON.stringify(a)]); await delBlob(gone); n++; }
    return { n, left };
  },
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
  for (const i of items({ [n]: { ...l, site: [] } })) { const x = A[i.id] || {}, r = all && x.new && x.new.t === i.t ? x.new : x.cur; if (r && r.t === i.t) au[i.id] = { f: r.f, d: r.dur }; }
  const { site: _, ...pub } = l; return { b: +n, ...pub, audio: au, ids: Object.fromEntries(items({ [n]: { ...l, site: [] } }).map(i => [i.type + '|' + (i.text ? i.id : i.t), i.id])), live: !!live };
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
      if (q.get('a') === 'voice') { const L = items(await lessons()), [v] = await R(['HGETALL', 'tl:a']), A = HJ(v), m = {}; for (const i of L) { const c = (A[i.id] || {}).cur, k = vkey(i.t); if (c && c.t === i.t && !m[k]) m[k] = c.f; } res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=600'); res.statusCode = 200; return res.end(JSON.stringify(m)); }
      return send(200, q.get('a') === 'index' ? await U.index() : { key: !!process.env.GEMINI_API_KEY, encoder: await V.encode({ s: Int16Array.from({ length: 24000 }, (_, i) => 8000 * Math.sin(i / 20)), sr: 24000 }).then(e => e.type + ' ' + e.buf.length + ' ' + e.buf.slice(0, 2).toString('hex')), model: V.MODEL, items: items(DATA).length });
    }
    let b = req.body; if (typeof b === 'string') b = J(b); b = b || {}; const a = String(b.a || ''), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (a.startsWith('t.')) { try { await require('./_auth.js').gate(R, b.tk, ['audio', 'textlab']); } catch (x) { return send(x.s || 401, { error: x.message }); } if (!own(T, a.slice(2))) return send(400, { error: 'Lệnh không hợp lệ.' }); return send(200, await T[a.slice(2)](b)); }
    if (own(U, a)) return send(200, await U[a](b)); send(400, { error: 'Lệnh không hợp lệ.' });
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message, ...(e.x || {}) }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi, thử lại sau ít giây.' }); }
};
module.exports = Object.assign(main, { tick, exam });
