# MiaoChinese — hướng dẫn cho Claude

## Ảnh minh hoạ từ vựng — dùng MASTER VOCABULARY IMAGE LIBRARY của Tinee English (quy tắc vĩnh viễn)

**Tinee English is the single source of truth for vocabulary illustrations. Always search and verify existing assets before generating new images.**

Thư viện ảnh từ vựng gốc nằm ở repo **Tinee-english-site** (`tineethudieu-hash/Tinee-english-site`). MiaoChinese vừa dùng vừa đóng góp ảnh. Hướng dẫn đầy đủ: `MASTER_IMAGE_LIBRARY.md` trong repo đó.

> Before generating, requesting, downloading or uploading any vocabulary illustration, always search the Master Vocabulary Image Library. Reuse an existing image whenever it accurately represents the same semantic concept. Every newly created vocabulary illustration must be registered in the library and made available for future multilingual educational use.

- **Tra cứu (dùng cái này):** `https://tinee-english-site.vercel.app/api/library?q=冰箱,梳子,钥匙` → mỗi từ có `state`: `reuse` (dùng `url` ngay) · `pending` (có khái niệm nhưng ảnh chưa có/chờ duyệt → báo cô, không tạo trùng) · `supplementary` (chỉ có ảnh MiaoChinese/ảnh bài học → dùng lại nếu đúng nghĩa) · `not-found` (kiểm tra đồng nghĩa rồi mới tạo ảnh mới) · `registry-unavailable` (không tạo ảnh, báo cô). Tự đồng bộ với ảnh Flash đã duyệt trên Google Drive, không cần quyền Drive. CORS mở.
- Registry tĩnh dự phòng: `https://tinee-english-site.vercel.app/library/registry.json`. Trang tra cứu: `https://tinee-english-site.vercel.app/library/`. Tìm được bằng chữ Hán, pinyin có/không dấu, tiếng Anh, tiếng Việt.
- Trong trang web: `<script src="https://tinee-english-site.vercel.app/library/library.js"></script>` → `TineeLibrary.load().then(lib => lib.lookup('冰箱'))  // {state, url, …}`.
- Ảnh đúng nghĩa → dùng URL ảnh Tinee trong trường `img` của bài; không sao chép tệp sang repo này nếu không cần. Chỉ tạo ảnh mới khi thư viện không có; ảnh mới tạo theo chuẩn hình Tinee (vuông 1:1, màu nước + gouache, pastel ấm, nền trắng, không chữ) và đăng ký vào thư viện Tinee (`tools/library/build_library.py` trong repo Tinee).
- Không xóa, đổi tên, nén lại ảnh đang có trong `img/` — bài học đang dùng các đường dẫn đó. Ảnh MiaoChinese kiểu khác vẫn giữ làm biến thể.
- Sau khi thêm bài có ảnh mới ở `img/`, cập nhật ảnh chụp danh sách trong repo Tinee (`tools/library/README.md`, mục "Cập nhật ảnh MiaoChinese") để thư viện biết ảnh mới.
- Không truy cập được thư viện → báo cô, không tự tạo ảnh trùng.
