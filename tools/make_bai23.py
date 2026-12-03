#!/usr/bin/env python3
"""Tạo lessons/bai23.html (Ôn tập Bài 23 学校里边有邮局吗？) từ khung của bài 22 + dữ liệu bên dưới (nguồn: slide Bài 23).
   python3 tools/make_bai23.py   (rồi chạy build_game_data.py, build_pinyin.py, build_slice_bank.py)"""
import re, json, os, random
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tpl = open(os.path.join(ROOT, 'lessons/bai22.html'), encoding='utf-8').read()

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
SRC = _j.load(open(os.path.join(ROOT, 'tools/bai23_source.json'), encoding='utf-8'))
IMG = {'足球':'zuqiu','博物馆':'bowuguan','和平':'heping','广场':'guangchang','红绿灯':'honglvdeng','座':'zuo'}   # chỉ từ có hình minh hoạ đúng nghĩa trên slide
GRP = {}
for g, ws in {'g1':'东边 西边 南边 北边 前边 后边 左边 右边 里边 外边 上边 下边 中间','g2':'远 近','g3':'左 右','g4':'马路 路','g5':'红绿灯 绿 灯','g6':'足球 足球场','g7':'离 从 到 往'}.items():
    for w in ws.split(): GRP[w] = g
GRP_IMG = lambda f: '../img/bai23/%s.jpg' % f
words = []
for w in SRC['words']:
    d = {'cn': w['cn'], 'py': w['py'], 'vi': w['vi'], 'dis': dis(w['py'])}
    if w['cn'] in IMG: d['img'] = GRP_IMG(IMG[w['cn']])
    if w['cn'] in GRP: d['grp'] = GRP[w['cn']]
    assert len(d['dis']) == 3, (w['cn'], d['dis'])
    words.append(d)

