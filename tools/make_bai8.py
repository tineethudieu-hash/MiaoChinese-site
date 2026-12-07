#!/usr/bin/env python3
"""Tạo lessons/bai8.html (Ôn tập Bài 8 你的车是新的还是旧的？) từ khung của bài 23 + dữ liệu bên dưới (nguồn: slide Bài 8).
   python3 tools/make_bai8.py   (rồi chạy build_game_data.py, build_pinyin.py, build_slice_bank.py)"""
import re, json, os, random
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tpl = open(os.path.join(ROOT, 'lessons/bai23.html'), encoding='utf-8').read()

# ---- nhiễu pinyin: đổi thanh điệu của một âm tiết
TONES = {'a':'aāáǎà','e':'eēéěè','i':'iīíǐì','o':'oōóǒò','u':'uūúǔù','ü':'üǖǘǚǜ'}
REV = {}
for b, s in TONES.items():
    for t, ch in enumerate(s):
        if t: REV[ch] = (b, t)
def retone(syl, t):
    out = []; done = False
    cs = list(syl)
    idx = [i for i, c in enumerate(cs) if c in REV]
    if not idx: return None
    # chọn nguyên âm mang dấu: a/e ưu tiên, ou -> o, còn lại nguyên âm cuối
    pick = None
    for i in idx:
        if REV[cs[i]][0] in 'ae': pick = i; break
    if pick is None:
        for i in idx:
            if REV[cs[i]][0] == 'o': pick = i; break
    if pick is None: pick = idx[-1]
    b = REV[cs[pick]][0]; cs[pick] = TONES[b][t]
    return ''.join(cs)
def dis(py, n=3):
    if not any(c in REV for c in py) and any(c in TONES for c in py):  # âm nhẹ (ba): thử bốn thanh
        i = max(k for k, c in enumerate(py) if c in TONES)
        return [py[:i] + TONES[py[i]][t] + py[i+1:] for t in (1, 2, 4)]
    rnd = random.Random(py)
    cand = []
    for i, c in enumerate(py):
        if c in REV:
            base, orig = REV[c]
            for t in range(1, 5):
                if t != orig: cand.append(py[:i] + TONES[base][t] + py[i+1:])
    cand = list(dict.fromkeys(cand)); rnd.shuffle(cand)
    # lấy trải đều: ưu tiên mỗi vị trí đổi thanh một lần
    seen = set(); first = []; rest = []
    for v in cand:
        pos = next(i for i in range(len(py)) if v[i] != py[i])
        (rest if pos in seen else first).append(v); seen.add(pos)
    return (first + rest)[:n]


import json as _j
SRC = _j.load(open(os.path.join(ROOT, 'tools/bai8_source.json'), encoding='utf-8'))
IMGMAP = _j.load(open(os.path.join(ROOT, 'tools/bai8_img.json'), encoding='utf-8'))
GRP = {}
for g, ws in {'g1':'商店 售货员','g2':'水果 苹果 橘子 葡萄 香蕉 梨子 桃子 草莓 西瓜 牛油果 榴莲','g3':'买 卖 给 找','g4':'贵 便宜 多 少','g5':'斤 公斤 元/块 角/毛 分'}.items():
    for w in ws.split(): GRP[w] = g
words = []
for w in SRC['words']:
    d = {'cn': w['cn'], 'py': w['py'], 'vi': w['vi'], 'dis': dis(w['py'])}
    if w['cn'] in IMGMAP: d['img'] = '../img/bai8/' + IMGMAP[w['cn']]
    if w['cn'] in GRP: d['grp'] = GRP[w['cn']]
    assert len(d['dis']) == 3, (w['cn'], d['dis'])
    words.append(d)

