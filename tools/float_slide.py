"""Chèn slide giới thiệu MIAO FLOAT vào PowerPoint.
  python3 tools/float_slide.py --bai 23 --ten 学校里边有邮局吗 vao.pptx ra.pptx [--sau 12]
Không có --sau: chèn ngay trước slide đầu tiên có chữ 连词成句 / 连词造句 / 组词成句 / "sắp xếp", không thấy thì thêm cuối.
Nút Play Now mở thẳng game đúng bài."""
import argparse, re
from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor as C
from pptx.enum.shapes import MSO_SHAPE as S
from pptx.enum.text import PP_ALIGN as A, MSO_ANCHOR as M
from pptx.oxml.ns import qn
from pptx.util import Pt
LOGO = Path(__file__).resolve().parent.parent / 'assets/brand/miao-float.png'
URL = 'https://miaochinese-site.vercel.app/games/float.html?lesson=%d'
def font(r, name, size, color='111111', bold=True):
    r.font.size = size; r.font.bold = bold; r.font.name = name; r.font.color.rgb = C.from_string(color); p = r._r.get_or_add_rPr()
    for t in ('a:ea', 'a:cs'):
        e = p.find(qn(t))
        if e is None: e = p.makeelement(qn(t), {}); p.append(e)
        e.set('typeface', name)
def text(tf, parts):
    tf.word_wrap = True; tf.vertical_anchor = M.MIDDLE; p = tf.paragraphs[0]; p.alignment = A.CENTER
    for t, f, s, c in parts: r = p.add_run(); r.text = t; font(r, f, s, c)
def add(prs, bai, ten):
    W, H = prs.slide_width, prs.slide_height
    lay = min(prs.slide_layouts, key=lambda l: len(l.placeholders)); s = prs.slides.add_slide(lay)
    for ph in list(s.placeholders): ph._element.getparent().remove(ph._element)
    bg = s.background.fill; bg.solid(); bg.fore_color.rgb = C(0xFF, 0xF8, 0xE8); pt = lambda n: Pt(round(n * H / Pt(540)))
    pic = s.shapes.add_picture(str(LOGO), 0, int(H * .07), width=int(W * .62)); pic.left = int((W - pic.width) / 2); pic.name = 'MIAO FLOAT'
    b = s.shapes.add_textbox(int(W * .06), int(H * .41), int(W * .88), int(H * .12)); text(b.text_frame, [('连词成句', 'SimSun', pt(44), '111111')])
    b = s.shapes.add_textbox(int(W * .06), int(H * .54), int(W * .88), int(H * .12)); text(b.text_frame, [('Bài %d  ' % bai, 'Times New Roman', pt(34), '7A5A06'), (ten, 'SimSun', pt(34), '111111')])
    k = s.shapes.add_shape(S.ROUNDED_RECTANGLE, int(W * .36), int(H * .72), int(W * .28), int(H * .15)); k.fill.solid(); k.fill.fore_color.rgb = C(0xF4, 0xC5, 0x42); k.line.color.rgb = C(0x11, 0x11, 0x11); k.line.width = pt(3); k.shadow.inherit = False; k.name = 'Play Now'
    text(k.text_frame, [('Play Now', 'Times New Roman', pt(34), '111111')]); k.click_action.hyperlink.address = pic.click_action.hyperlink.address = URL % bai
    return s
def place(prs, at):
    L = prs.slides._sldIdLst; e = L[-1]; L.remove(e); L.insert(at, e)
def find(prs):
    for i, s in enumerate(prs.slides):
        t = ' '.join(x.text_frame.text for x in s.shapes if x.has_text_frame)
        if re.search('连词[成造]句|组词成句|sắp xếp', t, re.I): return i
    return len(prs.slides)
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('vao'); p.add_argument('ra'); p.add_argument('--bai', type=int, required=True); p.add_argument('--ten', default=''); p.add_argument('--sau', type=int)
    a = p.parse_args(); prs = Presentation(a.vao)
    if any('games/float.html' in r.target_ref for s in prs.slides for r in s.part.rels.values() if r.is_external): raise SystemExit('Tệp đã có slide MIAO FLOAT.')
    at = a.sau if a.sau is not None else find(prs); add(prs, a.bai, a.ten); place(prs, at); prs.save(a.ra); print('Đã chèn MIAO FLOAT ở slide', at + 1)
