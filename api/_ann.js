// Lời dẫn phần nghe dùng chung cho mọi đề (số câu 第N题, mở đầu, kết thúc). Một bộ audio, giọng nữ Sulafat, tạo một lần qua hàng đợi
// Audio Manager (mục "Lời dẫn phần nghe đề thi", bài số 0), cô duyệt như audio khác. Thiếu audio đã duyệt thì trang cô phát tiếng chuông, không dùng giọng máy.
const crypto = require('crypto');
const D = '零一二三四五六七八九', MAXN = 40, MAXP = 6;
const cn = n => n < 10 ? D[n] : n < 20 ? '十' + (n % 10 ? D[n % 10] : '') : D[Math.floor(n / 10)] + '十' + (n % 10 ? D[n % 10] : '');
const T = {
  start: '听力考试现在开始。', next: '下面开始下一部分听力。', end: '听力考试现在结束。', endSec: '这部分听力结束。',
  plays: { 1: '每题听一次。', 2: '每题听两次。', 3: '每题听三次。' },
  part: k => '第' + cn(k) + '部分。', num: n => '第' + cn(n) + '题。'
};
const all = () => [T.start, T.next, ...Object.values(T.plays), ...Array.from({ length: MAXP }, (_, i) => T.part(i + 1)), ...Array.from({ length: MAXN }, (_, i) => T.num(i + 1)), T.endSec, T.end];
const id = t => 'b0-x-' + crypto.createHash('sha1').update(t).digest('hex').slice(0, 8);      // trùng cách đặt mã của Audio Manager (bài 0, loại x)
// Kịch bản một phần nghe. Số câu theo thứ tự hiển thị trên đề của học viên (đánh lại từ 1 ở mỗi phần), không theo mã nội bộ.
function steps(sec, o) {
  const out = [{ k: 'ann', t: o.first ? T.start : T.next }, { k: 'ann', t: T.plays[o.plays] || T.plays[2] }], multi = sec.groups.length > 1; let n = 0;
  sec.groups.forEach((g, gi) => { if (multi && gi < MAXP) out.push({ k: 'part', t: T.part(gi + 1) }); g.qs.forEach(q => { n++; out.push({ k: 'q', id: q.id, no: n, t: n <= MAXN ? T.num(n) : null }); }); });
  out.push({ k: 'end', t: o.last ? T.end : T.endSec }); return out;
}
// Trạng thái audio từng câu lời dẫn: f = bản đã duyệt, nf = bản mới chờ duyệt
async function lookup(R, texts) {
  const L = [...new Set(texts.filter(Boolean))], o = {}; if (!L.length) return o; const [v] = await R(['HMGET', 'tl:a', ...L.map(id)]);
  L.forEach((t, i) => { let a = null; try { a = JSON.parse(v[i]); } catch (e) {} a = a || {}; o[t] = { id: id(t), f: a.cur && a.cur.t === t ? a.cur.f : null, nf: a.new && a.new.t === t ? a.new.f : null }; }); return o;
}
module.exports = { T, all, id, steps, lookup, cn, MAXN };