S = {}
_L = """这个商店很大。|Zhège shāngdiàn hěn dà.|Cửa hàng này rất lớn.
妈妈去商店买水果。|Māma qù shāngdiàn mǎi shuǐguǒ.|Mẹ đến cửa hàng mua trái cây.
他在书店做售货员。|Tā zài shūdiàn zuò shòuhuòyuán.|Anh ấy làm nhân viên bán hàng ở hiệu sách.
我妈妈是售货员。|Wǒ māma shì shòuhuòyuán.|Mẹ tôi là nhân viên bán hàng.
我要买苹果。|Wǒ yào mǎi píngguǒ.|Tôi muốn mua táo.
苹果怎么卖？|Píngguǒ zěnme mài?|Táo bán thế nào (giá bao nhiêu)?
葡萄一斤多少钱？|Pútao yì jīn duōshao qián?|Nho một cân bao nhiêu tiền?
香蕉一斤三块五。|Xiāngjiāo yì jīn sān kuài wǔ.|Chuối một cân ba tệ rưỡi.
草莓很贵。|Cǎoméi hěn guì.|Dâu tây rất đắt.
西瓜一斤两块。|Xīguā yì jīn liǎng kuài.|Dưa hấu một cân hai tệ.
榴莲太贵了！|Liúlián tài guì le!|Sầu riêng đắt quá!
我买水果。|Wǒ mǎi shuǐguǒ.|Tôi mua trái cây.
你要买什么？|Nǐ yào mǎi shénme?|Bạn muốn mua gì?
他卖水果。|Tā mài shuǐguǒ.|Anh ấy bán trái cây.
我有很多钱。|Wǒ yǒu hěn duō qián.|Tôi có rất nhiều tiền.
我的钱很少。|Wǒ de qián hěn shǎo.|Tiền của tôi rất ít.
你要多少？|Nǐ yào duōshao?|Bạn muốn bao nhiêu?
我买五斤。|Wǒ mǎi wǔ jīn.|Tôi mua năm cân.
苹果一斤三块。|Píngguǒ yì jīn sān kuài.|Táo một cân ba tệ.
两斤是一公斤。|Liǎng jīn shì yì gōngjīn.|Hai cân là một ki-lô-gam.
给你钱。|Gěi nǐ qián.|Đưa tiền cho bạn.
苹果多少钱一斤？|Píngguǒ duōshao qián yì jīn?|Táo bao nhiêu tiền một cân?
这个杯子八块。|Zhège bēizi bā kuài.|Cái cốc này tám tệ.
一块是十毛。|Yí kuài shì shí máo.|Một tệ là mười hào.
太贵了！|Tài guì le!|Đắt quá!
这个苹果很便宜。|Zhège píngguǒ hěn piányi.|Quả táo này rất rẻ.
一共多少钱？|Yígòng duōshao qián?|Tổng cộng bao nhiêu tiền?
一共十六块五。|Yígòng shíliù kuài wǔ.|Tổng cộng mười sáu tệ rưỡi.
我给你一个苹果。|Wǒ gěi nǐ yí ge píngguǒ.|Tôi cho bạn một quả táo.
找您三十四块。|Zhǎo nín sānshísì kuài.|Thối lại cho ông/bà ba mươi bốn tệ.
还要别的吗？|Hái yào bié de ma?|Còn cần thứ khác không?
别的我不要。|Bié de wǒ bú yào.|Thứ khác tôi không lấy.
两块五吧。|Liǎng kuài wǔ ba.|Hai tệ rưỡi nhé.
你给十六块吧。|Nǐ gěi shíliù kuài ba.|Bạn đưa mười sáu tệ nhé.
你买什么？|Nǐ mǎi shénme?|Bạn mua gì?
我买三斤苹果。|Wǒ mǎi sān jīn píngguǒ.|Tôi mua ba cân táo.
你要几斤？|Nǐ yào jǐ jīn?|Bạn muốn mấy cân?
太贵了，两块五吧。|Tài guì le, liǎng kuài wǔ ba.|Đắt quá, hai tệ rưỡi nhé.
这个苹果怎么样？|Zhège píngguǒ zěnmeyàng?|Quả táo này thế nào?
他买两公斤香蕉。|Tā mǎi liǎng gōngjīn xiāngjiāo.|Anh ấy mua hai ki-lô chuối.
橘子怎么卖？|Júzi zěnme mài?|Quýt bán thế nào?"""
IDX = {}
for i, l in enumerate(_L.split('\n'), 1):
    c, p, v = l.split('|'); S[i] = (c, p, v); IDX[c] = i
def N(c): return IDX[c]
SB = [(N(c), seg) for c, seg in [
 ('他在书店做售货员。','他|在|书店|做|售货员'),('妈妈去商店买水果。','妈妈|去|商店|买|水果'),('葡萄一斤多少钱？','葡萄|一斤|多少|钱'),
 ('香蕉一斤三块五。','香蕉|一斤|三块五'),('西瓜一斤两块。','西瓜|一斤|两块'),('榴莲太贵了！','榴莲|太|贵|了'),('我买五斤。','我|买|五斤'),
 ('两斤是一公斤。','两斤|是|一公斤'),('苹果多少钱一斤？','苹果|多少钱|一斤'),('一共多少钱？','一共|多少钱'),('一共十六块五。','一共|十六块五'),
 ('我给你一个苹果。','我|给|你|一个|苹果'),('找您三十四块。','找|您|三十四块'),('还要别的吗？','还|要|别的|吗'),('你给十六块吧。','你|给|十六块|吧'),
 ('我买三斤苹果。','我|买|三斤|苹果'),('太贵了，两块五吧。','太|贵|了|两块五|吧'),('他买两公斤香蕉。','他|买|两公斤|香蕉')]]
