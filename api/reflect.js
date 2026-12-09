// MIAO REFLECTION 课程反馈 + MIAO STORIES. Khoá Redis "rf:" (tách khỏi đề thi "as:", Audio Manager/Text Lab "tl:", "au:").
// Học viên đăng nhập bằng tài khoản MIAOCHINESE (họ tên + lớp, phiên as:mt dùng chung với trang Kết quả kiểm tra). Cô dùng phiên as:tk của trang giáo viên.
// Không tự công bố review; chỉ công bố khi học viên đồng ý và cô chọn. Không sửa nội dung review; bản rút gọn phải được học viên xác nhận.
const { R, E, J, H, HJ, rnd, norm, SCRIPT_URL, pidOf, resultsOf } = require('./assess.js').lib;
const DAY = 864e5, MAXPUB = 6, SITE = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'miaochinese-site.vercel.app');
const SK = ['听力 – Nghe', '口语 – Nói', '阅读 – Đọc', '写作 – Viết', '发音 – Phát âm', '词汇 – Từ vựng', '语法 – Ngữ pháp', 'Tự tin giao tiếp'];
const q = (id, t, x, o) => ({ id, t, x, req: false, on: true, ...o });
// Mẫu câu hỏi mặc định. Mã câu cố định để tổng hợp và so sánh giữa các khóa.
const BANK = () => [
  { k: 'A', title: 'Đánh giá chung', zh: '总体评价', sub: 'Cảm nhận chung của em về khóa học vừa qua.', qs: [q('a1', 'star', 'Em hài lòng như thế nào về khóa học vừa qua?', { req: true })] },
  { k: 'B', title: 'Nội dung bài học', zh: '课程内容', sub: '1 là chưa đồng ý, 5 là rất đồng ý.', qs: ['Nội dung bài học dễ hiểu.', 'Bài học có tính ứng dụng thực tế.', 'Tốc độ giảng dạy phù hợp.', 'Tài liệu học tập được trình bày rõ ràng.', 'Bài tập và trò chơi giúp em ghi nhớ kiến thức.', 'Khóa học giúp em tiến bộ về tiếng Trung.'].map((x, i) => q('b' + (i + 1), 'scale', x, { req: true })) },
  { k: 'C', title: 'Giáo viên', zh: '老师', sub: 'Em cứ chia sẻ thật lòng, cô đọc để dạy tốt hơn.', qs: ['Cô giải thích kiến thức rõ ràng.', 'Cô tạo không khí học tập thoải mái.', 'Cô quan tâm và hỗ trợ học viên.', 'Cô sửa lỗi phát âm và ngữ pháp hiệu quả.', 'Cô tạo cơ hội để em thực hành tiếng Trung.', 'Phương pháp giảng dạy giúp em có động lực học tập.'].map((x, i) => q('c' + (i + 1), 'scale', x, { req: true })) },
  { k: 'D', title: 'Website MIAOCHINESE', zh: '学习网站', sub: 'Chức năng nào em chưa dùng thì chọn “Chưa sử dụng”.', qs: ['Website dễ sử dụng.', 'Hình ảnh và tài liệu sinh động.', 'Audio hỗ trợ luyện phát âm và luyện nghe.', 'Flashcard giúp ghi nhớ từ vựng.', 'Các trò chơi giúp ôn tập hiệu quả.', 'Text Lab giúp luyện tập bài khóa.', 'MIAO ASSESSMENT thuận tiện khi làm bài kiểm tra.'].map((x, i) => q('d' + (i + 1), 'scale', x, { req: true, na: true })) },
  { k: 'E', title: 'Tự nhìn lại', zh: '自我反思', sub: 'Không có câu trả lời đúng hay sai, em viết điều mình thật sự thấy.', qs: [q('e0', 'multi', 'Em cảm thấy mình đã tiến bộ ở những kỹ năng nào? (chọn nhiều)', { opts: SK }), q('e1', 'text', 'Điều em tự hào nhất về bản thân sau khóa học này là gì?'), q('e2', 'text', 'Em vẫn gặp khó khăn ở những nội dung nào?'), q('e3', 'text', 'Em đã duy trì thói quen tự học như thế nào?'), q('e4', 'multi', 'Em muốn cải thiện kỹ năng nào trong thời gian tới?', { opts: SK, more: true })] },
  { k: 'F', title: 'Góp ý và mong muốn', zh: '建议与期待', sub: 'Mọi góp ý đều giúp lớp học tốt hơn.', qs: [q('f1', 'text', 'Điều em thích nhất trong khóa học vừa qua là gì?'), q('f2', 'text', 'Em có điều gì muốn góp ý hoặc nhắn gửi đến cô Diệu không?'), q('f3', 'text', 'Theo em, MIAOCHINESE cần cải thiện những gì?'), q('f4', 'text', 'Em mong muốn được học thêm hoặc trải nghiệm điều gì trong khóa học mới?'), q('f5', 'text', 'Mục tiêu của em trong khóa học tiếp theo là gì?')] },
  { k: 'G', title: 'Course Review', zh: '课程评价', sub: 'Không bắt buộc. Em viết thật lòng, không cần khen.', qs: [q('g1', 'review', 'Nếu giới thiệu khóa học này cho một người bạn, em sẽ nói gì?'), q('g2', 'consent', 'Em có đồng ý cho MIAOCHINESE chia sẻ nhận xét này không?', { req: true })] },
  { k: 'H', title: 'Mục tiêu khóa học', zh: '学习目标', sub: 'Đặt mục tiêu để cuối khóa em tự nhìn lại.', qs: [q('h1', 'text', 'Mục tiêu của em trong khóa học này là gì?', { req: true }), q('h2', 'multi', 'Em muốn tập trung cải thiện kỹ năng nào?', { opts: SK }), q('h3', 'text', 'Mỗi tuần em dự định tự học như thế nào?')] }
];
const KINDS = { end: ['Cuối khóa học', 'ABCDEFG'], mid: ['Giữa khóa học', 'ABCEF'], exam: ['Sau kỳ thi', 'AEF'], lesson: ['Sau bài học / nhóm bài', 'BF'], web: ['Trải nghiệm website', 'DF'], self: ['Reflection cá nhân định kỳ', 'EF'], start: ['Đầu khóa – đặt mục tiêu', 'H'] };
const tpl = kind => { const on = (KINDS[kind] || KINDS.end)[1]; return BANK().map(s => ({ ...s, on: on.includes(s.k) })); };
const cleanQ = x => ({ id: String(x.id).slice(0, 12), t: ['star', 'scale', 'multi', 'text', 'review', 'consent'].includes(x.t) ? x.t : 'text', x: String(x.x || '').slice(0, 300), req: !!x.req, on: x.on !== false, ...(x.na ? { na: true } : {}), ...(x.more ? { more: true } : {}), ...(Array.isArray(x.opts) ? { opts: x.opts.slice(0, 12).map(o => String(o).slice(0, 60)) } : {}) });
const cleanSecs = L => (L || []).slice(0, 12).map(s => ({ k: String(s.k).slice(0, 4), title: String(s.title || '').slice(0, 80), zh: String(s.zh || '').slice(0, 20), sub: String(s.sub || '').slice(0, 200), on: !!s.on, qs: (s.qs || []).slice(0, 20).map(cleanQ) }));
const active = c => c.secs.filter(s => s.on).map(s => ({ ...s, qs: s.qs.filter(x => x.on) })).filter(s => s.qs.length);
const live = (c, now) => c.st === 'open' && !c.del && !(c.due && now > c.due);

