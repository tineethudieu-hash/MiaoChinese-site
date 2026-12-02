#!/usr/bin/env python3
"""Tạo api/_quizbank.js — ngân hàng câu hỏi cho game "Ôn nhanh" (dùng chung 1 game cho mọi bài).
Nguồn: games/slice-bank.js (Bài 1–22, bỏ dạng nghe), tools/quiz_bai23.json + tools/bai23_source.json (Bài 23).
Thêm bài mới: thêm file nguồn tương tự (hoặc thêm câu vào quiz_baiNN.json) rồi chạy lại:  python3 tools/build_quiz_bank.py
Mỗi câu có 4 đáp án (A–D), 1 đáp án đúng, pinyin cho phần chữ Hán, giải thích ngắn."""
import re, json, glob, random, os, sys, unicodedata
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
random.seed(23)
# ---------- pinyin: dùng lại bộ ghép từ tools/build_pinyin.py + từ vựng Bài 23 ----------
src=open('tools/build_pinyin.py',encoding='utf8').read()
A=src[:src.index("bank=open(")]
extra='''
_b23=json.load(open('tools/bai23_source.json',encoding='utf8'))
for _w in _b23['words']: addw(_w['cn'],_w['py'])
for _k,_v in json.load(open('tools/pinyin_manual_quiz.json',encoding='utf8')).items(): words[_k]=_v
'''
A=A.replace("MANUAL=json.load",extra+"MANUAL=json.load",1)
B=src[src.index("def tone_of"):src.index("res={t:conv")]
G={}
exec(A,G); exec(B,G)
conv=G['conv']; missing=G['missing']; HAN=G['HAN']
PUNC={'，':', ','。':'.','？':'?','！':'!','、':', ','：':': ','；':'; '}
def py(t):
    if not(t and HAN.search(t)): return ''
    r=conv(t)
    for k,v in PUNC.items(): r=r.replace(k,v)
    return re.sub(r'\s+',' ',r).strip()
def py_prompt(p):
    if '____' not in p: return py(p)
    a,b=p.split('____',1)
    return re.sub(r'\s+',' ',(py(a)+' ____ '+py(b))).strip()
# ---------- đọc ngân hàng ----------
s=open('games/slice-bank.js',encoding='utf8').read()
bank=json.loads(s[s.index('['):s.rindex(']')+1])
bank=[q for q in bank if q['type'] not in ('nghe','ghepcum','dienkhuyet')]
lessons={}
titles={}
gl=open('games/words.js',encoding='utf8').read()
for m in re.finditer(r'"num": (\d+), "title": "([^"]+)", "level": (\d)',gl): titles[int(m.group(1))]=(m.group(2),int(m.group(3)))
# Đáp án thứ 4 tự thêm có thể đúng ngữ pháp → cấm (đã rà tay từng câu ngữ pháp Bài 1–22)
BAN={('哥哥____忙。','不'),('哥哥____忙。','太'),('我____去。','没有'),('你去____？','不'),('我们____是留学生。','也'),('这件衣服____贵了，我想看看别的。','又'),('现在八点一____。','分'),('他住____胡志明市。','找')}
def toks(vi): return set(re.findall(r'\w+',vi.lower()))
def exists_img(p):
    return os.path.exists(os.path.normpath(os.path.join('games',p)))
def mk(q,pool):
    opts=[q['correctAnswer']]+list(q['distractors'])
    t=q['type']
    cands=[x for x in pool.get(q['lesson'],{}).get(t if t in('chonnghia','hinh','chondungcau') else 'fill',[]) if x not in opts]
    if t=='chonnghia':
        cands=[x for x in cands if not (toks(x)&toks(q['correctAnswer'])) and not any(toks(x)&toks(o) for o in q['distractors'])]
    if t in('nguphap','ghepcum','dienkhuyet'):
        L=len(q['correctAnswer']); cands=[x for x in cands if abs(len(x)-L)<=1] or cands
    cands=[x for x in cands if (q['prompt'],x) not in BAN]
    if not cands: return None
    opts.append(random.choice(cands))
    if len(set(opts))<4: return None
    return opts
pool={}
for q in bank:
    d=pool.setdefault(q['lesson'],{})
    k=q['type'] if q['type'] in('chonnghia','hinh','chondungcau') else 'fill'
    d.setdefault(k,set()).update([q['correctAnswer']]+q['distractors'])
pool={l:{k:sorted(v) for k,v in d.items()} for l,d in pool.items()}
def reveal(q):
    t=q['type'];ct=q['completedText']
    if t in('chonnghia','hinh'):
        m=re.match(r'^(.*?)(?: \((.*?)\))? = (.*)$',ct)
        han=m.group(1) if m else ct
        vi=(m.group(3) if m else q['correctAnswer'])
        return han+' = '+vi,py(han),'“'+han+'” nghĩa là “'+vi+'”.'
    if t=='chondungcau':
        han,vi=ct.split(' = ',1) if ' = ' in ct else (q['correctAnswer'],q['prompt'])
        return han,py(han),'Câu này nghĩa là: “'+vi+'”.'
    return ct,py(ct),'Điền “'+q['correctAnswer']+'” → '+ct
