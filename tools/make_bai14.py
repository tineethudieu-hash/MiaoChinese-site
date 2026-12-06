#!/usr/bin/env python3
"""Tạo lessons/bai14.html (Ôn tập Bài 14 你的车是新的还是旧的？) từ khung của bài 23 + dữ liệu bên dưới (nguồn: slide Bài 14).
   python3 tools/make_bai14.py   (rồi chạy build_game_data.py, build_pinyin.py, build_slice_bank.py)"""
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
SRC = _j.load(open(os.path.join(ROOT, 'tools/bai14_source.json'), encoding='utf-8'))
IMGMAP = _j.load(open(os.path.join(ROOT, 'tools/bai14_img.json'), encoding='utf-8'))
GRP = {}
for g, ws in {'g1':'累 困 饿 冷 渴','g2':'车 自行车 汽车 摩托车 出租车','g3':'黑色 灰色 绿色 蓝色 黄色 红色 白色 粉红色 橙色 蓝 颜色','g4':'好骑 好看','g5':'有（一）点儿 点儿','g6':'刚 开学 好久 最近 每天'}.items():
    for w in ws.split(): GRP[w] = g
words = []
for w in SRC['words']:
    d = {'cn': w['cn'], 'py': w['py'], 'vi': w['vi'], 'dis': dis(w['py'])}
    if w['cn'] in IMGMAP: d['img'] = '../img/bai14/' + IMGMAP[w['cn']]
    if w['cn'] in GRP: d['grp'] = GRP[w['cn']]
    assert len(d['dis']) == 3, (w['cn'], d['dis'])
    words.append(d)

