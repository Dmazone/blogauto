/* 전체 클릭 수: 링크 주소만 보낸다. 쿠키와 식별값은 만들지 않고, 같은 창에서 같은 링크는 한 번만 센다 */
window.bimilHit=function(u){try{var k='bh:'+u;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,1);navigator.sendBeacon('/api/hit',u)}catch(e){}};
/* bimil 검색 엔진: 초성, 할 일, 오타, 한영 전환을 함께 처리한다. 화면과 분리되어 있다 */
var BimilSearch=function(D){
'use strict';
var CHO='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',JU='ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ',JO=['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
var SP={'ㄳ':'ㄱㅅ','ㄵ':'ㄴㅈ','ㄶ':'ㄴㅎ','ㄺ':'ㄹㄱ','ㄻ':'ㄹㅁ','ㄼ':'ㄹㅂ','ㄽ':'ㄹㅅ','ㄾ':'ㄹㅌ','ㄿ':'ㄹㅍ','ㅀ':'ㄹㅎ','ㅄ':'ㅂㅅ','ㅘ':'ㅗㅏ','ㅙ':'ㅗㅐ','ㅚ':'ㅗㅣ','ㅝ':'ㅜㅓ','ㅞ':'ㅜㅔ','ㅟ':'ㅜㅣ','ㅢ':'ㅡㅣ'};
function norm(s){return s.normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ&+.]/g,' ').replace(/\s+/g,' ').trim()}
function nos(s){return norm(s).replace(/[\s.]/g,'')}
function jamo(s){var o='';for(var i=0;i<s.length;i++){var c=s.charCodeAt(i)-0xAC00;if(c<0||c>11171){o+=SP[s[i]]||s[i];continue}var v=JU[Math.floor(c%588/28)],t=JO[c%28];o+=CHO[Math.floor(c/588)]+(SP[v]||v)+(SP[t]||t)}return o}
function cho(s){var o='';for(var i=0;i<s.length;i++){var c=s.charCodeAt(i)-0xAC00;o+=c>=0&&c<11172?CHO[Math.floor(c/588)]:s[i]}return o}
/* 영문 자판으로 친 한글: ghaxortm -> 홈택스 */
var EN={q:'ㅂ',w:'ㅈ',e:'ㄷ',r:'ㄱ',t:'ㅅ',y:'ㅛ',u:'ㅕ',i:'ㅑ',o:'ㅐ',p:'ㅔ',a:'ㅁ',s:'ㄴ',d:'ㅇ',f:'ㄹ',g:'ㅎ',h:'ㅗ',j:'ㅓ',k:'ㅏ',l:'ㅣ',z:'ㅋ',x:'ㅌ',c:'ㅊ',v:'ㅍ',b:'ㅠ',n:'ㅜ',m:'ㅡ'};
function toKo(s){var J='',i,o='';for(i=0;i<s.length;i++)J+=EN[s[i]]||s[i];var L='',V='',T='',isV=function(c){return c>='ㅏ'&&c<='ㅣ'},K={};Object.keys(SP).forEach(function(k){K[SP[k]]=k});
 function out(){if(L&&V)o+=String.fromCharCode(0xAC00+CHO.indexOf(L)*588+JU.indexOf(V)*28+JO.indexOf(T));else o+=L+V;L=V=T=''}
 for(i=0;i<J.length;i++){var c=J[i];if(!/[ㄱ-ㅣ]/.test(c)){out();o+=c}else if(!isV(c)){if(!V){if(L)out();L=c}else if(!T){if(JO.indexOf(c)>0&&L)T=c;else{out();L=c}}else if(K[T+c]&&JO.indexOf(K[T+c])>0)T=K[T+c];else{out();L=c}}
  else{if(!V)V=c;else if(!T){if(K[V+c])V=K[V+c];else{out();V=c}}else{var n;if(SP[T]){n=SP[T][1];T=SP[T][0]}else{n=T;T=''}out();L=n;V=c}}}out();return o}