S = {
1:('学校里边有邮局吗？','Xuéxiào lǐbian yǒu yóujú ma?','Trong trường có bưu điện không?'),
2:('邮局在哪儿？','Yóujú zài nǎr?','Bưu điện ở đâu?'),
3:('邮局在图书馆西边。','Yóujú zài túshūguǎn xībian.','Bưu điện ở phía tây thư viện.'),
4:('离这儿远吗？','Lí zhèr yuǎn ma?','Cách đây có xa không?'),
5:('不远，很近。','Bù yuǎn, hěn jìn.','Không xa, rất gần.'),
6:('图书馆东边是什么地方？','Túshūguǎn dōngbian shì shénme dìfang?','Phía đông thư viện là chỗ nào?'),
7:('图书馆东边是一个足球场。','Túshūguǎn dōngbian shì yí ge zúqiúchǎng.','Phía đông thư viện là một sân bóng đá.'),
8:('劳驾，我打听一下儿，博物馆在哪儿？','Láojià, wǒ dǎting yíxiàr, bówùguǎn zài nǎr?','Làm phiền, cho tôi hỏi một chút, bảo tàng ở đâu?'),
9:('博物馆在东边，在和平公园和人民广场中间。','Bówùguǎn zài dōngbian, zài Hépíng Gōngyuán hé Rénmín Guǎngchǎng zhōngjiān.','Bảo tàng ở phía đông, nằm giữa công viên Hòa Bình và quảng trường Nhân Dân.'),
10:('离这儿有多远？','Lí zhèr yǒu duō yuǎn?','Cách đây bao xa?'),
11:('从这儿到那儿大概有七八百米。','Cóng zhèr dào nàr dàgài yǒu qī bā bǎi mǐ.','Từ đây đến đó khoảng bảy tám trăm mét.'),
12:('怎么走呢？','Zěnme zǒu ne?','Đi như thế nào?'),
13:('你从这儿一直往东走，到红绿灯那儿往左拐。','Nǐ cóng zhèr yìzhí wǎng dōng zǒu, dào hónglǜdēng nàr wǎng zuǒ guǎi.','Bạn từ đây đi thẳng về phía đông, đến chỗ đèn giao thông thì rẽ trái.'),
14:('马路东边有一座白色的大楼，那就是博物馆。','Mǎlù dōngbian yǒu yí zuò báisè de dàlóu, nà jiùshì bówùguǎn.','Phía đông đường có một tòa nhà màu trắng, đó chính là bảo tàng.'),
15:('里边有个人。','Lǐbian yǒu ge rén.','Bên trong có một người.'),
16:('邮局在西边。','Yóujú zài xībian.','Bưu điện ở phía tây.'),
17:('左边的椅子是我的。','Zuǒbian de yǐzi shì wǒ de.','Cái ghế bên trái là của tôi.'),
18:('前边的学生是我们班的。','Qiánbian de xuésheng shì wǒmen bān de.','Học sinh phía trước là của lớp chúng tôi.'),
19:('图书馆里边有很多阅览室。','Túshūguǎn lǐbian yǒu hěn duō yuèlǎnshì.','Bên trong thư viện có nhiều phòng đọc.'),
20:('屋子里有很多人。','Wūzi lǐ yǒu hěn duō rén.','Trong phòng có rất nhiều người.'),
21:('桌子上有很多书。','Zhuōzi shàng yǒu hěn duō shū.','Trên bàn có rất nhiều sách.'),
22:('食堂在那边。','Shítáng zài nàbian.','Nhà ăn ở bên kia.'),
23:('我的宿舍没有电话。','Wǒ de sùshè méiyǒu diànhuà.','Ký túc xá của tôi không có điện thoại.'),
24:('玛丽前边是麦克。','Mǎlì qiánbian shì Màikè.','Phía trước Mary là Mike.'),
25:('这个包里是什么东西？','Zhège bāo lǐ shì shénme dōngxi?','Trong cái túi này là đồ gì?'),
26:('宿舍楼东边儿是什么地方？','Sùshèlóu dōngbiānr shì shénme dìfang?','Phía đông tòa ký túc xá là chỗ nào?'),
27:('学校离我家很近。','Xuéxiào lí wǒ jiā hěn jìn.','Trường cách nhà tôi rất gần.'),
28:('我们学校就在公园东边。','Wǒmen xuéxiào jiù zài gōngyuán dōngbian.','Trường chúng tôi ở ngay phía đông công viên.'),
29:('我从学校去公园。','Wǒ cóng xuéxiào qù gōngyuán.','Tôi từ trường đi đến công viên.'),
30:('你从这儿一直往东走。','Nǐ cóng zhèr yìzhí wǎng dōng zǒu.','Bạn từ đây đi thẳng về phía đông.'),
31:('到红绿灯那儿往左拐。','Dào hónglǜdēng nàr wǎng zuǒ guǎi.','Đến chỗ đèn giao thông thì rẽ trái.'),
32:('那就是博物馆。','Nà jiùshì bówùguǎn.','Đó chính là bảo tàng.'),
33:('你住的地方离学校远吗？','Nǐ zhù de dìfang lí xuéxiào yuǎn ma?','Chỗ bạn ở cách trường có xa không?'),
34:('从我家到学校有二百米。','Cóng wǒ jiā dào xuéxiào yǒu èrbǎi mǐ.','Từ nhà tôi đến trường có hai trăm mét.'),
35:('我先去上海，再从上海去广州。','Wǒ xiān qù Shànghǎi, zài cóng Shànghǎi qù Guǎngzhōu.','Tôi đi Thượng Hải trước, rồi từ Thượng Hải đi Quảng Châu.'),
36:('我常给爸爸妈妈打电话。','Wǒ cháng gěi bàba māma dǎ diànhuà.','Tôi thường gọi điện cho bố mẹ.'),
37:('明天我跟朋友一起去商店买东西。','Míngtiān wǒ gēn péngyou yìqǐ qù shāngdiàn mǎi dōngxi.','Ngày mai tôi cùng bạn đi cửa hàng mua đồ.'),
38:('往前走，往后走。','Wǎng qián zǒu, wǎng hòu zǒu.','Đi về phía trước, đi về phía sau.'),
39:('马路东边有一座白色的大楼。','Mǎlù dōngbian yǒu yí zuò báisè de dàlóu.','Phía đông đường có một tòa nhà màu trắng.'),
}
SB = [(1,'学校|里边|有|邮局|吗'),(3,'邮局|在|图书馆|西边'),(4,'离|这儿|远|吗'),(6,'图书馆|东边|是|什么|地方'),(7,'图书馆|东边|是|一个|足球场'),
(10,'离|这儿|有|多|远'),(11,'从|这儿|到|那儿|大概|有|七八百|米'),(12,'怎么|走|呢'),(39,'马路|东边|有|一座|白色|的|大楼'),(17,'左边|的|椅子|是|我的'),
(20,'屋子|里|有|很多|人'),(21,'桌子|上|有|很多|书'),(23,'我的|宿舍|没有|电话'),(24,'玛丽|前边|是|麦克'),(27,'学校|离|我家|很近'),
(28,'我们|学校|就|在|公园|东边'),(29,'我|从|学校|去|公园'),(30,'你|从|这儿|一直|往|东|走'),(31,'到|红绿灯|那儿|往|左|拐'),(32,'那|就是|博物馆'),
(33,'你|住|的|地方|离|学校|远|吗'),(34,'从|我家|到|学校|有|二百米'),(36,'我|常|给|爸爸|妈妈|打|电话'),(37,'明天|我|跟|朋友|一起|去|商店|买|东西')]
sb = []
for n, ch in SB:
    ws = ch.split('|'); ans = S[n][0]
    assert ''.join(ws) == re.sub(r'[。！？]+$', '', ans), (n, ws, ans)
    sb.append({'words': ws, 'answer': ans, 'vi': S[n][2]})

