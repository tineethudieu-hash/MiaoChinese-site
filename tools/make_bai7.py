#!/usr/bin/env python3
"""Tạo lessons/bai7.html (Ôn tập Bài 7 你吃什么？) từ khung của bài 21 + dữ liệu bên dưới (nguồn: PPT Bài 7 bản mới).
   python3 tools/make_bai7.py   (rồi chạy build_game_data.py, build_pinyin.py, build_slice_bank.py)"""
import re, json, os, random
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tpl = open(os.path.join(ROOT, 'lessons/bai21.html'), encoding='utf-8').read()


W = [('吃饭','chīfàn','ăn cơm, dùng bữa','chifan',''),('中午','zhōngwǔ','buổi trưa','zhongwu',''),('食堂','shítáng','căng tin, nhà ăn','shitang',''),
('要','yào','muốn, dùng khi gọi món','yao',''),('馒头','mántou','màn thầu','mantou',''),('米饭','mǐfàn','cơm đã nấu','mifan',''),
('鸡蛋','jīdàn','trứng gà','jidan',''),('碗','wǎn','cái bát, lượng từ','wan',''),('鸡蛋汤','jīdàn tāng','canh trứng','jidantang',''),
('饺子','jiǎozi','sủi cảo','jiaozi',''),('面条','miàntiáo','mì sợi','miantiao',''),('包子','bāozi','bánh bao có nhân','baozi',''),
('啤酒','píjiǔ','bia','pijiu7',''),('这些','zhèxiē','những cái này','zhexie',''),('个','gè','cái, chiếc','',''),
('牛肉','niúròu','thịt bò','niurou','g2'),('鸡肉','jīròu','thịt gà','jirou','g2'),('猪肉','zhūròu','thịt heo','zhurou','g2'),
('蔬菜','shūcài','rau củ','shucai',''),('鱼','yú','cá','yu','')]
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


GRP_IMG = lambda f: '../img/bai7/%s.jpg' % f
words = []
for cn, py, vi, img, g in W:
    d = {'cn': cn, 'py': py, 'vi': vi, 'dis': dis(py)}
    if img: d['img'] = GRP_IMG(img)   # 个 dùng chung hình với 馒头 trong PPT → không đưa vào bài hình
    if g: d['grp'] = g
    assert len(d['dis']) == 3, (cn, d['dis'])
    words.append(d)

