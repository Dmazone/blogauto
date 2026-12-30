"""넣기 전 주소 확인. 주소마다 한 번씩 열어 상태, 닿은 주소, 제목만 적는다."""
import json,ssl,socket,re,http.client,concurrent.futures as cf,html
from urllib.parse import urlsplit,urljoin,quote
A="bimil-linkcheck/1.0 (+https://bimil.site/)";SKIP=("naver.com","reuters.com")
def get(u,t=20):
    p=urlsplit(u);h=p.hostname.encode('idna').decode();path=quote(p.path or '/',safe="/%:@!$&'()*+,;=~-._")+('?'+p.query if p.query else '')
    c=(http.client.HTTPSConnection(h,p.port or 443,timeout=t,context=ssl.create_default_context()) if p.scheme=='https' else http.client.HTTPConnection(h,p.port or 80,timeout=t))
    try:
        c.request('GET',path,headers={'User-Agent':A,'Accept':'text/html,*/*;q=0.5','Accept-Language':'ko,en;q=0.5'});r=c.getresponse();loc=r.getheader('Location');b=r.read(200000)
        m=re.search(rb'charset=["\']?([\w-]+)',(r.getheader('Content-Type') or '').encode()+b[:4000],re.I);e=m.group(1).decode() if m else 'utf-8'
        try:s=b.decode(e,'replace')
        except LookupError:s=b.decode('utf-8','replace')
        m=re.search(r'<title[^>]*>(.*?)</title>',s,re.S|re.I);return r.status,loc,html.unescape(re.sub(r'\s+',' ',m.group(1))).strip()[:90] if m else ''
    finally:c.close()
def walk(u):
    seen=set();x=u
    for _ in range(7):
        s,l,t=get(x)
        if s in(301,302,303,307,308) and l:
            n=urljoin(x,l)
            if n in seen:return s,x,'이동 반복'
            seen.add(n);x=n;continue
        return s,x,t
    return 310,x,'이동 많음'
def one(u):
    if any((urlsplit(u).hostname or '').endswith(s) for s in SKIP):return dict(u=u,s='skip')
    err='';
    for k in range(2):
        try:s,f,t=walk(u);return dict(u=u,s=s,f=f,t=t)
        except Exception as e:err=type(e).__name__+': '+str(e)[:90]
    h=urlsplit(u).hostname;v=u.replace('//www.','//') if h.startswith('www.') else u.replace('//','//www.')
    try:s,f,t=walk(v);return dict(u=u,s=s,f=f,t=t,v=v,e=err)
    except Exception:return dict(u=u,s='err',e=err)
U=json.load(open('urls.json'))
with cf.ThreadPoolExecutor(32) as x:R=list(x.map(one,U))
json.dump(R,open('result.json','w'),ensure_ascii=False,indent=0);import collections;print(collections.Counter(str(r['s']) for r in R))