/* 뜻이 같은 말. 앞부분만 맞으면 같은 말로 본다 */
var SYN=['사진 이미지 그림 jpg png','줄이 줄여 줄일 줄인 압축 축소 작게 감소 낮추','합치 합쳐 합칠 병합 묶 붙이','나누 나눠 분할 쪼개 자르','지우 지워 지울 제거 없애 빼 빼기','바꾸 바꿔 바꿀 바꾼 변환 전환 변경','떼기 떼는 떼려 떼야 뗄 떼 발급 뽑','사기 사려 살때 구매 구입 구매하','싸게 싼 저렴 최저가 할인 특가 가성비','고치 고쳐 고칠 수리 as 서비스센터 고장','휴대폰 핸드폰 스마트폰 폰 휴대전화','항공권 비행기표 항공편 항공 비행기 티켓','숙소 호텔 숙박 펜션 민박','만들 만드 제작 생성','번역 해석 번역기','회사 기업','세금 세무','실거래가 집값 매매가','pdf 피디에프','아파트 집','원룸 자취방 투룸 월세 방','찾기 찾는 찾아 찾을','보내기 보내는 보낼 전송','확인 조회 알아보 보기 보는','신청 접수 넣기','비교 차이','영상 동영상 비디오 mp4','ppt 피피티 파워포인트 발표 프레젠테이션 슬라이드','환율 환전 달러 엔화','요약 간추리','공부 학습','기차표 기차 열차 ktx srt','옷 의류 패션','글 글쓰기 자소서 자기소개서','노래 음악 작곡','지원금 보조금 혜택','실업급여 구직급여','과태료 범칙금 딱지 벌금','대출 돈빌리','적금 예금 저축','코인 비트코인 암호화폐 가상화폐','뉴스 기사 소식','도장 서명 사인 싸인','워드 word doc','엑셀 excel xls','분실 잃어버린 잃어버렸 잃어','중고 중고거래','퇴사 그만두 그만둘 퇴직','보이스피싱 피싱 스미싱 사기'].map(function(l){return l.split(' ')});
var CAN=[];SYN.forEach(function(g){g.forEach(function(w){CAN.push([w,g[0]])})});CAN.sort(function(a,b){return b[0].length-a[0].length});
var STOP={'하기':1,'하는':1,'하는법':1,'방법':1,'법':1,'어떻게':1,'어디서':1,'어디':1,'곳':1,'좀':1,'추천':1,'사이트':1,'싶어':1,'싶어요':1,'싶은데':1,'싶다':1,'해줘':1,'해야':1,'하려면':1,'할때':1,'할':1,'때':1,'는':1,'은':1,'해':1,'내':1,'내가':1,'나':1,'주는':1,'있는':1,'되는':1,'수':1,'것':1,'거':1,'더':1,'안':1,'홈페이지':1,'공식':1,'무료':1,'무료로':1,'에서':1,'하고':1,'용':1,'너무':1,'얼마':1,'뭐':1,'주소':1,'바로가기':1,'가는':1,'가기':1,'좋은':1,'많이':1,'나와':1,'나와서':1,'중':1,'전':1,'전에':1,'여부':1,'가능한':1,'지금':1,'써줘':1,'만들어줘':1,'알려줘':1,'보고':1,'싶다면':1,'필요해':1,'제일':1,'요즘':1,'우리':1,'이거':1,'그냥':1,'알아보는':1,'쓰는':1,'뭐부터':1,'먼저':1};
function strip(w){if(w.length>2)w=w.replace(/(?:하려고|하는법|하는데|하려면|했는데|하면|하고싶|하기|하는|할때|해줘|해야|합니다|하자|해요|할|한|에서|으로|까지|부터|이랑|에게|한테|처럼|을|를|은|는|이|가|에|의|도|로|와|과|만)$/,'')||w;return w}
function canon(w){for(var i=0;i<CAN.length;i++){var c=CAN[i][0];if(w===c||c.length>=2&&w.indexOf(c)===0&&w.length-c.length<=3)return CAN[i][1]}return w}
/* 붙여 쓴 말을 아는 낱말로 나눈다 */
var VOC={};
function seg(w){if(w.length<4||VOC[w])return[w];var o=[],i=0,un='';while(i<w.length){var hit='';for(var n=Math.min(8,w.length-i);n>=2;n--){var p=w.substr(i,n);if(VOC[p]){hit=p;break}}if(hit){if(un)o.push(un);un='';o.push(hit);i+=hit.length}else un+=w[i++]}if(un)o.push(un);var kn=o.filter(function(x){return VOC[x]}).join('').length;return o.length>1&&kn>=w.length*.6?o:[w]}
function toks(s,q){var o=[];norm(s).split(' ').forEach(function(w){if(!w)return;(q?seg(w):[w]).forEach(function(x){if(q&&STOP[x])return;var y=strip(x);if(q&&STOP[y])return;o.push(canon(y))})});return o}
D.intents.forEach(function(t){(t.t+' '+t.k).split(' ').forEach(function(w){w=norm(w).replace(/ /g,'');if(w.length>1)VOC[w]=1;var s=strip(w);if(s.length>1)VOC[s]=1})});CAN.forEach(function(c){if(c[0].length>1)VOC[c[0]]=1});
function index(t){var a={};toks(t.k).forEach(function(w){a[w]=2});toks(t.t).forEach(function(w){if(!STOP[w])a[w]=3});return{t:t,w:a,c:cho(nos(t.t)),j:nos(t.t)}}
var IT=D.intents.map(index),BT=(D.bundles||[]).map(index),QT=(D.qa||[]).map(index),DF={};
/* 할 일이나 묶음 하나가 질문과 얼마나 겹치는지 */
function match(x,T,tot,q){var got=0,sc=0,ks=Object.keys(x.w);T.forEach(function(w){var v=x.w[w]||0,f=1;if(!v&&w.length>1)for(var i=0;i<ks.length;i++)if(ks[i].length>1&&(ks[i].indexOf(w)===0||w.indexOf(ks[i])===0||w.length>2&&ks[i].indexOf(w)>0)){if(x.w[ks[i]]*.7>v){v=x.w[ks[i]]*.7;f=.8}}if(v){got+=idf(w)*f;sc+=v*idf(w)}});var cov=tot?got/tot:0;if(x.j.indexOf(q)===0&&q.length>1){cov=1;sc+=25}return{t:x.t,s:sc*cov*cov,c:cov}}
IT.forEach(function(x){Object.keys(x.w).forEach(function(w){DF[w]=(DF[w]||0)+1})});var GEN={'확인':1,'찾기':1,'신청':1,'보내기':1,'만들':1,'바꾸':1,'비교':1,'예약':1,'계산':1,'기간':1};
function idf(w){return GEN[w]?.6:DF[w]?Math.log(1+IT.length/DF[w]):1.6}
var PF={};D.links.forEach(function(l){l.n.split(' ').forEach(function(p){p=nos(p);PF[p]=(PF[p]||0)+1})});
var LK=D.links.map(function(l){var names=[l.n].concat(l.a.split(/\s+/)).map(nos).filter(Boolean);names.push(nos(new URL(l.u).hostname.replace(/^www\./,'').split('.')[0]));l.n.split(' ').forEach(function(p){p=nos(p);if(p.length>1&&PF[p]<3&&l.n.indexOf(' ')>0)names.push(p)});return{l:l,n:names,main:nos(l.n),c:names.map(cho),j:names.map(jamo),d:toks(l.d+' '+l.r+' '+(l.d2||'')).reduce(function(a,w){a[w]=1;return a},{})}});
function lev(a,b,max){if(Math.abs(a.length-b.length)>max)return 99;var p=[],i,j;for(j=0;j<=b.length;j++)p[j]=j;for(i=1;i<=a.length;i++){var pr=p[0],lo=99;p[0]=i;for(j=1;j<=b.length;j++){var t=p[j];p[j]=Math.min(p[j]+1,p[j-1]+1,pr+(a[i-1]===b[j-1]?0:1));pr=t;lo=Math.min(lo,p[j])}if(lo>max)return 99}return p[b.length]}
function nameScore(k,q,qc,qj){var s=0;for(var i=0;i<k.n.length;i++){var n=k.n[i],m=n===k.main?1.15:1;if(qc){var x=k.c[i].indexOf(q);if(x===0)s=Math.max(s,(k.c[i]===q?95:q.length===1?30:70)*m);else if(x>0&&q.length>1)s=Math.max(s,35*m);continue}
  if(n===q)s=Math.max(s,100*m);else if(n.indexOf(q)===0&&q.length>(/^[a-z]/.test(q)?2:1))s=Math.max(s,(70+20*q.length/n.length)*m);else if(q.length>1&&n.indexOf(q)>0)s=Math.max(s,45*m);else if(n.length>1&&q.indexOf(n)===0&&q.length-n.length<=3&&/^[가-힣]+$/.test(q))s=Math.max(s,60*m);else if(qj.length>=3&&k.j[i].indexOf(qj)===0)s=Math.max(s,62*m)}return s}