async function loadC(id) { id = String(id || ''); const [v] = await R(['HGET', 'rf:camps', id]); let c = J(v); if (!c && /^[a-z0-9-]{3,40}$/.test(id)) c = (await allC()).find(x => x.slug === id && !x.del); if (!c) throw new E(404, 'Không tìm thấy đợt đánh giá. Em kiểm tra lại link cô gửi nhé.'); return c; }
const SLUG1622 = 'cuoi-khoa-16-22', CLS1622 = ['m26.02', 'm26.03'];
// đợt cuối khóa Bài 16–22: link dễ đọc và học viên lớp M26.02, M26.03 (thêm một lần, không bỏ ai đã có)
async function fix1622() {
  const c = (await allC()).find(x => x.seed && !x.del); if (!c) return; let ch = false; if (!c.slug && !(await allC()).some(x => x.slug === SLUG1622)) { c.slug = SLUG1622; ch = true; }
  const [done] = await R(['GET', 'rf:seed:1622b']); if (!done) { const ro = await roster(), add = ro.filter(r => CLS1622.includes(norm(r.cls))).map(r => pidOf(r.name, r.cls)); if (add.length) { c.pids = [...new Set([...(c.pids || []), ...add])]; c.cls = [...new Set(ro.filter(r => c.pids.includes(pidOf(r.name, r.cls))).map(r => r.cls))]; ch = true; await R(['SET', 'rf:seed:1622b', Date.now()]); } }
  if (ch) await saveC(c);
}
const saveC = c => R(['HSET', 'rf:camps', c.id, JSON.stringify(c)]);
async function allC() { const [v] = await R(['HGETALL', 'rf:camps']); return Object.values(HJ(v)).filter(Boolean).sort((a, b) => b.created - a.created); }
const roster = async () => J((await R(['GET', 'as:roster']))[0]) || [];

