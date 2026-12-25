// В этой сцене нет ответов, кода учеников, календарных наград или снеговиков.
const grove=(()=>{
 const assets={}, pending=new Map()
 let pictures, dialog, terrain, tip, notice, status, focusTree, picker, run
 const images=()=>pictures ||= Promise.all(['tree','toys','extras'].map(name=>new Promise((resolve,reject)=>{
  const image=new Image()
  image.onload=()=>{assets[name]=image;resolve()}
  image.onerror=()=>{pictures=null;reject(Error('images'))}
  image.src='/art/'+name+'.webp'
 })))

 // Одновременно отправляем только один снимок данной ёлки. Если ученик успел
 // перенести игрушку ещё раз, следующим уйдёт последнее положение.
 async function flush(slot){
  clearTimeout(slot.timer)
  if(slot.sending)return slot.sending
  if(slot.sent===slot.next)return
  slot.sending=(async()=>{
   while(slot.sent!==slot.next){
    const snapshot=slot.next,{sid,pass,level,design}=JSON.parse(snapshot)
    try{
     const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({a:'tree',sid,pass,level,design}),signal:AbortSignal.timeout(10000),keepalive:true})
     if(!r.ok||!(await r.json()).saved)break
     slot.sent=snapshot
    }catch{break}
   }
  })()
  try{await slot.sending}finally{slot.sending=null}
 }
 function sync(p,state,now=false){
  if(!p.pass||p.test||!state.decor)return
  const {id,sid,pass,level}=p, design=decor.forClearing(state.decor)
  design.items=design.items.slice(0,toyCount(state,p.lesson))
  const slot=pending.get(id)||{}
  pending.set(id,slot)
  slot.next=JSON.stringify({sid,pass,level,design})
  if(now)return flush(slot)
  clearTimeout(slot.timer)
  if(slot.sent!==slot.next)slot.timer=setTimeout(()=>flush(slot),220)
 }
 function hideTip(){focusTree=null;tip.hidden=true}
 function position(){
  if(!focusTree)return
  const b=focusTree.getBoundingClientRect(),width=tip.offsetWidth,height=tip.offsetHeight
  const x=Math.max(12,Math.min(innerWidth-width-12,b.x+(b.width-width)/2))
  const y=b.top>height+14?b.top-height-4:Math.min(b.bottom+4,innerHeight-height-12)
  tip.style.left=x+'px';tip.style.top=Math.max(8,y)+'px'
 }
 function reveal(button){
  focusTree=button
  tip.querySelector('b').textContent=button.ownerName
  tip.querySelector('span').textContent=button.summary
  tip.hidden=false
  position()
 }
 function treeButton(){
  const b=document.createElement('button')
  b.type='button';b.className='fir'
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  b.append(canvas)
  b.onpointerenter=e=>{if(e.pointerType==='mouse')reveal(b)}
  b.onpointerleave=e=>{if(e.pointerType==='mouse'&&focusTree===b)hideTip()}
  b.onfocus=()=>reveal(b)
  b.onblur=()=>{if(focusTree===b)hideTip()}
  b.onclick=()=>reveal(b)
  return b
 }
 function layout(){
  const n=terrain.childElementCount
  if(!n)return
  // Высота свободной части окна не зависит от высоты прошлого ряда.
  const width=Math.floor(dialog.clientWidth*.934)
  const sky=dialog.querySelector('.grove-sky').offsetHeight
  const available=Math.max(138,dialog.clientHeight-sky-Math.max(60,dialog.clientHeight*.04+30))
  const min=width<640?88:76
  let size=0,columns=1
  for(let cols=1;cols<=n;cols++){
   const height=available/Math.ceil(n/cols)
   const fit=Math.min(width/cols,height/1.17,358)
   if(fit>size){size=fit;columns=cols}
  }
  if(size<min)columns=Math.max(1,Math.floor(width/min))
  size=Math.floor(Math.max(min,size))
  terrain.style.width=(columns*size+1)+'px'
  terrain.style.setProperty('--fir',size+'px')
  position()
 }
 // Один общий холст для рендера. Миниатюры перерисовываются только при изменениях.
 let work,ctx,painter
 function paint(canvas,tree){
  const w=Math.min(570,Math.ceil(canvas.clientWidth*Math.min(devicePixelRatio||1,2)/50)*50||300)
  if(!work){
   work=document.createElement('canvas')
   ctx=work.getContext('2d')
   painter=createTreePainter(ctx,assets)
  }
  const h=Math.round(w*1.17)
  if(work.width!==w){work.width=w;work.height=h}
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,w,h)
  const scale=w/1300
  ctx.setTransform(scale,0,0,scale,64*scale,145*scale)
  painter.draw(tree.rank,tree.design)
  canvas.width=w;canvas.height=h
  canvas.getContext('2d').drawImage(work,0,0)
 }
 function draw(trees){
  const changed=[],resized=terrain.childElementCount!==trees.length
  while(terrain.childElementCount>trees.length)terrain.lastElementChild.remove()
  trees.forEach((tree,i)=>{
   let b=terrain.children[i]
   if(!b){b=treeButton();terrain.append(b)}
   if(b.ownerName!==tree.name && focusTree===b)hideTip()
   b.ownerName=tree.name
   b.summary=tree.solved.length?(tree.solved.length===1?'Решено задание № ':'Решены задания № ')+tree.solved.join(', '):'Решённых заданий пока нет'
   b.setAttribute('aria-label',tree.name+'. '+b.summary)
   const stamp=JSON.stringify([tree.rank,tree.design])
   if(b.stamp!==stamp){b.stamp=stamp;changed.push([b,tree])}
  })
  if(focusTree&&!focusTree.isConnected)hideTip()
  notice.hidden=!!trees.length
  notice.textContent='Здесь появятся ёлки учеников, когда они начнут решать задачи.'
  if(resized||!terrain.style.width)layout()
  if(changed.length){
   for(const [b,tree] of changed)paint(b.firstChild,tree)
  }
  if(focusTree)reveal(focusTree)
 }
 function setup(){
  if(dialog)return
  dialog=document.createElement('dialog')
  dialog.id='grove'
  dialog.setAttribute('aria-labelledby','grove-title')
  dialog.innerHTML='<div class="grove-sky"><div class="grove-bar">'+
   '<div class="grove-state" role="status"></div><button class="grove-close" autofocus>Вернуться <span aria-hidden="true">×</span></button></div>'+
   '<h2 id="grove-title">Наша <em>поляна</em></h2><div class="grove-controls">'+
   '<select aria-label="Какие группы показать"><option value="">Все группы</option>'+
   [1,2,3,4,5,6].map(n=>'<option value="'+n+'">Группа '+n+'</option>').join('')+
   '</select><span class="grove-group"></span><p>Наведи курсор или нажми на ёлку</p></div></div>'+
   '<div class="grove-ground"><p class="grove-notice"></p><div class="grove-trees"></div></div>'+
   '<div class="grove-tip" hidden aria-hidden="true"><b></b><span></span></div>'
  document.body.append(dialog)
  const get=selector=>dialog.querySelector(selector)
  status=get('.grove-state');terrain=get('.grove-trees');notice=get('.grove-notice')
  picker=get('select');tip=get('.grove-tip')
  get('.grove-close').onclick=()=>dialog.close()
  dialog.onclose=()=>{
   clearTimeout(run?.timer);run=null
   hideTip();terrain.replaceChildren()
   tip.querySelector('b').textContent=tip.querySelector('span').textContent=''
   document.body.classList.remove('in-grove')
  }
  dialog.onpointerdown=e=>{if(!e.target.closest('.fir'))hideTip()}
  dialog.onscroll=hideTip
  addEventListener('resize',()=>{if(dialog.open)layout()})
  addEventListener('pagehide',()=>{if(dialog.open)dialog.close()})
  document.addEventListener('visibilitychange',()=>{
   if(!dialog.open||!run)return
   if(document.hidden){clearTimeout(run.timer);hideTip()}
   else refresh(run)
  })
 }
 function report(text,problem=false){
  if(status.textContent!==text)status.textContent=text
  status.classList.toggle('grove-warn',problem)
 }
 async function refresh(session){
  if(run!==session||!dialog.open||document.hidden||session.busy)return
  session.busy=true
  clearTimeout(session.timer)
  try{
   const [result]=await Promise.all([session.request(),images()])
   if(run!==session||!dialog.open)return
   if(document.hidden)return
   if(!Array.isArray(result.trees))throw Error('offline')
   draw(result.trees)
   const slot=session.slot
   if(slot&&slot.sent!==slot.next){
    report('Твоя ёлка ещё обновляется',true)
    flush(slot)
   }else report('Обновляется автоматически')
  }catch(e){
   if(run!==session||!dialog.open)return
   if(e.message==='verify'||e.message==='disabled'){
    hideTip();terrain.replaceChildren()
    tip.querySelector('b').textContent=tip.querySelector('span').textContent=''
    report('Доступ закрыт',true)
    notice.hidden=false
    notice.textContent=e.message==='disabled'?'Преподавательская поляна недоступна.':'Войди в игру заново, чтобы подтвердить группу.'
    return
   }
   report('Нет связи. Пробуем снова…',true)
   if(!terrain.childElementCount){
    notice.hidden=false
    notice.textContent=e.message==='images'?'Не загрузились картинки.':'Ждём ответа сервера…'
   }
  }finally{session.busy=false}
  if(run===session&&dialog.open&&!document.hidden)session.timer=setTimeout(()=>refresh(session),2500)
 }
 function start(request,slot){
  clearTimeout(run?.timer)
  terrain.replaceChildren();terrain.style.removeProperty('width');hideTip();dialog.scrollTop=0
  notice.hidden=false;notice.textContent='Собираем ёлки…'
  report('Подключаемся…')
  run={request,slot}
  refresh(run)
 }
 function open(studentGroup){
  setup()
  picker.hidden=!!studentGroup
  dialog.querySelector('.grove-group').textContent=studentGroup?'Группа '+studentGroup:''
  document.body.classList.add('in-grove')
  dialog.showModal();dialog.scrollTop=0
 }
 function openStudent(p,state){
  if(!p.pass||p.test)return
  const first=sync(p,state,true)
  open(p.group)
  start(async()=>{
   await first
   return api('clearing',p.sid,{pass:p.pass})
  },pending.get(p.id))
 }
 function openTeacher(group,endSession){
  open('')
  picker.value=/^[1-6]$/.test(group)?group:''
  picker.onchange=()=>{
   const selected=picker.value
   start(async()=>{
    const r=await fetch('/api/admin?clearing=1&group='+encodeURIComponent(selected),
     {cache:'no-store',signal:AbortSignal.timeout(10000)})
    if(r.status===401){dialog.close();endSession();throw Error('login')}
    if(r.status===403)throw Error('disabled')
    if(!r.ok)throw Error('offline')
    return r.json()
   })
  }
  picker.onchange()
 }
 return {sync,openStudent,openTeacher,isOpen:()=>!!dialog?.open}
})()
