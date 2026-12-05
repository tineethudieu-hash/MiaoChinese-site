"""Chèn (hoặc cập nhật) khối thẻ PWA vào <head> của mọi trang HTML.
Chạy lại an toàn: khối nằm giữa <!-- PWA:BEGIN --> và <!-- PWA:END -->.
Trang mới thêm sau này: chạy  python3 tools/pwa_head.py  một lần nữa.
Không đổi <title> (SEO) — tên trên màn hình chính lấy từ apple-mobile-web-app-title và manifest.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {".git", "icons", "audio", "node_modules"}
SKIP_FILES = {"offline.html", "mic-test.html", "warm.html"}

splash = (ROOT / "icons/splash/links.html").read_text(encoding="utf-8").strip()
BLOCK = f"""<!-- PWA:BEGIN (tools/pwa_head.py) -->
<link rel="manifest" href="/manifest.webmanifest">
<meta name="application-name" content="MiaoChinese">
<meta name="apple-mobile-web-app-title" content="MiaoChinese">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="theme-color" content="#FFF8E8">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/icons/favicon-16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png">
{splash}
<link rel="stylesheet" href="/assets/pwa.css">
<script src="/assets/pwa.js" defer></script>
<!-- PWA:END -->"""

pat = re.compile(r"<!-- PWA:BEGIN.*?<!-- PWA:END -->\n?", re.S)
n = 0
for f in sorted(ROOT.rglob("*.html")):
    rel = f.relative_to(ROOT)
    if rel.parts[0] in SKIP_DIRS or rel.name in SKIP_FILES:
        continue
    s = f.read_text(encoding="utf-8")
    if "</head>" not in s:
        continue
    s2 = pat.sub("", s)
    s2 = s2.replace("</head>", BLOCK + "\n</head>", 1)
    if s2 != s:
        f.write_text(s2, encoding="utf-8")
        n += 1
        print("✓", rel)
print(n, "trang đã cập nhật")