function run(raw){var q=nos(raw),R={intents:[],bundles:[],qa:[],links:[],pages:[],how:''};if(!q)return R;var isC=/^[ㄱ-ㅎ]+$/.test(q),qj=jamo(q),S={};
 LK.forEach(function(k){var s=nameScore(k,q,isC,qj);if(s)S[k.l.id]=s});
 if(isC){IT.forEach(function(x){if(q.length>=3&&x.c.indexOf(q)===0)R.intents.push({t:x.t,s:20})})}
 else{var T=toks(raw,true),tot=0;if(T.length>1&&DF[canon(q)]&&T.indexOf(canon(q))<0)T=[canon(q)].concat(T.filter(function(w){return q.indexOf(w)<0}));T=T.filter(function(w,i){return T.indexOf(w)===i});T.forEach(function(w){tot+=idf(w)});
  if(T.length&&q.length>1){IT.forEach(function(x){var m=match(x,T,tot,q);if(m.c>=.36)R.intents.push(m)});BT.forEach(function(x){var m=match(x,T,tot,q);if(m.c>=.62&&m.s>=3)R.bundles.push(m)});R.bundles.sort(function(a,b){return b.s-a.s});R.bundles=R.bundles.filter(function(x){return x.s>=R.bundles[0].s*.6}).slice(0,2)}
  QT.forEach(function(x){var m=match(x,T,tot,q);if(m.c>=.6&&m.s>=4||x.j===q)R.qa.push(m)});R.qa.sort(function(a,b){return b.s-a.s});R.qa=R.qa.filter(function(x){return x.s>=R.qa[0].s*.7}).slice(0,2);if(R.qa.length&&R.qa[0].t&&nos(R.qa[0].t.t)===q)R.qa=[R.qa[0]];
  R.intents.sort(function(a,b){return b.s-a.s});var top=R.intents.length?R.intents[0].s:0;R.qa=R.qa.filter(function(x){return x.s>=top*.5||nos(x.t.t)===q});R.intents=R.intents.filter(function(x){return x.s>=top*.5}).slice(0,3);
  /* 적은 말이 어떤 할 일의 검색어에 그대로 있으면 그 할 일만 남긴다. '강아지 호텔'이 일반 숙소로 새는 것을 막는다 */
  if(q.length>3){var ex=R.intents.filter(function(x){return nos(x.t.k).indexOf(q)>=0});if(ex.length&&ex[0]===R.intents[0])R.intents=ex}
  /* 이름으로 정확히 찾았으면 할 일은 참고로만 둔다 */
  var best=0;Object.keys(S).forEach(function(i){best=Math.max(best,S[i])});if(best>=70&&T.length<2)R.intents=R.intents.filter(function(x){return x.s>=6});
  R.intents.forEach(function(x,r){x.t.l.forEach(function(i,n){S[i]=(S[i]||0)+Math.max(6,Math.min(60,x.s*2.2)*(1-r*.3)-n*4)})});
  T.forEach(function(w){if(w.length<2)return;LK.forEach(function(k){var v=k.d[w]?1:0;if(!v&&w.length>(/^[a-z]/.test(w)?2:1))for(var d in k.d)if(d.indexOf(w)===0){v=.7;break}if(v){var add=v*Math.min(9,idf(w)*2.4);if(S[k.l.id])S[k.l.id]+=add;else if(tot&&idf(w)/tot>=.6)S[k.l.id]=add}
    })});
  /* 여러 링크 이름에 두루 들어가는 낱말(부동산, 네이버 등)은 이름 점수로 치지 않는다 */
  if(T.length>1)T.forEach(function(w){if(w.length<2)return;var h=[];LK.forEach(function(k){var ns=nameScore(k,w,false,jamo(w));if(ns>=(w.length<3?95:70))h.push([k.l.id,ns])});if(h.length<4)h.forEach(function(x){S[x[0]]=(S[x[0]]||0)+x[1]*.45})});
  (D.extra?D.extra.prompts:[]).forEach(function(p){var t=toks(p[0]+' '+p[1]);if(T.length&&T.every(function(w){return t.some(function(z){return z===w||w.length>1&&z.indexOf(w)===0})})||nos(p[0]).indexOf(q)===0&&q.length>1)R.pages.push({t:p[0],k:'프롬프트',u:'https://bimil.site/prompts/'})});(D.extra?D.extra.md:[]).forEach(function(p){var t=toks(p[0]+' '+p[1]);if(T.length&&T.every(function(w){return t.some(function(z){return z===w||w.length>1&&z.indexOf(w)===0})})||nos(p[0]).indexOf(q)===0&&q.length>1)R.pages.push({t:p[0],k:'AI md',u:'https://bimil.site/ai-md/'})})}
 R.links=Object.keys(S).map(function(i){return{l:D.links[i],s:S[i]}}).filter(function(x){return x.s>=3}).sort(function(a,b){return b.s-a.s||a.l.id-b.l.id});if(R.links.length){var t0=R.links[0].s;R.links=R.links.filter(function(x){return x.s>=t0*.12})}return R}
