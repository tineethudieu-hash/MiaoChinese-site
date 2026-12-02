# Game “Ôn nhanh Bài 23” — cài đặt

Trang cô (cố định): `/games/quiz/host.html` · Trang học sinh: `/games/quiz/?r=MÃPHÒNG` (mã QR trên trang cô trỏ tới đây).

## Cần 1 lần trên Vercel (miễn phí)
1. Vercel → dự án **miaochinese-site** → **Storage** → **Create / Connect Database** → **Upstash Redis** (Marketplace) → gắn vào dự án (cả Production).
   Vercel tự thêm biến `KV_REST_API_URL` và `KV_REST_API_TOKEN`.
2. **Redeploy** (Deployments → ⋯ → Redeploy) để biến có hiệu lực.
3. (Tuỳ chọn) đặt biến `QUIZ_TEACHER_PIN` để chỉ cô tạo được phòng; khi đó trang cô sẽ hỏi PIN.

Kiểm tra: mở `/api/quiz?a=config` → phải thấy `"configured":true,"kind":"redis"`.

## Chạy thử trên máy
`node tools/quiz-dev-server.js 3111` → http://localhost:3111/games/quiz/host.html (lưu bộ nhớ tạm).
`node tools/quiz-api-test.js` kiểm tra điểm / một đáp án / xếp hạng; `tools/mock-upstash.js` giả lập Redis.

## Quy tắc
20 giây/câu; đúng = 500 + làm tròn(500 × giây còn lại / 20); sai/bỏ/trễ = 0; hòa điểm: nhiều câu đúng hơn, rồi tổng thời gian câu đúng ít hơn. Giờ tính theo máy chủ.

## Cập nhật: game dùng chung cho nhiều bài

- Ngân hàng câu hỏi: `api/_quizbank.js` (sinh tự động). Thêm/sửa bài: chỉnh dữ liệu bài rồi chạy `python3 tools/build_quiz_bank.py`, commit file `_quizbank.js`.
- Mỗi lượt chơi bốc ngẫu nhiên tối đa 15 câu khác nhau từ đúng bài + level; ngân hàng ít hơn 15 thì dùng hết; không có câu thì không mở phòng.
- Link cố định cho từng bài: `/games/quiz/host.html?b=<số bài>` (ví dụ `?b=23`). Danh sách: `/games/quiz/links.html`.
- Test: `node tools/quiz-api-test.js`.
