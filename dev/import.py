# Переносит условия вариантов дословно: python3 dev/import.py v1=вариант.json v2=… → tasks-text.json, файлы и рисунки игры.
# Ответы складывает отдельно, в dev/private (в Git они не попадают).
# Меняется только оформление: формулы переводятся в HTML, убираются пометка автора в начале и ссылки.
import json,re,base64,sys,urllib.request,pathlib,html
here=pathlib.Path(__file__).parent; game=here.parent
SYM={r'\cdot':'·',r'\times':'×',r'\wedge':'∧',r'\land':'∧',r'\vee':'∨',r'\lor':'∨',r'\equiv':'≡',r'\to':'→',r'\rightarrow':'→',r'\neq':'≠',r'\notin':'∉',r'\in':'∈',r'\geq':'≥',r'\leq':'≤',r'\neg':'¬',r'\leq':'≤',r'\{':'{',r'\}':'}'}
def math(m):
    s=m.group(1)
    s=re.sub(r'([_^])\{([^{}]*)\}',lambda k:('<sub>' if k[1]=='_' else '<sup>')+k[2]+('</sub>' if k[1]=='_' else '</sup>'),s)
    s=re.sub(r'([_^])(\w)',lambda k:('<sub>' if k[1]=='_' else '<sup>')+k[2]+('</sub>' if k[1]=='_' else '</sup>'),s)
    s=re.sub(r'\{(\d+)\}',r'\1',s)
    for k in sorted(SYM,key=len,reverse=True): s=s.replace(k,SYM[k])
    if '\\' in s: raise SystemExit('не перевёл формулу: '+s)
    s=re.sub(r'\s*(≡|→|≠|∉|≥|∧|∨|×|·|=|&gt;|&lt;)\s*',r' \1 ',s)
    s=re.sub(r'(?<=[\w)>])\s*-\s*(?=\w)',' − ',s)
    return '[[M]]'+s.strip()+'[[/M]]'
def clean(text,v,n):
    k=0
    def img(m):
        nonlocal k; src=html.unescape(re.search(r'src="([^"]+)"',m[0])[1]); k+=1
        if src.startswith('data:'):
            ext=re.match(r'data:image/(\w+)',src)[1]; data=base64.b64decode(src.split(',',1)[1])
        else:
            if src.startswith('/'): src='https://kompege.ru'+src
            ext=src.rsplit('.',1)[1]; data=urllib.request.urlopen(urllib.request.Request(src,headers={'User-Agent':'Mozilla/5.0'}),timeout=30).read()
        name=f'{v}-{n}-{k}.{ext}'; (game/'art/tasks'/name).write_bytes(data)
        return f'[[IMG {name}]]'
    text=re.sub(r'<img[^>]*>',img,text)
    text=re.sub(r'\\\((.+?)\\\)',math,text,flags=re.S)
    text=re.sub(r'<(p|div|table|tbody|tr|td|th|strong|em|b|i|ul|ol|li|h\d|a|colgroup|col|br|sub|sup)\b[^>]*?(/?)>',lambda m:'<'+m[1]+'>',text)
    text=re.sub(r'</?(a|colgroup|col|div)>|</br>','',text)
    text=re.sub(r'</?span\b[^>]*>','',text)
    # пометка автора стоит в самом начале условия
    text=re.sub(r'^(\s|<[^>]+>|&nbsp;)*?((?:<(?:p|strong|em)>\s*)*)\(\s*(?:<[^>]+>\s*)*[^()]{3,40}?(?:</\w+>\s*)*\)((?:</strong>|</em>|\s|&nbsp;)*)',lambda m:'<p>',text,count=1) if re.match(r'^(\s|<[^>]+>)*\(',text) else text
    text=re.sub(r'<strong>\s*</strong>|<strong><br></strong>|<p>\s*</p>','',text)
    text=text.replace('[[M]]','<span class="math">').replace('[[/M]]','</span>')
    text=re.sub(r'\[\[IMG (.+?)\]\]',r'<img src="art/tasks/\1" alt="Рисунок к задаче">',text)
    return re.sub(r'\n\s*','',text.replace('&nbsp;',' ').replace('\xa0',' ')).strip()
texts,keys={},{}
for arg in sys.argv[1:]:
    v,path=arg.split('=',1); texts[v],keys[v]={},{}
    (game/'files'/v).mkdir(parents=True,exist_ok=True)
    for t in json.load(open(path))['tasks']:
        n=t['number']
        if n>27: continue # удалено из ЕГЭ
        files=[]
        for f in t.get('files') or []:
            data=urllib.request.urlopen(urllib.request.Request('https://kompege.ru'+f['url'],headers={'User-Agent':'Mozilla/5.0'}),timeout=60).read()
            (game/'files'/v/f['name']).write_bytes(data); files.append([f['name'],f"files/{v}/{f['name']}"])
        texts[v][n]={'html':clean(t['text'],v,n),'files':files}; keys[v][n]=t['key']
(here/'tasks-text.json').write_text(json.dumps(texts,ensure_ascii=False,indent=1))
(here/'private/answers.json').write_text(json.dumps(keys,ensure_ascii=False,indent=1))
print({v:len(x) for v,x in texts.items()})
