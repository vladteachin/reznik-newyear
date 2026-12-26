const studio=(()=>{
 const panel=document.querySelector('#studio'),layer=document.querySelector('#targets')
 const sections=['Гирлянда','Игрушки','Снеговик','Подарки','Верхушка']
 const unlock=[1,1,5,6,7],rewardTab=[0,1,1,1,1,2,3,4]
 const costumes=['Красный шарф','Ушанка','Цилиндр']
 const topper=['Золотая звезда','Рубиновая звезда','Ледяная звезда','Снежинка']
 let tab=0,index=0,drag=null,feedback='',backScroll=0,preview=false,party=false
 const d=()=>state.decor
 const count=()=>availableToys()
 // Последняя задача по-прежнему даёт награду. Примерить её можно на шаг раньше.
 const fitting=()=>!preview&&!allToys&&!state.party&&!!player?.lesson&&stars(state)>=player.goal-1&&stars(state)<player.goal
 const lockedTab=i=>rank()<unlock[i]&&!(i===4&&fitting())
 const target=i=>i===4&&player?.lesson?player.goal-1:unlock[i]===1?1:Math.ceil(unlock[i]*(player?.goal||state.solved.length)/7)
 const current=()=>d().items[index]
 const label=()=>count()?d().items.slice(0,count()).filter(item=>item.at===null).length:0
 function button(action,value,content,name,selected=false,attrs=''){
  return '<button type="button" data-do="'+action+'" data-val="'+value+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+selected+'" '+attrs+'>'+content+'</button>'
 }
 const icon=(name,filter)=>winter.icon(name,filter)
 const picture=item=>{const a=decor.art(item);return icon(a.src,a.filter)}
 const positions=['Слева','По центру','Справа']
 let selectedGift=null
 const giftAt=i=>decor.boxes[decor.gifts[d().gift][i]]
 const giftIcon=i=>icon(giftAt(i).src,giftAt(i).filter)
 const giftLabel=i=>positions[i]+' · '+giftAt(i).name
 function chooseGift(to,from=selectedGift){
  if(from===null||from===to){
   selectedGift=from===null?to:null
   feedback=selectedGift===null?'':'Теперь нажми на второй подарок.'
   return draw()
  }
  decor.swapGift(d(),from,to)
  selectedGift=null
  chime(2)
  save('')
 }
 function giftTargets(scene){
  decor.giftPlaces.forEach(([x,y,width],i)=>{
   const [px,py,s]=winter.position(x,y+width*.53)
   const hit=document.createElement('button')
   hit.className='gift-spot'
   hit.style.left=(scene.left+px+scrollX)+'px'
   hit.style.top=(scene.top+py+scrollY)+'px'
   hit.style.width=hit.style.height=(width*s)+'px'
   hit.dataset.drag='gift'
   hit.dataset.val=i
   hit.setAttribute('aria-label',giftLabel(i))
   hit.setAttribute('aria-pressed',String(selectedGift===i))
   hit.onclick=()=>chooseGift(i)
   layer.append(hit)
  })
 }
 const caption=t=>'<div class="caption">'+t+'</div>'
 const group=(s,cls='')=>'<div class="options '+cls+'">'+s+'</div>'
 function options(key,names,selected,items){
  return group(names.map((name,i)=>button(key,i,items?items(i):name,name,i===selected)).join(''),items?'artwork':'words')
 }
 function sectionButtons(){
  const imgs=['<span class="beads" aria-hidden="true">✦✦✦</span>',picture(current()),icon(decor.snowTypes[d().snowType]),giftIcon(1),icon(decor.stars[d().star])]
  return group(sections.map((title,i)=>{
   const locked=lockedTab(i)
   const badge=locked?'<small>'+lock+' '+target(i)+'</small>':''
   return button('tab',i,imgs[i]+'<span>'+title+'</span>'+badge,title+(locked?' · нужно решить '+target(i):''),i===tab,locked?'class="waiting"':'')
  }).join(''),'categories')
 }
 function toyPanel(){
  const item=current(),art=decor.art(item)
  const picked=d().items.slice(0,count()).map((o,i)=>button('pick',i,picture(o),'Игрушка '+(i+1)+' · '+decor.art(o).name+(o.at!==null?' на ёлке':''),i===index,
   'data-drag="toy" class="'+(o.at!==null?'placed':'')+'"')).join('')
  const shapes=decor.shapes.map(kind=>button('kind',kind,picture({kind,color:0}),decor.sets[kind][0],item.kind===kind)).join('')
  const colors=art.colors.map((color,i)=>button('color',i,picture({...item,color:i}),color,i===item.color)).join('')
  const fill=rank()>=6&&label()?'<button class="link fill" data-do="fill">Развесить остальные</button>':''
  return caption('Мои игрушки')+group(picked,'tray')+fill+
   caption('Форма <span>'+art.name+'</span>')+group(shapes,'shapes')+
   caption('Цвет <span>'+art.colors[item.color]+'</span>')+group(colors,'tints')
 }
 function lightsPanel(){
  const l=d()
  const names=['Тёплый','Ледяной','Разноцветный','Сиреневый']
  const choice=names.map((name,i)=>{
   const colors=decor.palettes[i]
   const bulbs=Array.from({length:4},(_,j)=>'<i style="--bulb:'+colors[j%colors.length]+'"></i>').join('')
   return button('palette',i,bulbs,name,l.palette===i)
  }).join('')
  return caption('Огоньки')+options('shape',['Лампочки','Звёздочки','Капельки'],l.shape)+
   caption('Цвет <span>'+names[l.palette]+'</span>')+group(choice,'palette')+
   caption('Как развесить')+options('pattern',['Дугами','По спирали','Волнами'],l.pattern)
 }
 function content(){
  if(lockedTab(tab)){
   const hints=['Откроется за первую решённую задачу.','Откроются за первую решённую задачу.','Нужно звёзд: '+target(2),'Нужно звёзд: '+target(3),'Нужно звёзд: '+target(4)]
   return '<div class="locked">'+lock+'<h3>'+sections[tab]+'</h3><p>'+hints[tab]+'</p>'+(tab>1?'<p>У тебя сейчас: '+starText(stars(state))+'</p>':'')+'</div>'
  }
  if(tab===0)return lightsPanel()
  if(tab===1)return toyPanel()
  if(tab===2)return caption('Снеговик <span>'+costumes[d().snowType]+'</span>')+
   group(costumes.map((name,i)=>button('snowType',i,icon(decor.snowTypes[i]),name,i===d().snowType,'data-drag="snow"')).join(''),'artwork')+
   caption('Место')+options('side',decor.sides,d().snowAt)
  if(tab===3)return caption('Подарки')+group(positions.map((name,i)=>
   button('swap',i,giftIcon(i)+'<span>'+name+'</span>',giftLabel(i),selectedGift===i,'data-drag="gift"')).join(''),'gift-row')
  return caption('Верхушка <span>'+topper[d().star]+'</span>')+options('star',topper,d().star,i=>icon(decor.stars[i]))
 }
 function actions(){
  if(lockedTab(tab))return ''
  if(tab===4&&fitting())return '<div class="advice">Верхушка появится с последней звездой.</div>'
  const removable=(tab===1&&current().at!==null)||(tab===2&&d().snowAt!==null)
  const msg=['',current().at===null?'Нажми на плюс или перетащи игрушку на ёлку.':'',
   '','Нажми на два подарка, чтобы поменять их местами.',''][tab]
  const link=tab===0?button('toggle',0,d().lights?'Снять':'Зажечь','Включить или снять гирлянду'):removable?button('remove',0,'Снять','Убрать в инвентарь'):''
  return '<div class="advice"><span>'+(feedback||msg)+'</span>'+link+'</div>'
 }
 function draw(){
  if(panel.hidden)return
  const focus=document.activeElement
  const id=panel.contains(focus)&&focus.dataset.do?'[data-do="'+focus.dataset.do+'"][data-val="'+focus.dataset.val+'"]':null
  const exit=preview?(teacher.keys?'В админку':'На главную'):rank()===7&&!party?'Назад':'К задачам'
  panel.innerHTML='<div class="row"><h2>Ёлка</h2><button class="link" data-do="close">'+exit+'</button></div>'+
   sectionButtons()+'<div class="workbench">'+content()+actions()+'</div>'+
   (preview?'<div class="row preview-footer"><button class="link" data-do="finale">Посмотреть финал</button><button class="link" data-do="reset">Начать заново</button></div>':
   party?'<button class="primary" data-do="celebrate">Встретить Новый год</button>':'<button class="primary" data-do="close">Готово</button>')
  if(id)panel.querySelector(id)?.focus({preventScroll:true})
  winter.show(rank(),d(),true)
  if(feedback)document.querySelector('#announce').textContent=feedback
 }
 function tryAll(keep=false){
  preview=true
  document.body.classList.remove('celebrating')
  if(!keep){
   // Всё уже открыто, но ничего не повешено: украшения развешивают сами.
   state=decor.sample()
   state.decor.items.forEach(item=>{item.at=null})
   state.decor.snowAt=null
  }
  home.hidden=true
  document.body.classList.add('playing')
  open(0,1)
 }
 // Наряжаем ёлку вместе и сразу переходим к поздравлению, сколько бы задач ни было решено.
 function celebration(){
  state.party=true;persist()
  party=true
  open(7,1)
 }
 async function finish(){
  const p=player
  if(p.finishing)return
  decor.fill(state,count())
  if(d().snowAt===null)d().snowAt=1
  d().lights=true
  persist();close()
  p.finishing=true
  try{
   chime(7)
   await show.tree()
   if(player!==p)return
   // После поздравления возвращаемся к той же нерешённой задаче.
   if(!isDone(state,state.current)&&!isReviewed(state,state.current))replayPlace={index:state.current,scroll:[]}
   celebrate()
  }finally{p.finishing=false}
 }
 function open(n,section=rewardTab[n]){
  selectedGift=null
  backScroll=scrollY
  tab=section
  index=Math.max(0,d().items.slice(0,count()).findIndex(o=>o.at===null))
  document.body.classList.add('editing')
  game.hidden=true;panel.hidden=false;layer.hidden=false
  window.scrollTo(0,0);feedback='';draw()
  panel.querySelector('[data-do="tab"][aria-pressed=true]').focus({preventScroll:true})
 }
 function close(){
  cancel()
  party=false
  if(preview){location.replace(teacher.keys?'admin':location.pathname);return}
  panel.hidden=true;layer.hidden=true;layer.replaceChildren()
  document.body.classList.remove('editing')
  game.hidden=false
  if(document.body.classList.contains('celebrating'))celebrate(false,true)
  else {winter.show(rank(),d());refresh()}
  const target=tab===4&&fitting()?'#chooseTop':'#decorate'
  document.querySelector(target)?.focus({preventScroll:true})
  window.scrollTo(0,backScroll)
 }
 function refresh(){
  const btn=document.querySelector('#decorate')
  if(!btn)return
  // Точка вместо числа: число игрушек ученики принимали за свои звёзды.
  const waiting=label()+Number(rank()>=5&&d().snowAt===null)
  btn.innerHTML='Нарядить ёлку'+(waiting?'<i class="fresh" role="img" aria-label="Есть новые украшения"></i>':'')
  const choose=game.querySelector('#chooseTop')
  if(choose){
   choose.innerHTML=icon(decor.stars[d().star])+'Выбрать верхушку'
   choose.title='Сейчас выбрана '+topper[d().star].toLowerCase()+'. Верхушка появится, когда наберёшь последнюю звезду.'
  }
 }
 function bind(won){
  const n=rank()
  const tools=document.createElement('div')
  tools.className='tree-actions'
  tools.innerHTML='<button id="decorate" type="button"></button>'+
   (fitting()?'<button id="chooseTop" type="button"></button>':'')+
   '<button type="button" id="party" hidden>Идём готовиться к Новому году</button><button type="button" id="watchFireworks" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v5m0 7v2M3 11h5m8 0h5M5 4l4 4m6 0 4-4M5 18l4-4m6 0 4 4m-7 1v3"/></svg>Посмотреть салют</button>'
  game.querySelector('.tabs').before(tools)
  const btn=tools.querySelector('#decorate')
  if(won)btn.className='reward'
  btn.onclick=()=>open(n,allToys?1:rewardTab[n])
  tools.querySelector('#party').onclick=celebration
  tools.querySelector('#party').hidden=!(partyOpen||player.test)
  if(fitting())tools.querySelector('#chooseTop').onclick=()=>open(n,4)
  refresh()
 }
 function targets(){
  layer.replaceChildren()
  if(panel.hidden||rank()<unlock[tab]||![1,2,3].includes(tab))return
  const scene=document.querySelector('#scene').getBoundingClientRect()
  if(tab===3)return giftTargets(scene)
  const snow=tab===2
  const coordinates=snow?[[40,1195],[1132,1195]]:decor.points
  const allowed=snow?[0,1]:decor.legal(d().items,index)
  const placed=snow?d().snowAt:current().at
  const marker=(at,other)=>{
   const [px,py]=snow&&at===placed?decor.snow[at]:coordinates[at]
   const [x,y,s]=winter.position(px,snow&&at===placed?py-264:py)
   const spot=document.createElement('button')
   const here=at===placed
   spot.style.left=(scene.left+x+scrollX)+'px';spot.style.top=(scene.top+y+scrollY)+'px'
   spot.style.setProperty('--diameter',Math.max(23,Math.min(68,(snow?176:165)*s))+'px')
   spot.className='spot'+(here?' here':'')+(other!==undefined?' occupied':'')
   spot.dataset.at=at
   const title=other!==undefined?'Выбрать игрушку '+(other+1):(here?'Переместить · ':'')+(snow?decor.sides[at]+' от ёлки':'Ветка '+(at+1))
   spot.setAttribute('aria-label',title)
   spot.textContent=here||other!==undefined?'':'+'
   if(other!==undefined||here){
    spot.dataset.drag=snow?'snow':'toy'
    if(other!==undefined)spot.dataset.pick=other
   }
   if(other===undefined)spot.dataset.drop=at
   spot.onclick=()=>other!==undefined?select(other):place(at)
   layer.append(spot)
  }
  allowed.forEach(at=>marker(at))
  if(!snow)d().items.slice(0,count()).forEach((item,i)=>{if(i!==index&&item.at!==null)marker(item.at,i)})
 }
 function save(message){
  if(!preview)persist()
  feedback=message;draw()
 }
 function select(i){
  index=i;feedback='';draw()
 }
 function place(at){
  if(tab===1){
   if(!decor.legal(d().items,index).includes(at))return
   current().at=at
   winter.move(current())
  }else if(tab===2&&decor.snow[at])d().snowAt=at
  else return
  chime(2)
  save('')
  const placed=layer.querySelector('.here')
  if(placed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   placed.animate([{boxShadow:'0 0 0 1px #ffdb86'},{boxShadow:'0 0 0 16px #ffdb8600'}],{duration:480})
  }
 }
 function change(action,value){
  feedback=''
  const v=Number(value)
  if(action==='celebrate')return finish()
  if(action==='reset'&&preview)return tryAll()
  if(action==='finale'&&preview){
   panel.hidden=true;layer.hidden=true;layer.replaceChildren()
   document.body.classList.remove('editing')
   game.hidden=false
   return celebrate(true)
  }
  if(action==='close')return close()
  if(action==='tab'){selectedGift=null;tab=v;return draw()}
  if(lockedTab(tab))return
  if(action==='swap')return chooseGift(v)
  if(action==='fill'&&rank()>=6){
   decor.fill(state,count())
   chime(3)
   return save('Свободных веток не осталось.')
  }
  if(action==='side')return place(v)
  if(action==='pick')return select(v)
  if(action==='kind'){
   if(current().kind===value)return
   current().kind=value;current().color=0
  }else if(action==='color')current().color=v
  else if(action==='remove'){
   if(tab===2)d().snowAt=null
   else current().at=null
   feedback=''
  }else if(action==='toggle')d().lights=!d().lights
  else if(['shape','palette','pattern','star','snowType'].includes(action)){
   d()[action]=v
   if(tab===0)d().lights=true
  }else return
  save(feedback)
 }
 panel.onclick=e=>{
  const btn=e.target.closest('button[data-do]')
  if(btn)change(btn.dataset.do,btn.dataset.val)
 }
 function cancel(){
  if(!drag)return
  drag.ghost?.remove();drag.closest?.classList.remove('near')
  drag=null
 }
 function begin(e){
  const btn=e.target.closest('[data-drag]')
  if(!btn||e.button!==0||!e.isPrimary||panel.hidden||drag)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,btn}
 }
 panel.addEventListener('pointerdown',begin)
 layer.addEventListener('pointerdown',begin)
 window.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(!drag.ghost){
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
   const data=drag.btn.dataset
   if(data.pick!==undefined)select(+data.pick)
   if(data.do==='pick')select(+data.val)
   if(data.do==='snowType')change('snowType',data.val)
   const ghost=drag.ghost=document.createElement('div')
   ghost.className='ghost'
   ghost.innerHTML=tab===3?giftIcon(+data.val):tab===1?picture(current()):icon(decor.snowTypes[d().snowType])
   document.body.append(ghost)
  }
  drag.ghost.style.transform='translate('+(e.clientX-29)+'px,'+(e.clientY-30)+'px)'
  drag.closest?.classList.remove('near')
  drag.closest=null
  let best=tab===2?93:64
  const candidates=tab===3?document.querySelectorAll('[data-drag="gift"]'):layer.querySelectorAll('[data-drop]')
  for(const candidate of candidates){
   const r=candidate.getBoundingClientRect()
   if(tab===3&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))continue
   const dist=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)
   if(tab===3||dist<best){best=dist;drag.closest=candidate}
  }
  drag.closest?.classList.add('near')
 })
 window.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const target=drag.closest
  const source=drag.btn
  cancel()
  if(source.dataset.drag==='gift'){
   if(target&&source.dataset.val!==target.dataset.val)chooseGift(+target.dataset.val,+source.dataset.val)
   return
  }
  if(target)place(+target.dataset.at)
 })
 window.addEventListener('pointercancel',cancel)
 window.addEventListener('blur',cancel)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden&&!document.querySelector('dialog[open]')){
   if(drag)cancel();else close()
  }
 })
 return {bind,targets,tryAll,close,open,previewStar:()=>tab===4&&fitting()}
})()