/* ---------- kiểm tra câu trả lời ---------- */
function check(c, ans, final) {
  const out = {}, miss = [];
  for (const s of active(c)) for (const x of s.qs) {
    let v = ans[x.id];
    if (x.t === 'star' || x.t === 'scale') { if (v === 'na' && x.na) out[x.id] = 'na'; else if (+v >= 1 && +v <= 5) out[x.id] = Math.round(+v); else v = null; }
    else if (x.t === 'multi') { const sel = (Array.isArray(v) ? v : (v && v.sel) || []).map(Number).filter(i => i >= 0 && i < (x.opts || []).length), more = x.more && v && v.more ? String(v.more).slice(0, 500) : ''; if (sel.length || more) out[x.id] = { sel: [...new Set(sel)], ...(more ? { more } : {}) }; else v = null; }
    else if (x.t === 'consent') { const m = v && ['name', 'anon', 'private'].includes(v.m) ? v.m : 'private'; out[x.id] = { m: c.mode === 'anon' && m === 'name' ? 'anon' : m, ...(v && v.adult ? { adult: true } : {}) }; }
    else { const t = String(v == null ? '' : v).trim().slice(0, 2000); if (t) out[x.id] = t; else v = null; }
    if (x.req && out[x.id] == null) miss.push(x.x);
  }
  const g = out.g2; if (final && g && g.m === 'name' && !g.adult) miss.push('Xác nhận đủ 18 tuổi hoặc đã có đồng ý của phụ huynh để hiện tên');
  return { ans: out, miss };
}

/* ---------- tổng hợp cơ bản, không gọi AI: chỉ dùng chính câu trả lời của học viên ---------- */
const STOP = new Set('em cô và là có không thì của cho với được những các một rất nhiều này đó mình khi để như về trong cũng đã sẽ hơn nữa lắm thêm vì nên mà hay rồi bài học khóa'.split(' '));
function phrases(texts) { const m = {}; for (const t of texts) { const w = norm(t).replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean), seen = new Set(); for (let i = 0; i < w.length - 1; i++) { if (STOP.has(w[i]) && STOP.has(w[i + 1])) continue; const p = w[i] + ' ' + w[i + 1]; if (!seen.has(p)) { seen.add(p); m[p] = (m[p] || 0) + 1; } } } return Object.entries(m).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12); }
function summary(c, rows, total) {
  const Q = {}, avg = L => L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length * 100) / 100 : null, sec = {};
  for (const s of active(c)) for (const x of s.qs) {
    const v = rows.map(r => r.ans[x.id]).filter(a => a != null), o = { id: x.id, sec: s.k, t: x.t, x: x.x, n: v.length };
    if (x.t === 'star' || x.t === 'scale') { const nums = v.filter(a => a !== 'na'); o.avg = avg(nums); o.na = v.length - nums.length; o.dist = [1, 2, 3, 4, 5].map(k => nums.filter(a => a === k).length); (sec[s.k] = sec[s.k] || []).push(...nums); }
    else if (x.t === 'multi') { o.count = (x.opts || []).map((op, i) => [op, v.filter(a => a.sel.includes(i)).length]).sort((a, b) => b[1] - a[1]); o.more = v.map(a => a.more).filter(Boolean); }
    else if (x.t === 'consent') o.count = ['name', 'anon', 'private'].map(m => [m, v.filter(a => a.m === m).length]);
    else o.texts = v;
    Q[x.id] = o;
  }
  const T = ids => ids.flatMap(i => (Q[i] && (Q[i].texts || Q[i].more)) || []), scales = Object.values(Q).filter(o => o.avg != null && o.t === 'scale');
  return {
    done: rows.length, total, rate: total ? Math.round(rows.length / total * 100) : 0, q: Q,
    avg: { A: Q.a1 ? Q.a1.avg : null, B: avg(sec.B || []), C: avg(sec.C || []), D: avg(sec.D || []) },
    // nhóm theo nội dung có thật trong phản hồi: không tự viết thêm ý kiến
    groups: { strong: { items: scales.filter(o => o.avg >= 4.5).map(o => [o.x, o.avg]), texts: T(['f1', 'e1']) }, fix: { items: scales.filter(o => o.avg < 3.5).map(o => [o.x, o.avg]), texts: T(['f3', 'f2', 'e2']) }, wish: { texts: T(['f4', 'f5', 'h1']) }, adjust: { items: scales.filter(o => o.avg < 4).sort((a, b) => a.avg - b.avg).map(o => [o.x, o.avg]) } },
    common: { fb: phrases(T(['f2', 'f3'])), wish: phrases(T(['f4', 'f5'])) }
  };
}

