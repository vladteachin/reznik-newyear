// Все места заданы в координатах исходной ёлки. Номер места сохраняется независимо от размера экрана.
const decor = (() => {
 const sets = {
  ball:['Шар', 116, ['red','teal','gold','red','red'], ['Рубиновый','Бирюзовый','Золотой','Синий','Сиреневый'],[0,0,0,220,286]],
  cookie:['Пряник',165,['cookie','cookie','cookie'],['Медовый','Шоколадный','Ванильный'],[0,0,0]],
  bow:['Бант',202,['bow'],['Красный','Золотой','Зелёный','Синий','Сиреневый'],[0,51,128,220,286]],
  cane:['Леденец',104,['cane'],['Красный','Розовый','Мятный','Синий'],[0,326,156,216]],
  bells:['Бубенцы',182,['bells'],['Золотые','Серебряные'],[0,0]],
  heart:['Сердце',136,['heart'],['Красное','Розовое','Изумрудное','Синее'],[0,325,145,218]],
  mini:['Снеговичок',142,['mini'],['Сиреневый','Красный','Бирюзовый'],[0,65,257]],
  crystal:['Снежинка',152,['ice'],['Ледяная','Золотая','Голубая'],[0,0,0]]
 }
 const shapes=Object.keys(sets)
 // Два, три, четыре и пять мест. По краям ветви опускаются ниже.
 const points=[
  [483,236],[688,248],
  [355,461],[582,429],[817,463],
  [233,702],[471,657],[704,673],[938,700],
  [137,964],[357,936],[586,911],[819,945],[1040,963]
 ]
 const snow=[[-233,1320],[1405,1320]]
 const sides=['Слева','Справа']
 const snowTypes=['scarf','earflap','hat'],stars=['star','ruby','blue','ice']
 const boxes=[
  {src:'boxRed',filter:'none',name:'Красный'},
  {src:'boxTeal',filter:'none',name:'Бирюзовый'},
  {src:'boxRed',filter:'hue-rotate(286deg) brightness(1.13)',name:'Фиолетовый'}
 ]
 // Номер варианта остаётся совместимым с прежними сохранениями.
 const gifts=[[0,1,2],[1,0,2],[2,0,1],[2,1,0],[0,2,1],[1,2,0]]
 const giftPlaces=[[288,1071,248,-.055],[584,1117,248,0],[877,1094,222,.055]]
 function swapGift(d,from,to){
  const order=gifts[d.gift].slice()
  ;[order[from],order[to]]=[order[to],order[from]]
  d.gift=gifts.findIndex(row=>row.every((v,i)=>v===order[i]))
 }
 const palettes=[['#ffae22'],['#72d6ff'],['#ff4767','#ffcf33','#3cf0ac','#77baff'],['#f996ff','#b799ff']]
 const amount=n=>n>=6?points.length:[0,2,5,7,10,12][n]
 // Вид, цвет, место в демонстрационной композиции. Первые семь соответствуют старым наградам.
 const defaults=[
  ['ball',0,1],['ball',2,5],['ball',1,3],['ball',0,11],['cookie',0,2],['cane',0,4],['bow',0,12],
  ['crystal',0,0],['heart',0,7],['bells',0,8],['ball',1,9],['mini',0,10],
  ['ball',2,13],['ball',1,6]
 ]
 // Перенос старых ёлок с 14 местами. Сначала сохраняем ярус и сторону,
 // затем переносим оставшиеся игрушки на ближайшие свободные ветви.
 function migrate(d){
  const oldX=[513,667,370,514,658,802,224,368,512,660,804,948,102,241,380,519,658,797,936,1075]
  const oldY=at=>at<2?243:at<6?449:at<12?675:950
  const occupied=new Set(),pairs=[]
  d.items.forEach((item,i)=>{
   if(item.at==null||oldX[item.at]===undefined)return
   points.forEach(([x,y],at)=>{
    const distance=(oldX[item.at]-x)**2+2*(oldY(item.at)-y)**2
    pairs.push({i,at,distance})
   })
  })
  const kept=new Map()
  for(const {i,at} of pairs.sort((a,b)=>a.distance-b.distance)){
   if(kept.has(i)||occupied.has(at))continue
   occupied.add(at);kept.set(i,at)
  }
  const next=[]
  d.items.forEach((item,i)=>{if(kept.has(i))next.push({...item,at:kept.get(i)})})
  d.items.forEach(item=>{if(item.at==null&&next.length<points.length)next.push(item)})
  if(d.items.length>points.length)d.previousLayout=d.items
  d.items=next
 }
 function init(s){
  const earnedBefore=[0,0,2,4,6,7,7,7][score(s)]
  if(!s.decor)s.decor={items:[],shape:0,palette:0,pattern:0,lights:true,snowType:0,snowAt:null,gift:0,star:0}
  const d=s.decor
  if(d.version===4)return
  if(d.items.length)migrate(d)
  if(!d.version&&d.snowAt!=null)d.snowAt=d.snowAt<2?0:1
  d.items=defaults.map(([kind,color,at],i)=>d.items[i]??{kind,color,at:i<earnedBefore?at:null})
  d.version=4
 }
 function fill(s,limit=points.length){
  const items=s.decor.items.slice(0,limit)
  const free=new Set(points.map((_,at)=>at))
  for(const item of items)if(item.at!==null)free.delete(item.at)
  items.forEach((item,i)=>{
   if(item.at===null&&free.delete(defaults[i][2]))item.at=defaults[i][2]
  })
  const remaining=free.values()
  for(const item of items)if(item.at===null)item.at=remaining.next().value
 }
 function sample(){
  const s={solved:Array(7).fill(true)}
  init(s)
  s.decor.items.forEach((item,i)=>{item.at=defaults[i][2]})
  s.decor.snowAt=1
  return s
 }
 // На общую поляну передаётся только ёлка. Снеговик остаётся в личной сцене.
 function forClearing(d){
  const {items,shape,palette,pattern,lights,gift,star}=d
  return {items:items.map(({kind,color,at})=>({kind,color,at})),shape,palette,pattern,lights,gift,star}
 }
 function art(item){
  const [name,width,images,colors,hues]=sets[item.kind]
  const i=item.color,src=images[i]||images[0]
  let filter=hues[i]?'hue-rotate('+hues[i]+'deg)':'none'
  if(item.kind==='cookie')filter=['none','brightness(.67) saturate(.8)','brightness(1.23) saturate(.55)'][i]
  if(item.kind==='bells'&&i===1)filter='grayscale(1) brightness(1.3)'
  if(item.kind==='crystal')filter=['none','sepia(1) saturate(3)','sepia(1) saturate(4) hue-rotate(155deg)'][i]
  return {src,width,filter,name,colors}
 }
 function legal(items,index){
  const occupied=new Set(items.filter((t,i)=>i!==index&&t.at!==null).map(t=>t.at))
  return points.map((_,at)=>at).filter(at=>!occupied.has(at))
 }
 // Ограничиваем высоту длинных игрушек, чтобы они не задевали соседний ярус.
 function fittedWidth(item,aspect){
  const at=item.at
  const height=at<2?180:at<5?186:at<9?202:212
  const width=at<2?160:at<5?181:at<9?194:196
  return Math.min(sets[item.kind][1]*1.36,width,height/aspect)
 }
 return {init,sample,forClearing,sets,shapes,points,snow,sides,snowTypes,stars,gifts,boxes,giftPlaces,swapGift,fill,palettes,art,legal,amount,fittedWidth}
})()

