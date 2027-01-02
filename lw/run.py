import json,os,re,ssl,urllib.request,urllib.parse,concurrent.futures as cf,html
os.makedirs('lw/out',exist_ok=True)
C=ssl.create_default_context();C.check_hostname=False;C.verify_mode=ssl.CERT_NONE
try:C.set_ciphers('DEFAULT@SECLEVEL=1')
except Exception:pass
UA='Mozilla/5.0 (compatible; bimil-linkcheck/1.0; +https://bimil.site/)'
def get(u,data=None,h={},t=60):
    r=urllib.request.Request(u,data=data,headers={'User-Agent':UA,'Accept-Language':'ko',**h})
    with urllib.request.urlopen(r,timeout=t,context=C) as f:return f.status,f.geturl(),f.read()
def dec(b):
    m=re.search(rb'charset=["\']?([\w-]+)',b[:3000],re.I);e=(m[1].decode() if m else 'utf-8').lower()
    return b.decode('cp949' if 'euc' in e or 'ks_c' in e or '949' in e else 'utf-8','replace')
log=[]
def raw(n,u,data=None,h={}):
    try:
        s,g,b=get(u,data,h,150);open('lw/out/'+n,'wb').write(b);log.append([n,s,g,len(b)])
    except Exception as e:log.append([n,repr(e)[:200]])
raw('kind.html','https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13')
Q='''SELECT ?i ?iLabel ?u ?cLabel ?d ?pLabel WHERE { ?i wdt:P17 wd:Q884; wdt:P856 ?u . OPTIONAL{?i wdt:P31 ?c} OPTIONAL{?i wdt:P131 ?p} FILTER NOT EXISTS{?i wdt:P576 ?x} OPTIONAL{?i schema:description ?d FILTER(LANG(?d)="ko")} SERVICE wikibase:label { bd:serviceParam wikibase:language "ko,en". } }'''
raw('wd.json','https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(Q),h={'Accept':'application/sparql-results+json'})
def links(u):
    try:
        s,g,b=get(u,t=45);t=dec(b);o=[]
        for m in re.finditer(r'<a\b([^>]*)>(.*?)</a>',t,re.S|re.I):
            h=re.search(r'href\s*=\s*["\']?([^"\'\s>]+)',m[1],re.I)
            if h:
                x=re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',m[2]))).strip();ti=re.search(r'title\s*=\s*["\']([^"\']+)',m[1],re.I);al=re.search(r'alt\s*=\s*["\']([^"\']+)',m[2],re.I)
                try:o.append([x or (al[1] if al else '') or (ti[1] if ti else ''),urllib.parse.urljoin(g,html.unescape(h[1]))])
                except ValueError:pass
        op=[[re.sub('<[^>]+>','',b).strip(),html.unescape(a)] for a,b in re.findall(r'<option[^>]*value\s*=\s*["\'](https?://[^"\']+)["\'][^>]*>(.*?)</option>',t,re.S|re.I)]
        return {'u':u,'s':s,'g':g,'n':len(t),'l':o,'o':op}
    except Exception as e:return {'u':u,'e':repr(e)[:200]}
H=[x.strip() for x in open('lw/hubs.txt') if x.strip()]
with cf.ThreadPoolExecutor(20) as ex: json.dump(list(ex.map(links,H)),open('lw/out/hubs.json','w'),ensure_ascii=False)
json.dump(log,open('lw/out/log.json','w'),ensure_ascii=False)
