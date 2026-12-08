// Kiểm soát chi phí giọng đọc: MỌI lần gọi Google TTS (đề thi, Text Lab, tự động, bấm tay) đi qua pay(). Khoá Redis "au:".
// Giá Google công bố cho gemini-3.8-flash-tts, USD / 1 triệu token (= micro-USD / token), 25 token cho mỗi giây âm thanh. Đổi model thì kiểm tra lại giá ở đây.
const V = require('./_voice.js'), FAR = 4e12;
const price = t => t < Date.UTC(2027, 0, 1) ? { i: 0.5, o: 9 } : { i: 1, o: 18 };
const month = (t = Date.now()) => new Date(t + 7 * 36e5).toISOString().slice(0, 7);
function est(lines, style) { const han = lines.reduce((n, l) => n + (l[1].match(/[一-鿿]/g) || []).length, 0), sec = han * 0.33 + lines.length * 0.6, p = price(Date.now()); return { sec, usd: Math.ceil((lines.length * style.length / 4 + han * 1.5) * p.i + sec * 25 * p.o) }; }
function nextPT(now) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(now)).map(x => [x.type, +x.value])); return now + 864e5 - ((p.hour * 60 + p.minute) * 60 + p.second) * 1000 + 3e5; } // hạn mức ngày của Google đặt lại lúc nửa đêm giờ Thái Bình Dương
module.exports = ({ R, E, J, H }) => {
  const set = async () => ({ auto: false, cap: 1, expand: false, ...(J((await R(['GET', 'au:set']))[0]) || {}) });
  const block = async () => { const b = J((await R(['GET', 'au:block']))[0]); return b && b.until > Date.now() ? b : null; };
  const add = (o, m) => R(...Object.entries(o).map(([k, v]) => ['HINCRBY', 'au:log', m + ':' + k, Math.round(v)]));
  const stop = (until, why, x) => R(['SET', 'au:block', JSON.stringify({ until, why, at: Date.now(), ...x })]);
  async function fail(e) {                                                        // trả true nếu đã tạm dừng cả hệ thống vì lỗi chung (không phải lỗi của riêng câu này)
    const now = Date.now(), [n] = await R(['INCR', 'au:err'], ['EXPIRE', 'au:err', 86400]), q = e.quota || '';
    if (e.code === 429) { const day = /PerDay/i.test(q); await stop(day ? nextPT(now) : now + (n >= 3 ? 36e5 : Math.max(65000, e.wait || 0)), day ? 'day' : 'rate', { limit: e.limit, free: /FreeTier/i.test(q), msg: e.message.slice(0, 300) }); return true; }
    if ([401, 403, 404].includes(e.code) || (e.code === 400 && /API.?key|billing/i.test(e.message))) { await stop(FAR, 'key', { msg: e.message.slice(0, 300) }); return true; }
    if (n >= 3) await stop(now + 36e5, 'err', { msg: String(e.message).slice(0, 300) }); return false;
  }
  async function pay(lines, style, ms) {
    if (!process.env.GEMINI_API_KEY) throw new E(409, 'Chưa có khoá GEMINI_API_KEY trên Vercel.', { hold: 1 });
    const b = await block(); if (b) throw new E(409, why(b), { hold: 1 });
    const m = month(), s = await set(), r = Math.ceil(est(lines, style).usd * 1.5), [u] = await R(['HINCRBY', 'au:log', m + ':usd', r]);
    if (u > s.cap * 1e6) { await add({ usd: -r }, m); throw new E(409, 'Đã chạm giới hạn ngân sách ' + s.cap + ' USD của tháng này, hệ thống tự dừng.', { hold: 1, cap: 1 }); }
    await add({ calls: 1 }, m); let w;
    try { w = await V.tts(lines, style, ms); } catch (e) { if (e.code) await add({ usd: -r }, m); e.hold = await fail(e); throw e; }  // lỗi HTTP không bị tính tiền; quá giờ hoặc không có âm thanh thì vẫn giữ khoản dự trù
    const p = price(Date.now()), sec = (w.length - 44) / 48000, g = w.usage || {}, i = g.promptTokenCount || 0, o = Math.max(g.candidatesTokenCount || 0, sec * 25);
    await add({ usd: Math.ceil((i || lines.length * style.length / 4) * p.i + o * p.o) - r, ok: 1, ms: sec * 1000 }, m); await R(['DEL', 'au:err']); return w;
  }
  const why = b => b.why === 'day' ? 'Đã hết lượt tạo audio trong ngày của Google. Hệ thống tự chạy tiếp khi có lượt mới.' : b.why === 'rate' ? 'Google đang giới hạn tốc độ hoặc mức chi của tài khoản. Hệ thống tự thử lại sau.' : b.why === 'key' ? 'Google từ chối khoá API. Cần kiểm tra khoá hoặc thanh toán.' : 'Google lỗi nhiều lần liên tiếp, tạm nghỉ một giờ.';
  async function report() {
    const [l] = await R(['HGETALL', 'au:log']), b = await block(), L = H(l), M = {}; for (const k in L) { const m = k.slice(0, 7); (M[m] = M[m] || { m, calls: 0, ok: 0, ms: 0, usd: 0 })[k.slice(8)] = +L[k]; }
    const p = price(Date.now()); return { set: await set(), month: M[month()] || { m: month(), calls: 0, ok: 0, ms: 0, usd: 0 }, months: Object.values(M).sort((x, y) => x.m < y.m ? 1 : -1), block: b && { why: b.why, until: b.until === FAR ? null : b.until, limit: b.limit, free: b.free, text: why(b) }, price: p };
  }
  // Mỗi nội dung + cấu hình được tự động thử tối đa 2 lần
  const tries = { all: async () => H((await R(['HGETALL', 'au:try']))[0]), up: k => R(['HINCRBY', 'au:try', k, 1]), down: k => R(['HINCRBY', 'au:try', k, -1]), hold: k => R(['HSET', 'au:try', k, 9]), clear: k => R(['HDEL', 'au:try', k]) };
  async function once(k, f) { await tries.up(k); try { const r = await f(); await tries.clear(k); return r; } catch (e) { if (e.hold || (e.x && e.x.hold)) await tries.down(k); throw e; } }
  const save = async b => { const s = await set(); if (b.cap != null) { const c = Number(b.cap); if (!(c >= 0 && c <= 50)) throw new E(400, 'Ngân sách từ 0 đến 50 USD mỗi tháng.'); s.cap = c; } for (const k of ['auto', 'expand']) if (b[k] != null) s[k] = !!b[k]; await R(['SET', 'au:set', JSON.stringify(s)]); return s; };
  return { est, set, save, block, pay, report, tries, once, resume: () => R(['DEL', 'au:block'], ['DEL', 'au:err']) };
};
