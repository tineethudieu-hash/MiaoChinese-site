"""Quét img/** và sinh assets/miao-img.js: bảng kích thước gốc + MiaoImg.tag().
Chạy lại sau khi thêm ảnh mới:  python3 tools/build_img_dims.py"""
import glob, json, os
from PIL import Image
D = {}
for f in sorted(glob.glob('img/**/*.*', recursive=True)):
    if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.gif')):
        try: D['/' + f] = list(Image.open(f).size)
        except Exception: pass
js = """/* MIAOCHINESE – ảnh minh hoạ dùng chung (sinh tự động bởi tools/build_img_dims.py).
   Quy chuẩn: giữ nguyên tỉ lệ gốc, object-fit:contain, không crop. Xem assets/miao-img.css */
(function(){
  var DIMS = %s;
  function key(src){ try{ return new URL(src, document.baseURI).pathname; }catch(e){ return src; } }
  function size(src){ return DIMS[key(src)] || null; }
  /* Trả về thẻ <img> có width/height gốc -> trình duyệt giữ chỗ đúng tỉ lệ, không nhảy bố cục */
  function tag(src, cls, alt){
    var d = size(src), a = d ? ' width="'+d[0]+'" height="'+d[1]+'"' : '';
    var o = d ? (d[0]/d[1] > 1.15 ? ' land' : d[0]/d[1] < 0.87 ? ' port' : ' sq') : '';
    return '<img class="miao-img '+(cls||'')+o+'" src="'+src+'" alt="'+(alt||'')+'"'+a+' decoding="async">';
  }
  window.MiaoImg = { tag: tag, size: size, dims: DIMS };
})();
""" % json.dumps(D, separators=(',', ':'))
open('assets/miao-img.js', 'w').write(js)
print(len(D), 'ảnh,', len(js), 'bytes')
