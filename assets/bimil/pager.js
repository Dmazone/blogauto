/* 분야 페이지의 묶음 넘김. 스크립트가 없으면 모든 묶음이 차례로 보인다 */
(function(){
var pg=document.getElementById('pg');if(!pg)return;
var tabs=[].slice.call(pg.querySelectorAll('.gt a')),pp=[].slice.call(pg.querySelectorAll('.gp1')),box=pg.querySelector('.gb'),pf=pg.querySelector('.gf'),bt=pf.querySelectorAll('button'),calm=matchMedia('(prefers-reduced-motion:reduce)'),now=-1;
pg.classList.add('js');pf.hidden=false;pg.querySelector('.gt').setAttribute('role','tablist');
tabs.forEach(function(t,i){t.id='t'+(i+1);t.setAttribute('role','tab');t.setAttribute('aria-controls',pp[i].id);pp[i].setAttribute('role','tabpanel');pp[i].setAttribute('aria-labelledby',t.id);
t.addEventListener('click',function(e){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();go(i,1)});
t.addEventListener('keydown',function(e){var d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(e.key===' '){e.preventDefault();go(i,1)}if(d){e.preventDefault();go((i+d+tabs.length)%tabs.length,1);tabs[now].focus()}})});
var sm=matchMedia('(max-width:699px)');
pg.querySelectorAll('.gm').forEach(function(b){function set(){var k=sm.matches?8:20,r=b.dataset.n-k;b.hidden=r<1;b.textContent=r+'곳 더 보기'}set();sm.addEventListener('change',set);b.addEventListener('click',function(){var p=b.parentNode,n=p.querySelectorAll('.lk')[sm.matches?8:20];p.classList.add('all');if(n)n.querySelector('a').focus({preventScroll:true})})});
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