SL = [
('今天我在学校吃饭。','Jīntiān wǒ zài xuéxiào chīfàn.','Hôm nay tôi ăn cơm ở trường.'),
('中午你去哪儿吃饭？','Zhōngwǔ nǐ qù nǎr chīfàn?','Buổi trưa bạn đi đâu ăn cơm?'),
('中午我在学校吃饭。','Zhōngwǔ wǒ zài xuéxiào chīfàn.','Buổi trưa tôi ăn cơm ở trường.'),
('我去食堂。','Wǒ qù shítáng.','Tôi đi căng tin.'),
('学校的食堂很大。','Xuéxiào de shítáng hěn dà.','Căng tin của trường rất lớn.'),
('我要茶。','Wǒ yào chá.','Tôi muốn trà.'),
('你要奶茶吗？','Nǐ yào nǎichá ma?','Bạn muốn trà sữa không?'),
('我吃馒头。','Wǒ chī mántou.','Tôi ăn màn thầu.'),
('你要几个馒头？','Nǐ yào jǐ ge mántou?','Bạn muốn mấy cái màn thầu?'),
('你吃米饭吗？','Nǐ chī mǐfàn ma?','Bạn ăn cơm không?'),
('我吃米饭。','Wǒ chī mǐfàn.','Tôi ăn cơm.'),
('这是鸡蛋。','Zhè shì jīdàn.','Đây là trứng gà.'),
('我要一个鸡蛋。','Wǒ yào yí ge jīdàn.','Tôi muốn một quả trứng gà.'),
('这是碗。','Zhè shì wǎn.','Đây là cái bát.'),
('我要一碗鸡蛋汤。','Wǒ yào yì wǎn jīdàn tāng.','Tôi muốn một bát canh trứng.'),
('老师，您喝鸡蛋汤吗？','Lǎoshī, nín hē jīdàn tāng ma?','Thưa thầy/cô, thầy/cô có uống canh trứng không?'),
('这是饺子。','Zhè shì jiǎozi.','Đây là sủi cảo.'),
('我妈妈吃饺子。','Wǒ māma chī jiǎozi.','Mẹ tôi ăn sủi cảo.'),
('那是面条。','Nà shì miàntiáo.','Kia là mì sợi.'),
('今天我吃面条。','Jīntiān wǒ chī miàntiáo.','Hôm nay tôi ăn mì sợi.'),
('这是包子。','Zhè shì bāozi.','Đây là bánh bao.'),
('我不要馒头，我要包子。','Wǒ bú yào mántou, wǒ yào bāozi.','Tôi không muốn màn thầu, tôi muốn bánh bao.'),
('不喝，我喝啤酒。','Bù hē, wǒ hē píjiǔ.','Không uống, tôi uống bia.'),
('我爸爸不喝啤酒，他喝茶。','Wǒ bàba bù hē píjiǔ, tā hē chá.','Bố tôi không uống bia, ông ấy uống trà.'),
('这些是什么？','Zhèxiē shì shénme?','Những cái này là gì?'),
('这些是我朋友的书。','Zhèxiē shì wǒ péngyou de shū.','Những cái này là sách của bạn tôi.'),
('我要两个包子。','Wǒ yào liǎng ge bāozi.','Tôi muốn hai cái bánh bao.'),
('我要一些饺子。','Wǒ yào yìxiē jiǎozi.','Tôi muốn một ít sủi cảo.'),
('你吃牛肉吗？','Nǐ chī niúròu ma?','Bạn ăn thịt bò không?'),
('我妈妈吃鸡肉。','Wǒ māma chī jīròu.','Mẹ tôi ăn thịt gà.'),
('我爸爸不吃猪肉。','Wǒ bàba bù chī zhūròu.','Bố tôi không ăn thịt heo.'),
('我要一些蔬菜。','Wǒ yào yìxiē shūcài.','Tôi muốn một ít rau củ.'),
('今天我吃鱼。','Jīntiān wǒ chī yú.','Hôm nay tôi ăn cá.'),
('你吃什么？','Nǐ chī shénme?','Bạn ăn gì?'),
('今天我去食堂吃饭。','Jīntiān wǒ qù shítáng chīfàn.','Hôm nay tôi đi căng tin ăn cơm.'),
('早上我在家吃早饭。','Zǎoshang wǒ zài jiā chī zǎofàn.','Buổi sáng tôi ăn sáng ở nhà.'),
('中午我去食堂吃午饭。','Zhōngwǔ wǒ qù shítáng chī wǔfàn.','Buổi trưa tôi đi căng tin ăn cơm trưa.'),
('晚上爸爸妈妈在家吃晚饭。','Wǎnshang bàba māma zài jiā chī wǎnfàn.','Buổi tối bố mẹ ăn cơm tối ở nhà.'),
('今天我在学校吃饺子。','Jīntiān wǒ zài xuéxiào chī jiǎozi.','Hôm nay tôi ăn sủi cảo ở trường.'),
('明天我们去食堂吃面条。','Míngtiān wǒmen qù shítáng chī miàntiáo.','Ngày mai chúng tôi đi căng tin ăn mì sợi.'),
]
S = {c: (c, p, v) for c, p, v in SL}
assert len(S) == len(SL)
SB = ['今天|我|在|学校|吃饭','中午|你|去|哪儿|吃饭','中午|我|在|学校|吃饭','我|去|食堂','学校|的|食堂|很|大','你|要|奶茶|吗',
'你|要|几|个|馒头','你|吃|米饭|吗','我|要|一|个|鸡蛋','我|要|一|碗|鸡蛋汤','老师|，|您|喝|鸡蛋汤|吗','我|妈妈|吃|饺子',
'今天|我|吃|面条','我|不|要|馒头|，|我|要|包子','不|喝|，|我|喝|啤酒','我|爸爸|不|喝|啤酒|，|他|喝|茶','这些|是|什么',
'这些|是|我|朋友|的|书','我|要|两|个|包子','我|要|一些|饺子','我|爸爸|不|吃|猪肉','你|吃|什么',
'早上|我|在家|吃早饭','中午|我|去食堂|吃午饭','晚上|爸爸妈妈|在家|吃晚饭','今天|我|在学校|吃饺子','明天|我们|去食堂|吃面条']
sb = []
for ch in SB:
    ws = ch.split('|'); ans = [k for k in S if re.sub(r'[。！？，]', '', k) == ''.join(w for w in ws if w != '，') or k.rstrip('。！？') .replace('，','') == ''.join(ws).replace('，','')]
    assert len(ans) == 1, (ch, ans)
    ans = ans[0]
    sb.append({'words': ws, 'answer': ans, 'vi': S[ans][2]})