return{find:function(raw){var R=run(raw),q=nos(raw);if(!R.links.length&&!R.intents.length&&!R.bundles.length&&!R.qa.length&&!R.pages.length||/^[a-z]+$/.test(q)&&R.links.length&&R.links[0].s<40){if(/^[a-z]+$/.test(q)&&q.length>1){var k=toKo(q),r2=run(k);if(r2.links.length&&r2.links[0].s>=30||r2.intents.length){r2.how=k;return r2}}
  if(!R.links.length&&q.length>1){var j=jamo(q),mx=j.length<5?1:j.length<9?2:3,o=[];LK.forEach(function(x){var b=99,w='';x.j.forEach(function(n,i){if(n.length<4)return;var d=lev(j,n,mx);if(d<b){b=d;w=x.n[i]}});if(b<=mx)o.push({l:x.l,s:50-b*10,w:w})});o.sort(function(a,b){return b.s-a.s});if(o.length){R.links=o.filter(function(x){return x.s===o[0].s});R.how=R.links[0].l.n;R.fuzzy=1}}}return R},cho:cho,toKo:toKo,norm:norm}};
window.BimilUI=function(D){
'use strict';
var S0=null,S={find:function(q){return(S0||(S0=BimilSearch(D))).find(q)}},$=function(i){return document.getElementById(i)},F={O:0,F:0,N:0},KF='bimil.fav',KR='bimil.recent',can=true,byU={};D.links.forEach(function(l){byU[l.u]=l});
var KW='bimil.work',FEE={F:'무료',G:'이용 무료',P:'일부 유료',C:'유료'},JOIN={N:'가입 불필요',S:'가입 선택',R:'가입 필요',I:'본인인증'},CKN={A:'확인',B:'일부 확인',X:'확인 불가'};
function code(l,m){for(var i=0;i<l.b.length;i++)if(m[l.b[i]])return l.b[i];return''}
function h(t,a,k){var e=document.createElement(t);Object.keys(a||{}).forEach(function(n){if(n==='c')e.className=a[n];else if(n==='x')e.textContent=a[n];else if(n==='on')e.addEventListener('click',a[n]);else if(a[n]!=null)e.setAttribute(n,a[n])});(k||[]).forEach(function(c){if(c)e.append(c)});return e}
/* 저장값은 지금 목록에 있는 주소만 받아들인다 */
/* 주소가 바뀐 링크의 저장값은 새 주소로 잇는다 */
var MV={'https://notebooklm.google.com':'https://notebook.google.com/','https://www.thehyundai.com':'https://hi.thehyundai.com/','https://www.discoverhongkong.com/kr/':'https://www.discoverhongkong.com/kr/index.html','https://www.hf.go.kr':'https://bank.hf.go.kr/','https://www.motorola.com/kr/ko/':'https://www.motorola.com/kr/ko/homepage','https://www.dw.com/en/':'https://www.dw.com/en/top-stories/s-9097'};
function load(k){try{var a=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(a)?a.map(function(u){return MV[u]||u}).filter(function(u,i){return typeof u==='string'&&Object.prototype.hasOwnProperty.call(byU,u)&&a.indexOf(u)===i}).slice(0,60):[]}catch(e){return[]}}
function save(k,a){try{localStorage.setItem(k,JSON.stringify(a));return true}catch(e){can=false;return false}}
var fav=load(KF),rec=load(KR).slice(0,8);
function pass(l){return(!F.O||l.b.indexOf('O')>=0)&&(!F.F||l.b.indexOf('F')>=0||l.b.indexOf('G')>=0)&&(!F.N||l.b.indexOf('N')>=0)}
/* 지시서 내용은 자료를 받은 뒤 채운다 */
document.querySelectorAll('#work .wo>details').forEach(function(d,i){var b=D.bundles[i],w=d.querySelector('.wf');if(!b||d.querySelector('.pr'))return;w.append(h('span',{x:'제도와 기한은 바뀔 수 있어, 신청하기 전에 공식 사이트에서 다시 확인하세요.'}),h('button',{type:'button',c:'txt',hidden:'',x:'표시 지우기'}));
d.querySelector('.wf>p').remove();w.before(h('dl',{c:'nd'},[h('dt',{x:'준비물'}),h('dd',{x:b.p})]),h('ol',{c:'pr'},b.s.map(function(s,k){return h('li',{},[h('span',{c:'num',x:String(k+1)}),h('div',{c:'do'},[h('h4',{x:s[0]}),h('p',{x:s[1]})]),h('div',{c:'to'},s[3].map(function(n){var l=D.links[n];return h('a',{href:l.u,target:'_blank',rel:'noopener','data-u':l.u},[l.n,l.ck==='X'?h('small',{x:'확인 불가'}):null])}).concat(h('p',{x:'필요한 것: '+s[2]}))),h('label',{},[h('input',{type:'checkbox',value:b.t+'/'+s[0]}),h('span',{x:'완료'})])])})))});
var tt=0;function toast(x){$('toast').textContent=x;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(function(){$('toast').hidden=true},2400)}
function star(l){var on=fav.indexOf(l.u)>=0,b=h('button',{type:'button',c:'st','data-u':l.u,'aria-pressed':String(on),'aria-label':l.n+' 즐겨찾기'});b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.2-5.7 3.2 1.2-6.4L2.8 9.7l6.4-.8z"/></svg>';return b}
function card(l,tag){var f=code(l,FEE),j=code(l,JOIN),o=l.b.indexOf('O')>=0;return h(tag||'div',{c:'lk'},[h('a',{href:l.u,target:'_blank',rel:'noopener','data-u':l.u},[h('span',{},[h('strong',{x:l.n}),h('em',{x:l.d})]),h('i',{c:o?'o':'k0'},[o?h('b',{x:'공식'}):null]),h('i',{c:f==='F'||f==='G'?'f':''},[h('b',{x:FEE[f]})]),h('i',{c:(j==='N'?'n':j==='R'||j==='I'?'r':'')+(l.v==='N'?' q':'')},[h('b',{x:JOIN[j]})].concat([l.v==='N'?h('small',{x:'미확인',title:l.vn}):null])),h('i',{c:'ck '+l.ck,title:l.ckn||null},[h('span',{},[CKN[l.ck],l.why?h('small',{x:l.why}):null])])]),star(l)])}
function head(){return h('div',{c:'hd','aria-hidden':'true'},['사이트','운영','요금','가입','연결',''].map(function(x){return h('span',{x:x})}))}
function table(ls,ol){return h(ol?'ol':'div',{c:'tb'},[ol?null:head()].concat(ls.map(function(l){return card(l,ol?'li':'div')})))}
/* ---------- 검색 ---------- */
function show(){var q=$('q').value.trim(),o=$('res');$('clr').hidden=!q;$('home').hidden=!!q;o.hidden=!q;o.replaceChildren();try{history.replaceState(null,'',q?'#q='+encodeURIComponent(q):location.pathname+location.search)}catch(e){}
 if(!q){filt();return}
 var r=S.find(q),n=0,hid=0,used={};
 if(r.how)o.append(h('p',{c:'sub',x:r.fuzzy?'"'+q+'"와 비슷한 이름을 찾았습니다.':'영문 자판으로 입력한 것 같아 "'+r.how+'"로 찾았습니다.'}));
 var top=r.intents.length?r.intents[0].s:0,wo=function(first){r.bundles.forEach(function(x){if((x.s>=top)!==first)return;var c=document.querySelectorAll('#work .wo>details')[D.bundles.indexOf(x.t)].cloneNode(true);n++;c.removeAttribute('name');c.removeAttribute('id');c.open=first;o.append(h('h2',{x:'이 순서대로 해 보세요'}),h('div',{c:'wo'},[c]))})};
 /* 자주 묻는 질문: 답과 그 답에서 말한 곳을 함께 보여 준다 */
 var ask=function(first){r.qa.forEach(function(x){if((x.s>=top)!==first)return;n++;var ls=x.t.l.map(function(k){return D.links[k]}),ok=ls.filter(pass);hid+=ls.length-ok.length;ok.forEach(function(l){used[l.id]=1});n+=ok.length;o.append(h('section',{c:'it qa'},[h('h3',{x:x.t.t}),h('p',{x:x.t.a}),ok.length?table(ok):null]))})};
 wo(true);ask(true);
 r.intents.forEach(function(x,i){if(i>1)return;var ls=x.t.l.map(function(k){return D.links[k]}),ok=ls.filter(pass);hid+=ls.length-ok.length;if(!ok.length)return;ok.forEach(function(l){used[l.id]=1});n+=ok.length;o.append(h('section',{c:'it'},[h('h3',{x:x.t.t}),h('p',{x:x.t.tip||'위에서부터 추천 순서입니다.'}),table(ok,1)]))});
 ask(false);wo(false);sync();
 var rest=r.links.map(function(x){return x.l}).filter(function(l){return!used[l.id]}),ok=rest.filter(pass);hid+=rest.length-ok.length;n+=ok.length;ok=ok.slice(0,24);
 if(ok.length)o.append(h('h2',{x:Object.keys(used).length?'함께 볼 링크':'찾은 링크'}),table(ok));
 if(r.pages.length){o.append(h('h2',{x:'프롬프트와 md 파일'}),h('div',{c:'pg'},r.pages.slice(0,8).map(function(p){return h('a',{href:p.u},[p.t,h('small',{x:p.k})])})))}
 /* 분야나 묶음 이름과 맞으면 그 목록으로 가는 길을 먼저 보인다 */
 var qn=q.replace(/\s/g,''),go=[];if(qn.length>1)D.cats.forEach(function(c){var m=(c[1]+'·'+c[4]).replace(/\s/g,'');if(m.split('·').some(function(w){return w===qn||w.indexOf(qn)===0})||m.indexOf(qn)===0)go.push([c[1],'/'+c[0]+'/',c[2].reduce(function(a,p){return a+p[1]},0)]);else c[2].forEach(function(p,k){if(p[0].replace(/\s/g,'').split('·').some(function(w){return w===qn||w.length>1&&w.indexOf(qn)===0||w.length>2&&qn.indexOf(w)===0}))go.push([c[1].split('·')[0]+' '+p[0],'/'+c[0]+'/#p'+(k+1),p[1]])})});
 if(go.length){n++;o.prepend(h('h2',{x:'맞는 분야'}),h('div',{c:'cat'},go.slice(0,6).map(function(g){return h('a',{href:g[1]},[g[0],h('span',{c:'num',x:String(g[2])})])})))}
 if(!n&&!r.pages.length)o.append(h('div',{c:'none'},[h('p',{x:hid?'찾은 링크 '+hid+'개가 조건에 맞지 않아 숨겨져 있습니다.':'"'+q+'"에 맞는 링크를 찾지 못했습니다. 하려는 일을 짧게 적어 보세요. 예: 등본 떼기'}),hid?h('button',{type:'button',c:'btn',x:'조건 풀고 보기',on:clearF}):h('a',{c:'btn',href:'https://bimil.site/contact/',x:'없는 사이트 알려주기'})]));
 note(n,hid)}
function note(n,hid){$('cnt').textContent=n+'개'+(hid?', 조건에 맞지 않아 숨긴 링크 '+hid+'개':'')}
/* ---------- 링크 사전: 가나다, 분야, 조건. 한 쪽씩만 그린다 ---------- */
var CH='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',X={k:'',c:-1,p:0},ord=null,sm=matchMedia('(max-width:699px)'),calm=matchMedia('(prefers-reduced-motion:reduce)');
function first(n){var c=n.charCodeAt(0)-0xAC00;if(c>=0&&c<11172){var x=CH[Math.floor(c/588)];return{'ㄲ':'ㄱ','ㄸ':'ㄷ','ㅃ':'ㅂ','ㅆ':'ㅅ','ㅉ':'ㅈ'}[x]||x}return/[a-z]/i.test(n[0])?'A':'0'}
function sorted(){if(!ord){var co=new Intl.Collator('ko');ord=D.links.slice().sort(function(a,b){var p=/^[가-힣]/.test(a.n),q=/^[가-힣]/.test(b.n);return p===q?co.compare(a.n,b.n):p?-1:1});ord.forEach(function(l){l.f=first(l.n)})}return ord}
function filt(dir){var o=$('all');if(!o)return;var on=F.O+F.F+F.N,ls=sorted().filter(function(l){return pass(l)&&(X.c<0||l.c.indexOf(X.c)>=0)&&(!X.k||(X.k==='A'?l.f==='A'||l.f==='0':l.f===X.k))}),z=sm.matches?10:20,m=Math.max(1,Math.ceil(ls.length/z));X.p=Math.min(X.p,m-1);
 var t=table(ls.slice(X.p*z,X.p*z+z));t.className='tb'+(dir&&!calm.matches?dir>0?' r':' l':'');o.replaceChildren(ls.length?t:h('div',{c:'none'},[h('p',{x:'이 조건에 맞는 링크가 없습니다.'}),h('button',{type:'button',c:'btn',x:'처음부터 보기',on:function(){X={k:'',c:-1,p:0};$('dc').value='-1';clearF()}})]));
 $('dn').textContent=ls.length+'곳';$('dp').hidden=m<2;$('dp').querySelector('p').textContent=(X.p+1)+' / '+m;$('dp').firstElementChild.disabled=!X.p;$('dp').lastElementChild.disabled=X.p>=m-1;
 $('dk').querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.k===X.k))});
 $('cnt').textContent=on?'맞는 링크 '+D.links.filter(pass).length+'개':'링크 '+D.links.length+'개'}