sb = []
for n, ch in SB:
    ws = ch.split('|'); ans = S[n][0]
    assert ''.join(ws) == re.sub(r'[，。！？]', '', ans), (n, ws, ans)
    sb.append({'words': ws, 'answer': ans, 'vi': S[n][2]})

FB = [
('Táo một cân bao nhiêu tiền?','苹果一斤','钱？','多少',['几','什么','怎么']),
('Tôi mua năm cân.','我买五','。','斤',['个','块','本']),
('Tôi muốn mua trái cây.','我要买','。','水果',['商店','售货员','贵']),
('Nho một cân bao nhiêu tiền?','葡萄一斤','？','多少钱',['怎么样','几个','什么']),
('Dâu tây rất đắt.','草莓很','。','贵',['多','买','卖']),
('Dưa hấu bán thế nào?','西瓜','卖？','怎么',['几','什么','多少']),
('Đắt quá!','太贵','！','了',['吧','吗','呢']),
('Hai cân là một ki-lô-gam.','两斤是一','。','公斤',['块','元','毛']),
('Tôi mua hai cân táo.','我买','斤苹果。','两',['二','哪','怎么']),
('Bạn muốn mấy cân?','你要','斤？','几',['怎么','什么','哪']),
('Tổng cộng bao nhiêu tiền?','','多少钱？','一共',['还是','别的','给']),
('Đưa tiền cho bạn.','','你钱。','给',['找','买','卖']),
('Thối lại cho ông/bà ba mươi bốn tệ.','','您三十四块。','找',['给','买','卖']),
('Còn cần thứ khác không?','还要','吗？','别的',['怎么样','多少','一共']),
('Đắt quá, hai tệ rưỡi nhé.','太贵了，两块五','。','吧',['吗','呢','了']),
('Cửa hàng này rất lớn.','这个','很大。','商店',['水果','售货员','公斤']),
('Tôi có rất nhiều tiền.','我有很','钱。','多',['贵','买','卖']),
('Quả táo này rất rẻ.','这个苹果很','。','便宜',['贵','多','少']),
('Mẹ tôi là nhân viên bán hàng.','我妈妈是','。','售货员',['商店','水果','公斤']),
('Một tệ là mười hào.','一块是十','。','毛',['分','斤','个']),
('Anh ấy bán trái cây.','他','水果。','卖',['买','给','找']),
('Quả táo này thế nào?','这个苹果','？','怎么样',['多少','几','什么']),
('Tôi muốn mua một cân quýt.','我要买一','橘子。','斤',['块','毛','分']),
]
fb = [{'hint': h, 'before': b, 'after': a, 'options': [ans] + o, 'a': 0} for h, b, a, ans, o in FB]
for x in fb: assert len(set(x['options'])) == 4, x

TS_SENT = [N(c) for c in ['他在书店做售货员。','葡萄一斤多少钱？','香蕉一斤三块五。','榴莲太贵了！','我买五斤。','两斤是一公斤。','苹果多少钱一斤？','找您三十四块。','一共多少钱？','还要别的吗？','两块五吧。','你要几斤？','太贵了，两块五吧。','这个苹果怎么样？','橘子怎么卖？','我买三斤苹果。']]
ts = [{'vi': w['vi'], 'cn': w['cn'], 'py': w['py']} for w in words] + [{'vi': S[n][2], 'cn': S[n][0], 'py': S[n][1]} for n in TS_SENT]
SENT8 = [N(c) for c in ['他在书店做售货员。','葡萄一斤多少钱？','榴莲太贵了！','你要几斤？','一共多少钱？','找您三十四块。','太贵了，两块五吧。','这个苹果怎么样？']]
FREE = [(N(c), k) for c, k in [('葡萄一斤多少钱？',[['葡萄'],['多少']]),('榴莲太贵了！',[['太'],['贵']]),('你要几斤？',[['几'],['斤']]),
 ('一共多少钱？',[['一共'],['多少']]),('找您三十四块。',[['找'],['三十四']]),('太贵了，两块五吧。',[['太贵'],['吧']]),('我买五斤。',[['买'],['五']]),('还要别的吗？',[['还要'],['别的']])]]
