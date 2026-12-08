// MIAO FLOAT: GET = ngân hàng câu đã duyệt; POST (mã phiên giáo viên của MIAO ASSESSMENT) = xem, duyệt, sửa, thêm câu
const { R, E, J, HJ, rnd } = require('./assess.js').lib, { bank, han } = require('./_float.js');
const all = async () => bank(HJ((await R(['HGETALL', 'fl:o']))[0])), cut = (s, n) => String(s == null ? '' : s).normalize('NFC').trim().slice(0, n);
const T = {
  async list() { return all(); },
  async save(b) {                                                                 // b: {id?, b, cards: '我/明天/去', s: câu đủ dấu, alt: [], vi, st}
    const [o] = await R(['HGET', 'fl:o', String(b.id || '')]), old = J(o) || {}, cur = b.id && (await all()).q.find(q => q.id === b.id); if (b.id && !cur) throw new E(404, 'Không có câu này.');
    if (b.cards == null) { if (!['ok', 'off', 'pending'].includes(b.st)) throw new E(400, 'Thiếu dữ liệu.'); await R(['HSET', 'fl:o', b.id, JSON.stringify({ ...old, st: b.st })]); return all(); }
    const w = cut(b.cards, 200).split('/').map(x => x.trim()).filter(x => han(x)), s = cut(b.s, 120), n = Math.round(+b.b), alt = (b.alt || []).map(x => cut(x, 120)).filter(Boolean).slice(0, 10);
    if (!(n >= 1 && n <= 200)) throw new E(400, 'Số bài chưa đúng.'); if (w.length < 3 || w.length > 12) throw new E(400, 'Mỗi câu cần 3 đến 12 thẻ, cách nhau bằng dấu /.'); if (!/[。？！]$/.test(s)) throw new E(400, 'Câu cần kết thúc bằng 。 ？ hoặc ！'); if (han(w.join('')) !== han(s)) throw new E(400, 'Các thẻ ghép lại chưa khớp với câu.');
    const bag = x => [...han(x)].sort().join(''); for (const a of alt) if (bag(a) !== bag(s)) throw new E(400, 'Đáp án khác phải dùng đúng các thẻ của câu: ' + a);
    if (!b.id && (await all()).q.some(q => q.b === n && han(q.s) === han(s))) throw new E(409, 'Câu này đã có trong bài ' + n + '.');
    await R(['HSET', 'fl:o', b.id || 'c' + rnd(5), JSON.stringify({ ...old, ...(b.id ? {} : { src: 'co', b: n }), w, s, alt, vi: cut(b.vi, 200), st: 'ok' })]); return all();
  },
  async approve(b) { const O = (await all()).q.filter(q => q.st === 'pending' && q.b === +b.b), [h] = await R(['HGETALL', 'fl:o']), H = HJ(h); for (const q of O) await R(['HSET', 'fl:o', q.id, JSON.stringify({ ...(H[q.id] || {}), st: 'ok' })]); return all(); }
};
module.exports = async (req, res) => {
  const send = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', c === 200 && req.method === 'GET' ? 'public, max-age=0, s-maxage=30, stale-while-revalidate=300' : 'no-store'); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'GET') { let B; try { B = await all(); } catch (e) { B = bank({}); } return send(200, { lessons: B.lessons, q: B.q.filter(q => q.st === 'ok').map(({ st, src, note, ...q }) => q) }); }
    let b = req.body; if (b == null) { const c = []; for await (const x of req) c.push(x); b = Buffer.concat(c).toString(); } if (typeof b === 'string') b = J(b) || {}; const tk = String(b.tk || '');
    if (!/^[0-9a-f]{48}$/.test(tk) || !(await R(['GET', 'as:tk:' + tk]))[0]) return send(401, { error: 'Cô đăng nhập lại nhé.' }); if (!Object.prototype.hasOwnProperty.call(T, b.a)) return send(400, { error: 'Lệnh không hợp lệ.' }); return send(200, await T[b.a](b));
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi.' }); }
};