out={}; skipped=[]
for q in bank:
    o=mk(q,pool)
    if not o: skipped.append(q['id']);continue
    ans=q['correctAnswer']
    zh,pyz,why=reveal(q)
    item={'t':q['type'],'p':q['prompt'],'o':o,'a':o.index(ans),'zh':zh,'py':pyz,'why':why}
    if q['type']=='hinh':
        img=q['img'].replace('../','/')
        if not exists_img(q['img']): skipped.append(q['id']+' (thiếu ảnh)');continue
        item['img']=img;item['p']='Hình này là từ nào?'
    if q['type']=='chondungcau': item['p']=q['prompt']
    item['ol']=q['optLang']
    L=out.setdefault(q['lesson'],{'level':q['level'],'title':titles.get(q['lesson'],('',q['level']))[0],'qs':[]})
    L['qs'].append(item)
# chuẩn hoá chỗ trống ____ (mọi bài)
for _n,_L in out.items():
    for _q in _L['qs']: _q['p']=re.sub(r'_{2,}','____',_q['p'])
# ---------- Bài 23 ----------
b23=json.load(open('tools/bai23_source.json',encoding='utf8'));qs23=json.load(open('tools/quiz_bai23.json',encoding='utf8'))
L23={'level':b23['level'],'title':b23['title'],'qs':[]}
for q in qs23:
    q['p']=re.sub(r'_{2,}','____',q['p'])
    ans=q['o'][q['a']]; vi=not HAN.search(''.join(q['o']))
    L23['qs'].append({'t':q['t'],'p':q['p'],'o':q['o'],'a':q['a'],'zh':q['zh'],'py':py(q['zh']),'why':q['why'],'ol':'vi' if vi else 'han'})
W=[w for w in b23['words']]
def ntok(v): return toks(v)
for i,w in enumerate(W):
    others=[x for x in W if x is not w]
    good=[x for x in others if not (ntok(x['vi'])&ntok(w['vi'])) and x['cn'] not in w['cn'] and w['cn'] not in x['cn']]
    if len(good)>=3:
        d=random.sample(good,3); o=[w['vi']]+[x['vi'] for x in d]; random.shuffle(o)
        L23['qs'].append({'t':'chonnghia','p':w['cn'],'o':o,'a':o.index(w['vi']),'zh':w['cn']+' = '+w['vi'],'py':w['py'],'why':'“'+w['cn']+'” ('+w['py']+') nghĩa là “'+w['vi']+'”.','ol':'vi'})
        d=random.sample(good,3); o=[w['cn']]+[x['cn'] for x in d]; random.shuffle(o)
        L23['qs'].append({'t':'chonnghia','p':'Từ nào có nghĩa là “'+w['vi']+'”?','o':o,'a':o.index(w['cn']),'zh':w['cn']+' = '+w['vi'],'py':w['py'],'why':'“'+w['vi']+'” là '+w['cn']+' ('+w['py']+').','ol':'han'})
out[23]=L23
# ---------- pinyin cho prompt & đáp án ----------
for n,Ls in out.items():
    for q in Ls['qs']:
        m=re.search(r'[A-Za-zÀ-ỹ(（—]',q['p'])
        head=q['p'][:m.start()].strip() if m else q['p']
        q['pp']=re.sub(r'\s+([?!.,;:])',r'\1',py_prompt(head)) if head and HAN.search(head) else ''
        q['op']=[py(x) if HAN.search(x) else '' for x in q['o']]
# ---------- kiểm tra ----------
bad=[]
for n,Ls in out.items():
    for q in Ls['qs']:
        if len(q['o'])!=4 or len(set(q['o']))!=4 or not(0<=q['a']<4): bad.append((n,q['p'],'options'))
        if any(re.search(r'(^|\s)\?(\s|$)',x) for x in q['op']+[q['pp'],q['py']]): bad.append((n,q['p'],'pinyin thiếu'))
if bad: print('LỖI',len(bad),bad[:10])
miss=dict(missing)
if miss: print('MISSING chars',len(miss),' '.join(miss))
tot=sum(len(L['qs']) for L in out.values())
js='/* Tự tạo bởi tools/build_quiz_bank.py — đừng sửa tay */\nmodule.exports='+json.dumps({str(k):out[k] for k in sorted(out)},ensure_ascii=False,separators=(',',':'))+';\n'
open('api/_quizbank.js','w',encoding='utf8').write(js)
print('lessons',len(out),'questions',tot,'skipped',len(skipped),'bytes',len(js))
for n in sorted(out): print(n,'L%d'%out[n]['level'],len(out[n]['qs']),end=' | ')
print()
