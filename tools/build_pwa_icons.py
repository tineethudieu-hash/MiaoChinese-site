"""Tạo icon ứng dụng + màn hình khởi động iOS cho MiaoChinese (PWA).
Nguồn: assets/brand/miao-icon.png (mascot chính thức, không chỉnh sửa hình gốc)
       assets/brand/miao-wordmark.png (chữ MiaoChinese cho màn hình khởi động)
Chạy:  python3 tools/build_pwa_icons.py   -> ghi vào /icons
Thiết kế: nền vàng thương hiệu #F4C542, vòng tròn kem #FFF8E8, mascot ở giữa
(giống mặt úp thẻ lật hình trên website). Không bo góc — hệ điều hành tự bo.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
OUT.mkdir(exist_ok=True)
GOLD = (244, 197, 66, 255)
CREAM = (255, 248, 232, 255)
ACCENT = (217, 165, 32, 255)

mascot = Image.open(ROOT / "assets/brand/miao-icon.png").convert("RGBA")
mascot = mascot.crop(mascot.getbbox())
wordmark = Image.open(ROOT / "assets/brand/miao-wordmark.png").convert("RGBA")
wordmark = wordmark.crop(wordmark.getbbox())


def fit(img, max_w, max_h):
    r = min(max_w / img.width, max_h / img.height)
    out = img.resize((max(1, round(img.width * r)), max(1, round(img.height * r))), Image.LANCZOS)
    if r > 1:  # nâng độ nét nhẹ khi phóng to
        out = out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    return out


def icon(size, circle=0.86, cat_w=0.74, ring=True):
    S = size * 4  # vẽ lớn rồi thu nhỏ để viền tròn mịn
    im = Image.new("RGBA", (S, S), GOLD)
    d = ImageDraw.Draw(im)
    r = S * circle / 2
    c = S / 2
    if ring:
        rr = r + S * 0.012
        d.ellipse([c - rr, c - rr, c + rr, c + rr], fill=ACCENT)
    d.ellipse([c - r, c - r, c + r, c + r], fill=CREAM)
    im = im.resize((size, size), Image.LANCZOS)
    cat = fit(mascot, size * cat_w, size * cat_w)
    im.alpha_composite(cat, ((size - cat.width) // 2, (size - cat.height) // 2 + round(size * 0.015)))
    return im.convert("RGB")


def save(im, name):
    im.save(OUT / name, optimize=True)
    print("✓", name, im.size)


# biểu tượng chính (purpose any) + Apple
for s, n in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    save(icon(s), n)
# maskable: nội dung nằm trong vùng an toàn 80%
for s in (192, 512):
    save(icon(s, circle=0.72, cat_w=0.58), f"icon-maskable-{s}.png")
# favicon
f32 = icon(32, circle=0.94, cat_w=0.88, ring=False)
f16 = icon(16, circle=0.96, cat_w=0.92, ring=False)
save(f32, "favicon-32.png")
save(f16, "favicon-16.png")
icon(48, circle=0.92, cat_w=0.86, ring=False).save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("✓ favicon.ico")

# màn hình khởi động iOS (dọc): (rộng CSS, cao CSS, tỉ lệ điểm ảnh)
SPLASH = [
    (440, 956, 3), (402, 874, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3), (390, 844, 3),
    (375, 812, 3), (414, 896, 3), (414, 896, 2), (414, 736, 3), (375, 667, 2), (320, 568, 2),
    (1024, 1366, 2), (834, 1194, 2), (820, 1180, 2), (834, 1112, 2), (810, 1080, 2),
    (768, 1024, 2), (744, 1133, 2),
]
sp = OUT / "splash"
sp.mkdir(exist_ok=True)
for w, h, dpr in SPLASH:
    W, H = w * dpr, h * dpr
    im = Image.new("RGBA", (W, H), CREAM)
    base = min(W, H)
    cat = fit(mascot, base * 0.42, base * 0.42)
    wm = fit(wordmark, base * 0.56, base * 0.2)
    total = cat.height + base * 0.05 + wm.height
    y = round((H - total) / 2 - H * 0.03)
    im.alpha_composite(cat, ((W - cat.width) // 2, y))
    im.alpha_composite(wm, ((W - wm.width) // 2, round(y + cat.height + base * 0.05)))
    name = f"splash-{W}x{H}.png"
    im.convert("RGB").save(sp / name, optimize=True)
print("✓ splash", len(SPLASH))

# đoạn thẻ <link> cho tools/pwa_head.py
links = "\n".join(
    f'<link rel="apple-touch-startup-image" media="(device-width: {w}px) and (device-height: {h}px) and '
    f'(-webkit-device-pixel-ratio: {dpr}) and (orientation: portrait)" href="/icons/splash/splash-{w*dpr}x{h*dpr}.png">'
    for w, h, dpr in SPLASH)
(OUT / "splash" / "links.html").write_text(links + "\n", encoding="utf-8")
