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

## MIAOQUIZ (tên chính thức)
- Âm thanh/hiệu ứng: `games/quiz/sfx.js` (tự tạo bằng WebAudio, không dùng file nhạc nào, không bản quyền). Chỉ phát ở máy cô; máy học sinh im lặng. Cô có nút Nhạc / Hiệu ứng / thanh âm lượng (lưu trong trình duyệt). Trình duyệt yêu cầu cô chạm màn hình một lần mới phát được tiếng (nút "Chạm để bật âm thanh" hiện nếu cần).
- Nhạc: chờ = nhẹ; đang hỏi = nhanh; xem đáp án = nhẹ; 5 giây cuối có tiếng tick; đúng ≥50% lớp = vỗ tay, ngược lại = "Oops"; TOP 3 = nhạc chiến thắng + confetti.
- Bài mới: sau khi thêm bài, chạy `python3 tools/build_quiz_bank.py` và `python3 tools/build_img_dims.py`, rồi commit/push. Link của bài mới: `/games/quiz/host.html?b=<số bài>` (xem `/games/quiz/links.html`).
