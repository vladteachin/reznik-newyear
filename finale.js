// Салют за ёлкой. Дед Мороз и снег на переднем плане.
const finale=(()=>{
 const sky=document.querySelector('#night'),ctx=sky.getContext('2d')
 const limit=x=>Math.min(1,Math.max(0,x))
 const ease=x=>x*x*(3-2*x)
 const duration=16000
 const sparkGlow=document.createElement('canvas')
 sparkGlow.width=sparkGlow.height=40
 haze(sparkGlow.getContext('2d'),20,20,20,'#ff9b27b0')
 let w,h,top,ground,treeX,unit,side,center,yearY,yearH,ratio
 let lastSky=-1
 // Геометрия взрывов стабильна от кадра к кадру.
 const bursts=[
  [480,-.63,.32,'#ffb33c'],[790,.65,.36,'#56dcff'],
  [1490,-.8,.51,'#ff4775'],[1920,.47,.23,'#d798ff'],
  [2640,-.51,.25,'#4ef7db'],[3010,.78,.47,'#ffa142'],
  [4080,-.76,.39,'#ff618c'],[4470,.67,.31,'#4bd9ff'],
  [5440,-.54,.28,'#ffbb38'],[6060,.8,.50,'#ea76ff'],
  [6970,-.75,.48,'#45e7ff'],[7410,.53,.26,'#ff657a'],
  [8410,-.60,.28,'#cf86ff'],[8820,.76,.44,'#ffb438'],
  [9710,-.76,.44,'#ff6377'],[10380,.58,.29,'#57dfff'],
  [11450,-.59,.29,'#53eddd'],[11840,.77,.44,'#e080ff'],
  [12600,-.78,.49,'#ff5d83'],[12850,.49,.28,'#ff7850'],
  [13450,-.58,.28,'#ffc347'],[13550,.72,.37,'#ffc347']
 ]
 const digits=['M3 26 C4 -4 57 -6 58 22 C60 43 23 62 3 82 L59 82',
  'M32 2 C-7 2 -7 84 32 84 C70 84 70 2 32 2',
  'M3 3 L61 3 Q34 42 21 84']
 const points=[]
 for(const [i,d] of [0,1,0,2].entries()){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',digits[d])
  const length=path.getTotalLength(),n=Math.ceil(length/5.5)
  for(let j=0;j<=n;j++){
   const p=path.getPointAtLength(j*length/n)
   points.push([i*80+p.x-151,p.y-43,i,j])
  }
 }
 function layout(width,height,design,scale,treeCenter,baseline,header){
  w=width;h=height;treeX=treeCenter;unit=scale;ground=baseline
  side=design.snowAt===0?1:-1
  top=header
  center=w<800?w*.5:w*.695
  yearY=top+(ground-1380*unit-top)*.48
  yearH=Math.min((ground-1380*unit-top)*.64,w*(w<800?.108:.064))
  ratio=Math.min(1.5,devicePixelRatio,1400/w)
  const skyHeight=entrance? h:h*.68
  sky.style.height=entrance?"100%":""
  sky.width=Math.round(w*ratio);sky.height=Math.round(skyHeight*ratio)
  ctx.setTransform(sky.width/w,0,0,sky.height/skyHeight,0,0)
  document.body.classList.toggle("sleigh-view",entrance==="sleigh"&&side>0)
  if(entrance==="sleigh")route=flightPlan()
  lastSky=-1
 }
 function clear(){
  document.body.classList.remove("sleigh-view")
  sky.width=sky.height=1
  lastSky=-1
 }
 function haze(g,x,y,r,color){
  const light=g.createRadialGradient(x,y,0,x,y,r)
  light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+'00')
  g.fillStyle=light;g.fillRect(x-r,y-r,2*r,2*r)
 }
 function star(g,x,y,r){
  g.beginPath()
  g.moveTo(x,y-r);g.lineTo(x+r*.16,y-r*.15);g.lineTo(x+r*.8,y);g.lineTo(x+r*.15,y+r*.16)
  g.lineTo(x,y+r);g.lineTo(x-r*.16,y+r*.15);g.lineTo(x-r*.8,y);g.lineTo(x-r*.16,y-r*.15)
  g.closePath();g.fill()
 }
 function burst(t,x,y,r,color,rays){
  const life=2450
  if(t< -480||t>=life)return
  const g=ctx
  g.lineCap='round'
  if(t<0){
   const f=(t+480)/480,py=y+(h*.67-y)*(1-f)**2
   g.globalAlpha=f;g.lineWidth=2;g.strokeStyle=color
   g.beginPath();g.moveTo(x,py);g.lineTo(x,py+r*.33);g.stroke()
   haze(g,x,py,16,color);g.fillStyle='#fffbda';star(g,x,py,6)
   return
  }
  const u=t/life,fade=1-ease(limit((u-.46)/.54))
  const width=Math.min(2.5,Math.max(1.45,r*.016))
  g.globalAlpha=fade
  if(t<360)haze(g,x,y,r*.58*(1-t/360),color+'bb')
  haze(g,x,y,r*1.12,color+'30')
  // Один путь на целое кольцо. Быстрый разлёт замедляется, искры опускаются.
  for(let k=0;k<2;k++){
   const n=k?Math.ceil(rays*.6):rays
   const tint=k?'#ffcd70':color
   const travel=1-(1-u)**3.4
   const fall=r*(k?.54:.77)
   const size=r*(k?.58:1)
   const spread=2*Math.PI/n
   const points=[]
   g.beginPath()
   for(let j=0;j<n;j++){
    const a=spread*j+k*.25+y
    const l=size*(.87+.13*Math.cos(j*46.13))
    const vx=l*Math.sin(a),vy=l*Math.cos(a)
    for(let b=0;b<=5;b++){
     const v=Math.max(0,u-(5-b)*(.041+.018*u))
     const dist=1-(1-v)**3.4
     const px=x+vx*dist,py=y+vy*dist+fall*v*v
     if(b===0)g.moveTo(px,py);else g.lineTo(px,py)
    }
    points.push([x+vx*travel,y+vy*travel+fall*u*u])
   }
   g.strokeStyle=tint
   const strength=fade*(k?.7:1)*(.92-.53*u)
   if(rays>=20){
    g.globalAlpha=strength*.21;g.lineWidth=width*3.3;g.stroke()
   }
   g.globalAlpha=strength;g.lineWidth=width*(k?.68:1);g.stroke()
   g.fillStyle=k?'#fff5b4':'#fffdf4'
   for(let j=0;j<n;j++){
    const [px,py]=points[j],blink=.5+.5*Math.sin(29*u+j*17)
    const d=width*(.72+blink*.46)
    g.globalAlpha=fade*(.58+.42*blink)
    if(j%4===0)star(g,px,py,d*2.7)
    else {g.beginPath();g.arc(px,py,d*.79,0,Math.PI*2);g.fill()}
    if(rays>=20&&u>.3){
     g.globalAlpha*=.78
     g.fillRect(px+Math.sin(j)*r*.049,py+Math.cos(j)*r*.06-6,1.9,1.9)
    }
   }
  }
 }
 function year(t){
  if(t<3160)return
  const g=ctx,s=yearH/86
  g.save();g.translate(center,yearY);g.scale(s,s)
  g.fillStyle='#fff9dc'
  for(const [x,y,i,j] of points){
   const u=limit((t-3160-110*i)/1000)
   if(!u)continue
   const f=ease(u)
   const px=(i-1.5)*80*(1-f)+x*f,py=y*f+(1-f)*135-75*Math.sin(Math.PI*u)
   const flicker=.5+.5*Math.sin(j*7.7+t*.006+i)
   g.globalAlpha=u*(.7+.3*flicker)
   g.drawImage(sparkGlow,px-15,py-15,30,30)
   g.fillStyle='#ffbb47';g.beginPath();g.arc(px,py,4.2,0,Math.PI*2);g.fill()
   g.fillStyle='#fffce2';g.beginPath();g.arc(px,py,2.4+flicker*.9,0,Math.PI*2);g.fill()
   if(j%7===1)star(g,px,py,6+flicker*7)
   if(j%2===0&&t<7600){
    const a=j*71+i,d=10+((t/48+j*13)%31)
    g.globalAlpha*=.55*flicker;g.fillStyle='#ffc343'
    g.fillRect(px+Math.cos(a)*d,py+Math.sin(a)*d,2.9,2.9)
   }
  }
  g.restore()
 }
 function drawSky(t,rays){
  if(lastSky===duration)return
  lastSky=t
  const g=ctx
  g.clearRect(0,0,w,entrance?h:h*.68)
  g.save();g.globalCompositeOperation='lighter'
  if(entrance){g.beginPath();g.rect(0,0,w,h*.68);g.clip()}
  const span=w*(w<800?.49:.302)
  for(const [i,[delay,x,y,color]] of bursts.entries()){
   if(rays<20&&(i===2||i===5||i===18||i===19))continue
   const py=top+(ground-top)*y
   const r=Math.min(span*.383,h*.199)*(i%3===0?1.13:.94)
   burst(t-delay,center+x*span,py,r,color,rays)
  }
  g.restore();year(t)
 }
 // В примерке используется тот же холст неба для движения за ветками.
 let entrance='',peekImage=null
 function choose(name){
  entrance=name
  if(name==='sleigh'&&!sleigh){
   sleigh=new Image()
   sleigh.src='art/sleigh.webp'
   bank=new Image()
   bank.src='art/bank.webp'
  }
  if(name==='tree'&&!peekImage){
   peekImage=new Image()
   peekImage.src='art/visits.webp'
  }
 }
 function frostTrail(g,t,size,route,lite){
  const steps=route==='tree'?4:9
  for(let i=1;i<=steps;i++){
   const age=t-i/steps
   if(age<=0||age>.42)continue
   const {x,y,z}=pathAt(i/steps,route)
   const f=age/.42,sign=i%2?1:-1
   const foot=x+sign*z*.087
   g.save()
   g.globalAlpha=(1-f)*.58
   g.fillStyle='#4b6596'
   g.beginPath();g.ellipse(foot,y,z*.047,z*.012,sign*.08,0,Math.PI*2);g.fill()
   const p=limit(age*steps*.8)
   g.fillStyle='#f0f9ff'
   for(let j=0;j<(lite?5:12);j++){
    const dx=Math.cos(j*2.35)*(.06+.13*p)*z
    const dy=(.06+.064*Math.sin(j*5)**2)*4*p*(1-p)*z
    g.globalAlpha=.9*(1-p)
    g.beginPath();g.arc(foot+dx,y-dy,Math.max(1,size*.006)*(1.3-p),0,Math.PI*2);g.fill()
   }
   g.restore()
  }
 }
 function pathAt(u,route){
  const around=route==='tree',p=ease(u)
  // Дуга проходит от леса до переднего плана, последние шаги становятся короче.
  const distance=around?65+832*(1-(1-u)**2):897-265*(1-p)+250*Math.sin(p*Math.PI)
  const z=unit*(around?764+281*p:215+830*p)
  const y=ground+unit*59-(1-p)*(around?unit*204:Math.min(unit*570,ground*.217))
  return {x:treeX+side*distance*unit,y,z}
 }
 let frostLight
 function apparition(g,img,x,y,z,t){
  if(t<1010||t>=2960)return
  if(!frostLight){
   frostLight=document.createElement('canvas')
   frostLight.width=frostLight.height=512
   const c=frostLight.getContext('2d')
   c.drawImage(img,0,512,512,512,0,0,512,512)
   c.globalCompositeOperation='source-in'
   const light=c.createLinearGradient(0,0,0,512)
   light.addColorStop(0,'#c7fcff');light.addColorStop(.52,'#75ceff');light.addColorStop(1,'#e1fcff')
   c.fillStyle=light;c.fillRect(0,0,512,512)
  }
  g.save()
  const u=(t-1010)/1950
  g.translate(x,y);g.scale(-side*z/512,z/512)
  g.globalCompositeOperation='lighter'
  g.globalAlpha=Math.sin(Math.PI*u)**2
  haze(g,0,-245,304,'#5eafff73')
  g.globalAlpha*=.68
  g.drawImage(frostLight,-277,-501)
  g.restore()
 }
 // У плеча завитки сходятся к посоху, оставляя лицо открытым.
 function spiral(v,sign){
  const turn=ease(limit((v-.52)/.25))
  const r=(202-156*ease(limit(v))+Math.sin(v*9)*30)*(1-turn)+turn*17
  const angle=v*Math.PI*7
  return [turn*126+sign*Math.cos(angle)*r,-442*limit(v)+sign*Math.sin(angle)*r*.16]
 }
 function snowMagic(g,t,lite){
  // Искра от звезды оставляет шлейф, затем по спирали поднимает снег.
  if(t>3700)return
  const x=treeX+side*897*unit,y=ground+59*unit,z=1045*unit
  g.save();g.translate(x,y);g.scale(side*z/512,z/512)
  g.globalCompositeOperation='lighter'
  if(t<1390){
   const count=lite?15:36
   for(let i=count;i>=0;i--){
    const u=(t-380*i/count)/1000
    if(u<0||u>1)continue
    const k=ease(u),f=1-i/count
    const px=-439*(1-k)+155*Math.sin(Math.PI*k),py=-646*(1-k)-109*Math.sin(Math.PI*k*1.35)-k*99
    g.globalAlpha=f
    if(i===0){haze(g,px,py,55,'#8ddaffbb');g.fillStyle='#fff9cc';star(g,px,py,24)}
    else{g.fillStyle=i%3?'#8ae8ff':'#ffe386';star(g,px+9*Math.sin(i)*u,py+7*Math.cos(i*13)*u,2+5*f)}
   }
  }
  const time=(t-940)/2180
  if(time>0&&time<1.26){
   const rise=limit(time)
   const a=ease(limit(time*5))*ease(limit((1.26-time)*3.2))
   g.globalAlpha=a
   g.save();g.scale(1,.15);haze(g,0,0,280,'#7cdcffbb');g.restore()
   // Два световых следа обвивают силуэт с противоположных сторон.
   for(const sign of [-1,1]){
    g.beginPath()
    for(let i=0;i<=36;i++){
     const v=limit(time-i*.009)
     const [px,py]=spiral(v,sign)
     if(!i)g.moveTo(px,py);else g.lineTo(px,py)
    }
    g.globalAlpha=a*.34
    g.strokeStyle='#87dbff';g.lineWidth=7;g.stroke()
    g.strokeStyle='#efffff';g.lineWidth=1.8;g.stroke()
   }
   const count=lite?46:112
   for(let i=0;i<count;i++){
    const v=time-i/count*.55
    if(v<0||v>1.12)continue
    const [px,py]=spiral(v,i%2?1:-1)
    const f=(1-i/count)*a
    g.globalAlpha=f
    g.fillStyle=i%5?'#bdf3ff':'#fff4c2'
    if(i%7===0)star(g,px,py,5+f*10)
    else{g.beginPath();g.arc(px,py,1+f*3.1,0,Math.PI*2);g.fill()}
    if(i%4===0)haze(g,px,py,29,'#57bbff75')
   }
   for(let j=0;j<(lite?36:92);j++){
    const v=(j*.618+time*.9)%1
    const angle=11.9*j+time*8
    const r=(.74+.28*Math.sin(j*14.1))*(241-95*v)
    const py=-v*550*rise
    g.globalAlpha=a*(1-v)*(.5+.5*Math.sin(angle)**2)
    g.fillStyle='#e2f9ff';star(g,r*Math.sin(angle),py,3+6*Math.cos(j)**2)
   }
  }
  g.restore()
 }
 // Два виража в проекции на экран. Координаты относятся к центру саней.
 let sleigh=null,bank=null,route
 let touchdown,halt,stepOut,walking,arrived
 const mix=(a,b,u)=>a+(b-a)*u
 const outbound=5650,inbound=6030
 // Считаем длину каждой дуги при изменении размера окна. Скорость не зависит
 // от расстояния между контрольными точками и не сбрасывается на стыках.
 function arc(x,y){
  let length=0
  const samples=[[0,x,y]]
  function bend(ax,ay,bx,by,cx,cy){
   const x0=x,y0=y
   for(let j=1;j<=96;j++){
    const u=j/96,f=1-u
    const px=f*f*f*x0+3*f*f*u*ax+3*f*u*u*bx+u*u*u*cx
    const py=f*f*f*y0+3*f*f*u*ay+3*f*u*u*by+u*u*u*cy
    length+=Math.hypot(px-x,py-y)
    x=px;y=py
    samples.push([length,x,y])
   }
   return bend
  }
  function at(s){
   let a=0,b=samples.length-1
   const d=limit(s)*length
   while(b-a>1){
    const mid=(a+b)>>1
    if(samples[mid][0]<d)a=mid
    else b=mid
   }
   const p=samples[a],q=samples[b],u=(d-p[0])/(q[0]-p[0]||1)
   return {x:mix(p[1],q[1],u),y:mix(p[2],q[2],u)}
  }
  return {bend,at,get length(){return length}}
 }
 function flightPlan(){
  touchdown=side>0?9560:8860
  halt=touchdown+650
  stepOut=halt+850
  walking=stepOut+dismount.closed+40
  arrived=walking+2170
  const mobile=w<800
  // Оставляем между задним бортом и ветками место для первого шага.
  const textEdge=mobile?0:document.querySelector('.letter').getBoundingClientRect().right
  const space=side>0?w-treeX:treeX-textEdge
  const stop=treeX+side*925*unit
  const base=ground-201*unit
  const scale=Math.min(w*(mobile?.149:.087),unit*406)
  const parked=Math.min(scale,(space-948*unit)/1.53)
  const standAt=stop-side*parked*.213
  const finishAt=treeX+side*769*unit
  const bw=Math.max(w,h*16/9),bh=bw*9/16
  const moonX=(w-bw)*(mobile?.87:.92)+bw*706/768
  const moonY=(h-bh)/2+bh*124/432
  const high=Math.max(top+scale*.29,Math.min(ground-1380*unit-scale*.46,moonY-bh*.106))
  const startY=Math.max(top+scale*.16,moonY-bh*.079)
  const sky=arc(moonX,startY)
  const landY=base-parked*.44
  const landX=stop-side*parked*.43
  let descent
  if(side>0){
   // Снеговик слева. Заходим от луны, ныряем к лесу и выходим вверх влево.
   const logo=document.querySelector('.brand').getBoundingClientRect().right
   const nav=document.querySelector('nav').getBoundingClientRect().left
   const gate=mobile?w*.11:Math.max(logo+scale*.42,Math.min(w*.395,nav-scale*.57))
   const left=mobile?w*.105:Math.max(w*.45,document.querySelector('.letter').getBoundingClientRect().right+w*.06)
   const right=treeX-320*unit
   const span=right-left
   const cy=high+(landY-high)*.365,ry=(cy-high)*.72
   const cx=left+span*.49
   sky.bend(moonX-w*.125,high-bh*.057,left,high+ry*.02,left,cy)
      (left,cy+ry*.68,cx-span*.25,cy+ry,cx,cy+ry)
      (cx+span*.30,cy+ry,right,cy+ry*.49,right,cy-ry*.04)
      (right,cy-ry*1.17,gate+scale*.15,top+scale*.53,gate-scale*.54,-scale*.92)
   // Под шапкой страницы открывается вид на лес. Возврат идёт горизонтально
   // через левую кромку, с пологим подъёмом перед снижением за ёлкой.
   const band=mobile?null:document.querySelector('.snow-side')?.getBoundingClientRect()
   const horizon=mobile?h*.31:Math.max(h*.435,(band?.bottom||top)+scale*.85)
   const crest=mobile?treeX*.49:treeX*.565
   descent=arc(-scale*1.48,horizon+(mobile?.03:.081)*h)
   descent.bend(crest*.29,horizon+h*.073,crest*.50,horizon,crest,horizon)
          (crest+(landX-crest)*.45,horizon,landX-(landX-crest)*.32,landY,landX,landY)
  }else{
   // Снеговик справа. Заход над звездой, широкий виток у луны, вылет вправо.
   const left=treeX+188*unit
   const right=w*(mobile?.919:.954)
   const span=right-left,cx=left+span*.50
   const cy=high+(landY-high)*.335,ry=(cy-high)*.78
   const pivot=treeX-(mobile?370:329)*unit
   sky.bend(moonX-w*.075,high-scale*.24,pivot,high-scale*.31,pivot,high+ry*.40)
      (pivot,high+ry*1.18,cx-span*.21,cy+ry*.88,cx+span*.15,cy+ry*.88)
      (cx+span*.43,cy+ry*.88,right,cy+ry*.36,right,cy-ry*.08)
      (right,cy-ry*.77,cx+span*.27,cy-ry*1.02,cx,cy-ry*1.02)
      (cx-span*.28,cy-ry*1.02,left,cy-ry*.63,left,cy-ry*.09)
      (left,cy+ry*.93,right,cy+ry*.51,w+scale*.93,cy-ry*.59)
   descent=arc(w+scale*1.49,cy+ry*1.04)
   descent.bend(w-scale*1.57,cy+ry*.19,treeX+354*unit,landY,landX,landY)
  }
  return {sky,descent,stop,base,scale:parked,flightScale:scale,landX,landY,standAt,finishAt}
 }
 function position(t){
  const {sky,descent,landX,landY,scale,base,stop}=route
  if(t>=touchdown){
   const u=limit((t-touchdown)/(halt-touchdown))
   const f=ease(limit((t-walking)/1600))
   const size=scale*(1-.82*f)
   return {x:mix(landX,stop,u*(2-u))+side*f*scale*2.35,y:base-f*760*unit-size*.44,size}
  }
  if(t<inbound){
   const u=limit(t/outbound)
   const size=route.flightScale*(.16+.30*ease(u)+.079*Math.sin(u*Math.PI)**2)
   return {...sky.at(u*(.68+u*.32)),size}
  }
  const u=limit((t-inbound)/(touchdown-inbound))
  // Непрерывная скорость от возвращения в кадр до торможения полозьев.
  const v=scale*.86/(halt-touchdown)*(touchdown-inbound)/descent.length
  const s=u+u*(1-u)*((1-u)*.055+u*(1-v))
  return {...descent.at(s),size:mix(route.flightScale*.49,scale,ease(u))}
 }
 function flightAt(t){
  const {x,y,size}=position(t)
  let angle=side>0?Math.PI:0,tilt=0
  if(t<touchdown){
   // Курс берём с самой кривой. Упряжка начинает поворот до входа в вираж.
   // Плавный крен получаем усреднением углов на коротком отрезке дуги.
   const leg=t<inbound?0:inbound,finish=leg?touchdown:outbound
   const headings=route.headings||(route.headings=[])
   function course(i){
    const stamp=i*20
    if(headings[i])return headings[i]
    let heading=0,slope=0,total=0
    for(let j=-7;j<=7;j++){
     const at=stamp+j*36+25
     const a=position(Math.min(finish-1,Math.max(leg,at-86)))
     const b=position(Math.max(leg+1,Math.min(finish,at+86)))
     const dx=b.x-a.x,dy=b.y-a.y
     const weight=8-Math.abs(j)
     let yaw=Math.atan2(dy*.65,-dx)
     if(total)yaw+=2*Math.PI*Math.round((heading/total-yaw)/(2*Math.PI))
     heading+=weight*yaw
     slope+=weight*dy/(Math.hypot(dx,dy)||1)
     total+=weight
    }
    return headings[i]={angle:heading/total,pitch:slope/total}
   }
   const i=Math.floor(t/20),a=course(i),b=course(i+1),f=t/20-i
   const end=ease(limit((touchdown-t)/390))
   angle=a.angle+f*Math.atan2(Math.sin(b.angle-a.angle),Math.cos(b.angle-a.angle))
   const level=side>0?Math.PI:0
   angle=level+end*Math.atan2(Math.sin(angle-level),Math.cos(angle-level))
   tilt=-.42*mix(a.pitch,b.pitch,f)*end
  }else if(t>walking)tilt=.41*Math.sin(Math.PI*limit((t-walking)/1600))
  return {x,y:y+size*.44,size,angle,tilt}
 }
 // Суставы и подошвы заданы в координатах кадра стоящего оленя (320 × 320).
 const legs=[
  [80,120,94,282,0], [175,235,205,282,1],
  [120,160,129,288,1], [235,281,256,288,0]
 ]
 function shadow(g,x,y,rx,ry,color){
  g.save();g.translate(x,y);g.scale(1,ry/rx)
  haze(g,0,0,rx,color);g.restore()
 }
 function settledDeer(g,t,i,k,lite){
  const elapsed=t-touchdown
  const support=ease(limit((elapsed+120)/190))*(1-ease(limit((t-walking+90)/220)))
  const brake=limit(elapsed/(halt-touchdown))
  const stride=320*.43/k
  const left=stride*(1-brake)**2
  const beat=elapsed-i*73
  const dip=beat<0?0:Math.sin(beat*.017)*Math.exp(-beat/225)
  const rest=ease(limit((t-halt+110)/320))
  const breath=Math.sin(beat*.0055-i*1.6)
  const bend=9*dip+rest*(1.9+1.9*breath)
  const nod=-.15*dip+rest*(.095*breath+.038*Math.sin(beat*.009+i))
  function piece(x,y,w,h){
   g.drawImage(sleigh,640+x,320+y,w,h,x,y,w,h)
  }
  g.save()
  g.scale(1.6,1.6);g.translate(-243/1.6,-267/1.6)
  g.save()
  g.globalAlpha*=support
  shadow(g,185,287,156,22,'#1c3465bd')
  shadow(g,176,286,107,9,'#35497499')
  g.restore()
  // Пока полозья едут, опорные копыта остаются на месте, другая пара
  // переносится вперёд. Дальняя и ближняя пары заканчивают шаг по очереди.
  const feet=[]
  for(const [x0,x1,hx,hy,pair] of legs){
   const step=stride/(pair?2.25+i*.12:2.79+i*.12)
   const phase=left/step%1
   const swing=limit((phase-.26)/.48)
   const lift=13*Math.sin(Math.PI*swing)**2
   const reach=step*(ease(swing)-phase)*ease(limit((elapsed+161)/175))
   const x=hx+reach
   const y=hy-lift
   const contact=support*(1-lift/13)
   feet.push({x,y,contact})
   g.save()
   g.globalAlpha*=support
   shadow(g,x+3,hy,28,7,'#162650dc')
   shadow(g,x,hy,17,4,'#102046fa')
   g.restore()
   g.save()
   g.translate(x,y);g.rotate(-Math.asin(reach/(hy-216)));g.translate(-hx,-hy)
   piece(x0,212,x1-x0,80)
   g.restore()
  }
  // Наклон головы отделён от корпуса. Нижняя линия копыт не качается.
  g.save();g.translate(0,bend)
  piece(0,110,320,108)
  g.translate(102,111);g.rotate(nod);g.translate(-102,-111)
  piece(0,0,187,115)
  if(!lite){
   const age=(t-halt-72-i*255)/925
   if(age>0&&age<1){
    const puff=Math.sin(Math.PI*age)
    g.save();g.globalCompositeOperation='screen'
    g.globalAlpha*=.42*puff
    for(let n=0;n<5;n++){
     const x=42-(53+n*11)*age
     const y=99-(25+n*4)*age*age+Math.sin(n*5+age*3)*age*16
     const r=8+age*(25+n*4)
     g.drawImage(vapour,x-r,y-r,2*r,2*r)
    }
    g.restore()
   }
  }
  g.restore()
  for(const {x,y,contact} of feet){
   if(contact<.01)continue
   g.save();g.translate(x,y)
   g.globalAlpha*=contact
   // Мягкая кромка сугроба перекрывает самый низ копыта.
   shadow(g,0,2,26,6,'#a6c8f2f0')
   g.fillStyle='#d3e6fbbd';g.beginPath();g.moveTo(-17,1)
   g.quadraticCurveTo(-10,-5,0,-2);g.quadraticCurveTo(10,-6,16,1)
   g.quadraticCurveTo(0,4,-17,1);g.fill()
   if(!lite&&brake<1){
    for(let j=0;j<5;j++){
     const u=((elapsed+220+j*48)/240)%1
     g.fillStyle='#f8fdff';g.beginPath()
     g.arc(5+u*(16+j*6),-Math.sin(u*Math.PI)*(5+j*3),2.6*(1-u)*(1-brake),0,Math.PI*2);g.fill()
    }
   }
   g.restore()
  }
  g.restore()
 }
 function team(g,t,empty,lite=false){
  const {x,y,size,tilt,angle}=flightAt(t)
  const air=1-ease(limit((t-touchdown+410)/410))+ease(limit((t-walking+40)/350))
  const cosine=Math.cos(angle),sin=Math.sin(angle)
  const facing=cosine<0?-1:1
  const arrival=ease(limit(t/580)),departure=1-ease(limit((t-walking-425)/1070))
  g.save()
  g.globalAlpha=arrival*departure
  if(air<1){
   g.save()
   g.translate(x,route.base);g.scale(facing*size/512,size/512)
   g.globalAlpha*=1-air
   shadow(g,-533,15,547,88,'#b1cefff0')
   shadow(g,-539,22,487,53,'#6989c89c')
   shadow(g,-537,25,391,31,'#33487cba')
   g.restore()
   g.save();g.translate(x,route.base);g.scale(facing*size/512,size/512*.1)
   g.globalAlpha*=1-air
   haze(g,0,0,279,'#162a51cd')
   g.restore()
  }
  g.translate(x,y)
  g.scale(size/512,size/512)
  g.rotate(tilt*cosine+.038*sin)
  const tile=(n,x,y,s)=>g.drawImage(sleigh,n%3*320,Math.floor(n/3)*320,320,320,x,y,s,s)
  // Плавно смешиваем соседние ракурсы вместо скачка между спрайтами.
  function pose(row,c,s,profile){
   const width=Math.abs(c),face=c<0?-1:1
   const near=ease(limit((.52-width)/.36))
   const far=bank.naturalWidth?ease(limit((.97-width)/.30)):0
   function layer(a,flip,paint){
    if(a<=.001)return
    g.save();g.globalAlpha*=a;g.scale(flip,1);paint();g.restore()
   }
   const index=s<0?2:0
   const turn=n=>g.drawImage(bank,(index+n)*192,row*192,192,192,-256,row?-270:-469,512,512)
   layer(1-far,face,profile)
   layer(far*(1-near),face,()=>turn(0))
   layer(far*near,1,()=>turn(1))
  }
  function carriage(){
   pose(0,cosine,sin,()=>tile(empty?3:0,-256,empty?-463:-470,512))
  }
  // Олени начинают вираж чуть раньше полозьев.
  const head=flightAt(t+78).angle
  const leadCos=Math.cos(head),leadSin=Math.sin(head)
  const animals=[]
  for(let i=0;i<2;i++){
   const k=(i?1:.876)*(1+.12*sin),phase=t/587+i*.32
   const planted=ease(limit((t-touchdown+410-i*45)/245))*(1-ease(limit((t-walking+45-i*45)/215)))
   const foreshorten=ease(limit((t-inbound)/(touchdown-inbound)))
   const length=i?mix(538,443,foreshorten):mix(753,623,foreshorten)
   const dx=-length*mix(cosine,leadCos,.53)+(i?-174:174)*leadSin
   const snowLine=mix(i?0:-45,i?29:-9,planted)
   const dy=-193*k+snowLine-air*(37+34*Math.cos(phase*2*Math.PI))+leadSin*(i?196:158)
   animals.push({i,dx,dy,k,phase,planted})
   for(const [color,line] of [['#8d3518',10],['#ffcd63',5]]){
    g.beginPath();g.moveTo(-162*cosine+(i?-72:72)*sin,empty?-232:-247)
    g.quadraticCurveTo(dx*.52-108*cosine,dy*.5-34-47*air,dx-74*k*cosine,dy-8)
    g.strokeStyle=color;g.lineWidth=line;g.stroke()
   }
  }
  if(sin>=0)carriage()
  for(const {i,dx,dy,k,phase,planted} of animals){
   g.save();g.translate(dx,dy);g.scale(k,k)
   if(planted<1){
    g.save();g.globalAlpha*=1-planted
    g.rotate(air*.045*Math.cos(phase*Math.PI*2))
    pose(1,leadCos,leadSin,()=>{
     // Совмещаем плечи с опорной позой, чтобы в момент посадки корпус не сдвигался.
     g.scale(1.6,1.6);g.translate(-243/1.6,-267/1.6)
     flyingDeer(g,sleigh,phase*Math.PI*2)
    })
    g.restore()
   }
   if(planted>0){
    g.globalAlpha*=planted
    g.scale(facing,1)
    settledDeer(g,t,i,k,lite)
   }
   g.restore()
  }
  if(sin<0)carriage()
  g.restore()
 }
 // Пушистый ореол рисуем из мягких световых пятен без обводки.
 function puff(inner,mid){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const g=c.getContext('2d')
  const grad=g.createRadialGradient(32,32,0,32,32,32)
  grad.addColorStop(0,inner);grad.addColorStop(.38,mid)
  grad.addColorStop(1,mid.slice(0,7)+'00')
  g.fillStyle=grad;g.fillRect(0,0,64,64)
  return c
 }
 const vapour=puff('#fcffffed','#c7e4ff66')
 const mist=puff('#ffd188ec','#ffab534f'),glint=puff('#fff7d8ff','#ffc4667d')
 function trail(g,t,lite){
  const leaving=t>=walking
  const age=leaving?860:2490
  const from=Math.max(leaving?walking:0,t-age),until=Math.min(t,leaving?walking+1330:touchdown)
  if(from>=until)return
  const step=lite?24:12
  const fade=leaving?.6:1-ease(limit((t-touchdown)/1280))
  if(fade<=0)return
  g.save();g.globalCompositeOperation='lighter'
  // Каждая частица рождается в фиксированный момент, а не сдвигается
  // вместе с окном видимого следа при смене частоты кадров.
  const cache=route.dust||(route.dust=[])
  for(let id=Math.ceil(from/step);id*step<=until;id++){
   const at=id*step
   if(at>=outbound&&at<inbound)continue
   const index=at/12
   let particle=cache[index]
   if(!particle){
    const p=position(at),b=position(at+12)
    const v=Math.hypot(b.x-p.x,b.y-p.y)
    const seed=Math.sin(index*79.345)*43658.545
    const noise=seed-Math.floor(seed)
    particle={...p,v,noise}
    cache[index]=particle
   }
   const {x,y,size,noise}=particle
   const u=(t-at)/age
   const a=fade*ease(limit(at/500))*ease(limit((t-at)/130))*(1-u)**1.65
   if(a<.003||x<-size||x>w+size||y<-size)continue
   const wide=Math.max(7,size*(.238+u*.48))
   const r=wide*(1.14+.45*noise)
   const z=noise*6.283
   const px=x+wide*(.13+u*.63)*Math.sin(z+u*1.6)
   const py=y+size*.225+wide*((.13+u*.65)*Math.cos(z+u)+u*.58)
   const opacity=a*Math.min(.98,Math.max(.09,particle.v/wide*(lite?2:1)))
   g.globalAlpha=opacity*.72
   g.drawImage(mist,px-r,py-r,2*r,2*r)
   if(!lite||id%2===0){
    const s=wide*(.46+.49*noise)
    g.globalAlpha=opacity*(.21+noise*.21)
    g.drawImage(glint,px-s,py-s,2*s,2*s)
   }
   if(noise<.22)continue
   const pulse=.5+.5*Math.sin(t*.005+index*2.39)
   const radius=Math.max(1.05,size*.024)*(.65+.9*pulse)*(1-.4*u)
   const sx=px+Math.sin(index*21.37)*wide*(.29+u)
   const sy=py+Math.cos(index*14.15)*wide*(.33+u)
   g.globalAlpha=a*(.32+.67*pulse)
   g.fillStyle=noise<.34?'#cff6ff':'#fff1c1'
   if(noise>.86){
    g.drawImage(glint,sx-radius*4,sy-radius*4,radius*8,radius*8)
    star(g,sx,sy,radius*2)
   }else{
    g.beginPath();g.arc(sx,sy,radius*.61,0,Math.PI*2);g.fill()
   }
  }
  g.restore()
 }
 function landingSnow(g,t,lite){
  const u=limit((t-touchdown)/1200)
  if(!u||u===1)return
  const {stop,base,scale}=route
  g.save();g.translate(stop,base);g.scale(-side*scale,scale)
  for(let j=0;j<(lite?20:52);j++){
   const f=limit(u*1.35-j%7*.055)
   const x=.15+Math.cos(j*41)*(.16+.48*f)+.35*f
   const y=-Math.sin(Math.PI*f)*(.09+.26*Math.cos(j*8)**2)
   g.globalAlpha=.72*(1-f)*ease(limit(u*10))
   g.fillStyle='#ebfaff';g.beginPath();g.arc(x,y,.009+(j%4)*.006,0,2*Math.PI);g.fill()
  }
  g.restore()
 }
 // Выход собран в координатах бокового кадра саней. Линия снега — y=289.
 const seatMask=new Path2D('M55 114 L118 111 L119 87 L133 63 L136 8 L236 8 L231 75 L225 111 L216 132 L216 156 Q203 158 193 174 Q169 209 139 209 L95 213 L86 192 L87 174 L107 161 L60 147 Z')
 // Ближняя секция борта откидывается на петлях и образует ступень.
 // Координаты привязаны к кадру пустых саней. Линия полозьев проходит по y=289.
 const panel=new Path2D('M79 172 Q82 205 100 207 Q155 217 190 174 Q205 154 231 151 L231 247 L79 247 Z')
 const sill=246,stepY=275
 function foldStep(g,open){
  g.save()
  // Интерполируем видимую высоту, чтобы кромка не ускорялась у упора.
  // Наружная часть створки укорачивается в перспективе до кромки порога.
  if(open<1){
   g.save()
   g.translate(0,sill);g.scale(1,1-open);g.translate(0,-sill)
   g.clip(panel)
   g.drawImage(sleigh,0,320,320,320,0,0,320,320)
   g.restore()
  }
  if(open>0){
   // Изнутри видна обитая бархатом подножка с золотой кромкой.
   const depth=(stepY-sill)*open
   g.translate(155,sill)
   g.scale(1,depth/(stepY-sill))
   const velvet=g.createLinearGradient(0,0,0,29)
   velvet.addColorStop(0,'#4c0a19');velvet.addColorStop(.83,'#b52e32');velvet.addColorStop(1,'#691425')
   g.fillStyle=velvet;g.strokeStyle='#e2a249';g.lineWidth=4
   g.beginPath();g.moveTo(-76,0);g.lineTo(76,0);g.lineTo(88,28);g.lineTo(-86,28);g.closePath();g.fill();g.stroke()
   g.fillStyle='#752b12';g.fillRect(-87,28,176,7)
   g.fillStyle='#ffe096';g.fillRect(-87,26,176,4)
  }
  g.restore()
 }
 // Единая шкала для петель, опоры сапог и снега в момент касания.
 const dismount={unfold:970,first:1010,step:1580,next:1610,snow:2250,last:2180,planted:2780,close:2810,closed:3440}
 function riderAt(t){
  const {stop,base,scale,standAt,finishAt}=route
  const ms=t-stepOut,d=dismount
  const ramp=(a,b)=>ease(limit((ms-a)/(b-a)))
  const progress=ease(limit((t-walking)/(arrived-walking)))
  const open=ramp(0,d.unfold)*(1-ramp(d.close,d.closed))
  const lean=ramp(0,400),rise=ramp(310,1010)
  const first=ramp(d.first,d.step),transfer=ramp(1260,1850)
  const next=ramp(d.next,d.snow),down=ramp(1800,2390),last=ramp(d.last,d.planted)
  // Центр тяжести сдвигается чуть раньше опорной ноги. Пока сапог на
  // ступени, корпус продолжает движение без остановки в вершине шага.
  const out=.054*rise+.25*ramp(950,1750)+.42*ramp(1510,2390)+.276*ramp(2110,2880)
  const x=mix(mix(stop,standAt,out),finishAt,progress)
  const floor=289+320*.19
  const sole=269-34*rise-4*Math.sin(first*Math.PI)+33*transfer+
    (floor-268)*down-4*Math.sin(last*Math.PI)
  // Масштаб растёт вместе с опусканием стопы, без скачка высоты головы.
  const zoom=.51+.056*rise+.076*transfer+.159*down+.124*ramp(1870,2870)
  const y=base+(sole-289)*scale/320
  const z=scale*zoom*512/320
  return {x,y:mix(y,ground+59*unit,progress),z:mix(z,unit*986,progress),
    open,lean,rise,first,transfer,next,down,last,sole,zoom,floor}
 }
 function drawBoot(g,img,lead,px,py,size,angle,cx,sole,zoom){
  const mid=lead?333:226,sx=lead?281:185,sw=lead?105:94
  g.save()
  g.translate(px,py)
  g.rotate(angle)
  g.scale(size,size)
  const extra=Math.max(0,(py-sole)/size)
  const shin=(cx+(lead?42:-42)*zoom-px)/size
  const leather=g.createLinearGradient(-29,0,29,0)
  leather.addColorStop(0,'#390b1a');leather.addColorStop(.52,'#802634');leather.addColorStop(1,'#481222')
  g.strokeStyle=leather;g.lineWidth=51;g.lineCap='round'
  g.beginPath();g.moveTo(shin,-66-extra);g.lineTo(0,-29);g.stroke()
  g.drawImage(img,sx,512+452,sw,52,sx-mid,-49,sw,52)
  g.restore()
 }
 function drawCoat(g,img,cx,sole,zoom,bow){
  g.save();g.translate(cx,sole);g.scale(zoom,zoom)
  g.translate(0,-280);g.rotate(bow);g.translate(0,280)
  g.drawImage(img,0,512,512,452,-277,-501,512,452)
  g.drawImage(img,145,512+452,40,35,145-277,-49,40,35)
  g.globalCompositeOperation='lighter'
  haze(g,-126,-441,49,'#67d8ff88')
  g.fillStyle='#fff';star(g,-126,-441,13);g.restore()
 }
 // Лёгкий бег начинается после спуска на снег.
 function runFromSleigh(g,t,img){
  const u=limit((t-walking)/(arrived-walking)),steps=u*5
  const {x,y,z}=riderAt(t)
  const age=t-arrived
  const pose=u<.045?3:[0,1,2,1][Math.floor(steps*2)%4]
  drawPose(g,img,pose,x,y,z,z*.014*Math.sin(Math.PI*(steps%1)),age)
 }
 function exitSleigh(g,t,img,lite){
  const {stop,base,scale,standAt}=route
  const {x,open,lean,rise,first,transfer,next,down,last,sole,zoom,floor}=riderAt(t)
  const ms=t-stepOut
  const ramp=(start,length)=>ease(limit((ms-start)/length))
  const turn=ramp(195,205)
  const cx=160+side*(stop-x)*320/scale
  const target=160+side*(stop-standAt)*320/scale
  g.save()
  g.translate(stop,base);g.scale(-side*scale/320,scale/320);g.translate(-160,-289)
  // Вместо сплошной наружной стенки видна внутренняя часть кузова.
  g.save();g.clip(panel)
  const lining=g.createLinearGradient(0,166,0,sill)
  lining.addColorStop(0,'#a22327');lining.addColorStop(.79,'#370917');lining.addColorStop(1,'#78201b')
  g.fillStyle=lining;g.fillRect(74,150,166,98)
  g.strokeStyle='#dea855';g.lineWidth=6;g.stroke(panel)
  g.restore()
  if(turn<1){
   g.save();g.globalAlpha*=1-ease(limit((turn-.33)/.67))
   g.translate(153-lean*8,180+lean*3);g.rotate(-.048*lean);g.translate(-153,-180)
   g.clip(seatMask)
   g.drawImage(sleigh,0,0,320,320,0,-4.75,320,320)
   g.restore()
  }
  if(turn>0){
   g.save();g.globalAlpha*=ramp(1530,720)
   shadow(g,target,floor,211,35,'#0d153bd9');g.restore()
  }
  // Ноги проходят порог по очереди. Опорный сапог зафиксирован до переноса веса.
  function boot(lead){
   const mid=lead?333:226
   const home=160+(mid-277)*.566,end=target+(mid-277)*.925
   const px=lead?mix(mix(home,218,first),end,last):mix(home,end,next*next)
   const arc=u=>Math.sin(Math.PI*u)
   const py=lead?mix(mix(235,stepY,first)-32*arc(first),floor,last)-13*arc(last):
     mix(235,floor,next)-48*arc(next)
   const size=lead?mix(mix(.566,.649,first),.925,last):mix(.566,.925,next)
   drawBoot(g,img,lead,px,py,size,-.22*(lead?arc(first)+arc(last):arc(next)),cx,sole,zoom)
  }
  if(turn>0){
   g.save();g.globalAlpha*=turn
   const bow=.07*Math.sin(Math.PI*rise)+.052*(first-transfer)+.045*(down-last)
   const dip=6*Math.sin(Math.PI*ramp(dismount.snow,335))+4*Math.sin(Math.PI*ramp(dismount.planted,355))
   if(first)foldStep(g,open)
   else{g.beginPath();g.rect(-150,-400,700,400+sill);g.clip()}
   boot(false);boot(true)
   drawCoat(g,img,cx,sole+dip,zoom,bow)
   g.restore()
   for(const [mid,start] of [[226,dismount.snow],[333,dismount.planted]]){
    const u=limit((ms-start)/305)
    if(u<=0||u>=1)continue
    for(let i=0;i<(lite?5:12);i++){
     g.globalAlpha=(1-u)*.85
     const sx=target+(mid-277)*.925+(15+u*52)*Math.cos(i*8)
     const sy=floor-u*(1-u)*(48+47*Math.sin(i*12)**2)
     g.fillStyle='#e7f6ff';g.beginPath();g.arc(sx,sy,1+2*(1-u),0,Math.PI*2);g.fill()
    }
   }
  }
  if(!first)foldStep(g,open)
  g.restore()
 }
 function sleighScene(g,t,img,lite){
  if(t<walking+1650){
   trail(ctx,t,lite)
   team(ctx,t,t>=stepOut,lite)
   landingSnow(ctx,t,lite)
  }
  if(t>=stepOut&&t<walking)exitSleigh(ctx,t,img,lite)
  if(t>=walking&&t<arrived)runFromSleigh(g,t,img)
  if(t>=arrived){
   const {x,y,z}=riderAt(t)
   drawPose(g,img,greetingPose(t-arrived),x,y,z,0,t-arrived)
  }
 }
 const greetingPose=age=>age<200?3:age<480?4:age<1880?[5,4,5,4][Math.floor((age-480)/350)]:4
 function entranceScene(g,t,img,lite){
  if(entrance==='sleigh'&&sleigh.naturalWidth)return sleighScene(g,t,img,lite)
  const magic=entrance==='magic',tree=entrance==='tree'
  const delay=tree?1570:0,walkTime=tree?1940:3850
  const age=t-(magic?3120:delay+walkTime)
  if(tree&&t<delay){
   if(peekImage?.naturalWidth){
    ctx.save()
    visits.paintPeek(ctx,peekImage,{w,h,cx:treeX,s:unit,top:ground-1295*unit},t/delay,true,side)
    ctx.restore()
   }
   return
  }
  const u=magic?1:limit((t-delay)/walkTime)
  const {x,y,z}=pathAt(u,entrance)
  const steps=u*(tree?4:9),stride=steps%1
  const lift=Math.sin(stride*Math.PI)
  const dx=Math.sin(steps*Math.PI)*z*.019
  const pose=u<1?[0,1,2,1][Math.floor(steps*2)%4]:
   greetingPose(age)
  // Пока персонаж огибает ёлку, ветви закрывают часть шубы.
  const layer=tree&&u<.86?ctx:g
  if(!magic&&u<1)frostTrail(layer,u,z,entrance,lite)
  layer.save()
  if(magic&&age<0){
   apparition(layer,img,x,y,z,t)
   layer.globalAlpha=ease(limit((t-1530)/1260))
  }else if(!magic)layer.globalAlpha=ease(limit(u*5))
  if(!magic&&u<1){
   layer.save()
   layer.fillStyle='#182a52'
   layer.globalAlpha*=.32*ease(limit((1-u)*7))
   layer.beginPath();layer.ellipse(x,y,z*.235,z*.027,0,0,2*Math.PI);layer.fill()
   layer.restore()
  }
  drawPose(layer,img,pose,x+dx,y,z,lift*z*.016,age)
  layer.restore()
  if(magic)snowMagic(g,t,lite)
 }
 function grandfather(g,t,img,rays){
  if(!img)return
  if(entrance)return entranceScene(g,t,img,rays<20)
  const u=limit(t/3050),f=ease(u),step=u*8
  const walk=step%1
  const size=unit*(290+755*f)
  const dest=treeX+side*897*unit
  const px=dest+side*(1-f)*145*unit+Math.sin(step*Math.PI)*size*.017
  const py=ground+unit*(59-443*(1-f))
  const bounce=Math.sin(walk*Math.PI)*size*.025
  const age=t-3050
  const pose=u<1?[0,1,2,1][Math.floor(step*2)%4]:
   age<220?3:age<520?4:age<2360?[5,5,4,5,5,4][Math.min(5,Math.floor((age-520)/305))]:age<2950?3:4
  g.save();g.globalAlpha=ease(limit(t/480))
  drawPose(g,img,pose,px,py,size,bounce,age)
  g.restore()
 }
 function drawPose(g,img,pose,px,py,size,bounce,age){
  const mid=[277,270,268,277,268,260][pose]
  const feet=[496,487,496,501,501,501][pose]
  g.save();g.translate(px,py);g.scale(-side*size/512,size/512)
  g.save();g.scale(1,.17);haze(g,0,0,247,'#0d153bd9');g.restore()
  g.translate(0,-bounce*512/size)
  g.drawImage(img,pose%3*512,Math.floor(pose/3)*512,512,512,-mid,-feet,512,512)
  const x=[154,157,150,151,145,140][pose]-mid,y=60-feet
  const flash=age>0&&age<1400?Math.sin(age/1400*Math.PI):0
  g.globalCompositeOperation='lighter'
  haze(g,x,y,49+61*flash,'#67d8ff88')
  g.fillStyle='#fff';star(g,x,y,13+flash*26)
  g.restore()
 }
 function draw(g,time,img,rays){
  const lead=entrance==='sleigh'?touchdown-480:0
  const t=Math.min(duration+lead,Math.max(0,time))
  drawSky(t-lead,rays)
  grandfather(g,t,img,rays)
 }
 return {layout,draw,clear,get flying(){return entrance==="sleigh"},get approachEnd(){return arrived},get duration(){return duration+(entrance==="sleigh"?touchdown-480:0)},choose,loading:()=>entrance==='sleigh'&&(!sleigh.complete||!bank.complete)}
})()
