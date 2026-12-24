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
 let manualReplay=false
 let moving=null,pendant=null,ending=false,elapsed=0,frostLoad=null
 const images={}
 const loadImage=name=>new Promise(resolve=>{
  const img=new Image()
  img.onload=()=>{images[name]=img;resolve()}
  img.onerror=()=>{console.warn('Не загрузилась графика',name);resolve()}
  img.src='art/'+name+'.webp'
 })
 const loaded=['village','tree','toys','mandarin'].map(loadImage)
 // Ограничивающие прямоугольники внутри общего атласа.
 const sprites={
  red:[101,50,268,355],teal:[493,50,273,356],gold:[881,50,277,357],
  cookie:[83,449,298,361],bow:[445,470,358,329],cane:[909,449,211,361],
  star:[59,855,346,331],boxRed:[459,850,328,340],boxTeal:[857,850,321,340]
 }
 const extras={
  scarf:[58,0,323,415],earflap:[467,0,323,416],hat:[875,3,322,414],
  ice:[40,420,360,382],ruby:[441,425,372,355],blue:[842,424,380,356],
  bells:[25,820,374,380],heart:[457,808,335,410],mini:[871,796,331,442]
 }
 function icon(name,filter='none'){
  const [x,y,a,b]=sprites[name]||extras[name]
  const size=Math.max(a,b),file=sprites[name]?'toys':'extras'
  return '<i aria-hidden="true" class="pic" style="--sprite:url(art/'+file+'.webp);--sw:'+a/size*100+'%;--sh:'+b/size*100+'%;--sx:'+1254/a*100+'%;--sy:'+1254/b*100+'%;--px:'+x/(1254-a)*100+'%;--py:'+y/(1254-b)*100+'%;filter:'+filter+'"></i>'
 }
 function dot(x,y,a,color,b=a,ctx=c){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,2*Math.PI);ctx.fill()
 }
 function glow(x,y,r,color,ctx=c){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(x,y,r,g,r,ctx)
 }
 function local(x,y,fn,s=1){
  c.save();c.translate(x,y);c.scale(s,s);fn();c.restore()
 }
 function path(d,col,stroke,width=1){
  const p=new Path2D(d)
  if(col){c.fillStyle=col;c.fill(p)}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
 }
 function box(x,y,a,b,col){c.fillStyle=col;c.fillRect(x,y,a,b)}
 function spark(x,y,s,col){local(x,y,()=>path('M0 -1Q.08 -.08 .72 0Q.08 .08 0 1Q-.08 .08 -.72 0Q-.08 -.08 0 -1',col),s)}
 // Safari не умеет фильтры на холсте, поэтому там перекрашиваем картинку сами.
 const nativeFilter='filter' in c,painted=new Map()
 function recolor(atlas,src,filter){
  const id=src.join()+filter
  if(painted.has(id))return painted.get(id)
  const sheet=document.createElement('canvas')
  sheet.width=src[2];sheet.height=src[3]
  const p=sheet.getContext('2d')
  p.drawImage(atlas,...src,0,0,src[2],src[3])
  const pixels=p.getImageData(0,0,src[2],src[3]),d=pixels.data
  const rgb=[.213,.715,.072]
  const steps=[...filter.matchAll(/([a-z-]+)\(([\d.]+)(?:deg)?\)/g)].map(([,kind,raw])=>{
   const v=+raw
   if(kind==='brightness')return [v,0,0,0,v,0,0,0,v]
   if(kind==='saturate'||kind==='grayscale'){
    const k=kind==='saturate'?v:1-Math.min(1,v)
    return [0,1,2].flatMap(i=>rgb.map((q,j)=>q*(1-k)+(i===j?k:0)))
   }
   if(kind==='sepia'){
    const k=Math.min(1,v)
    return [.393,.769,.189,.349,.686,.168,.272,.534,.131].map((q,i)=>q*k+(i%4===0?1-k:0))
   }
   const a=v*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a)
   const turn=[-.213,-.715,.928,.143,.14,-.283,-.787,.715,.072]
   return [0,1,2].flatMap(i=>rgb.map((q,j)=>q+cos*((i===j?1:0)-q)+sin*turn[i*3+j]))
  })
  const fit=x=>x<0?0:x>255?255:x
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3])continue
   let r=d[i],e=d[i+1],b=d[i+2]
   for(const m of steps)[r,e,b]=[fit(m[0]*r+m[1]*e+m[2]*b),fit(m[3]*r+m[4]*e+m[5]*b),fit(m[6]*r+m[7]*e+m[8]*b)]
   d[i]=r;d[i+1]=e;d[i+2]=b
  }
  p.putImageData(pixels,0,0);painted.set(id,sheet)
  return sheet
 }
 function sprite(name,x,y,width,tilt=0,filter='none'){
  const atlas=sprites[name]?images.toys:images.extras
  if(!atlas)return
  const src=sprites[name]||extras[name],height=width*src[3]/src[2],unit=c.getTransform().a
  local(x,y,()=>{
   c.rotate(tilt)
   c.shadowColor='#080c11bb';c.shadowBlur=14*unit
   c.shadowOffsetX=6*unit;c.shadowOffsetY=14*unit
   if(filter!=='none'&&!nativeFilter)c.drawImage(recolor(atlas,src,filter),-width/2,0,width,height)
   else{c.filter=filter;c.drawImage(atlas,...src,-width/2,0,width,height)}
  })
 }
 function hang(name,x,branchY,y,width,tilt=0,filter='none',inset=0,motion=false){
  const anchor=x+inset+Math.sin(tilt)*12
  const d='M'+anchor+' '+branchY+' Q'+x+' '+(y-5)+' '+x+' '+(y+18)
  // Передний край ветки прикрывает верх нити.
  c.save();c.beginPath()
  c.moveTo(anchor-18,branchY-6);c.quadraticCurveTo(anchor,branchY+6,anchor+18,branchY-6)
  c.lineTo(x+26,y+22);c.lineTo(x-26,y+22);c.closePath();c.clip()
  path(d,null,'#38200f',6);path(d,null,'#ffe391',3)
  c.restore()
  if(motion)swing(name,x,y,width,tilt,filter)
  else sprite(name,x,y,width,tilt,filter)
 }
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
 function garland(x,y,endX,endY,drop,count){
  const d='M'+x+' '+y+' Q'+(x+endX)/2+' '+((y+endY)/2+drop*2)+' '+endX+' '+endY
  path(d,null,'#402410',8);path(d,null,'#eba536',5);path(d,null,'#ffe48a',2)
  for(let i=0;i<count;i++){
   const k=(i+.5)/count,px=x+(endX-x)*k,py=y+(endY-y)*k+4*drop*k*(1-k)
   const palette=decor.palettes[look?.palette||0],color=palette[i%palette.length]
   lamps.push([x0+px*scale,y0+(py+9)*scale,color])
   glow(px,py,95,color+'73');glow(px,py+9,43,color+'e6')
   if(look?.shape===1){
    local(px,py+11,()=>{
     const star='M0 -21L6 -7L22 -6L10 4L14 20L0 11L-14 20L-10 4L-22 -6L-6 -7Z'
     path(star,'#fffce7',color,5)
    })
   }else if(look?.shape===2){
    dot(px,py+14,11,color,19);dot(px,py+14,6,'#fffdea',13)
   }else{
    dot(px,py+9,12,color);dot(px,py+9,look?.palette?6:9,'#fffee0')
   }
  }
 }
 const strings=[
  [[404,216,753,165,73,5],[273,455,894,413,91,8],[159,718,1005,669,104,10],[75,980,1106,949,88,13]],
  [[440,153,815,360,51,6],[264,453,1025,700,45,10],[149,717,1105,993,55,13]],
  [[417,198,747,203,52,5],[271,425,586,465,75,5],[586,465,898,425,75,5],[164,681,586,687,87,6],[586,687,1006,681,87,6],[82,948,586,920,100,7],[586,920,1088,948,100,7]]
 ]
 function presents(style){
  for(const x of [295,586,876]){
   local(x,1318,()=>{c.scale(1,.17);glow(0,0,205,'#081638be')})
   glow(x,1225,199,'#ffb64666')
  }
  for(const i of [0,2,1]){
   const box=decor.boxes[decor.gifts[style][i]]
   sprite(box.src,...decor.giftPlaces[i],box.filter)
  }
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
 function decoratedTree(){
  if(level>=1&&look.lights)for(const curve of strings[look.pattern])garland(...curve)
  const placed=look.items.slice(0,decor.amount(level)).filter(item=>item.at!==null)
  placed.forEach(item=>{
   const [x,y]=decor.points[item.at]
   const {src,filter}=decor.art(item)
   const box=sprites[src]||extras[src]
   const width=decor.fittedWidth(item,box[3]/box[2])
   const top=y-width*box[3]/box[2]/2
   const angle=item.kind==='cookie' ? .08 : item.kind==='cane' ? -.08 : item.kind==='bow' ? .04 : 0
   const edge={0:24,1:-24,2:40,4:-40,5:48,8:-48,9:48,13:-48}[item.at]||0
   if(item.kind==='bow'){
    if(moving===item)swing(src,x,top,width,angle,filter)
    else sprite(src,x,top,width,angle,filter)
   }else hang(src,x,top-26,top,width,angle,filter,edge,moving===item)
  })
  if(level>=6)presents(look.gift)
  if(level>=5&&look.snowAt!=null){
   const [x,y]=decor.snow[look.snowAt]
   const name=decor.snowTypes[look.snowType],height=775
   local(x,y,()=>{c.scale(1,.17);glow(0,0,390,'#081638c9')})
   sprite(name,x,y-height,height*extras[name][2]/extras[name][3])
  }
  if(level>=7){
   const hue=['#ffba29','#ff4844','#5dbbff','#c5f3ff'][look.star]
   glow(586,40,230,hue+'aa');glow(586,32,144,hue+'be')
   sprite(decor.stars[look.star],586,-85,233)
   glow(586,38,86,hue+'ab');spark(586,37,42,'#fffedb')
  }
 }
 function tree(){
  local(590,1290,()=>{c.scale(1,.125);glow(0,0,630,'#051131da');glow(0,0,395,'#111a35db')})
  if(images.tree)c.drawImage(images.tree,0,0)
  if(look){decoratedTree();return}
  if(level>=1){
   garland(404,216,753,165,73,5)
   garland(273,455,894,413,91,8)
   garland(159,718,1005,669,104,10)
   garland(75,980,1106,949,88,13)
  }
  if(level>=2){hang('red',665,233,260,131);hang('gold',292,726,771,143)}
  if(level>=3){hang('teal',599,488,539,139);hang('red',503,756,834,151)}
  if(level>=4){hang('cookie',406,274,337,241,.21);hang('cane',790,278,323,158,-.12)}
  if(level>=5)sprite('bow',860,791,324,.12)
  if(level>=6)presents(0)
  if(level>=7){
   glow(586,40,241,'#ffaf00a8');glow(586,32,144,'#ffde54c7')
   sprite('star',586,-85,233);glow(586,38,86,'#fff797d4');spark(586,37,48,'#fffedb')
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
   local(x0,y0,()=>{tree();harvest()},scale)
   finale.layout(w,h,look,scale,center,bottom,top)
   return
  }
  const bw=Math.max(w,h*1.45),bx=(w-bw)*(mobile ? .88 : .92)
  const hasSnow=level>=5&&look?.snowAt!=null
  const maxWidth=w*(hasSnow ? (mobile ? .96 : .451) : mobile ? (editing ? .82 : .79) : playing ? .384 : .445)
  const maxHeight=mobile ? h*.79 : h*.896-document.querySelector('header').offsetHeight+8
  scale=Math.min(maxWidth/(hasSnow?1720:1173),maxHeight/1380)
  const center=586+(hasSnow?(look.snowAt===0?-270:270):0)
  x0=w*(mobile ? .5 : hasSnow ? .758 : playing ? .753 : .728)-center*scale
  y0=h*(mobile ? .90 : .896)-1295*scale
  if(visits.layout({w,h,cx:x0+586*scale,s:scale,top:y0,bw,bx,snowAt:look?.snowAt,fps:Math.min(30,mode.fps)})){
   c.clearRect(0,0,w,h)
  }else{
   box(0,0,w,h,'#071730')
   if(images.village)c.drawImage(images.village,bx,0,bw,h)
  }
  local(x0,y0,()=>{tree();harvest()},scale)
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
  show(n,design=null,open=false,still=false,replay=false){
  visits.observe()
  manualReplay=replay
  const active=document.body.classList.contains('playing')
  if(active&&!extrasRequested){
   extrasRequested=true
   loadImage('extras').then(()=>{paint();restart()})
  }
  const wasEnding=ending
  ending=active&&!open&&n===7&&document.body.classList.contains('celebrating')
  if(wasEnding&&!ending)finale.clear()
  if(active&&n>=6&&!open&&!frostLoad){
   frostLoad=loadImage('frost').then(()=>{
    if(ending&&start===null&&elapsed===0)start=performance.now()
    if(ending)restart()
   })
  }
  look=design;editing=open
  level=n;playing=active
  start=null;elapsed=0
  if(ending){
   if(still)elapsed=finale.duration
   else if(images.frost)start=performance.now()
  }
  paint();restart()
 }}
})()