/* ---------- review công khai ---------- */
// st: private | eligible | selected | published | unpublished
async function revs() { const [v] = await R(['HGETALL', 'rf:rev']); return Object.values(HJ(v)).filter(Boolean); }
const putRev = r => R(['HSET', 'rf:rev', r.rid, JSON.stringify(r)]);
function pubView(r) { return { id: r.rid, stars: r.stars || null, text: r.short && r.shortOk ? r.short : r.text, name: r.display === 'name' && r.consent === 'name' ? r.name : 'Học viên MIAOCHINESE', label: r.label || r.level || '' }; }
async function stories() { return (await revs()).filter(r => r.st === 'published' && r.consent !== 'private').sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, MAXPUB).map(pubView); }
async function setConsent(r, m, adult) {
  r.consent = m; if (adult != null) r.adult = !!adult; r.cAt = Date.now();
  if (m === 'private') { r.st = 'private'; } else { if (m !== 'name') r.display = 'anon'; if (r.st === 'private') r.st = 'eligible'; }
  await putRev(r);
}

/* ---------- học viên ---------- */
async function stud(k) { if (!/^[0-9a-f]{32}$/.test(k || '')) throw new E(401, 'Em đăng nhập lại nhé.'); const [v] = await R(['GET', 'as:mt:' + k]); if (!v) throw new E(401, 'Em đăng nhập lại nhé.'); return J(v); }
async function history(pid) {
  const C = await allC(); if (!C.length) return []; const v = await R(...C.map(c => ['HGET', 'rf:r:' + c.id, pid]));
  return C.map((c, i) => ({ c, r: J(v[i]) })).filter(x => x.r && x.r.done && !x.c.del).map(({ c, r }) => ({ id: c.id, title: c.title, kind: c.kind, kindName: (KINDS[c.kind] || [])[0], level: c.level, range: c.range, at: r.at, ans: r.ans, secs: active(c) })).sort((a, b) => a.at - b.at);
}
const goalOf = h => { for (let i = h.length - 1; i >= 0; i--) { const a = h[i].ans; if (a.f5 || a.h1) return { text: a.f5 || a.h1, title: h[i].title, at: h[i].at }; } return null; };
const U = {
  async login(b) {
    const j = await (await fetch(SCRIPT_URL + '?' + new URLSearchParams({ action: 'login', student: String(b.s || ''), cls: String(b.c || '') }))).json().catch(() => null); if (!j) throw new E(502, 'Chưa kết nối được danh sách lớp, em thử lại.'); if (!j.ok) throw new E(403, j.error || 'Không thấy tên này.');
    const k = rnd(16); await R(['SET', 'as:mt:' + k, JSON.stringify({ s: j.student, c: j.cls, pid: pidOf(j.student, j.cls) }), 'EX', 43200]); return { k, s: j.student, c: j.cls };
  },
  async mine(b) {
    const m = await stud(b.k), now = Date.now(), C = (await allC()).filter(c => !c.del && !c.arch && c.st !== 'draft' && (c.pids || []).includes(m.pid)), open = [];
    for (const c of C) { if (!live(c, now)) continue; const [r, d] = await R(['HGET', 'rf:r:' + c.id, m.pid], ['SISMEMBER', 'rf:d:' + c.id, m.pid]), x = J(r); const done = c.mode === 'anon' ? !!+d : !!(x && x.done); open.push({ id: c.id, title: c.title, kind: c.kind, kindName: KINDS[c.kind][0], due: c.due, mode: c.mode, done, draft: !!(x && !x.done) }); }
    const h = await history(m.pid), R2 = (await revs()).filter(r => r.pid === m.pid);
    return { s: m.s, c: m.c, open, hist: h.map(({ secs, ...x }) => x), goal: goalOf(h), reviews: R2.map(r => ({ rid: r.rid, title: r.title, text: r.text, consent: r.consent, adult: !!r.adult, st: r.st, short: r.short && !r.shortOk && !r.shortNo ? r.short : null })), tests: await resultsOf(m.pid, true) };
  },
  async form(b) {
    const m = await stud(b.k); await fix1622(); const c = await loadC(b.id), now = Date.now();
    if (c.del) throw new E(404, 'Đợt đánh giá này không còn.', { state: 'gone' }); if (!(c.pids || []).includes(m.pid)) throw new E(403, 'Đợt đánh giá này không dành cho lớp của em. Nếu em nghĩ là nhầm, em báo cô nhé.', { state: 'other', title: c.title });
    if (c.st === 'draft') throw new E(409, 'Cô chưa mở đợt đánh giá này. Em quay lại sau nhé.', { state: 'draft', title: c.title });
    const [r, d] = await R(['HGET', 'rf:r:' + c.id, m.pid], ['SISMEMBER', 'rf:d:' + c.id, m.pid]), x = J(r), h = await history(m.pid);
    return { id: c.id, title: c.title, kind: c.kind, kindName: KINDS[c.kind][0], mode: c.mode, due: c.due, level: c.level, range: c.range, cls: m.c, name: m.s, open: live(c, now), state: c.st === 'closed' ? 'closed' : c.due && now > c.due ? 'expired' : 'open', secs: active(c), draft: c.mode === 'named' && x ? x.ans : null, done: c.mode === 'anon' ? !!+d : !!(x && x.done), goal: goalOf(h) };
  },
  async save(b) {                                                                   // bản nháp: chỉ với đợt có tên; đợt ẩn danh chỉ lưu nháp trên máy học viên
    const m = await stud(b.k), c = await loadC(b.id); if (c.mode === 'anon') throw new E(409, 'Đợt ẩn danh chỉ lưu nháp trên máy của em.'); if (!(c.pids || []).includes(m.pid) || !live(c, Date.now())) throw new E(409, 'Đợt đánh giá đã đóng.');
    const [r] = await R(['HGET', 'rf:r:' + c.id, m.pid]), x = J(r) || { pid: m.pid, name: m.s, cls: m.c }; if (x.done) throw new E(409, 'Em đã nộp rồi.');
    x.ans = check(c, b.ans || {}, false).ans; x.draftAt = Date.now(); await R(['HSET', 'rf:r:' + c.id, m.pid, JSON.stringify(x)]); return { ok: true, at: x.draftAt };
  },
  async submit(b) {
    const m = await stud(b.k), c = await loadC(b.id), now = Date.now(); if (!(c.pids || []).includes(m.pid)) throw new E(403, 'Đợt đánh giá này không dành cho em.'); if (!live(c, now)) throw new E(409, 'Đợt đánh giá đã đóng.');
    const { ans, miss } = check(c, b.ans || {}, true); if (miss.length) throw new E(400, 'Em còn thiếu: ' + miss.slice(0, 3).join('; ') + (miss.length > 3 ? '…' : ''), { miss });
    const [added] = await R(['SADD', 'rf:d:' + c.id, m.pid]); if (!+added) throw new E(409, 'Em đã nộp đợt đánh giá này rồi.');
    let wk = null; const g = ans.g2, text = ans.g1, rid = rnd(8);
    if (c.mode === 'anon') {
      // ẩn danh thực sự: không lưu tên, mã học viên hay giờ nộp cùng câu trả lời; chỉ lưu ngày
      await R(['HSET', 'rf:a:' + c.id, rnd(8), JSON.stringify({ ans, day: new Date(now + 7 * 36e5).toISOString().slice(0, 10) })]);
      if (text) { wk = rnd(12); await putRev({ rid, cid: c.id, title: c.title, wk, name: '', cls: '', level: c.level, text, stars: typeof ans.a1 === 'number' ? ans.a1 : null, consent: g ? g.m : 'private', display: 'anon', st: g && g.m !== 'private' ? 'eligible' : 'private', at: now }); }
    } else {
      await R(['HSET', 'rf:r:' + c.id, m.pid, JSON.stringify({ pid: m.pid, name: m.s, cls: m.c, ans, at: now, done: true })]);
      if (text) { const ro = (await roster()).find(r => pidOf(r.name, r.cls) === m.pid) || {}; await putRev({ rid, cid: c.id, title: c.title, pid: m.pid, name: m.s, cls: m.c, child: /trẻ|tre em|thiếu nhi/i.test(ro.group || ''), level: c.level, text, stars: typeof ans.a1 === 'number' ? ans.a1 : null, consent: g ? g.m : 'private', adult: !!(g && g.adult), display: g && g.m === 'name' ? 'name' : 'anon', st: g && g.m !== 'private' ? 'eligible' : 'private', at: now }); }
    }
    return { ok: true, wk, rid: text ? rid : null };
  },
  async consent(b) {                                                               // đổi hoặc rút lại đồng ý: rút lại thì gỡ khỏi trang công khai ngay
    const m = b.wk ? null : await stud(b.k), L = await revs(), r = L.find(x => x.rid === b.rid && (m ? x.pid === m.pid : x.wk && x.wk === b.wk)); if (!r) throw new E(404, 'Không tìm thấy nhận xét.');
    const md = ['name', 'anon', 'private'].includes(b.m) ? b.m : 'private'; if (md === 'name' && (r.wk || !b.adult)) throw new E(400, r.wk ? 'Nhận xét ẩn danh không hiện tên được.' : 'Em xác nhận đủ 18 tuổi hoặc đã có đồng ý của phụ huynh nhé.');
    await setConsent(r, md, md === 'name' ? true : undefined); return { ok: true, st: r.st };
  },
  async short(b) { const m = await stud(b.k), r = (await revs()).find(x => x.rid === b.rid && x.pid === m.pid); if (!r || !r.short) throw new E(404, 'Không có đề xuất.'); if (b.ok) { r.shortOk = true; delete r.shortNo; } else { r.shortNo = true; delete r.shortOk; } await putRev(r); return { ok: true }; },
  async peek(b) { await fix1622(); let c; try { c = await loadC(b.f); } catch (e) { return { ok: false }; } if (c.del) return { ok: false }; return { ok: true, title: c.title, level: c.level, range: c.range, due: c.due, mode: c.mode }; },
  async anonRev(b) { const L = await revs(), w = new Set((b.wks || []).slice(0, 50).map(String)); return { reviews: L.filter(r => r.wk && w.has(r.wk)).map(r => ({ rid: r.rid, wk: r.wk, title: r.title, text: r.text, consent: r.consent, st: r.st })) }; }
};

