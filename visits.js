// Короткие появления по номеру открытой задачи. Между ними нет отрисовки.
const visits=(()=>{
 const layer=document.querySelector('#visitor'),g=layer.getContext('2d')
 const land=layer.parentElement,dialog=document.querySelector('#rules')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const image=new Image()
 let scene=null,task=0,demo=false,timer=0,frame=0,last=0,begin=0,side=1,inside=true
 const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
 function stop(){
  clearTimeout(timer);cancelAnimationFrame(frame);frame=0;timer=0
  layer.hidden=true
  if(layer.width>1)layer.width=layer.height=1
 }
 function available(){
  return task>=3&&task<=7&&scene&&inside&&!document.hidden&&!dialog.open
 }
 function schedule(first=false){
  stop()
  if(!available()||reduced.matches)return
  const gap=demo?(first?400:1050):first?18000+Math.random()*18000:60000+Math.random()*60000
  timer=setTimeout(()=>{
   if(!available())return
   if(demo&&!first)task=task===7?3:task<6?6:7
   play()
  },gap)
 }
 function play(){
  stop()
  if(!available()||!image.naturalWidth)return
  if(demo){
   document.querySelectorAll('[data-visit]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.visit===task)))
  }
  const {w,h}=scene
  const card=document.querySelector('#game .card,#visit-demo')
  scene.margin=Math.min(w*.532,card?.getBoundingClientRect().right||w*.49)
  side=-side
  const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(4e6/(w*h)))
  layer.width=Math.round(w*ratio);layer.height=Math.round(h*ratio)
  g.setTransform(layer.width/w,0,0,layer.height/h,0,0)
  layer.hidden=false
  layer.dataset.playing=task
  begin=performance.now();last=0
  frame=requestAnimationFrame(draw)
 }
 function draw(t){
  if(!available()){stop();return}
  const age=t-begin,span=task<6?2200:2350
  if(age>=span){schedule();return}
  frame=requestAnimationFrame(draw)
  if(t-last<1000/scene.fps-1)return
  last=t
  const u=Math.max(0,age/span)
  g.clearRect(0,0,scene.w,scene.h)
  g.save()
  if(task<6)run(u)
  else peek(u)
  g.restore()
 }
 // Персонаж проходит за заснеженными елями на дальнем плане.
 function run(u){
  const {w,h,cx,s,bw,bx}=scene
  const height=Math.min(h*.096,Math.max(33,w*.049))
  const left=w>=800
  const from=left?scene.margin-height*.22:Math.min(cx+325*s,w-height*2.35)
  const to=left?cx-475*s:w+height*.48
  const walk=side<0?1-u:u
  const x=from+(to-from)*walk
  const foot=h*(left?.766-.011*walk:.732+.012*walk)
  const steps=2*Math.max(3,Math.round((to-from)/height))
  const phase=u*steps
  const pose=[0,1,2,1][Math.floor(phase*2)%4]
  const lift=height*.10*Math.sin(phase*Math.PI)**2
  g.globalAlpha=.94*ease(u*10)*ease((1-u)*10)
  g.save()
  g.translate(x,foot);g.scale(side,1)
  g.fillStyle='#06163188';g.beginPath();g.ellipse(0,0,height*.36,height*.046,0,0,Math.PI*2);g.fill()
  g.fillStyle='#f0f9ffdd'
  for(let j=0;j<7;j++){
   const k=(phase+j/7)%1
   g.beginPath();g.arc(-height*(.18+k*.46),-height*(.025+Math.sin(k*Math.PI)*.13),1.25*(1-k),0,Math.PI*2);g.fill()
  }
  g.drawImage(image,pose*320,0,320,320,-height*.5,-height*.94-lift,height,height)
  g.restore()
  // Положение ветвей совпадает с пропорциями фона village.webp.
  g.globalAlpha=1
  g.globalCompositeOperation='destination-out'
  g.translate(bx,0);g.scale(bw/768,h/432)
  for(const [x,y,width,bottom] of [[422,232,18,292],[454,258,11,293],[748,184,26,318],[720,213,19,284]]){
   g.beginPath();g.moveTo(x,y)
   for(const direction of [1,-1]){
    for(let i=0;i<5;i++){
     const k=direction>0?i+1:5-i
     const edge=x+direction*width*(.28+.72*k/5),row=y+(bottom-y)*k/5
     if(direction>0){g.lineTo(edge,row);g.lineTo(edge-width*.28,row-4)}
     else{g.lineTo(edge+width*.28,row-4);g.lineTo(edge,row)}
    }
   }
   g.closePath();g.fillStyle='black';g.fill()
  }
 }
 function peek(u){
  const {snowAt}=scene,tree=task===7
  const dir=tree?(snowAt===0?1:snowAt===1?-1:side):-side
  paintPeek(g,image,scene,u,tree,dir)
 }
 function paintPeek(g,image,view,u,tree,dir){
  const {w,h,cx,top,s}=view,mobile=w<800
  // Линия глаз идёт вдоль края экрана или по склону заснеженной ветки.
  const size=tree?Math.min(s*565,w*.29):Math.min(h*.45,w*(mobile?.345:dir===1?.164:.215),297)
  const angle=tree?.435:1.104
  const out=ease(u/.265)*ease((1-u)/.25)
  const wink=ease((u-.425)/.045)*ease((.59-u)/.055)
  const reach=size*((tree?.052:.05)-.535*(1-out)-.009*wink)
  const edge=tree?cx+dir*318*s:dir===1?0:w
  const height=tree?top+367*s:h*(mobile||dir===1?.4:.37)
  const x=edge+dir*reach
  const y=height+(tree?size*.15*(1-out):0)+size*.006*wink
  g.translate(x,y)
  g.scale(dir*size/320,size/320)
  g.rotate(angle+.023*wink)
  g.translate(-197,-107)
  // Пряди у виска уходят за ветку. Одежда и варежки в кадр не попадают.
  g.beginPath()
  g.moveTo(84,0);g.lineTo(284,0);g.lineTo(284,115)
  g.bezierCurveTo(253,118,253,133,250,140)
  g.quadraticCurveTo(247,139,246,136)
  g.quadraticCurveTo(245,144,235,147)
  g.lineTo(237,143)
  g.quadraticCurveTo(231,151,226,151)
  g.quadraticCurveTo(220,154,213,167)
  g.lineTo(84,170);g.closePath();g.clip()
  g.drawImage(image,0,320,320,180,0,0,320,180)
  if(wink>0){
   // Меняется только один глаз, шапка и второй глаз остаются на месте.
   g.beginPath();g.ellipse(214,114,12.5,10,.33,0,Math.PI*2);g.clip()
   g.globalAlpha=wink
   g.drawImage(image,320+190,320+100,32,28,198,99,32,28)
  }
 }
 function observe(){
  const panel=document.querySelector('#visit-demo')
  const check=document.querySelector('#game:not([hidden]) #check')
  const n=panel?3:check?Number(check.dataset.task):0
  demo=!!panel
  stop();task=n
  if(task<3){task=0;return}
  if(task===6)side=-1
  if(!image.src)image.src='art/visits.webp'
  if(image.naturalWidth)schedule(true)
 }
 image.onload=()=>schedule(true)
 const resume=()=>schedule(true)
 new IntersectionObserver(([entry])=>{inside=entry.isIntersecting;resume()}).observe(land)
 document.addEventListener('visibilitychange',resume)
 reduced.addEventListener('change',resume)
 new MutationObserver(resume).observe(dialog,{attributes:true,attributeFilter:['open']})
 function layout(data){
  const wasReady=!!scene
  scene=data
  land.classList.toggle('has-visits',!!task&&!!data)
  if(!task||!data)return false
  land.style.setProperty('--forest-width',data.bw+'px')
  if(frame||(!wasReady&&image.naturalWidth))schedule(true)
  return true
 }
 function preview(){
  home.hidden=true;game.hidden=false
  document.body.classList.add('playing')
  state=decor.sample();state.decor.snowAt=null
  game.innerHTML='<article id="visit-demo"><div class="kicker"><i>✦</i> Примерка</div>'+
   '<h2>Где Дед Мороз?</h2><p>Здесь он появляется каждые несколько секунд. Выбери сцену, чтобы повторить её.</p>'+
   '<div class="visits-list">'+[[3,'В лесу','3–5'],[6,'У края экрана','6'],[7,'За ёлкой','7']].map(([n,name,label])=>
    '<button data-visit="'+n+'" aria-pressed="false"><span>'+label+'</span>'+name+'</button>').join('')+
   '</div><a class="primary" href="?preview=finale">Посмотреть салют →</a><a class="link" href="?preview=tree">К украшениям</a></article>'
  game.querySelectorAll('[data-visit]').forEach(btn=>btn.onclick=async()=>{
   task=+btn.dataset.visit
   if(!image.naturalWidth)await image.decode().catch(()=>{})
   if(!inside)land.scrollIntoView({block:'center'})
   play()
  })
  winter.show(6,state.decor)
 }
 return {observe,layout,preview,paintPeek}
})()
