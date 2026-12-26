// Координаты украшений и опорных веток заданы в пикселях исходной ёлки.
const winter = (() => {
 const scene=document.querySelector('#scene'),air=document.querySelector('#air')
 const c=scene.getContext('2d'),fx=air.getContext('2d')
 // Одна графика для всех: снег, 30 кадров и чёткость, которую тянут школьные ноутбуки.
 const mode={density:0.10,pixelRatio:1.5,fps:30,rays:24}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let level=7,playing=false,ready=false,w=0,h=0,scale,x0,y0
 let flakes=[],lamps=[],start=null,frame=0,last=0,visible=true
 let look=null,editing=false,extrasRequested=false
 let manualReplay=false,onFinish=null
 let moving=null,pendant=null,ending=false,elapsed=0,frostLoad=null,frostReady=false
 const images={}
 const loadImage=name=>new Promise(resolve=>{
  const img=new Image()
  img.onload=()=>{images[name]=img;resolve()}
  img.onerror=()=>{console.warn('Не загрузилась графика',name);resolve()}
  img.src='art/'+name+'.webp'
 })
 const loaded=['village','tree','toys','mandarin'].map(loadImage)
 const {icon,dot,glow,local,box,sprites,extras,draw}=createTreePainter(c,images,swing,
  (x,y,color)=>lamps.push([x0+x*scale,y0+y*scale,color]))
 // Качается только что повешенная игрушка. Холст с лесом остаётся неподвижным.
 function swing(name,x,y,width,angle,filter){
  const src=sprites[name]||extras[name]
  const el=document.createElement('span')
  const size=width*scale*Math.max(1,src[3]/src[2])
  el.className='pendant'
  el.style.setProperty('--size',size+'px')
  el.style.left=(x0+x*scale-size/2)+'px'
  el.style.top=(y0+y*scale-(size-width*scale*src[3]/src[2])/2)+'px'
  el.innerHTML=icon(name,filter)
  scene.parentElement.append(el)
  pendant=el
  const animation=el.animate([-.29,.17,-.085,.04,0].map(delta=>({transform:'rotate('+(angle+delta)+'rad)'})),{duration:690,easing:'ease-out'})
  animation.onfinish=()=>{if(pendant===el)paint(false)}
 }
 // Мандарины за календарь и за задачи из добавки лежат на снегу перед подарками.
 const heap=[[455,1322],[722,1330],[590,1352],[330,1342],[852,1346],[655,1372],[520,1374],[205,1322],[975,1326],[398,1372],[790,1378],[270,1368],[915,1374],[590,1392],[130,1350],[1050,1350],[1120,1330],[60,1330],[180,1390],[1010,1392],[340,1398],[860,1398],[460,1398],[720,1400],[1090,1384],[100,1388]]
 function harvest(){
  if(typeof calendar==='undefined'||!images.mandarin)return
  const n=calendar.mandarins(),img=images.mandarin,size=88
  for(const [x,y] of heap.slice(0,n).sort((a,b)=>a[1]-b[1])){
   local(x,y+size*.36,()=>{c.scale(1,.22);glow(0,0,58,'#061430d0')})
   c.drawImage(img,x-size/2,y-size/2,size,size*img.height/img.width)
  }
 }
 function paint(updateTargets=true){
  if(!ready||!w||!h)return
  pendant?.remove();pendant=null
  lamps=[]
  const mobile=w<800
  if(ending){
   visits.layout(null)
   c.clearRect(0,0,w,h)
   const top=mobile?18:document.querySelector('header').offsetHeight-5
   const bottom=h*.89
   const hasSnow=look.snowAt!=null
   scale=Math.min(w*(mobile ? .95 : .578)/(hasSnow?2440:2010),(bottom-top)*.755/1380)
   const center=w*(mobile ? .5 : .695)+(hasSnow?(look.snowAt===0?-49:49):330)*scale
   x0=center-586*scale;y0=bottom-1295*scale
   local(x0,y0,()=>{draw(level,look,moving,look&&state?.decor===look?availableToys():undefined);harvest()},scale)
   finale.layout(w,h,look,scale,center,bottom,top)
   return
  }
  const bw=Math.max(w,h*1.45),bx=(w-bw)*(mobile ? .88 : .92)
  const hasSnow=level>=5&&look?.snowAt!=null
  const maxWidth=w*(hasSnow ? (mobile ? .96 : .395) : mobile ? (editing ? .82 : .79) : playing ? .34 : .445)
  // В игре холст и место под кнопками зависят от окна, а не от длины условия.
  const header=document.querySelector('header').offsetHeight
  const tools=playing&&!mobile&&!editing&&document.querySelector('.tree-actions')
  const limit=tools&&tools.offsetHeight?tools.getBoundingClientRect().top-18:h
  const base=mobile?h*.90:playing?Math.min(h*.826,h-94,limit/1.065):h*.896
  const maxHeight=mobile ? h*.79 : playing?Math.max(1,Math.min(h*.695,base-header-8)):base-header+8
  scale=Math.min(maxWidth/(hasSnow?1720:1173),maxHeight/1380)
  const center=586+(hasSnow?(look.snowAt===0?-270:270):0)
  x0=w*(mobile ? .5 : playing ? .767 : .728)-center*scale
  y0=base-1295*scale
  if(!playing)scene.parentElement.style.setProperty('--forest-width',bw+'px')
  if(visits.layout({w,h,cx:x0+586*scale,s:scale,top:y0,bw,bx,snowAt:look?.snowAt,fps:Math.min(30,mode.fps)})||!playing){
   c.clearRect(0,0,w,h)
  }else{
   box(0,0,w,h,'#071730')
   if(images.village)c.drawImage(images.village,bx,0,bw,h)
  }
  local(x0,y0,()=>{draw(level,look,moving,look&&state?.decor===look?availableToys():undefined,editing&&studio.previewStar());harvest()},scale)
  moving=null
  if(editing&&updateTargets)studio.targets()
 }
 function resize(){
  const rect=scene.getBoundingClientRect()
  w=rect.width;h=rect.height
  if(!w||!h)return
  for(const canvas of [scene,air]){
   const ratio=Math.min(devicePixelRatio,canvas===scene?mode.pixelRatio:1,Math.sqrt(4e6/(w*h)))
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
   canvas.getContext('2d').setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  }
  flakes=Array.from({length:Math.min(320,Math.round(w*mode.density))},()=>({
   x:Math.random()*w,y:Math.random()*h,r:.55+Math.random()*1.7,a:.26+Math.random()*.61
  }))
  paint();restart()
 }
 function drawFinal(t){
  if(start!==null){
   if(finale.loading()){start=t;return}
   elapsed=Math.min(finale.duration,Math.max(0,t-start))
   if(elapsed>=finale.duration)start=null
  }
  finale.draw(fx,elapsed,images.frost,mode.rays)
  // Привязка к нарисованному кадру учитывает паузу в другой вкладке и загрузку саней.
  if(onFinish&&elapsed>=finale.duration){
   const done=onFinish
   onFinish=null
   done()
  }
 }
 function animate(t){
  frame=0
  const fps=ending&&start!==null&&finale.flying&&elapsed<finale.approachEnd?60:mode.fps
  if(t-last>=1000/fps-1){
   const dt=Math.min(.09,(t-last)/1000);last=t
   fx.clearRect(0,0,w,h)
   const wind=(7-level)/7
   if(!reduced.matches)for(let i=0;i<flakes.length*(.48+.52*wind);i++){
    const f=flakes[i];f.y=(f.y+dt*f.r*(18+22*wind))%h
    f.x=(w+f.x+dt*f.r*(Math.sin(t/1450+f.a*5)*11+wind*62))%w
    dot(f.x,f.y,f.r,'rgba(248,252,255,'+f.a+')',f.r,fx)
   }
   if(flakes.length)for(let i=0;i<lamps.length;i+=3){
    const [x,y,color]=lamps[i]
    fx.globalAlpha=.5+.46*Math.sin(t/550+i*7)
    glow(x,y,53*scale,color+'77',fx);fx.globalAlpha=1
   }
   if(ending)drawFinal(t)
  }
  schedule()
 }
 function schedule(){
  if(!frame&&ready&&visible&&!document.hidden&&((!reduced.matches&&(flakes.length||start!==null))||(manualReplay&&start!==null)))frame=requestAnimationFrame(animate)
 }
 function restart(){
  cancelAnimationFrame(frame);frame=0;last=0
  fx.clearRect(0,0,w,h)
  if(ending&&ready&&w&&h){
   if(reduced.matches&&!manualReplay){start=null;elapsed=finale.duration}
   // После паузы продолжаем с последнего показанного кадра.
   const now=performance.now()
   if(start!==null)start=now-elapsed
   drawFinal(now)
  }
  schedule()
 }
 document.addEventListener('visibilitychange',restart)
 reduced.addEventListener('change',restart)
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;restart()}).observe(scene)
 new ResizeObserver(resize).observe(scene)
 Promise.all(loaded).then(()=>{ready=true;resize()})
 return {icon,
  move(item){if(!reduced.matches)moving=item},
  position(x,y){return [x0+x*scale,y0+y*scale,scale]},
  show(n,design=null,open=false,still=false,replay=false,finished=null){
  visits.observe()
  manualReplay=replay
  const active=document.body.classList.contains('playing')
  if(active&&!extrasRequested){
   extrasRequested=true
   loadImage('extras').then(()=>{paint();restart()})
  }
  const wasEnding=ending
  ending=active&&!open&&document.body.classList.contains('celebrating')
  onFinish=ending?finished:null
  if(wasEnding&&!ending)finale.clear()
  if(active&&(ending||n>=6)&&!open&&!frostLoad){
   frostLoad=loadImage('frost').then(()=>{
    frostReady=true
    if(ending&&start===null&&elapsed===0)start=performance.now()
    if(ending)restart()
   })
  }
  look=design;editing=open
  level=n;playing=active
  start=null;elapsed=0
  paint()
  if(ending){
   if(still)elapsed=finale.duration
   else if(images.frost||frostReady)start=performance.now()
  }
  restart()
 }}
})()
