import sys;sys.path.insert(0,'lw')
from net import *
os.makedirs('lw/out',exist_ok=True)
def chk(a):
    n,u,c=a
    if skip(u):return {'n':n,'u':u,'e':'SKIP'},[]
    s,g,t,e=fetch(u)
    if e and s not in(403,404,410):time.sleep(5);s,g,t,e=fetch(u,40)
    me=host(g);o=[]
    for x,h in anchors(g,t):
        b=host(h)
        if b and b!=me and b.removeprefix('www.')!=me.removeprefix('www.'):o.append([x,h])
        elif me.endswith('.go.kr') and re.search('보건소|의회|도서관|박물관|미술관|교육지원청|사업소|센터|연구원|공원|휴양림|문화회관|예술회관|체육관',x) and len(x)<24:o.append([x,h])
    return {'n':n,'u':u,'s':s,'g':g,'t':title(t),'e':e},o
S=json.load(open('lw/seed.json'));A={};R=[]
with cf.ThreadPoolExecutor(60) as ex:
    for (r,o),a in zip(ex.map(chk,S),S):
        R.append(r)
        for x,h in o:
            k=h.split('#')[0]
            if len(k)>160:continue
            d=A.setdefault(k,{});d.setdefault(x,[]);
            if len(d[x])<3:d[x].append(a[0])
json.dump(R,open('lw/out/recheck.json','w'),ensure_ascii=False);json.dump(A,open('lw/out/anchors.json','w'),ensure_ascii=False)
def sparql(qy):
    for i in range(4):
        try:
            r=urllib.request.Request('https://query.wikidata.org/sparql?format=json&query='+up.quote(qy),headers={'User-Agent':UA,'Accept':'application/sparql-results+json'})
            return json.loads(urllib.request.urlopen(r,timeout=90,context=C).read().decode('utf-8','replace'),strict=False)['results']['bindings']
        except Exception as e:print(i,repr(e)[:150]);time.sleep(15)
    return []
W=[]
base='SELECT ?i ?u (SAMPLE(?l) AS ?n) (GROUP_CONCAT(DISTINCT ?cl;separator="|") AS ?c) (SAMPLE(?d) AS ?de) WHERE { ?i wdt:P17 wd:Q884; wdt:P856 ?u; rdfs:label ?l FILTER(LANG(?l)="ko") FILTER(STRENDS(STR(?i),"%s")) FILTER NOT EXISTS{?i wdt:P576 ?x} OPTIONAL{?i wdt:P31/rdfs:label ?cl FILTER(LANG(?cl)="ko")} OPTIONAL{?i schema:description ?d FILTER(LANG(?d)="ko")} } GROUP BY ?i ?u'
for k in range(10):
    for b in sparql(base%k):W.append([b['n']['value'],b['u']['value'],b.get('c',{}).get('value',''),b.get('de',{}).get('value','')])
json.dump(W,open('lw/out/wd.json','w'),ensure_ascii=False)
# 위키백과의 기관·기업 틀에 적힌 공식 웹사이트
def api(**k):
    k.update(format='json',formatversion=2)
    for i in range(4):
        try:return json.loads(urllib.request.urlopen(urllib.request.Request('https://ko.wikipedia.org/w/api.php?'+up.urlencode(k),headers={'User-Agent':UA}),timeout=60,context=C).read())
        except Exception as e:time.sleep(8)
    return {}
def cat(c,depth,seen,pages):
    if c in seen or depth<0 or len(pages)>14000:return
    seen.add(c);co={}
    while 1:
        d=api(action='query',list='categorymembers',cmtitle=c,cmlimit=500,cmtype='page|subcat',**co)
        for m in d.get('query',{}).get('categorymembers',[]):
            if m['ns']==14:cat(m['title'],depth-1,seen,pages)
            elif m['ns']==0:pages.add(m['title'])
        co=d.get('continue')
        if not co:break
P=set();seen=set()
for c in ['분류:한국거래소 유가증권시장 상장 기업','분류:코스닥 상장 기업','분류:한국거래소 상장 기업','분류:대한민국의 공공기관','분류:대한민국의 종합병원','분류:대한민국의 박물관','분류:대한민국의 미술관','분류:대한민국의 공공 도서관','분류:대한민국의 공기업','분류:대한민국의 재단법인','분류:대한민국의 신문','분류:대한민국의 방송사','분류:대한민국의 식품 기업','분류:대한민국의 화장품 기업','분류:대한민국의 의류 기업','분류:대한민국의 소프트웨어 기업','분류:대한민국의 비디오 게임 기업','분류:대한민국의 출판사','분류:대한민국의 건설 기업','분류:대한민국의 스포츠 단체','분류:대한민국의 학회','분류:대한민국의 비영리 단체','분류:대한민국의 고등학교','분류:대한민국의 공연장','분류:대한민국의 놀이공원','분류:대한민국의 호텔','분류:대한민국의 운송 기업','분류:대한민국의 가구 기업','분류:대한민국의 제약 회사','분류:대한민국의 연구소','분류:대한민국의 축제']:
    cat(c,2,seen,P)
print('위키 쪽',len(P))
P=sorted(P);V=[]
def txt(b):
    o=[];d=api(action='query',prop='revisions',rvprop='content',rvslots='main',titles='|'.join(b))
    for p in d.get('query',{}).get('pages',[]):
        try:t=p['revisions'][0]['slots']['main']['content']
        except Exception:continue
        m=re.search(r'\|\s*(?:웹사이트|홈페이지|website|url|웹 사이트|공식 웹사이트)\s*=\s*([^\n]+)',t)
        if m:
            z=re.search(r'https?://[^\s|\]}<]+',m[1]) or re.search(r'(?:URL|url|웹사이트|공식 웹사이트)\|(?:1=)?([^\s|}]+\.[^\s|}]+)',m[1])
            if z:
                y=z[0] if z[0].startswith('http') else 'http://'+z[1]
                f=re.search(r'\|\s*(?:산업|산업분야|산업 분야|업종)\s*=\s*([^\n]+)',t);pr=re.search(r'\|\s*(?:제품|사업 내용|주요 제품|서비스)\s*=\s*([^\n]+)',t)
                cl=lambda r:re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',re.sub(r'<[^>]+>|\{\{[^}]*\}\}|\'\'+','',r[1])).strip()[:80] if r else ''
                lead=re.search(r"'''[^\n]{10,260}",t[m.end():]);o.append([p['title'],y,cl(f),cl(pr),re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',re.sub(r"<ref.*?</ref>|<[^>]+>|\{\{[^}]*\}\}|'''",'',lead[0]))[:220] if lead else ''])
    return o
with cf.ThreadPoolExecutor(4) as ex:
    for o in ex.map(txt,[P[i:i+40] for i in range(0,len(P),40)]):V+=o
json.dump(V,open('lw/out/wiki.json','w'),ensure_ascii=False)
json.dump({'wd':len(W),'pages':len(P),'wiki':len(V),'cats':len(seen)},open('lw/out/log.json','w'))
