// Олень в полёте. Точки суставов в локальных координатах стоящего
// оленя из art/sleigh.webp. Изображения частей готовим один раз.
const flyingDeer=(()=>{
 let parts
 function prepare(sheet){
  function piece(x,y,w,h,outline,shade=false){
   const image=document.createElement('canvas')
   image.width=w;image.height=h
   const c=image.getContext('2d')
   c.translate(-x,-y);c.clip(new Path2D(outline))
   c.drawImage(sheet,640,320,320,320,0,0,320,320)
   if(shade){
    c.globalCompositeOperation='source-atop';c.fillStyle='#34152654';c.fillRect(x,y,w,h)
   }
   return {image,x,y}
  }
  const body=piece(0,0,320,211,'M0 0H320V164H263Q249 167 246 180Q241 195 198 200Q143 210 96 200H0Z')
  function legs(shade){
   return {
    arm:piece(116,172,35,65,'M119 185Q127 165 142 184L145 199L146 225Q134 245 122 225Z',shade),
    wrist:piece(116,210,35,63,'M122 219Q133 207 145 219L150 263Q135 281 121 263Z',shade),
    front:piece(113,250,42,45,'M123 256Q132 249 147 255L153 292H114L114 274Z',shade),
    thigh:piece(204,157,65,68,'M220 165Q237 153 246 169L248 190Q249 199 260 204Q270 211 260 220Q248 224 238 217L211 204L207 188Q219 182 220 165Z',shade),
    hock:piece(235,202,43,72,'M242 210Q252 201 264 208L274 265Q261 280 248 264Z',shade),
    rear:piece(238,250,40,44,'M249 256Q258 249 273 255L277 292H239L239 275Z',shade)
   }
  }
  return {body,near:legs(false),far:legs(true)}
 }
 function paint(g,p){g.drawImage(p.image,p.x,p.y)}
 // Вращаем звенья вокруг суставов. Начало каждого следующего звена
 // всегда совпадает с концом предыдущего, в том числе в середине шага.
 function swing(g,x,y,angle,p){
  g.translate(x,y);g.rotate(angle);g.translate(-x,-y)
  paint(g,p)
 }
 function legs(g,p,phase,far){
  const front=phase+(far?.48:-.24)
  const back=phase+(far?-.13:.56)
  const reach=.80+.47*Math.cos(front)-.40*Math.sin(front)
  const fold=-.10+1.16*Math.cos(front)+.35*Math.sin(front)
  g.save()
  if(far)g.translate(-19,-5)
  swing(g,130,186,reach,p.arm)
  swing(g,134,224,fold-reach,p.wrist)
  swing(g,134,262,-.14-.24*Math.sin(front),p.front)
  g.restore()
  const push=-.07-.38*Math.cos(back)-.19*Math.sin(back)
  const tuck=-.07-.82*Math.cos(back)-.32*Math.sin(back)
  g.save()
  if(far)g.translate(-20,-6)
  swing(g,227,178,push,p.thigh)
  swing(g,253,214,tuck-push,p.hock)
  swing(g,260,261,-.05-.24*(1-Math.cos(back)),p.rear)
  g.restore()
 }
 return function draw(g,sheet,phase){
  if(!parts)parts=prepare(sheet)
  legs(g,parts.far,phase,true)
  legs(g,parts.near,phase,false)
  paint(g,parts.body)
 }
})()