S = {
1:('关经理，您好！','Guān jīnglǐ, nín hǎo!','Chào giám đốc Quan!'),
2:('王老师，好久不见了。','Wáng lǎoshī, hǎojiǔ bú jiàn le.','Thầy/cô Vương, lâu rồi không gặp.'),
3:('最近工作忙不忙？','Zuìjìn gōngzuò máng bu máng?','Dạo này công việc có bận không?'),
4:('我刚下课。','Wǒ gāng xiàkè.','Tôi vừa tan học.'),
5:('刚开学，有点儿忙。','Gāng kāixué, yǒudiǎnr máng.','Mới khai giảng, hơi bận.'),
6:('我每天骑车来学校。','Wǒ měitiān qí chē lái xuéxiào.','Mỗi ngày tôi đạp xe đến trường.'),
7:('您身体怎么样？','Nín shēntǐ zěnmeyàng?','Sức khỏe ông/bà thế nào?'),
8:('这件衣服有点儿大。','Zhè jiàn yīfu yǒudiǎnr dà.','Cái áo này hơi rộng.'),
9:('喝点儿什么？','Hē diǎnr shénme?','Uống chút gì?'),
10:('我喝点儿水。','Wǒ hē diǎnr shuǐ.','Tôi uống một chút nước.'),
11:('你累不累？','Nǐ lèi bu lèi?','Bạn có mệt không?'),
12:('他有点儿困。','Tā yǒudiǎnr kùn.','Anh ấy hơi buồn ngủ.'),
13:('我饿了，我要吃饭。','Wǒ è le, wǒ yào chīfàn.','Tôi đói rồi, tôi muốn ăn cơm.'),
14:('今天有点儿冷。','Jīntiān yǒudiǎnr lěng.','Hôm nay hơi lạnh.'),
15:('我渴了，我要喝水。','Wǒ kě le, wǒ yào hē shuǐ.','Tôi khát rồi, tôi muốn uống nước.'),
16:('茶还是咖啡？','Chá háishi kāfēi?','Trà hay cà phê?'),
17:('你喝奶茶还是喝水果汁？','Nǐ hē nǎichá háishi hē shuǐguǒzhī?','Bạn uống trà sữa hay uống nước ép trái cây?'),
18:('我要一杯奶茶。','Wǒ yào yì bēi nǎichá.','Tôi lấy một ly trà sữa.'),
19:('你的自行车是新的还是旧的？','Nǐ de zìxíngchē shì xīn de háishi jiù de?','Xe đạp của bạn mới hay cũ?'),
20:('我的车呢？','Wǒ de chē ne?','Xe của tôi đâu rồi?'),
21:('这是一辆汽车。','Zhè shì yí liàng qìchē.','Đây là một chiếc ô tô.'),
22:('我骑摩托车去学校。','Wǒ qí mótuōchē qù xuéxiào.','Tôi đi xe máy đến trường.'),
23:('我坐出租车去学校。','Wǒ zuò chūzūchē qù xuéxiào.','Tôi đi taxi đến trường.'),
24:('这辆自行车很好骑。','Zhè liàng zìxíngchē hěn hǎo qí.','Chiếc xe đạp này rất dễ đạp.'),
25:('这辆自行车很好看。','Zhè liàng zìxíngchē hěn hǎokàn.','Chiếc xe đạp này rất đẹp.'),
26:('请开门。','Qǐng kāi mén.','Xin hãy mở cửa.'),
27:('啊，我的车在那儿呢。','À, wǒ de chē zài nàr ne.','À, xe của tôi ở đằng kia kìa.'),
28:('田芳忽然看见了自己的自行车。','Tián Fāng hūrán kànjiàn le zìjǐ de zìxíngchē.','Điền Phương bỗng nhìn thấy xe đạp của chính mình.'),
29:('我送你一本书。','Wǒ sòng nǐ yì běn shū.','Tôi tặng bạn một quyển sách.'),
30:('这是我的包。它是新的。','Zhè shì wǒ de bāo. Tā shì xīn de.','Đây là túi của tôi. Nó mới.'),
31:('你的车是什么颜色的？','Nǐ de chē shì shénme yánsè de?','Xe của bạn màu gì?'),
32:('我的车是蓝的。','Wǒ de chē shì lán de.','Xe của tôi màu xanh dương.'),
33:('这辆车是黄色的。','Zhè liàng chē shì huángsè de.','Chiếc xe này màu vàng.'),
34:('我的雨伞是粉红色的。','Wǒ de yǔsǎn shì fěnhóngsè de.','Ô của tôi màu hồng.'),
35:('你买苹果还是买橘子？','Nǐ mǎi píngguǒ háishi mǎi júzi?','Bạn mua táo hay mua quýt?'),
36:('你今天去还是明天去？','Nǐ jīntiān qù háishi míngtiān qù?','Hôm nay bạn đi hay ngày mai đi?'),
37:('我喝茶，你呢？','Wǒ hē chá, nǐ ne?','Tôi uống trà, còn bạn?'),
38:('我的书呢？','Wǒ de shū ne?','Sách của tôi đâu?'),
39:('我最近有（一）点儿忙。','Wǒ zuìjìn yǒu (yì)diǎnr máng.','Dạo này tôi hơi bận.'),
40:('这个箱子有（一）点儿大。','Zhège xiāngzi yǒu (yì)diǎnr dà.','Cái va li này hơi to.'),
}
SB = [(2,'王老师|好久|不|见|了'),(3,'最近|工作|忙|不|忙'),(4,'我|刚|下课'),(6,'我|每天|骑车|来|学校'),(8,'这件|衣服|有点儿|大'),(10,'我|喝|点儿|水'),
(11,'你|累|不|累'),(13,'我|饿|了|我|要|吃饭'),(14,'今天|有点儿|冷'),(17,'你|喝|奶茶|还是|喝|水果汁'),(19,'你的|自行车|是|新的|还是|旧的'),(22,'我|骑|摩托车|去|学校'),
(23,'我|坐|出租车|去|学校'),(24,'这辆|自行车|很|好骑'),(28,'田芳|忽然|看见|了|自己的|自行车'),(29,'我|送|你|一本|书'),(31,'你的|车|是|什么|颜色|的'),(34,'我的|雨伞|是|粉红色|的'),
(35,'你|买|苹果|还是|买|橘子'),(36,'你|今天|去|还是|明天|去')]
sb = []
for n, ch in SB:
    ws = ch.split('|'); ans = S[n][0]
    assert ''.join(ws) == re.sub(r'[，。！？]', '', ans), (n, ws, ans)
    sb.append({'words': ws, 'answer': ans, 'vi': S[n][2]})

