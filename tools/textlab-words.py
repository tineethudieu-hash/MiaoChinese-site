# python3 tools/textlab-words.py — đưa từ vựng các bài trên web (games/words.js) vào textlab/lessons.json để hàng đợi tạo audio. Không đụng bài đã có trong tệp; từ trùng chỉ lấy một lần.
import re,json
s=open('games/words.js',encoding='utf8').read();G=json.loads(re.search(r'GAME_LESSONS = (\[.*?\]);\nwindow',s,re.S).group(1))
D=json.load(open('textlab/lessons.json',encoding='utf8'));keep={b:l for b,l in D.items() if l['texts']};seen={w['t'] for l in keep.values() for w in l['words']}
for l in G:
    b=str(l['num'])
    if b in keep: continue
    W=[]
    for w in l['words']:
        cn,py=re.sub(r'（.*?）','',w['cn']),re.sub(r'\s*[（(].*?[)）]\s*',' ',w['py']).strip();C,P=[x.strip() for x in cn.split('/')],[x.strip() for x in py.split('/')]
        if len(C)!=len(P): print('Bỏ qua',b,w['cn'],w['py']);continue
        for c,p in zip(C,P):
            if c in seen or not re.fullmatch('[一-鿿]+',c): 
                if c not in seen: print('Bỏ qua',b,c)
                continue
            seen.add(c);W.append({'t':c,'r':c+'{'+p+'}','vi':w['vi']})
    keep[b]={'level':l['level'],'title':l['title'].split('·')[0].strip(),'words':W,'ex':[],'texts':[]}
json.dump({b:keep[b] for b in sorted(keep,key=int)},open('textlab/lessons.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'));print({b:len(l['words']) for b,l in keep.items()},sum(len(l['words']) for l in keep.values()))
