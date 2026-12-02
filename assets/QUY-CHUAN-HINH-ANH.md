# Quy chuẩn hiển thị ảnh minh họa MIAOCHINESE

1. Không crop, không kéo giãn: luôn `object-fit:contain`, giữ tỉ lệ gốc. Cấm `object-fit:cover` và `aspect-ratio:1` cho ảnh học tập (không dùng `overflow:hidden` để che phần tràn).
2. Khung ôm theo ảnh (vuông / ngang / dọc tự theo ảnh gốc), nền trắng, đệm 6px, viền + bóng như cũ.
3. Mọi ảnh từ vựng trong trang bài học tạo bằng `MiaoImg.tag(src, 'pic-img')` (hoặc `'pic-img small'` cho thẻ chọn pinyin/chọn nghĩa). Hàm tự gắn width/height gốc (giữ chỗ, không nhảy bố cục) và class `land`/`port`/`sq`.
4. Mỗi trang bài học nạp: `<link rel="stylesheet" href="../assets/miao-img.css">` và `<script src="../assets/miao-img.js"></script>`; không viết lại CSS `.pic-img` trong từng trang.
5. Kích thước: Nhìn hình đoán chữ ≈ rộng tối đa 520–560px, cao tối đa 44vh; thẻ nhỏ ≤ 200×150px (ảnh dọc 130×170); điện thoại thu nhỏ theo `@media`.
6. Thêm ảnh mới vào `img/` rồi chạy `python3 tools/build_img_dims.py` để cập nhật bảng kích thước.
7. Các game dùng ảnh (quay-nhanh, chem-hoa-qua, canteen-order, quiz) cũng dùng `contain`.
