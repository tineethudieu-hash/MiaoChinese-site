// Chạy hàng đợi audio (lịch Vercel, tự gọi nối tiếp, trang quản lý). Chỉ chạy khi cô đã bật tự động; luôn trong ngân sách, không tạo trùng, không trả nội dung đề.
const { tick, exam } = require('./textlab.js');
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  try { const q = new URL(req.url, 'http://x').searchParams; res.statusCode = 200; res.end(JSON.stringify(q.get('a') === 'exam' ? await exam() : await tick(Math.max(0, parseInt(q.get('n'), 10) || 0)))); } catch (e) { console.error(e); res.statusCode = 500; res.end('{"error":"Máy chủ gặp lỗi."}'); }
};
