import json,os,re,ssl,socket,time,urllib.request,urllib.parse as up,concurrent.futures as cf,html,http.client,http.cookiejar
socket.setdefaulttimeout(25)
C=ssl.create_default_context();C.check_hostname=False;C.verify_mode=ssl.CERT_NONE
try:C.set_ciphers('DEFAULT@SECLEVEL=1');C.options|=0x4
except Exception:pass
UA='Mozilla/5.0 (compatible; bimil-linkcheck/1.0; +https://bimil.site/)'
def q(u):
    p=up.urlsplit(u);h=(p.hostname or '').encode('idna').decode()+(':%d'%p.port if p.port else '')
    return up.urlunsplit((p.scheme,h,up.quote(p.path,safe="/%:@!$&'()*+,;=~-._"),up.quote(p.query,safe="=&%/?:@!$'()*+,;~-._"),''))
class E(urllib.request.HTTPErrorProcessor):pass
def dec(b):
    m=re.search(rb'charset=["\']?([\w-]+)',b[:4000],re.I);e=(m[1].decode() if m else 'utf-8').lower()
    return b.decode('cp949' if 'euc' in e or 'ks_c' in e or '949' in e else 'utf-8','replace')
def title(t):
    m=re.search(r'<title[^>]*>(.*?)</title>',t,re.S|re.I);return re.sub(r'\s+',' ',html.unescape(m[1])).strip()[:120] if m else ''
def desc(t):
    m=re.search(r'<meta[^>]+(?:name|property)=["\']?(?:og:)?description["\']?[^>]*content=["\']([^"\']*)',t,re.I) or re.search(r'<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:name|property)=["\']?(?:og:)?description',t,re.I)
    return re.sub(r'\s+',' ',html.unescape(m[1])).strip()[:200] if m else ''
def fetch(u,t=25,n=900000):
    """돌려주는 값: 상태, 최종 주소, 글, 오류. 스크립트로 넘기는 첫 화면도 두 번까지 따라간다"""
    op=urllib.request.build_opener(urllib.request.HTTPSHandler(context=C),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    cur=u;hops=0
    try:
        while 1:
            r=urllib.request.Request(q(cur),headers={'User-Agent':UA,'Accept':'text/html,*/*;q=0.5','Accept-Language':'ko,en;q=0.5'})
            with op.open(r,timeout=t) as f:s,g,b=f.status,f.geturl(),f.read(n)
            x=dec(b)
            if len(x)<4000 and hops<3:
                m=re.search(r'http-equiv=["\']?refresh["\']?[^>]*url=\s*["\']?([^"\'>\s]+)',x,re.I) or re.search(r'location(?:\.href)?\s*=\s*["\']([^"\']+)["\']',x) or re.search(r'location\.replace\(\s*["\']([^"\']+)["\']',x)
                if m:
                    nx=up.urljoin(g,html.unescape(m[1]))
                    if nx.startswith('http') and nx.split('#')[0]!=g.split('#')[0]:cur=nx;hops+=1;continue
            return s,g,x,''
    except urllib.error.HTTPError as e:return e.code,e.geturl(),'', 'HTTP %d'%e.code
    except socket.gaierror as e:return 0,cur,'','DNS'
    except urllib.error.URLError as e:
        z=str(e.reason);return 0,cur,'', 'DNS' if 'Name or service' in z or 'No address' in z else ('TIMEOUT' if 'timed out' in z else z[:60])
    except (TimeoutError,socket.timeout):return 0,cur,'','TIMEOUT'
    except Exception as e:return 0,cur,'',type(e).__name__+str(e)[:50]
SKIP=('naver.com','reuters.com')
def host(u):
    try:return (up.urlsplit(u).hostname or '').lower()
    except ValueError:return ''
def skip(u):
    h=host(u);return any(h==s or h.endswith('.'+s) for s in SKIP)
def anchors(g,t):
    o=[]
    for m in re.finditer(r'<a\b([^>]*)>(.*?)</a>',t,re.S|re.I):
        h=re.search(r'href\s*=\s*["\']?([^"\'\s>]+)',m[1],re.I)
        if not h:continue
        x=re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',m[2]))).strip();al=re.search(r'alt\s*=\s*["\']([^"\']+)',m[2],re.I);ti=re.search(r'title\s*=\s*["\']([^"\']+)',m[1],re.I)
        try:o.append([(x or (al[1] if al else '') or (ti[1] if ti else ''))[:60],up.urljoin(g,html.unescape(h[1]))])
        except ValueError:pass
    o+=[[re.sub(r'\s+',' ',re.sub('<[^>]+>','',b)).strip()[:60],html.unescape(a)] for a,b in re.findall(r'<option[^>]*value\s*=\s*["\'](https?://[^"\']+)["\'][^>]*>(.*?)(?:</option>|<option)',t,re.S|re.I)]
    return o