for n, k in FREE:
    for g in k:
        assert any(x in S[n][0] for x in g), (n, g)
cfg = {'word': [{'cn': w['cn'], 'py': w['py'], 'vi': w['vi']} for w in words],
       'sent': [{'cn': S[n][0], 'py': S[n][1], 'vi': S[n][2]} for n in SENT8],
       'free': [{'vi': S[n][2], 'cn': S[n][0], 'py': S[n][1], 'keys': k} for n, k in FREE]}

def J(o, indent=None): return json.dumps(o, ensure_ascii=False, indent=indent)
s = tpl
def sub1(pat, rep, flags=re.S):
    global s
    s, n = re.subn(pat, lambda m: rep, s, count=1, flags=flags)
    assert n == 1, pat
sub1(r'^const WORDS = \[.*?\];$', 'const WORDS = ' + J(words) + ';', re.M)
sub1(r'const SENTENCE_BUILDER = \[.*?\n\];', 'const SENTENCE_BUILDER = ' + J(sb, 1) + ';')
sub1(r'const FILL_BLANK = \[.*?\n\];', 'const FILL_BLANK = ' + J(fb, 1) + ';')
sub1(r'const TRANSLATE_SELFCHECK = \[.*?\n\];', 'const TRANSLATE_SELFCHECK = ' + J(ts, 1) + ';')
sub1(r'var CFG = \{"word":.*?\};\n', 'var CFG = ' + J(cfg) + ';\n')
nimg = sum(1 for w in words if w.get('img'))
rp = [
 ('<title>学校里边有邮局吗？ · Ôn tập Bài 23 — Trong trường có bưu điện không?</title>', '<title>苹果一斤多少钱？ · Ôn tập Bài 8 — Táo một cân bao nhiêu tiền?</title>'),
 ('/* ===== Bài 23 ===== */', '/* ===== Bài 8 ===== */'),
 ('<small>Ôn tập · Bài 23</small>', '<small>Ôn tập · Bài 8</small>'),
 ('<span class="plate">第 23 课</span>ÔN TẬP BÀI 23', '<span class="plate">第 8 课</span>ÔN TẬP BÀI 8'),
 ('<span class="py">Xuéxiào lǐbian yǒu yóujú ma?</span>学校里边有邮局吗？', '<span class="py">Píngguǒ yì jīn duōshao qián?</span>苹果一斤多少钱？'),
 ('Trong trường có bưu điện không? — Ôn tập Bài 23', 'Táo một cân bao nhiêu tiền? — Ôn tập Bài 8'),
 ('slide Bài 23', 'slide Bài 8'),
 ('<footer>MiaoChinese — 学校里边有邮局吗？ · Bài 23</footer>', '<footer>MiaoChinese — 苹果一斤多少钱？ · Bài 8</footer>'),
 ('LESSON:23', 'LESSON:8'),
]
for a, b in rp:
    assert a in s, a[:40]
    s = s.replace(a, b)
m = re.search(r'Ôn <b>từ mới</b> \(.*?</p>', s)
assert m, 'intro'
s = s.replace(m.group(0), 'Ôn <b>từ mới</b> (商店 售货员 水果 苹果 橘子 葡萄 香蕉 买 卖 多少 斤 公斤 元/块 角/毛 贵 一共 给 找…), cách hỏi giá <b>多少钱 / 怎么卖</b>, <b>几 và 多少</b>, <b>太……了</b>, <b>……怎么样？</b>, <b>吧</b> và hội thoại mua – bán trái cây.</p>')
s = re.sub(r'(id="pictureScore">0 / )\d+<', r'\g<1>%d<' % nimg, s)
nw = len(words)
s = re.sub(r'(id="pinyinScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
s = re.sub(r'(id="speakWordScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
left = re.findall(r'.{30}Bài 23.{20}|.{20}bai23.{20}|邮局.{10}', s)
print('còn sót:', [l for l in left if 'WORDS' not in l][:5])
open(os.path.join(ROOT, 'lessons/bai8.html'), 'w', encoding='utf-8').write(s)
print('ok', len(words), len(sb), len(fb), len(ts), 'ảnh', nimg)
