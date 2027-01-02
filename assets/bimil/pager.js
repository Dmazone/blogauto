/* 전체 클릭 수: 링크 주소만 보낸다. 쿠키와 식별값은 만들지 않고, 같은 창에서 같은 링크는 한 번만 센다 */
window.bimilHit=function(u){try{var k='bh:'+u;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,1);navigator.sendBeacon('/api/hit',u)}catch(e){}};
/* 분야 페이지의 묶음 넘김. 스크립트가 없으면 모든 묶음이 차례로 보인다 */
(function(){
var pg=document.getElementById('pg');if(!pg)return;
var tabs=[].slice.call(pg.querySelectorAll('.gt a')),pp=[].slice.call(pg.querySelectorAll('.gp1')),box=pg.querySelector('.gb'),pf=pg.querySelector('.gf'),bt=pf.querySelectorAll('button'),calm=matchMedia('(prefers-reduced-motion:reduce)'),now=-1;
pg.classList.add('js');pf.hidden=false;pg.querySelector('.gt').setAttribute('role','tablist');
tabs.forEach(function(t,i){t.id='t'+(i+1);t.setAttribute('role','tab');t.setAttribute('aria-controls',pp[i].id);pp[i].setAttribute('role','tabpanel');pp[i].setAttribute('aria-labelledby',t.id);
t.addEventListener('click',function(e){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();go(i,1)});
t.addEventListener('keydown',function(e){var d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(e.key===' '){e.preventDefault();go(i,1)}if(d){e.preventDefault();go((i+d+tabs.length)%tabs.length,1);tabs[now].focus()}})});
var sm=matchMedia('(max-width:699px)');
pg.querySelectorAll('.gm').forEach(function(b){function set(){var k=sm.matches?8:12,r=b.dataset.n-k;b.hidden=r<1;b.textContent=r+'곳 더 보기'}set();sm.addEventListener('change',set);b.addEventListener('click',function(){var p=b.parentNode,n=p.querySelectorAll('.lk')[sm.matches?8:12];p.classList.add('all');if(n)n.querySelector('a').focus({preventScroll:true})})});
function go(i,save,back){if(i===now||!pp[i])return;var d=i>now?1:-1,first=now<0;now=i;
tabs.forEach(function(t,k){t.setAttribute('aria-selected',String(k===i));t.tabIndex=k===i?0:-1});
pp.forEach(function(p,k){p.classList.toggle('on',k===i);p.classList.remove('r','l');p.hidden=k!==i});
if(!first&&!calm.matches){void pp[i].offsetWidth;pp[i].classList.add(d>0?'r':'l')}
pf.querySelector('p').textContent=(i+1)+' / '+pp.length;
[[bt[0],i-1],[bt[1],i+1]].forEach(function(x){var t=tabs[x[1]];x[0].disabled=!t;x[0].querySelector('b').textContent=t?t.querySelector('b').textContent:''});
if(save)history.replaceState(history.state,'','#p'+(i+1));
if(back){var y=pg.getBoundingClientRect().top,m=innerWidth>699?64:10;if(y<m)scrollBy({top:y-m,behavior:calm.matches?'auto':'smooth'})}}
bt.forEach(function(b){b.addEventListener('click',function(){go(now+ +b.dataset.g,1,1)})});
/* 손가락으로 옆으로 밀기 */
var x0,y0;box.addEventListener('touchstart',function(e){var t=e.touches[0];x0=e.touches.length>1?null:t.clientX;y0=t.clientY},{passive:true});
box.addEventListener('touchend',function(e){if(x0==null)return;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;if(Math.abs(dx)>64&&Math.abs(dx)>Math.abs(dy)*2)go(now+(dx<0?1:-1),1,1)},{passive:true});
function hash(){var m=/^#p(\d+)$/.exec(location.hash);if(m&&pp[m[1]-1]){go(m[1]-1);return true}}
addEventListener('hashchange',hash);if(!hash())go(0);
document.addEventListener('pointerdown',function(e){var t=e.target.closest('.gt a,.gf button,.gm');if(!t||calm.matches)return;t.classList.remove('hit');void t.offsetWidth;t.classList.add('hit');setTimeout(function(){t.classList.remove('hit')},420)},{passive:true});
})();

/* 별표와 최근 본 링크: 이 기기에만 저장. 첫 화면과 같은 칸을 쓴다 */
(function(){
var KF='bimil.fav',KR='bimil.recent',calm=matchMedia('(prefers-reduced-motion:reduce)');
function get(k){try{var a=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(a)?a.filter(function(x){return typeof x==='string'}):[]}catch(e){return[]}}
function put(k,a){try{localStorage.setItem(k,JSON.stringify(a));return true}catch(e){return false}}
var fav=get(KF),S='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.2-5.7 3.2 1.2-6.4L2.8 9.7l6.4-.8z"/></svg>',t=document.createElement('div'),tm;t.id='toast';t.setAttribute('role','status');t.hidden=true;document.body.append(t);
function say(x){t.textContent=x;t.hidden=false;clearTimeout(tm);tm=setTimeout(function(){t.hidden=true},2200)}
var mk=function(l){var a=l.querySelector('a'),b=document.createElement('button');b.type='button';b.className='st';b.dataset.u=a.dataset.u;b.setAttribute('aria-pressed',String(fav.indexOf(a.dataset.u)>=0));b.setAttribute('aria-label',l.querySelector('strong').textContent+' 즐겨찾기');b.innerHTML=S;l.append(b)};
/* 보이는 묶음부터 만들고 나머지는 조금씩 나눠 만든다 */
var rest=[].slice.call(document.querySelectorAll('.pl .lk')),idle=window.requestIdleCallback||function(f){setTimeout(f,60)};function more(){rest.splice(0,20).forEach(mk);if(rest.length)idle(more)}rest=rest.filter(function(l){var g=l.closest('.gp1');if(g&&!g.classList.contains('on'))return true;mk(l)});if(rest.length)idle(more);
document.addEventListener('click',function(e){var b=e.target.closest('.st'),a=e.target.closest('a[data-u]');if(b){fav=get(KF);var u=b.dataset.u,i=fav.indexOf(u);if(i>=0)fav.splice(i,1);else fav.unshift(u);var ok=put(KF,fav.slice(0,60));document.querySelectorAll('.st').forEach(function(x){if(x.dataset.u===u)x.setAttribute('aria-pressed',String(i<0))});say(!ok?'이 브라우저에서는 저장할 수 없습니다.':i>=0?'즐겨찾기에서 뺐습니다.':'즐겨찾기에 추가했습니다. 첫 화면의 내 링크에서 볼 수 있습니다.')}else if(a)seen(a.dataset.u)});
document.addEventListener('auxclick',function(e){var a=e.target.closest('a[data-u]');if(a&&e.button===1)seen(a.dataset.u)});
function seen(u){put(KR,[u].concat(get(KR).filter(function(x){return x!==u})).slice(0,8));if(window.bimilHit)bimilHit(u)}
})();