FB = [
('Bưu điện ở phía tây thư viện.','邮局','图书馆西边。','在',['有','是','往']),
('Trong trường có bưu điện không?','学校里边','邮局吗？','有',['在','离','往']),
('Phía đông thư viện là chỗ nào?','图书馆东边','什么地方？','是',['在','离','往']),
('Bảo tàng cách đây bao xa?','博物馆','这儿有多远？','离',['往','在','有']),
('Tôi đi từ trường đến thư viện.','我','学校去图书馆。','从',['离','有','是']),
('Đến chỗ đèn giao thông thì rẽ trái.','到红绿灯那儿','左拐。','往',['从','离','有']),
('Phía trước có đèn giao thông.','前边','红绿灯。','有',['在','往','离']),
('Phía trước Mary là Mike.','玛丽前边','麦克。','是',['在','往','离']),
('Trường cách nhà tôi rất gần.','学校','我家很近。','离',['从','往','在']),
('Trên bàn có rất nhiều sách.','桌子','有很多书。','上',['里','外','下']),
('Trong phòng có rất nhiều người.','屋子','有很多人。','里',['上','外','前']),
('Bạn cao bao nhiêu?','你多','？','高',['远','重','少']),
('Bạn đi thẳng từ đây về phía đông.','你从这儿','往东走。','一直',['离','拐','中间']),
('Làm phiền, cho tôi hỏi bưu điện ở đâu?','','，请问邮局在哪儿？','劳驾',['打听','拐','离']),
('Cho tôi hỏi thăm một chút.','我','一下儿。','打听',['劳驾','拐','离']),
('Phía đông thư viện là một sân bóng đá.','图书馆东边是一个','。','足球场',['博物馆','广场','红绿灯']),
('Phía đông đường có một tòa nhà màu trắng.','马路东边有一','白色的大楼。','座',['米','路','左']),
('Từ nhà tôi đến trường có hai trăm mét.','从我家到学校有二百','。','米',['路','座','灯']),
('Đến đèn giao thông thì rẽ phải.','到红绿灯那儿往','拐。','右',['远','近','离']),
('Bảo tàng ở giữa quảng trường và công viên.','博物馆在和平公园和人民广场','。','中间',['里边','外边','前边']),
('Ngày mai tôi cùng bạn đi mua đồ.','明天我','朋友一起去买东西。','跟',['离','往','在']),
('Tôi thường gọi điện cho bố mẹ.','我常','爸爸妈妈打电话。','给',['离','往','从']),
('Tôi đi Thượng Hải trước, rồi từ Thượng Hải đi Quảng Châu.','我先去上海，再','上海去广州。','从',['离','在','给']),
('Đây là bảo tàng.','这','博物馆。','是',['在','有','往']),
]
fb = [{'hint': h, 'before': b, 'after': a, 'options': [ans] + o, 'a': 0} for h, b, a, ans, o in FB]
for x in fb: assert len(set(x['options'])) == 4, x

