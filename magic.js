// Праздничные анимации поверх страницы. Холст работает, только пока на нём что-то есть.
const magic=(()=>{
 const canvas=document.querySelector('#magic'),g=canvas.getContext('2d')
 const calm=matchMedia('(prefers-reduced-motion: reduce)')
 const gold=['#fff4c9','#ffd977','#ffb640'],snow=['#ffffff','#dcecff','#b9d7f7']
 let bits=[],ball=null,ride=null,frame=0,last=0,w=0,h=0,sheet=null,timer=0
 const ease=t=>t*t*(3-2*t)
 function wake(){
  if(frame)return
  w=innerWidth;h=innerHeight
  const r=Math.min(devicePixelRatio,1.5)
  canvas.width=w*r;canvas.height=h*r;g.setTransform(r,0,0,r,0,0)
  canvas.hidden=false;last=performance.now();frame=requestAnimationFrame(tick)
 }
 function burst(x,y,n,colors,{speed=230,fall=260,size=3,life=1.1,star=false,up=60}={}){
  if(calm.matches)return
  for(let i=0;i<n;i++){
   const a=Math.random()*Math.PI*2,v=speed*(.25+Math.random()*.75)
   bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-up,fall,r:size*(.45+Math.random()),c:colors[i%colors.length],t:0,life:life*(.6+Math.random()*.6),star})
  }
  wake()
 }
 function dot(p,a,g){
  g.globalAlpha=a;g.fillStyle=p.c;g.beginPath()
  if(p.star){
   const r=p.r*2.3*(.7+.3*Math.sin(p.t*17+p.r*9)),q=r*.2
   g.moveTo(p.x,p.y-r);g.lineTo(p.x+q,p.y-q);g.lineTo(p.x+r,p.y);g.lineTo(p.x+q,p.y+q)
   g.lineTo(p.x,p.y+r);g.lineTo(p.x-q,p.y+q);g.lineTo(p.x-r,p.y);g.lineTo(p.x-q,p.y-q)
  }else g.arc(p.x,p.y,p.r,0,7)
  g.fill()
 }
 function tick(t){
  const dt=Math.min(.05,(t-last)/1000);last=t
  g.globalAlpha=1;g.clearRect(0,0,w,h)
  bits=bits.filter(p=>(p.t+=dt)<p.life)
  for(const p of bits){
   p.vy+=p.fall*dt;p.vx*=1-1.3*dt;p.x+=p.vx*dt;p.y+=p.vy*dt
   dot(p,1-ease(p.t/p.life),g)
  }
  if(ball){
   const u=Math.min(1,(t-ball.start)/ball.span),r=ball.r*(1.7-.7*u)
   const x=ball.x+(ball.tx-ball.x)*u,y=ball.y+(ball.ty-ball.y)*u-Math.sin(u*Math.PI)*h*.14
   g.globalAlpha=1
   const shade=g.createRadialGradient(x-r*.3,y-r*.35,r*.1,x,y,r)
   shade.addColorStop(0,'#fff');shade.addColorStop(1,'#a9c6e8')
   g.fillStyle=shade;g.beginPath();g.arc(x,y,r,0,7);g.fill()
   if(Math.random()<.7)bits.push({x,y,vx:0,vy:20,fall:90,r:2,c:'#fff',t:0,life:.5})
   if(u===1){const hit=ball.hit;ball=null;hit()}
  }
  if(bits.length||ball)frame=requestAnimationFrame(tick)
  else{frame=0;canvas.hidden=true;canvas.width=canvas.height=1}
 }
 // На главной весь пролёт, включая искры, находится между фоном и ветвями.
 const sky=document.querySelector('#homeRide'),skyCtx=sky.getContext('2d')
 function harnessTeam(g,t,size){
  // Все точки крепления остаются в системе координат саней (320 × 320).
  g.save();g.scale(size/320,size/320)
  g.lineCap='round';g.lineJoin='round'
  function deer(i){
   const phase=t/665*2*Math.PI+i*1.83
   const x=-195-297*i+3*Math.sin(phase),y=169-12*Math.cos(phase)
   const pitch=.047*Math.sin(phase)
   // Пересчитываем крепления вместе с поворотом нагрудника.
   const c=Math.cos(pitch)*.92,s=Math.sin(pitch)*.92
   const loopX=x+26*c-30*s,loopY=y+26*s+30*c
   const frontX=x-39*c-29*s,frontY=y-39*s+29*c
   return {phase,x,y,pitch,loopX,loopY,frontX,frontY}
  }
  const lead=deer(1),wheel=deer(0)
  function ring(x,y){
   g.beginPath();g.arc(x,y,7,0,Math.PI*2)
   g.fillStyle='#572510';g.fill()
   g.lineWidth=4;g.strokeStyle='#c98531';g.stroke()
   g.beginPath();g.arc(x,y,7,3.1,5.88)
   g.lineWidth=3;g.strokeStyle='#fff0a3';g.stroke()
   g.beginPath();g.arc(x-1,y-1,2.4,0,Math.PI*2)
   g.fillStyle='#f6bc54';g.fill()
  }
  function trace(a,x,y,far){
   // Обе постромки натянуты при рывке и чуть провисают между скачками.
   const ax=a.loopX,ay=a.loopY
   const bow=Math.max(4,17-Math.abs(ay-y)*.27)+(far?25:0)
   g.beginPath();g.moveTo(ax,ay)
   g.quadraticCurveTo((ax+x)/2,(ay+y)/2+bow,x,y)
   g.lineWidth=far?4:9;g.strokeStyle=far?'#a16a37':'#3e160f';g.stroke()
   if(!far){
    g.lineWidth=6.5;g.strokeStyle='#eab058';g.stroke()
    g.lineWidth=3;g.strokeStyle='#8c2c18';g.stroke()
   }
  }
  function drawDeer(a){
   const {x,y,pitch,phase,loopX,loopY}=a
   g.save();g.translate(x,y);g.rotate(pitch);g.scale(.92,.92);g.translate(-129,-151)
   flyingDeer(g,sheet,phase)
   g.restore()
   // Продлеваем ремень от заклёпки на груди до кольца. Ближняя
   // постромка видна на боку, дальняя уходит за корпус.
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(loopX,loopY)
   g.lineWidth=9;g.strokeStyle='#6b2112';g.stroke()
   g.lineWidth=5;g.strokeStyle='#c73c26';g.stroke()
  }
  function straps(far){
   trace(lead,wheel.frontX,wheel.frontY,far)
   trace(wheel,50,182,far)
  }
  straps(true)
  drawDeer(lead)
  drawDeer(wheel)
  straps(false)
  ring(lead.loopX,lead.loopY)
  ring(wheel.loopX,wheel.loopY)
  ring(wheel.frontX,wheel.frontY)
  g.drawImage(sheet,0,0,320,320,0,0,320,320)
  ring(50,182)
  g.restore()
 }
 function drawRide(t){
  const u=Math.max(0,(t-ride.start)/ride.span)
  if(!homeOpen()||calm.matches||(u>=1&&!ride.trail.length)){
   sky.hidden=true;sky.width=sky.height=1;ride=null
   schedule(38000+Math.random()*20000);return
  }
  const w=sky.clientWidth,h=sky.clientHeight,g=skyCtx
  if(w!==ride.w||h!==ride.h){
   const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(4e6/Math.max(1,w*h)))
   sky.width=Math.round(w*ratio);sky.height=Math.round(h*ratio)
   g.setTransform(ratio,0,0,ratio,0,0)
   ride.w=w;ride.h=h;ride.trail=[]
  }
  const dt=Math.max(0,Math.min(.06,(t-ride.last)/1000))
  ride.last=t
  g.clearRect(0,0,w,h)
  ride.trail=ride.trail.filter(p=>(p.t+=dt)<p.life)
  for(const p of ride.trail){
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.fall*dt
   dot(p,1-ease(p.t/p.life),g)
  }
  requestAnimationFrame(drawRide)
  if(u>=1)return
  const mobile=w<800,size=mobile?Math.min(62,w*.126):Math.min(104,w*.092)
  const from=w+size*3.2,to=mobile?-size*4:w*.36
  const x=from+(to-from)*u,y=h*(mobile?.29:.25)-Math.sin(u*Math.PI*.8)*h*(mobile?.13:.15)+Math.sin(t/260)*3
  const alpha=Math.min(1,u*8,mobile?9:(1-u)*5)
  g.save();g.globalAlpha=alpha;g.translate(x,y);g.rotate(.07*Math.cos(u*Math.PI*.8))
  harnessTeam(g,t,size)
  g.restore()
  if(Math.random()<Math.min(1,dt*46))ride.trail.push({x:x+size*(.4+Math.random()*.6),y:y+size*.93,vx:26,vy:8,fall:34,r:1+Math.random()*1.7,c:gold[Math.floor(Math.random()*3)],t:0,life:1.7,star:Math.random()<.45})
 }
 const homeOpen=()=>!home.hidden&&!document.body.classList.contains('advent')&&!document.hidden
 function schedule(wait){
  clearTimeout(timer)
  timer=setTimeout(()=>{
   if(ride)return
   if(!homeOpen()||calm.matches||scrollY>80){schedule(6000);return}
   if(!sheet){sheet=new Image();sheet.onload=()=>schedule(0);sheet.src='art/sleigh.webp';return}
   const now=performance.now()
   sky.hidden=false
   ride={start:now,last:now,span:sky.clientWidth<800?7000:8500,trail:[]}
   requestAnimationFrame(drawRide)
  },wait)
 }
 schedule(2200)
 // Новые игрушки вылетают из карточки и садятся на ёлку.
 function toys(names,source){
  if(calm.matches||!source)return
  const from=source.getBoundingClientRect(),scene=document.querySelector('#scene').getBoundingClientRect()
  names.forEach(({src,filter},i)=>{
   const spots=[[470,520],[720,560],[586,780]],[px,py]=winter.position(...spots[i%3])
   const x=from.left+from.width*(.3+.2*i),y=from.top+20,tx=scene.left+px,ty=scene.top+py
   const toy=document.createElement('span');toy.className='flying-toy';toy.innerHTML=winter.icon(src,filter)
   document.body.append(toy)
   const at=(a,b,s,r)=>'translate('+(a-32)+'px,'+(b-32)+'px) scale('+s+') rotate('+r+'deg)'
   const top=Math.min(y,ty)-90
   toy.animate([
    {transform:at(x,y,.2,-40),opacity:0,easing:'cubic-bezier(.2,.8,.3,1)'},
    {transform:at(x+(tx-x)*.3,top,1.35,15),opacity:1,offset:.42,easing:'cubic-bezier(.6,0,.8,.5)'},
    {transform:at(tx,ty,.75,200),opacity:1}
   ],{duration:1050,delay:i*170,fill:'backwards'}).onfinish=()=>{toy.remove();burst(tx,ty,16,gold,{star:true,speed:150,size:2.6})}
  })
 }
 // Снежок за неверный ответ.
 function snowball(card){
  if(calm.matches||ball)return
  const r=card.getBoundingClientRect(),tx=r.left+r.width*(.55+Math.random()*.25),ty=Math.max(60,r.top+r.height*.22)
  w=innerWidth;h=innerHeight
  ball={x:w*.96,y:h*1.02,tx,ty,r:w<800?17:24,start:performance.now(),span:430,hit(){
   burst(tx,ty,46,snow,{speed:310,fall:620,size:4.6,life:.9})
   if(!card.isConnected)return
   card.animate([0,-7,5,-3,0].map((x,i)=>({transform:'translateX('+x+'px) rotate('+[0,-.6,.4,-.2,0][i]+'deg)'})),{duration:340})
   const splat=document.createElement('i');splat.className='splat';splat.style.left=tx-r.left+'px';splat.style.top=ty-r.top+'px'
   card.append(splat);splat.animate([{opacity:1,transform:'translate(-50%,-50%) scale(.5)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.12},{opacity:.9,transform:'translate(-50%,-38%) scale(1,1.12)',offset:.5},{opacity:0,transform:'translate(-50%,-5%) scale(.95,1.35)'}],{duration:1900}).onfinish=()=>splat.remove()
  }}
  wake()
 }
 function door(button){
  const r=button.getBoundingClientRect()
  burst(r.left+r.width/2,r.top+r.height/2,44,gold,{star:true,speed:260,fall:190,size:2.8,life:1.3})
 }
 function mandarin(){
  burst(innerWidth/2,innerHeight*.45,40,['#ff9b2f','#ffc14d','#6fae3b','#fff1c4'],{speed:420,fall:520,size:4,life:1.3,up:160})
 }
 return {toys,snowball,door,mandarin}
})()
