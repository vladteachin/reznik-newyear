// Большие анимации: ёлка из огоньков, табло до Нового года, веер прогнозов.
const show=(()=>{
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 // Огоньки слетаются со всего экрана в ёлку, она крутится и рассыпается. Клик пропускает.
 function tree(){
  if(calm())return Promise.resolve()
  return new Promise(done=>{
   const canvas=document.createElement('canvas');canvas.id='swirl';canvas.setAttribute('aria-hidden','true');document.body.append(canvas)
   const g=canvas.getContext('2d'),r=Math.min(devicePixelRatio,1.5),w=innerWidth,h=innerHeight
   canvas.width=w*r;canvas.height=h*r;g.scale(r,r)
   const size=Math.min(h*.72,w*1.05),colors=['255,214,120','255,246,220','96,214,160','60,170,110','255,110,95','130,190,255']
   // Заранее нарисованные блики быстрее, чем градиент на каждую точку.
   const glows=colors.map(c=>{const s=document.createElement('canvas');s.width=s.height=32;const x=s.getContext('2d'),l=x.createRadialGradient(16,16,0,16,16,16);l.addColorStop(0,'rgba(255,255,255,1)');l.addColorStop(.2,'rgba('+c+',.95)');l.addColorStop(.5,'rgba('+c+',.25)');l.addColorStop(1,'rgba('+c+',0)');x.fillStyle=l;x.fillRect(0,0,32,32);return s})
   const count=w<800?900:1700,dots=Array.from({length:count},(_,i)=>{
    const spiral=i%3===0,v=spiral?i/count:Math.pow(Math.random(),.62),tier=.78+.22*(1-(v*4.2%1))
    const a=spiral?v*Math.PI*2*6.5:Math.random()*Math.PI*2,rad=(spiral?.335:.32*tier*Math.sqrt(.35+.65*Math.random()))*v
    const far=Math.random()*Math.PI*2
    return {x:Math.cos(a)*rad,y:v*.92-.46,z:Math.sin(a)*rad,sx:Math.cos(far)*w*(.5+Math.random()*.5),sy:Math.sin(far)*h*(.5+Math.random()*.5),
     late:Math.random()*.35,c:spiral?i%2:2+(Math.random()<.82?i%2:2+i%2),s:spiral?1.5:1,ph:Math.random()*6.3}
   })
   const star=Array.from({length:70},(_,i)=>{const a=i/70*Math.PI*2,k=Math.abs((i/7)%2-1);return {a,k:.021+.03*k}})
   const start=performance.now(),total=4300
   let over=false
   const finish=()=>{if(over)return;over=true;removeEventListener('keydown',finish);canvas.remove();done()}
   canvas.onclick=finish;addEventListener('keydown',finish)
   setTimeout(finish,total+1500)
   function step(now){
    if(over)return
    const t=now-start;if(t>=total)return finish()
    const out=Math.max(0,(t-3500)/800)
    g.globalCompositeOperation='source-over';g.globalAlpha=1
    g.clearRect(0,0,w,h);g.fillStyle='rgba(4,12,30,'+Math.min(.93,t/350)*(1-out)+')';g.fillRect(0,0,w,h)
    g.globalCompositeOperation='lighter'
    const spin=t/900,cs=Math.cos(spin),sn=Math.sin(spin),cx=w/2,cy=h*.53
    for(const d of dots){
     const p=Math.max(0,Math.min(1,(t/1700-d.late)/.65)),e=1-Math.pow(1-p,4)
     const x=d.x*cs-d.z*sn,z=d.x*sn+d.z*cs,deep=1/(1.25-z),boom=1+out*out*3.5
     const px=cx+(d.sx*(1-e)+x*size*deep*1.15*e)*boom,py=cy+(d.sy*(1-e)+(d.y+z*.12)*size*e)*(1+out*out*1.4)
     const q=d.s*(3.5+size*.0095*deep)*(1-out*.5)
     g.globalAlpha=Math.min(1,t/300)*(.45+.55*Math.sin(t/190+d.ph)**2)*(z>0?1:.6)*(1-out)
     g.drawImage(glows[d.c],px-q,py-q,q*2,q*2)
    }
    const shine=Math.max(0,Math.min(1,(t-1700)/350))*(1-out)
    if(shine){
     const sy=cy-size*.5,q=size*.13*(1+.12*Math.sin(t/110))
     g.globalAlpha=shine*.75;g.drawImage(glows[0],cx-q,sy-q,q*2,q*2)
     g.globalAlpha=shine;for(const s of star){const x=cx+Math.sin(s.a)*s.k*size*1.1,y=sy-Math.cos(s.a)*s.k*size*1.1;g.drawImage(glows[1],x-4,y-4,8,8)}
    }
    requestAnimationFrame(step)
   }
   requestAnimationFrame(step)
  })
 }
 // Перекидное табло
 const midnight=new Date(2027,0,1).getTime()
 function countdown(host){
  const word=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c
  host.innerHTML='<span class="until">До Нового года</span><span class="flaps" aria-hidden="true">'+['d','h','m','s'].map(k=>'<span class="unit" data-k="'+k+'"><span class="pair"><i></i><i></i></span><small></small></span>').join('')+'</span>'
  let timer
  function set(cell,v){
   if(cell.dataset.v===v)return
   const old=cell.dataset.v;cell.dataset.v=v
   cell.innerHTML='<b>'+v+'</b>'+(old!==undefined&&!calm()?'<b class="flip" data-old="'+old+'" data-new="'+v+'"></b>':'')
  }
  function step(){
   if(!host.isConnected){clearInterval(timer);return}
   const left=Math.floor((midnight-Date.now())/1000)
   if(left<=0){clearInterval(timer);host.innerHTML='<span class="until">С Новым годом!</span>';return}
   const d=Math.floor(left/86400),hh=Math.floor(left/3600)%24,m=Math.floor(left/60)%60,s=left%60
   const labels={d:[d,word(d,'день','дня','дней')],h:[hh,word(hh,'час','часа','часов')],m:[m,word(m,'минута','минуты','минут')],s:[s,word(s,'секунда','секунды','секунд')]}
   host.querySelectorAll('.unit').forEach(u=>{const [n,text]=labels[u.dataset.k],v=String(n).padStart(2,'0'),c=u.querySelectorAll('i');set(c[0],v[0]);set(c[1],v[1]);u.querySelector('small').textContent=text})
  }
  step();timer=setInterval(step,1000)
 }
 // Веер открытых прогнозов: тянуть, стрелки, клик по боковой карточке.
 function fan(host,cards,first){
  host.innerHTML='<div class="fan" tabindex="0" role="group" aria-label="Открытые прогнозы, листай стрелками">'+cards.map((c,i)=>'<article class="leaflet" data-n="'+i+'"><img src="'+c.img+'" alt="" draggable="false"><div><h3>'+c.title+'</h3><p>'+c.text+'</p></div></article>').join('')+'</div>'
  const box=host.firstChild,items=[...box.children]
  let pos=first,target=first,drag=null,frame=0
  const clamp=v=>Math.max(0,Math.min(items.length-1,v))
  function paint(){
   const step=items[0].offsetWidth*.66
   items.forEach((el,i)=>{
    const o=i-pos,a=Math.abs(o)
    el.style.transform='translate(-50%,-50%) translateX('+o*step+'px) translateZ('+-a*150+'px) rotateY('+Math.max(-60,Math.min(60,-o*34))+'deg)'
    el.style.opacity=Math.max(0,1.15-a*.32);el.style.zIndex=50-Math.round(a*10);el.style.filter='brightness('+Math.max(.35,1-a*.28)+')'
    el.style.visibility=a>3.4?'hidden':'visible';el.setAttribute('aria-hidden',String(Math.round(pos)!==i))
   })
  }
  function run(){
   frame=0;if(!box.isConnected)return
   if(!drag){pos=calm()?target:pos+(target-pos)*.15;if(Math.abs(target-pos)<.002)pos=target}
   paint();if(drag||pos!==target)frame=requestAnimationFrame(run)
  }
  const go=n=>{target=clamp(n);if(!frame)frame=requestAnimationFrame(run)}
  box.onkeydown=e=>{const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(k){e.preventDefault();go(Math.round(target)+k)}}
  box.onpointerdown=e=>{drag={x:e.clientX,from:pos,moved:false,hit:e.target.closest('.leaflet')};box.setPointerCapture(e.pointerId);if(!frame)frame=requestAnimationFrame(run)}
  box.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>6)drag.moved=true;pos=target=clamp(drag.from-dx/(items[0].offsetWidth*.66))}
  const end=()=>{if(!drag)return;const d=drag;drag=null;go(d.moved||!d.hit?Math.round(pos):+d.hit.dataset.n)}
  box.onpointerup=box.onpointercancel=end
  new ResizeObserver(paint).observe(box);paint()
 }
 return {tree,countdown,fan}
})()
