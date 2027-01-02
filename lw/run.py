import sys;sys.path.insert(0,'lw')
from net import *
import random
os.makedirs('lw/out',exist_ok=True)
BAD=re.compile(r'카지노|바카라|토토|슬롯|먹튀|성인용품|야동|출장안마|도메인\s?판매|domain.{0,12}(sale|parking)|sedoparking|casino|slot gacor|judi|buy this domain',re.I)
def nz(s):return re.sub(r'[^0-9a-z가-힣]','',re.sub(r'\(주\)|주식회사|\(재\)|\(사\)|재단법인|사단법인','',s).lower())
def chk(c):
    if skip(c['u']):return {**{k:c[k] for k in('h','u','n','k')},'e':'SKIP'}
    u=c['u'];s,g,t,e=fetch(u)
    if e and s not in(403,404,410):
        time.sleep(3);s,g,t,e=fetch(u,35)
        if e and s==0:
            v=u.replace('http://','https://',1) if u.startswith('http://') else u.replace('https://','http://',1)
            s2,g2,t2,e2=fetch(v,25)
            if not e2:s,g,t,e=s2,g2,t2,e2
    if not e and g.startswith('http://'):
        a=fetch('https://'+g[7:],12)
        if not a[3] and host(a[1]).removeprefix('www.')==host(g).removeprefix('www.'):g=a[1];t=a[2] or t;ht=1
    x=re.sub(r'\s+',' ',html.unescape(re.sub(r'<(script|style)\b.*?</\1>|<[^>]+>',' ',t,flags=re.S|re.I)))
    ti=title(t);de=desc(t);N=nz(c['n']);al=nz(ti+' '+de)
    return {'h':c['h'],'u':u,'n':c['n'],'k':c['k'],'s':s,'g':g,'t':ti,'d':de,'e':e,'len':len(x),'nt':N in al,'nb':N in nz(x) or N in nz(t[:200000]),'bad':bool(BAD.search(ti+' '+de)) or len(BAD.findall(x))>2,'ko':len(re.findall('[가-힣]',x)),'x':'' if (N in al) else x[:160]}
S=json.load(open('lw/cand.json'));random.Random(1).shuffle(S);R=[]
t0=time.time()
with cf.ThreadPoolExecutor(110) as ex:
    F=[ex.submit(chk,c) for c in S]
    for f in F:
        try:R.append(f.result(timeout=max(5,3300-(time.time()-t0))))
        except Exception as e:pass
json.dump(R,open('lw/out/check.json','w'),ensure_ascii=False)
print(len(S),len(R),time.time()-t0);sys.stdout.flush();os._exit(0)