function turn(d){X.p+=d;filt(d);var y=$('spec').getBoundingClientRect().top,m=$('flt').getBoundingClientRect().bottom+8;if(y<m-300||y<0)scrollBy({top:y-m,behavior:calm.matches?'auto':'smooth'})}
function clearF(){F={O:0,F:0,N:0};document.querySelectorAll('[data-f]').forEach(function(b){b.setAttribute('aria-pressed','false')});show()}
/* ---------- 즐겨찾기, 최근 ---------- */
var hot=[];function row(u){var l=byU[u];return h('div',{c:'mi'},[h('a',{href:l.u,target:'_blank',rel:'noopener','data-u':l.u},[h('strong',{x:l.n}),h('em',{x:l.d})]),star(l)])}
function mine(){[['fv',fav.slice(0,20)],['rc',rec],['hot',hot]].forEach(function(p){var e=$(p[0]),m=e.querySelector('.mr');e.classList.toggle('has',!!p[1].length);m.replaceChildren.apply(m,p[1].map(row))});$('rcx').hidden=!rec.length;document.querySelectorAll('.st').forEach(function(b){b.setAttribute('aria-pressed',String(fav.indexOf(b.dataset.u)>=0))})}
document.addEventListener('click',function(e){var s=e.target.closest('.st'),a=e.target.closest('a[data-u]');if(s){var u=s.dataset.u,i=fav.indexOf(u);if(i>=0)fav.splice(i,1);else fav.unshift(u);fav=fav.slice(0,60);var ok=save(KF,fav);mine();toast(i>=0?'즐겨찾기에서 뺐습니다.':ok?'즐겨찾기에 추가했습니다.':'이 브라우저에서는 저장할 수 없어, 창을 닫으면 사라집니다.');if(!document.activeElement||document.activeElement===document.body){var b=document.querySelector('.st[data-u="'+u.replace(/["\\]/g,'\\$&')+'"]');if(b)b.focus({preventScroll:true})}}else if(a)seen(a.dataset.u)});
document.addEventListener('auxclick',function(e){var a=e.target.closest('a[data-u]');if(a&&e.button===1)seen(a.dataset.u)});
function seen(u){if(window.bimilHit)bimilHit(u);rec=[u].concat(rec.filter(function(x){return x!==u})).slice(0,8);save(KR,rec);setTimeout(mine,50)}
$('rcx').onclick=function(){rec=[];save(KR,rec);mine();toast('최근 본 링크를 지웠습니다.')};
/* ---------- 연결 ---------- */
var qt=0;$('q').addEventListener('input',function(e){clearTimeout(qt);qt=setTimeout(show,90)});$('clr').onclick=function(){$('q').value='';show();$('q').focus()};
$('sb').addEventListener('submit',function(e){e.preventDefault();clearTimeout(qt);show();var a=$('res').querySelector('a,summary');if(a)a.focus()});
document.querySelectorAll('[data-q]').forEach(function(b){b.onclick=function(){$('q').value=b.dataset.q;show();$('q').focus({preventScroll:true})}});
document.querySelectorAll('[data-f]').forEach(function(b){b.onclick=function(){var k=b.dataset.f;F[k]=F[k]?0:1;b.setAttribute('aria-pressed',String(!!F[k]));X.p=0;show();if(!$('q').value.trim()){var r=$('spec').getBoundingClientRect();if(r.top>innerHeight*.6||r.bottom<120)$('spec').scrollIntoView({block:'start',behavior:calm.matches?'auto':'smooth'})}}});
$('dk').addEventListener('click',function(e){var b=e.target.closest('button');if(b){X.k=b.dataset.k;X.p=0;filt(1)}});$('dc').addEventListener('change',function(){X.c=+this.value;X.p=0;filt(1)});$('dp').addEventListener('click',function(e){var b=e.target.closest('button');if(b)turn(+b.dataset.g)});sm.addEventListener('change',function(){if(!$('q').value.trim())filt()});
var tx=null;$('all').addEventListener('touchstart',function(e){tx=e.touches.length>1?null:[e.touches[0].clientX,e.touches[0].clientY]},{passive:true});$('all').addEventListener('touchend',function(e){if(!tx)return;var t=e.changedTouches[0],dx=t.clientX-tx[0],dy=t.clientY-tx[1];tx=null;if(Math.abs(dx)>64&&Math.abs(dx)>Math.abs(dy)*2){var b=dx<0?$('dp').lastElementChild:$('dp').firstElementChild;if(!b.disabled&&!$('dp').hidden)turn(dx<0?1:-1)}},{passive:true});
addEventListener('keydown',function(e){var t=e.target,i=t===$('q');if(e.key==='/'&&!i&&!/INPUT|TEXTAREA/.test(t.tagName)&&!e.ctrlKey&&!e.metaKey){e.preventDefault();$('q').focus();$('q').select()}else if(e.key==='Escape'&&(i||$('res').contains(t))&&$('q').value){$('q').value='';show();$('q').focus()}else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!$('res').hidden&&(i||$('res').contains(t))){var l=[].slice.call($('res').querySelectorAll('a')),n=l.indexOf(t.closest?t.closest('a'):null)+(e.key==='ArrowDown'?1:-1);if(!l.length)return;e.preventDefault();if(n<0)$('q').focus();else l[Math.min(n,l.length-1)].focus()}});
function fromHash(){var m=/^#q=(.*)$/.exec(location.hash),v='';if(!m)return;try{v=decodeURIComponent(m[1])}catch(e){}if(v!==$('q').value){$('q').value=v.slice(0,60);show()}}
function openWork(){var c=location.hash.slice(1),k=-1;D.cats.forEach(function(x,i){if(x[0]===c)k=i});if(k>=0||c==='table'){X.c=k;X.k='';X.p=0;$('dc').value=String(k);filt();$('spec').scrollIntoView({block:'start',behavior:'instant'})}
var m=/^#w\d+$/.test(location.hash)?document.getElementById(location.hash.slice(1)):null;if(m){m.open=true;requestAnimationFrame(function(){m.scrollIntoView({block:'start',behavior:'instant'})})}}
addEventListener('hashchange',fromHash);addEventListener('hashchange',openWork);
/* 작업 지시서의 완료 표시. 목록에 있는 단계만 받아들인다 */
var done=(function(){var o={};try{var a=JSON.parse(localStorage.getItem(KW)||'[]');if(Array.isArray(a))a.slice(0,400).forEach(function(k){if(typeof k==='string'&&document.querySelector('.wo input[value="'+k.replace(/["\\\\]/g,'')+'"]'))o[k]=1})}catch(e){}return o})();
function sync(){document.querySelectorAll('.wo>details').forEach(function(d){var a=[].slice.call(d.querySelectorAll('input')),n=0;a.forEach(function(i){i.checked=!!done[i.value];i.closest('li').classList.toggle('dn',i.checked);if(i.checked)n++});d.querySelector('summary em').textContent=(n?n+' / ':'')+a.length+'단계';d.querySelector('.wf button').hidden=!n})}
document.addEventListener('change',function(e){var i=e.target;if(!i.closest||!i.closest('.pr'))return;if(i.checked)done[i.value]=1;else delete done[i.value];if(!save(KW,Object.keys(done)))toast('이 브라우저에서는 저장할 수 없어, 창을 닫으면 사라집니다.');sync()});
document.addEventListener('click',function(e){var b=e.target.closest('.wf button');if(b){b.closest('details').querySelectorAll('input').forEach(function(i){delete done[i.value]});save(KW,Object.keys(done));sync();toast('완료 표시를 지웠습니다.')}});
/* 다른 지시서가 닫히며 화면이 밀려도, 방금 연 지시서의 제목이 보이게 한다 */
$('work').addEventListener('toggle',function(e){var d=e.target;if(!d.open||!d.closest('.wo'))return;requestAnimationFrame(function(){var y=d.getBoundingClientRect().top,b=$('flt').getBoundingClientRect().bottom;if(y<Math.max(0,b)||y>innerHeight-90)d.scrollIntoView({block:'start',behavior:'instant'})})},true);
sync();mine();filt();fromHash();openWork();fetch('/api/top').then(function(r){return r.ok?r.json():[]}).then(function(a){hot=a.filter(function(u){return Object.prototype.hasOwnProperty.call(byU,u)});if(hot.length){$('hot').hidden=false;mine()}}).catch(function(){});window.BIMIL={find:S.find,card:card,D:D};if($('q').value.trim()&&!/^#q=/.test(location.hash))show();setTimeout(function(){S.find('가')},300);
};


/* 자료를 화면이 그려진 뒤에 한 번만 받는다. 검색 칸을 누르면 바로 받는다 */
(function(){
'use strict';
var $=function(i){return document.getElementById(i)},sb=$('sb'),got=null,calm=matchMedia('(prefers-reduced-motion:reduce)');
function data(d){var L=d.l.map(function(x,i){return{id:i,n:x[0],u:'https://'+x[1],d:x[2],r:x[7]||'',b:x[3].split(''),ck:'ABX'[x[4]],a:x[5]||'',c:x[6],ckn:x[8]||'',v:x[9]?'N':'',why:x[10]||'',vn:'공식 안내로 확인하지 못했습니다'}});return{links:L,cats:d.c,intents:d.i.map(function(x){return{t:x[0],k:x[1],tip:x[2],l:x[3]}}),bundles:d.b.map(function(x){return{t:x[0],k:x[1],p:x[2],slug:x[3],s:x[4]}}),qa:d.q.map(function(x){return{t:x[0],a:x[1],k:x[2],l:x[3]}}),extra:{prompts:d.p,md:d.m}}}
function load(){return got||(got=fetch(sb.dataset.src).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(d){var D=data(d);BimilUI(D);document.body.classList.add('rdy');return D}).catch(function(){got=null;$('cnt').textContent='목록을 불러오지 못했습니다. 새로 고침해 주세요.';throw 0}))}
window.BimilLoad=load;
['focusin','pointerdown'].forEach(function(e){sb.addEventListener(e,function(){load().catch(function(){})},{once:true,passive:true})});
if(/^#./.test(location.hash))load().catch(function(){});else{var go=function(){(window.requestIdleCallback||function(f){setTimeout(f,200)})(function(){load().catch(function(){})},{timeout:1500})};if(document.readyState==='complete')go();else addEventListener('load',go)}
sb.addEventListener('submit',function(e){e.preventDefault()});
document.querySelectorAll('[data-q]').forEach(function(b){b.addEventListener('click',function(){if(!document.body.classList.contains('rdy')){$('q').value=b.dataset.q;load().catch(function(){})}})});
/* 분야 서랍: 누를 때 채운다 */
var map=$('map');
function h(t,a,k){var e=document.createElement(t);for(var n in a||{})if(n==='c')e.className=a[n];else if(n==='x')e.textContent=a[n];else e.setAttribute(n,a[n]);(k||[]).forEach(function(c){if(c)e.append(c)});return e}
function fill(t,D){var d=$(t.dataset.d),b=d.querySelector('.dp');if(b.firstChild)return;var i=-1;D.cats.forEach(function(c,k){if(c[0]===t.dataset.d.slice(2))i=k});var c=D.cats[i],top=c[3].map(function(k){return D.links[k]});
b.append(h('div',{c:'d2'},top.map(function(l){return h('a',{href:l.u,target:'_blank',rel:'noopener','data-u':l.u},[l.n,l.b.indexOf('O')>=0?h('small',{x:'공식'}):null])})),h('div',{c:'d3'},c[2].map(function(p,k){return h('a',{href:'/'+c[0]+'/#p'+(k+1)},[p[0],h('small',{x:p[1]+'곳'})])}).concat(h('a',{c:'all',href:'/'+c[0]+'/',x:c[1]+' 전체'}))))}
function near(e){var r=e.getBoundingClientRect(),b=$('flt').getBoundingClientRect().bottom+8,d=r.bottom>innerHeight?Math.min(r.bottom-innerHeight+14,r.top-Math.max(b,0)):r.top<b?r.top-b:0;if(d)scrollBy({top:d,behavior:calm.matches?'auto':'smooth'})}
function set(t,on){t.setAttribute('aria-expanded',String(on));$(t.dataset.d).classList.toggle('on',on)}
map.querySelectorAll('.mt').forEach(function(t){t.setAttribute('role','button');t.setAttribute('aria-expanded','false');t.setAttribute('aria-controls',t.dataset.d);
t.addEventListener('keydown',function(e){if(e.key===' '){e.preventDefault();t.click()}});
t.addEventListener('click',function(e){if(e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();load().then(function(D){fill(t,D);var on=t.getAttribute('aria-expanded')!=='true';map.querySelectorAll('.mt[aria-expanded=true]').forEach(function(x){if(x!==t)set(x,false)});requestAnimationFrame(function(){set(t,on);if(on)setTimeout(function(){near($(t.dataset.d))},calm.matches?0:260)})},function(){location.href=t.href})})});
document.addEventListener('pointerdown',function(e){var t=e.target.closest('.mt,.mg>summary,.qk a,.ex button,#go,.btn,.gl a,.cat a,.mo a,#flt button,.d2 a,.d3 a,.cho button,#dp button,.fg a');if(!t||calm.matches)return;t.classList.remove('hit');void t.offsetWidth;t.classList.add('hit');setTimeout(function(){t.classList.remove('hit')},420)},{passive:true});
})();