FB = [
('Chào giám đốc Quan!','关经理，','好！','您',['你','他','们']),
('Dạo này công việc có bận không?','','工作忙不忙？','最近',['好久','每天','刚']),
('Tôi vừa tan học.','我','下课。','刚',['每','好','最']),
('Mỗi ngày tôi đạp xe đến trường.','我','骑车来学校。','每天',['最近','好久','开学']),
('Cái áo này hơi rộng.','这件衣服','大。','有点儿',['点儿','一点','很点']),
('Tôi uống một chút nước.','我喝','水。','点儿',['有点儿','一点','杯']),
('Bạn có mệt không?','你','不累？','累',['困','饿','渴']),
('Tôi đói rồi, tôi muốn ăn cơm.','我','了，我要吃饭。','饿',['渴','冷','困']),
('Tôi khát rồi, tôi muốn uống nước.','我','了，我要喝水。','渴',['饿','累','冷']),
('Hôm nay hơi lạnh.','今天有点儿','。','冷',['饿','困','累']),
('Trà hay cà phê?','茶','咖啡？','还是',['有点儿','每天','刚']),
('Xe đạp của bạn mới hay cũ?','你的自行车是新的','旧的？','还是',['和','又','都']),
('Tôi lấy một ly trà sữa.','我要一','奶茶。','杯',['辆','本','个']),
('Đây là một chiếc ô tô.','这是一','汽车。','辆',['杯','个','本']),
('Tôi đi xe máy đến trường.','我','摩托车去学校。','骑',['开','送','看']),
('Chiếc xe đạp này rất đẹp.','这辆自行车很','。','好看',['好骑','好久','有点儿']),
('Chiếc xe đạp này rất dễ đạp.','这辆自行车很','。','好骑',['好看','好久','好吗']),
('Xin hãy mở cửa.','请','门。','开',['送','骑','看']),
('Điền Phương bỗng nhìn thấy xe của mình.','田芳','看见了自己的自行车。','忽然',['刚才','每天','最近']),
('Tôi tặng bạn một quyển sách.','我','你一本书。','送',['开','骑','看']),
('Xe của bạn màu gì?','你的车是什么','的？','颜色',['好看','好骑','点儿']),
('Cái túi này màu xám.','这个包是','的。','灰色',['绿色','黑色','白色']),
('Ô của tôi màu hồng.','我的雨伞是','的。','粉红色',['橙色','黄色','红色']),
('Tôi uống trà, còn bạn?','我喝茶，你','？','呢',['吗','吧','啊']),
]
fb = [{'hint': h, 'before': b, 'after': a, 'options': [ans] + o, 'a': 0} for h, b, a, ans, o in FB]
for x in fb: assert len(set(x['options'])) == 4, x

TS_SENT = [1,2,3,5,6,8,10,13,17,19,22,24,27,28,31,32,35,36]
ts = [{'vi': w['vi'], 'cn': w['cn'], 'py': w['py']} for w in words] + [{'vi': S[n][2], 'cn': S[n][0], 'py': S[n][1]} for n in TS_SENT]
SENT8 = [2,3,8,17,19,24,28,31]
FREE = [
(3,[['最近'],['忙']]),(4,[['刚'],['下课']]),(8,[['有点儿'],['大']]),(17,[['还是'],['喝']]),
(19,[['还是'],['旧']]),(24,[['很'],['好骑']]),(31,[['颜色'],['的']]),(37,[['你'],['呢']])]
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
 ('<title>学校里边有邮局吗？ · Ôn tập Bài 23 — Trong trường có bưu điện không?</title>', '<title>你的车是新的还是旧的？ · Ôn tập Bài 14 — Xe của bạn mới hay cũ?</title>'),
 ('/* ===== Bài 23 ===== */', '/* ===== Bài 14 ===== */'),
 ('<small>Ôn tập · Bài 23</small>', '<small>Ôn tập · Bài 14</small>'),
 ('<span class="plate">第 23 课</span>ÔN TẬP BÀI 23', '<span class="plate">第 14 课</span>ÔN TẬP BÀI 14'),
 ('<span class="py">Xuéxiào lǐbian yǒu yóujú ma?</span>学校里边有邮局吗？', '<span class="py">Nǐ de chē shì xīn de háishi jiù de?</span>你的车是新的还是旧的？'),
 ('Trong trường có bưu điện không? — Ôn tập Bài 23', 'Xe của bạn mới hay cũ? — Ôn tập Bài 14'),
 ('slide Bài 23', 'slide Bài 14'),
 ('<footer>MiaoChinese — 学校里边有邮局吗？ · Bài 23</footer>', '<footer>MiaoChinese — 你的车是新的还是旧的？ · Bài 14</footer>'),
 ('LESSON:23', 'LESSON:14'),
]
for a, b in rp:
    assert a in s, a[:40]
    s = s.replace(a, b)
m = re.search(r'Ôn <b>từ mới</b> \(.*?</p>', s)
assert m, 'intro'
s = s.replace(m.group(0), 'Ôn <b>từ mới</b> (好久 最近 刚 有点儿 累 困 饿 冷 渴 自行车 汽车 摩托车 骑 好看 颜色 蓝色 黄色 红色…), câu hỏi lựa chọn với <b>还是</b>, <b>有（一）点儿</b>, <b>点儿</b> và câu hỏi tỉnh lược với <b>呢</b>.</p>')
s = re.sub(r'(id="pictureScore">0 / )\d+<', r'\g<1>%d<' % nimg, s)
nw = len(words)
s = re.sub(r'(id="pinyinScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
s = re.sub(r'(id="speakWordScore">0 / )\d+<', r'\g<1>%d<' % nw, s)
left = re.findall(r'.{30}Bài 23.{20}|.{20}bai23.{20}|邮局.{10}', s)
print('còn sót:', [l for l in left if 'WORDS' not in l][:5])
open(os.path.join(ROOT, 'lessons/bai14.html'), 'w', encoding='utf-8').write(s)
print('ok', len(words), len(sb), len(fb), len(ts), 'ảnh', nimg)