FB = [
('Hôm nay tôi ăn cơm ở trường.','今天我在学校','。','吃饭',['要','喝','去']),
('Buổi trưa bạn đi đâu ăn cơm?','','你去哪儿吃饭？','中午',['食堂','米饭','馒头']),
('Tôi đi căng tin.','我去','。','食堂',['中午','米饭','馒头']),
('Tôi muốn trà.','我','茶。','要',['个','碗','这些']),
('Tôi ăn màn thầu.','我','馒头。','吃',['碗','这些','中午']),
('Bạn muốn mấy cái màn thầu?','你要几','馒头？','个',['碗','这些','米饭']),
('Tôi muốn một bát canh trứng.','我要一','鸡蛋汤。','碗',['这些','米饭','中午']),
('Tôi muốn hai cái bánh bao.','我要','个包子。','两',['二','这些','中午']),
('Đây là trứng gà.','这是','。','鸡蛋',['鸡肉','牛肉','饺子']),
('Kia là mì sợi.','那是','。','面条',['米饭','饺子','包子']),
('Những cái này là gì?','','是什么？','这些',['那','这','个']),
('Tôi không muốn màn thầu, tôi muốn bánh bao.','我不要馒头，我要','。','包子',['馒头','啤酒','中午']),
('Không uống, tôi uống bia.','不喝，我喝','。','啤酒',['米饭','馒头','饺子']),
('Bố tôi không ăn thịt heo.','我爸爸不吃','。','猪肉',['啤酒','茶','碗']),
('Hôm nay tôi ăn cá.','今天我吃','。','鱼',['啤酒','茶','碗']),
('Tôi muốn một ít rau củ.','我要一些','。','蔬菜',['碗','个','中午']),
('Mẹ tôi ăn thịt gà.','我妈妈吃','。','鸡肉',['啤酒','茶','碗']),
]
for h, b, a, ans, o in FB:
    assert (b + ans + a) in S, (b + ans + a)
    assert S[b + ans + a][2] == h, (h, S[b + ans + a][2])
fb = [{'hint': h, 'before': b, 'after': a, 'options': [ans] + o, 'a': 0} for h, b, a, ans, o in FB]

TS_SENT = ['中午你去哪儿吃饭？','我去食堂。','你要几个馒头？','我要一个鸡蛋。','我要一碗鸡蛋汤。','老师，您喝鸡蛋汤吗？','这是饺子。','那是面条。',
 '我不要馒头，我要包子。','不喝，我喝啤酒。','我爸爸不喝啤酒，他喝茶。','这些是什么？','我要两个包子。','我要一些饺子。','我爸爸不吃猪肉。','今天我吃鱼。','你吃什么？']