TS_SENT = [1,2,3,4,6,7,8,10,11,13,14,20,21,24,27,28,29,33,34,37]
ts = [{'vi': w['vi'], 'cn': w['cn'], 'py': w['py']} for w in words] + [{'vi': S[n][2], 'cn': S[n][0], 'py': S[n][1]} for n in TS_SENT]
SENT8 = [1,3,6,10,13,14,28,34]
FREE = [
(1,[['里边'],['邮局']]),(3,[['在'],['西边']]),(7,[['东边'],['足球场']]),(27,[['离'],['近']]),
(29,[['从'],['去']]),(31,[['往'],['拐']]),(34,[['从'],['到']]),(20,[['里'],['人']])]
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
 ('<title>我打算请老师教我京剧 · Ôn tập Bài 22 — Tôi định mời giáo viên dạy tôi kinh kịch</title>', '<title>学校里边有邮局吗？ · Ôn tập Bài 23 — Trong trường có bưu điện không?</title>'),
 ('/* ===== Bài 22 ===== */', '/* ===== Bài 23 ===== */'),
 ('<small>Ôn tập · Bài 22</small>', '<small>Ôn tập · Bài 23</small>'),
 ('<span class="plate">第 22 课</span>ÔN TẬP BÀI 22', '<span class="plate">第 23 课</span>ÔN TẬP BÀI 23'),
 ('<span class="py">Wǒ dǎsuàn qǐng lǎoshī jiāo wǒ jīngjù</span>我打算请老师教我京剧', '<span class="py">Xuéxiào lǐbian yǒu yóujú ma?</span>学校里边有邮局吗？'),
 ('Tôi định mời giáo viên dạy tôi kinh kịch — Ôn tập Bài 22', 'Trong trường có bưu điện không? — Ôn tập Bài 23'),
 ('slide Bài 22', 'slide Bài 23'),
 ('<footer>MiaoChinese — 我打算请老师教我京剧 · Bài 22</footer>', '<footer>MiaoChinese — 学校里边有邮局吗？ · Bài 23</footer>'),
 ('LESSON:22', 'LESSON:23'),
]
for a, b in rp:
    assert a in s, a[:40]
    s = s.replace(a, b)
m = re.search(r'Ôn <b>từ mới</b> \(.*?\)\.</p>|Ôn <b>từ mới</b> \(.*?\.', s)
assert m, 'intro'
s = s.replace(m.group(0), 'Ôn <b>từ mới</b> (东边 西边 南边 北边 前边 后边 左边 右边 里边 外边 离 远 近 地方 足球场 博物馆 广场 红绿灯 往 拐 劳驾 打听…), cách hỏi <b>vị trí</b> với 在 · 有 · 是, giới từ <b>离 · 从 · 往</b> và bài khoá chỉ đường.</p>' if m.group(0).endswith('</p>') else 'Ôn <b>từ mới</b> (东边 西边 南边 北边 前边 后边 左边 右边 里边 外边 离 远 近 地方 足球场 博物馆 广场 红绿灯 往 拐 劳驾 打听…), cách hỏi <b>vị trí</b> với 在 · 有 · 是, giới từ <b>离 · 从 · 往</b> và bài khoá chỉ đường.')
s = s.replace('lấy ngẫu nhiên trong các từ mới có hình ở slide Bài 23', 'lấy ngẫu nhiên trong các từ mới ở slide Bài 23')
s = s.replace('id="pictureScore">0 / 22<', 'id="pictureScore">0 / %d<' % nimg)
nw = len(words)
s = re.sub(r'(id="pictureScore">0 / )\d+<', r'\g<1>%d<' % nimg, s)
s = re.sub(r'(id="pinyinScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
s = re.sub(r'(id="speakWordScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
left = re.findall(r'.{30}Bài 22.{20}|.{20}bai22.{20}|京剧.{10}', s)
print('còn sót:', [l for l in left if 'WORDS' not in l][:5])
open(os.path.join(ROOT, 'lessons/bai23.html'), 'w', encoding='utf-8').write(s)
print('ok', len(words), len(sb), len(fb), len(ts), 'ảnh', nimg)
