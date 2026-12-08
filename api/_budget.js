// Kiểm soát chi phí giọng đọc: MỌI lần gọi Google TTS (đề thi, Text Lab, tự động, bấm tay) đi qua pay(). Khoá Redis "au:".
// Hai luồng: paid = GEMINI_API_KEY (project có Billing, chỉ dùng cho đề thi hoặc khi cô cho phép); free = GEMINI_API_KEY_FREE (project riêng KHÔNG bật Billing, dùng cho bài học, tối đa FREE_DAY lượt mỗi ngày).
// Giá Google công bố cho gemini-3.8-flash-tts, USD / 1 triệu token (= micro-USD / token), 25 token cho mỗi giây âm thanh. Đổi model thì kiểm tra lại giá ở đây.
const V = require('./_voice.js'), FAR = 4e12, FREE_DAY = 10, SAFE = 0.95, RATE = 27000; // SAFE: dừng ở 95% ngân sách; RATE: VND cho 1 USD, lấy cao hơn tỷ giá để an toàn
const keyOf = l => { const p = (process.env.GEMINI_API_KEY || '').trim(), f = (process.env.GEMINI_API_KEY_FREE || '').trim(); return l === 'free' ? (f !== p ? f : '') : p; }, dayPT = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const price = t => t < Date.UTC(2027, 0, 1) ? { i: 0.5, o: 9 } : { i: 1, o: 18 };
const month = (t = Date.now()) => new Date(t + 7 * 36e5).toISOString().slice(0, 7);
function est(lines, style) { const han = lines.reduce((n, l) => n + (l[1].match(/[一-鿿]/g) || []).length, 0), sec = han * 0.33 + lines.length * 0.6, p = price(Date.now()); return { sec, usd: Math.ceil((lines.length * style.length / 4 + han * 1.5) * p.i + sec * 25 * p.o) }; }
function nextPT(now) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(now)).map(x => [x.type, +x.value])); return now + 864e5 - ((p.hour * 60 + p.minute) * 60 + p.second) * 1000 + 3e5; } // hạn mức ngày của Google đặt lại lúc nửa đêm giờ Thái Bình Dương
module.exports = ({ R, E, J, H }) => {
  // GRANT: cô đồng ý qua chat ngày 08/12/2026 cho tạo hết audio bài học đang chờ bằng tiền (16:09, và 20:10 cho phần còn lại). Dùng một lần: hết hàng đợi thì tự tắt (once), trừ khi cô tự tick.
  const GRANT = '20261208c', set = async () => { const s = { auto: false, cap: 1, expand: false, paid: false, vnd: 150000, ...(J((await R(['GET', 'au:set']))[0]) || {}) }; if (process.env.AU_GRANT !== '0' && s.grant !== GRANT) Object.assign(s, { paid: true, once: true, grant: GRANT }); return s; };
  const block = async l => { const b = J((await R(['GET', 'au:block:' + l]))[0]); return b && b.until > Date.now() ? b : null; };
  const add = (o, m) => R(...Object.entries(o).map(([k, v]) => ['HINCRBY', 'au:log', m + ':' + k, Math.round(v)]));
  const stop = (l, until, why, x) => R(['SET', 'au:block:' + l, JSON.stringify({ until, why, at: Date.now(), ...x })]);
  async function fail(l, e) {                                                        // trả true nếu đã tạm dừng cả hệ thống vì lỗi chung (không phải lỗi của riêng câu này)
    if (e.code === 429 && await block(l)) return true; const now = Date.now(), [n] = await R(['INCR', 'au:err:' + l], ['EXPIRE', 'au:err:' + l, 86400]), q = e.quota || '';
    if (e.code === 429) { const day = /PerDay/i.test(q); await stop(l, day ? nextPT(now) : now + (n >= 3 ? 36e5 : Math.max(65000, e.wait || 0)), day ? 'day' : 'rate', { limit: e.limit, free: /FreeTier/i.test(q), msg: e.message.slice(0, 300) }); return true; }
    if (e.code === 402) { await stop(l, FAR, 'credit', { msg: e.message.slice(0, 300) }); return true; }
    if ([401, 403, 404].includes(e.code) || (e.code === 400 && /API.?key|billing/i.test(e.message))) { await stop(l, FAR, 'key', { msg: e.message.slice(0, 300) }); return true; }
    if (n >= 3) await stop(l, now + 36e5, 'err', { msg: String(e.message).slice(0, 300) }); return false;
  }
  async function pay(lines, style, ms, l = 'paid', gap = 0) {
    const key = keyOf(l), m = month(), now = Date.now(); if (!key) throw new E(409, l === 'free' ? 'Chưa có khoá miễn phí GEMINI_API_KEY_FREE trên Vercel.' : 'Chưa có khoá GEMINI_API_KEY trên Vercel.', { hold: 1 });
    const b = await block(l); if (b) throw new E(409, why(b), { hold: 1 }); let r = 0; const tot = usd => R(['HINCRBY', 'au:tot', 'usd', usd], ['HINCRBY', 'au:log', m + ':usd', usd]);
    if (l === 'free') { const [n] = await R(['HINCRBY', 'au:day', dayPT(now), 1]); if (n > FREE_DAY) { await stop(l, nextPT(now), 'day', { limit: String(FREE_DAY), free: true }); throw new E(409, 'Đã dùng hết lượt miễn phí hôm nay, hệ thống tự chạy tiếp ngày mai.', { hold: 1 }); } }
    else { const s = await set(); r = Math.ceil((est(lines, style).usd + gap * 25 * price(now).o) * 1.5); const [t, u] = await tot(r); if (u > s.cap * 1e6 || t > s.vnd / RATE * SAFE * 1e6) { await tot(-r); throw new E(409, u > s.cap * 1e6 ? 'Đã chạm giới hạn ' + s.cap + ' USD của tháng này, hệ thống tự dừng.' : 'Đã gần chạm tổng ngân sách ' + s.vnd.toLocaleString('vi-VN') + ' đồng, hệ thống tự dừng.', { hold: 1, cap: 1 }); } }
    await add({ calls: 1, ...(l === 'free' ? { free: 1 } : {}) }, m); let w;
    try { w = await V.tts(lines, style, ms, key); } catch (e) { if (e.code && r) await tot(-r); e.hold = await fail(l, e); throw e; }  // lỗi HTTP không bị tính tiền; quá giờ hoặc không có âm thanh thì vẫn giữ khoản dự trù
    const p = price(Date.now()), sec = (w.length - 44) / 48000, g = w.usage || {}, i = g.promptTokenCount || 0, o = Math.max(g.candidatesTokenCount || 0, sec * 25);
    if (r) { w.cost = Math.ceil((i || lines.length * style.length / 4) * p.i + o * p.o); await tot(w.cost - r); } await add({ ok: 1, ms: sec * 1000 }, m); await R(['DEL', 'au:err:' + l]); return w;
  }
  const why = b => b.why === 'credit' ? 'Google báo tài khoản hết tiền trả trước. Hệ thống dừng, không tự nạp thêm.' : b.why === 'day' ? 'Đã hết lượt tạo audio trong ngày của Google. Hệ thống tự chạy tiếp khi có lượt mới.' : b.why === 'rate' ? 'Google đang giới hạn tốc độ hoặc mức chi của tài khoản. Hệ thống tự thử lại sau.' : b.why === 'key' ? 'Google từ chối khoá API. Cần kiểm tra khoá hoặc thanh toán.' : 'Google lỗi nhiều lần liên tiếp, tạm nghỉ một giờ.';
  async function report() {
    const [l, t, d] = await R(['HGETALL', 'au:log'], ['HGET', 'au:tot', 'usd'], ['HGET', 'au:day', dayPT(Date.now())]), L = H(l), M = {}, s = await set(), z = m => ({ m, calls: 0, free: 0, ok: 0, ms: 0, usd: 0 }); for (const k in L) { const m = k.slice(0, 7); (M[m] = M[m] || z(m))[k.slice(8)] = +L[k]; }
    const lane = async n => { const b = await block(n); return { key: !!keyOf(n), block: b && { why: b.why, until: b.until === FAR ? null : b.until, limit: b.limit, free: b.free, text: why(b) } }; }, vnd = Math.round((+t || 0) / 1e6 * RATE);
    return { set: s, month: M[month()] || z(month()), months: Object.values(M).sort((x, y) => x.m < y.m ? 1 : -1), paid: await lane('paid'), free: { ...(await lane('free')), used: Math.min(FREE_DAY, +d || 0), limit: FREE_DAY }, spent: { usd: +t || 0, vnd, pct: s.vnd ? Math.round(vnd / s.vnd * 1000) / 10 : 100 }, room: Math.min(s.cap * 1e6 - (M[month()] || z()).usd, s.vnd / RATE * SAFE * 1e6 - (+t || 0)), rate: RATE, price: price(Date.now()) };
  }
  // Mỗi nội dung + cấu hình được tự động thử tối đa 2 lần
  const tries = { all: async () => H((await R(['HGETALL', 'au:try']))[0]), up: k => R(['HINCRBY', 'au:try', k, 1]), down: k => R(['HINCRBY', 'au:try', k, -1]), hold: k => R(['HSET', 'au:try', k, 9]), clear: k => R(['HDEL', 'au:try', k]) };
  async function once(k, f) { await tries.up(k); try { const r = await f(); await tries.clear(k); return r; } catch (e) { if (e.hold || (e.x && e.x.hold)) await tries.down(k); throw e; } }
  const save = async b => { const s = await set(); if (b.cap != null) { const c = Number(b.cap); if (!(c >= 0 && c <= 50)) throw new E(400, 'Ngân sách từ 0 đến 50 USD mỗi tháng.'); s.cap = c; } if (b.vnd != null) { const v = Number(b.vnd); if (!(v >= 0 && v <= 2000000)) throw new E(400, 'Tổng ngân sách từ 0 đến 2.000.000 đồng.'); s.vnd = v; } for (const k of ['auto', 'expand', 'paid']) if (b[k] != null) s[k] = !!b[k]; if (b.paid != null) s.once = false; await R(['SET', 'au:set', JSON.stringify(s)]); return s; };
  return { est, set, save, block, pay, report, tries, once, keyOf, resume: () => R(...['paid', 'free'].flatMap(l => [['DEL', 'au:block:' + l], ['DEL', 'au:err:' + l]])) };
};