ts = [{'vi': w['vi'], 'cn': w['cn'], 'py': w['py']} for w in words] + [{'vi': S[k][2], 'cn': S[k][0], 'py': S[k][1]} for k in TS_SENT]
SENT8 = ['中午你去哪儿吃饭？','我去食堂。','你要几个馒头？','我要一碗鸡蛋汤。','不喝，我喝啤酒。','这些是什么？','我不要馒头，我要包子。','今天我吃面条。']
FREE = [
('中午你去哪儿吃饭？',[['哪儿'],['吃饭']]),('你要几个馒头？',[['几'],['馒头']]),('我要一碗鸡蛋汤。',[['碗'],['鸡蛋汤']]),
('不喝，我喝啤酒。',[['喝'],['啤酒']]),('这些是什么？',[['这些'],['什么']]),('我要两个包子。',[['两'],['包子']]),
('我不要馒头，我要包子。',[['不要'],['包子']]),('今天我吃面条。',[['面条'],['吃']])]
cfg = {'word': [{'cn': w['cn'], 'py': w['py'], 'vi': w['vi']} for w in words],
       'sent': [{'cn': S[k][0], 'py': S[k][1], 'vi': S[k][2]} for k in SENT8],
       'free': [{'vi': S[k][2], 'cn': S[k][0], 'py': S[k][1], 'keys': ks} for k, ks in FREE]}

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
# ảnh nhiễu: không lấy đáp án nhiễu cùng nhóm hình với từ đúng (vd. 箱子/黑/红, 笔/圆珠笔/铅笔)
old = "shuffle(WORDS.filter(x=>x.cn!==it.word.cn)).slice(0,3)"
assert s.count(old) == 1
s = s.replace(old, "shuffle(WORDS.filter(x=>x.cn!==it.word.cn && !(it.word.grp && x.grp===it.word.grp))).slice(0,3)")
nimg = sum(1 for w in words if w.get('img'))
rp = [
 ('<title>我们明天七点一刻出发 · Ôn tập Bài 21 — Mai 7h15 xuất phát</title>', '<title>你吃什么？ · Ôn tập Bài 7 — Bạn ăn gì?</title>'),
 ('/* ===== Bài 21 ===== */', '/* ===== Bài 7 ===== */'),
 ('<small>Ôn tập · Bài 21</small>', '<small>Ôn tập · Bài 7</small>'),
 ('<span class="plate">第 21 课</span>ÔN TẬP BÀI 21', '<span class="plate">第 7 课</span>ÔN TẬP BÀI 7'),
 ('<span class="py">Wǒmen míngtiān qī diǎn yí kè chūfā</span>我们明天七点一刻出发', '<span class="py">Nǐ chī shénme?</span>你吃什么？'),
 ('Ngày mai chúng ta xuất phát lúc 7h15 — Ôn tập Bài 21', 'Bạn ăn gì? — Ôn tập Bài 7'),
 ('Ôn <b>từ mới</b> (起床 半 一刻 差 出发 洗澡 睡觉 锻炼身体 操场 教室 爬山 集合 年级 上班 下班 准时 带 课间…), cách <b>nói giờ</b> 点 · 刻 · 半 · 差, và các đoạn nói về một ngày của bạn.', 'Ôn <b>từ mới</b> (吃饭 中午 食堂 要 馒头 米饭 鸡蛋 碗 鸡蛋汤 饺子 面条 包子 啤酒 这些 个 牛肉 鸡肉 猪肉 蔬菜 鱼), cách <b>gọi món</b> 我要…… · hỏi <b>几个 / 几碗</b>, phân biệt <b>这 · 那 · 这些 · 那些</b> và <b>两</b>.'),
 ('slide Bài 21', 'slide Bài 7'),
 ('<footer>MiaoChinese — 我们明天七点一刻出发 · Bài 21</footer>', '<footer>MiaoChinese — 我学汉语 · Bài 7</footer>'),
 ('LESSON:21', 'LESSON:7'),
]
for a, b in rp:
    assert a in s, a[:40]
    s = s.replace(a, b)
nw = len(words)
s = s.replace('id="pictureScore">0 / 22<', 'id="pictureScore">0 / %d<' % nimg).replace('id="pinyinScore">0 / 27<', 'id="pinyinScore">0 / %d<' % nw).replace('id="speakWordScore">0 / 27<', 'id="speakWordScore">0 / %d<' % nw)
left = [m for m in re.findall(r'.{30}Bài 21.{20}|.{20}bai21.{20}', s)]
print('còn sót:', left[:5])
open(os.path.join(ROOT, 'lessons/bai7.html'), 'w', encoding='utf-8').write(s)
print('ok', len(words), len(sb), len(fb), len(ts))