/* ---------- giáo viên ---------- */
async function seed() {                                                            // mẫu cuối khóa cho lớp vừa thi Bài 16–22: tạo một lần, để nháp cho cô xem
  if (!(await R(['SET', 'rf:seed:1622', Date.now(), 'NX']))[0]) return;
  const [sv] = await R(['HGETALL', 'as:sessions']), S = Object.values(HJ(sv)).filter(x => x && !x.del && !x.test && (x.exam === 'final-16-22-A' || /16.?22/.test(x.title || ''))), pids = new Set(), cls = new Set();
  for (const x of S) { const [p] = await R(['HGETALL', 'as:s:' + x.id + ':p']); for (const v of Object.values(HJ(p))) { pids.add(v.pid); cls.add(v.cls); } }
  const id = rnd(6); await saveC({ id, title: 'Đánh giá cuối khóa Bài 16–22 · 课程反馈', kind: 'end', level: 'MIAO Level 2', range: 'Bài 16–22', cls: [...cls], pids: [...pids], due: Date.now() + 10 * DAY, mode: 'named', secs: tpl('end'), st: 'draft', created: Date.now(), seed: 1 });
}
async function rows(c) { if (c.mode === 'anon') { const [a] = await R(['HGETALL', 'rf:a:' + c.id]); return Object.values(HJ(a)).filter(Boolean).sort((x, y) => (x.day < y.day ? -1 : 1)); } const [a] = await R(['HGETALL', 'rf:r:' + c.id]); return Object.values(HJ(a)).filter(x => x && x.done).sort((x, y) => x.at - y.at); }
const T = {
  async list() { await seed(); await fix1622(); const C = await allC(), out = []; for (const c of C) { const [n] = await R(['SCARD', 'rf:d:' + c.id]); out.push({ id: c.id, title: c.title, kind: c.kind, kindName: (KINDS[c.kind] || [])[0], level: c.level, range: c.range, cls: c.cls, mode: c.mode, st: c.st, due: c.due, test: !!c.test, arch: c.arch || 0, del: c.del || 0, created: c.created, total: (c.pids || []).length, done: +n || 0, expired: c.st === 'open' && c.due && Date.now() > c.due }); } return { list: out, kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v[0]])), roster: (await roster()).map(r => ({ ...r, pid: pidOf(r.name, r.cls) })), pending: (await revs()).filter(r => r.st === 'eligible').length }; },
  async tpl(b) { return { secs: tpl(b.kind) }; },
  get: async b => ({ camp: await loadC(b.id) }),
  async save(b) {
    const x = b.camp || {}, now = Date.now(); let c = x.id ? await loadC(x.id) : { id: rnd(6), created: now, st: 'draft' }; const [n] = await R(['SCARD', 'rf:d:' + c.id]);
    c.title = String(x.title || '').trim().slice(0, 120) || 'Đợt đánh giá'; c.kind = KINDS[x.kind] ? x.kind : 'end'; c.level = String(x.level || '').slice(0, 60); c.range = String(x.range || '').slice(0, 80);
    c.pids = [...new Set((x.pids || []).map(String))].slice(0, 500); const ro = await roster(); c.cls = [...new Set(ro.filter(r => c.pids.includes(pidOf(r.name, r.cls))).map(r => r.cls))];
    c.due = x.due ? Date.parse(x.due) || +x.due || 0 : 0; if (x.test != null) c.test = !!x.test;
    if (+n && (x.mode !== c.mode || JSON.stringify(cleanSecs(x.secs)) !== JSON.stringify(c.secs))) { if (x.mode && x.mode !== c.mode) throw new E(409, 'Đã có học viên nộp: không đổi chế độ có tên / ẩn danh được.'); if (x.secs) throw new E(409, 'Đã có học viên nộp: không đổi câu hỏi được nữa. Cô nhân bản đợt này để dùng bộ câu hỏi mới.'); }
    else { c.mode = x.mode === 'anon' ? 'anon' : 'named'; if (x.secs) c.secs = cleanSecs(x.secs); if (!c.secs) c.secs = tpl(c.kind); }
    await saveC(c); return { id: c.id };
  },
  async status(b) {
    const c = await loadC(b.id), d = b.do, now = Date.now();
    if (d === 'open') { if (!(c.pids || []).length) throw new E(409, 'Cô chọn học viên trước khi mở đợt đánh giá.'); if (!active(c).length) throw new E(409, 'Đợt đánh giá chưa có câu hỏi.'); if (c.due && c.due < now) throw new E(409, 'Hạn nộp đã qua, cô đổi hạn trước.'); c.st = 'open'; c.opened = c.opened || now; }
    else if (d === 'close') { c.st = 'closed'; c.closed = now; } else if (d === 'arch') c.arch = now; else if (d === 'unarch') delete c.arch;
    else if (d === 'del') { const [n] = await R(['SCARD', 'rf:d:' + c.id]); if (+n && !c.test && !b.force) throw new E(409, 'Đợt này đã có ' + n + ' học viên nộp. Cô nên Lưu trữ; nếu vẫn muốn chuyển vào thùng rác thì xác nhận lại.', { ask: +n }); c.del = now; }
    else if (d === 'restore') delete c.del; else if (d === 'test') c.test = !c.test; else throw new E(400, 'Lệnh không hợp lệ.');
    await saveC(c); return { ok: true, st: c.st };
  },
  async share(b) { const c = await loadC(b.id); return { url: SITE + '/reflection/?f=' + (c.slug || c.id), title: c.title, due: c.due, st: c.st, cls: c.cls || [], total: (c.pids || []).length }; },
  async dup(b) { const c = await loadC(b.id), n = { ...c, id: rnd(6), title: c.title.replace(/( \(bản sao\))*$/, '') + ' (bản sao)', st: 'draft', created: Date.now() }; delete n.slug; delete n.opened; delete n.closed; delete n.arch; delete n.del; delete n.seed; await saveC(n); return { id: n.id }; },
  async responses(b) { const c = await loadC(b.id), L = await rows(c); let who = null; if (c.mode === 'named') who = null; const [d] = await R(['SMEMBERS', 'rf:d:' + c.id]), ro = await roster(), nm = p => { const r = ro.find(r => pidOf(r.name, r.cls) === p); return r ? r.name : p; }; who = { done: d.map(nm).sort(), wait: (c.pids || []).filter(p => !d.includes(p)).map(nm).sort() }; return { camp: c, rows: L, who }; },
  async summary(b) { const c = await loadC(b.id), L = await rows(c); return { camp: c, sum: summary(c, L, (c.pids || []).length) }; },
  async student(b) {                                                               // hành trình qua các khóa: tự đánh giá và kết quả kiểm tra thực tế tách riêng
    const h = await history(String(b.pid)); return { refl: h.map(x => ({ id: x.id, title: x.title, kindName: x.kindName, at: x.at, stars: x.ans.a1, b: mean(x.ans, 'b'), c: mean(x.ans, 'c'), skills: ((x.ans.e0 || {}).sel || []).map(i => SK[i]), want: ((x.ans.e4 || {}).sel || []).map(i => SK[i]).concat((x.ans.e4 || {}).more || []), goal: x.ans.f5 || x.ans.h1 || '', proud: x.ans.e1 || '', hard: x.ans.e2 || '' })), tests: await resultsOf(String(b.pid), false) };
  },
  async reviews() { return { reviews: (await revs()).sort((a, b) => (a.st === 'published' ? 0 : 1) - (b.st === 'published' ? 0 : 1) || (a.order || 0) - (b.order || 0) || b.at - a.at), stories: await stories(), max: MAXPUB }; },
  async rev(b) {
    const L = await revs(), r = L.find(x => x.rid === b.rid); if (!r) throw new E(404, 'Không tìm thấy review.');
    if (b.fav != null) r.fav = !!b.fav; if (b.label != null) r.label = String(b.label).slice(0, 60);
    if (b.display) { if (b.display === 'name' && r.consent !== 'name') throw new E(409, 'Học viên chỉ đồng ý chia sẻ ẩn danh.'); if (b.display === 'name' && r.child && !b.parent && !r.parent) throw new E(409, 'Học viên thuộc nhóm Trẻ em: cô xác nhận đã có đồng ý của phụ huynh trước khi hiện tên.', { parent: 1 }); if (b.parent) r.parent = true; r.display = b.display === 'name' ? 'name' : 'anon'; }
    if (b.short != null) { const s = String(b.short).trim().slice(0, 600); if (s && s !== r.text) { r.short = s; delete r.shortOk; delete r.shortNo; } else { delete r.short; delete r.shortOk; delete r.shortNo; } }
    if (b.st) {
      if (!['eligible', 'selected', 'published', 'unpublished'].includes(b.st)) throw new E(400, 'Trạng thái không hợp lệ.');
      if (r.consent === 'private') throw new E(409, 'Học viên chỉ gửi riêng cho cô, không công bố được.');
      if (b.st === 'published') { if (L.filter(x => x.st === 'published' && x.rid !== r.rid).length >= MAXPUB) throw new E(409, 'Trang chủ đã có ' + MAXPUB + ' review. Cô gỡ bớt một review trước.'); if (r.display === 'name' && r.child && !r.parent) throw new E(409, 'Cô xác nhận đồng ý của phụ huynh hoặc chuyển sang ẩn danh trước.'); r.pubAt = Date.now(); if (r.order == null) r.order = Math.max(0, ...L.map(x => x.order || 0)) + 1; }
      r.st = b.st;
    }
    if (b.move) { const P = L.filter(x => x.st === 'published').sort((a, z) => (a.order || 0) - (z.order || 0)), i = P.findIndex(x => x.rid === r.rid), j = i + (b.move < 0 ? -1 : 1); if (i >= 0 && P[j]) { P.forEach((x, k) => { x.order = k + 1; }); [P[i].order, P[j].order] = [P[j].order, P[i].order]; for (const x of P) if (x.rid !== r.rid) await putRev(x); r.order = P[i].order; } }
    await putRev(r); return { ok: true, r };
  }
};
const mean = (a, p) => { const v = Object.keys(a).filter(k => k[0] === p && typeof a[k] === 'number').map(k => a[k]); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length * 100) / 100 : null; };

module.exports = async (req, res) => {
  const send = (s, o, cache) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', cache || 'no-store'); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'GET') { const a = new URL(req.url, 'http://x').searchParams.get('a'); if (a === 'stories') return send(200, { stories: await stories() }, 'public, max-age=0, s-maxage=60'); return send(400, { error: 'Lệnh không hợp lệ.' }); }
    let b = req.body; if (typeof b === 'string') b = J(b); b = b || {}; const a = String(b.a || ''), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (a.startsWith('t.')) { try { await require('./_auth.js').gate(R, b.tk, ['reviews', 'rev'].includes(a.slice(2)) ? 'stories' : ['list'].includes(a.slice(2)) ? ['reflect', 'stories'] : 'reflect'); } catch (x) { return send(x.s || 401, { error: x.message }); } if (!own(T, a.slice(2))) return send(400, { error: 'Lệnh không hợp lệ.' }); return send(200, await T[a.slice(2)](b)); }
    if (own(U, a)) return send(200, await U[a](b)); send(400, { error: 'Lệnh không hợp lệ.' });
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message, ...(e.x || {}) }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi, thử lại sau ít giây.' }); }
};
module.exports.lib = { BANK, KINDS, tpl, check, summary, SK };
