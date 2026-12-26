// Для личной сцены и общей поляны используем одни и те же картинки,
// расположение украшений, цвета, тени и размеры. Анимации остаются в winter.js.
function createTreePainter(c,images,swing,onLamp){
 let level,look,moving,allowance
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
 function garland(x,y,endX,endY,drop,count){
  const d='M'+x+' '+y+' Q'+(x+endX)/2+' '+((y+endY)/2+drop*2)+' '+endX+' '+endY
  path(d,null,'#402410',8);path(d,null,'#eba536',5);path(d,null,'#ffe48a',2)
  for(let i=0;i<count;i++){
   const k=(i+.5)/count,px=x+(endX-x)*k,py=y+(endY-y)*k+4*drop*k*(1-k)
   const palette=decor.palettes[look?.palette||0],color=palette[i%palette.length]
   onLamp?.(px,py+9,color)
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
 function decoratedTree(tryTop){
  if(level>=1&&look.lights)for(const curve of strings[look.pattern])garland(...curve)
  const placed=look.items.slice(0,allowance).filter(item=>item.at!==null)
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
  if(level>=7||tryTop){
   const hue=['#ffba29','#ff4844','#5dbbff','#c5f3ff'][look.star]
   glow(586,40,230,hue+'aa');glow(586,32,144,hue+'be')
   sprite(decor.stars[look.star],586,-85,233)
   glow(586,38,86,hue+'ab');spark(586,37,42,'#fffedb')
  }
 }
 function tree(tryTop){
  local(590,1290,()=>{c.scale(1,.125);glow(0,0,630,'#051131da');glow(0,0,395,'#111a35db')})
  if(images.tree)c.drawImage(images.tree,0,0)
  if(look){decoratedTree(tryTop);return}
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
 return {icon,dot,glow,local,box,sprites,extras,
  draw(n,design,selected=null,limit=decor.amount(n),tryTop=false){
   allowance=limit
   level=n;look=design;moving=selected
   tree(tryTop)
  }}
}
