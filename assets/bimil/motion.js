/* 움직임: 화면 아래쪽 칸이 들어올 때 한 번 떠오른다. 스크립트가 없거나 '동작 줄이기'면 처음부터 그대로 보인다 */
(function(){
var calm=matchMedia('(prefers-reduced-motion:reduce)');if(calm.matches||!('IntersectionObserver' in window)||!Element.prototype.animate)return;
var E='cubic-bezier(.16,1,.3,1)',Q='#home>section>h2,#home>section>.sub,#stat dl>div,#stat .hi,.qk a,.mg,#work .wo>details,.gl a,.my>div,.dk,.mo,.ab h2,.ab .g2>div,main .w>section>h2,.jobs>div,.when>div,.can>div,.fl li,.rd>div,.care,.wk2 a,.nb .cat a,.pn a,.ask,.prose>h2,.prose>table,.prose>blockquote,.ft>*';
var run=function(x,i){if(!x.classList.contains('pre'))return;x.classList.remove('pre');var t=/^H2$/.test(x.tagName);
x.animate([{opacity:0,transform:t?'translateY(64px)':'translateY(44px) scale(.975)'},{opacity:1,transform:'none'}],{duration:t?1100:900,easing:E,delay:Math.min(i,7)*70,fill:'backwards'});
var n=x.querySelector('[data-n]');if(n)count(n);var a=x.querySelectorAll('.ic .a');for(var k=0;k<a.length;k++)a[k].animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:1100,delay:260+i*70,easing:'ease-out',fill:'backwards'})};
function count(n){var v=+n.textContent,t0=0;if(!v)return;n.style.minWidth=n.offsetWidth+'px';(function f(t){t0=t0||t;var p=Math.min(1,(t-t0)/1400);n.textContent=Math.round(v*(1-Math.pow(1-p,4)));if(p<1)requestAnimationFrame(f);else n.style.minWidth=''})(performance.now())}
var io=new IntersectionObserver(function(es){es.filter(function(e){return e.isIntersecting||e.boundingClientRect.top<0&&e.boundingClientRect.height}).forEach(function(e,i){io.unobserve(e.target);run(e.target,i)})},{rootMargin:'0px 0px -7% 0px'});
var H=innerHeight,all=[].filter.call(document.querySelectorAll(Q),function(x){return x.getBoundingClientRect().top>H*.96});
all.forEach(function(x){x.classList.add('pre')});all.forEach(function(x){io.observe(x)});
/* 인쇄할 때, 그리고 오래 머물러도 빈 칸이 남지 않게 */
function open(){all.forEach(function(x){if(x.classList.contains('pre')){x.classList.remove('pre');io.unobserve(x)}})}
addEventListener('beforeprint',open);var tm=setTimeout(open,15000);addEventListener('scroll',function(){clearTimeout(tm)},{once:true,passive:true});
/* 첫 화면 바탕: 손가락이나 마우스 둘레의 격자가 밝아진다 */
var h=document.querySelector('.hero'),g=h&&h.querySelector('.hg');if(g&&matchMedia('(hover:hover)').matches){var w=0;h.addEventListener('pointermove',function(e){if(w)return;w=requestAnimationFrame(function(){w=0;var r=h.getBoundingClientRect();g.style.setProperty('--x',e.clientX-r.left+'px');g.style.setProperty('--y',e.clientY-r.top+'px');g.classList.add('on')})},{passive:true});h.addEventListener('pointerleave',function(){g.classList.remove('on')})}
/* 보이지 않을 때는 흐르는 이름을 멈춘다 */
var q=document.querySelector('.mq');if(q)new IntersectionObserver(function(e){q.classList.toggle('off',!e[0].isIntersecting)}).observe(q);
})();
