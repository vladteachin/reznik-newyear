// В этой сцене нет ответов, кода учеников, календарных наград или снеговиков.
const grove=(()=>{
 const assets={}, pending=new Map()
 const refreshMs=30000
 let pictures, dialog, terrain, tip, notice, status, focusTree, picker, run, accessForm, showCode, hint
 let lastGroup='1', code=''
 const images=()=>pictures ||= Promise.all(['tree','toys','extras'].map(name=>new Promise((resolve,reject)=>{
  const image=new Image()
  image.onload=()=>{assets[name]=image;resolve()}
  image.onerror=()=>{pictures=null;reject(Error('images'))}
  image.src='art/'+name+'.webp'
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
     const r=await fetch('api/game',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({a:'tree',sid,pass,level,design}),signal:AbortSignal.timeout(10000),keepalive:true})
     if(!r.ok||!(await r.json()).saved)break
     slot.sent=snapshot
    }catch{break}
   }
  })()
  try{await slot.sending}finally{slot.sending=null}
 }
 function sync(p,state,now=false){
  if(!p.treePass||p.test||!state.decor)return
  const {id,sid,treePass:pass,level}=p, design=decor.forClearing(state.decor)
  design.items=design.items.slice(0,toyCount(state,p.lesson,p.goal))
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
  const available=Math.max(138,dialog.clientHeight-sky-Math.max(66,dialog.clientHeight*.04+34))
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
  painter.draw(tree.rank,tree.design,null,tree.design.items.length)
  canvas.width=w;canvas.height=h
  canvas.getContext('2d').drawImage(work,0,0)
 }
 function draw(trees){
  const changed=[],resized=terrain.childElementCount!==trees.length
  while(terrain.childElementCount>trees.length)terrain.lastElementChild.remove()
  trees.forEach((tree,i)=>{
   let b=terrain.children[i]
   if(!b){b=treeButton();terrain.append(b)}
   const title=tree.name||'Ёлка '+(i+1)
   if(b.ownerName!==title && focusTree===b)hideTip()
   b.ownerName=title
   b.summary=!tree.solved?'Группа '+run.group:tree.solved.length?(tree.solved.length===1?'Решено задание № ':'Решены задания № ')+tree.solved.join(', '):'Решённых заданий пока нет'
   b.setAttribute('aria-label',title+'. '+b.summary)
   const stamp=JSON.stringify([tree.rank,tree.design])
   if(b.stamp!==stamp){b.stamp=stamp;changed.push([b,tree])}
  })
  if(focusTree&&!focusTree.isConnected)hideTip()
  notice.hidden=!!trees.length
  notice.textContent='На этой поляне пока тихо. Ёлки появятся, когда ученики группы войдут в игру.'
  hint.hidden=!trees.length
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
   '<h2 id="grove-title">Поляна <em></em></h2><div class="grove-controls" hidden>'+
   '<div class="grove-groups" role="group" aria-label="Выбор группы"></div>'+
   '<button class="grove-code" type="button" aria-expanded="false" hidden>Показать код</button></div>'+
   '<button type="button" class="grove-code" id="grove-names" hidden>Показать имена по коду</button>'+
   '<p class="grove-hint" hidden>Наведи курсор или нажми на ёлку</p></div>'+
   '<div class="grove-ground"><p class="grove-notice" hidden></p>'+
   '<form class="grove-access" hidden><label for="grove-key">Код группы</label>'+
   '<p>Попроси у преподавателя восемь цифр. Код нужен только для просмотра ёлок одногруппников.</p>'+
   '<input id="grove-key" inputmode="numeric" autocomplete="off" placeholder="0000 0000" maxlength="9" required>'+
   '<div class="grove-error" role="alert"></div><button type="submit">Войти на поляну</button>'+
   '<button type="button" class="link" hidden>К ёлкам без имён</button></form>'+
   '<div class="grove-trees"></div></div>'+
   '<div class="grove-tip" hidden aria-hidden="true"><b></b><span></span></div>'
  document.body.append(dialog)
  const get=selector=>dialog.querySelector(selector)
  status=get('.grove-state');terrain=get('.grove-trees');notice=get('.grove-notice')
  picker=get('.grove-groups');tip=get('.grove-tip');hint=get('.grove-hint')
  showCode=get('.grove-code');accessForm=get('.grove-access')
  showCode.onclick=()=>displayCode(showCode.getAttribute('aria-expanded')!=='true')
  get('.grove-close').onclick=()=>dialog.close()
  dialog.onclose=()=>{
   if(dialog.open)return
   clearScene()
   picker.replaceChildren()
   picker.onclick=null
   document.body.classList.remove('in-grove')
  }
  dialog.onpointerdown=e=>{if(!e.target.closest('.fir'))hideTip()}
  dialog.onscroll=hideTip
  addEventListener('resize',()=>{if(dialog.open)layout()})
  addEventListener('pagehide',()=>{if(dialog.open)dialog.close()})
  document.addEventListener('visibilitychange',()=>{
   if(!dialog.open||!run)return
   if(document.hidden){clearTimeout(run.timer);hideTip();displayCode(false)}
   else if(run.request)refresh(run)
  })
 }
 function report(text,problem=false){
  if(status.textContent!==text)status.textContent=text
  status.classList.toggle('grove-warn',problem)
 }
 function displayCode(visible){
  const shown=!!code&&visible
  showCode.hidden=!code
  showCode.setAttribute('aria-expanded',String(shown))
  showCode.textContent=shown?code.slice(0,4)+' '+code.slice(4):'Показать код'
  showCode.title=shown?'Скрыть код группы':'Код для входа учеников на эту поляну'
 }
 function clearScene(){
  clearTimeout(run?.timer)
  run=null;code='';displayCode(false)
  terrain.replaceChildren();terrain.style.removeProperty('width')
  hideTip();hint.hidden=notice.hidden=accessForm.hidden=true
  tip.querySelector('b').textContent=tip.querySelector('span').textContent=''
  const names=dialog.querySelector('#grove-names'),back=accessForm.querySelector('.link')
  names.hidden=back.hidden=true
  names.onclick=back.onclick=null
  accessForm.onsubmit=null;accessForm.reset()
  accessForm.querySelector('.grove-error').textContent=''
  dialog.scrollTop=0
 }
 const current=session=>run===session&&dialog.open
 async function refresh(session){
  if(!current(session)||document.hidden||session.busy)return
  session.busy=true
  clearTimeout(session.timer)
  const next=Date.now()+refreshMs
  try{
   const [result]=await Promise.all([session.request(),images()])
   if(!current(session)||document.hidden)return
   if(!Array.isArray(result.trees))throw Error('offline')
   if(session.teacher&&code!==result.code){
    code=result.code||''
    displayCode(false)
   }
   draw(result.trees)
   const slot=session.slot
   if(slot&&slot.sent!==slot.next){
    report('Твоя ёлка ещё обновляется',true)
    flush(slot)
   }else report('Обновление каждые 30 секунд')
  }catch(e){
   if(!current(session))return
   if(e.message==='login'){
    dialog.close()
    session.endSession()
    return
   }
   if(e.message==='verify'||e.message==='disabled'){
    clearScene()
    if(e.message==='verify'&&session.join){session.join();return}
    report('Доступ закрыт',true)
    notice.hidden=false
    notice.textContent='Поляны групп пока недоступны.'
    return
   }
   report('Нет связи. Повторим через 30 секунд',true)
   if(!terrain.childElementCount){
    notice.hidden=false
    notice.textContent=e.message==='images'?'Не загрузились картинки.':'Ждём ответа сервера…'
   }
  }finally{session.busy=false}
  if(current(session)&&!document.hidden)session.timer=setTimeout(()=>refresh(session),Math.max(1000,next-Date.now()))
 }
 function selectGroup(group){
  clearScene()
  dialog.querySelector('h2 em').textContent='группы '+group
  for(const button of picker.children)button.setAttribute('aria-pressed',String(button.value===group))
 }
 function start(session){
  notice.hidden=false;notice.textContent='Собираем ёлки…'
  report('Подключаемся…')
  run=session
  refresh(session)
 }
 function open(teacher){
  setup()
  if(!teacher)picker.replaceChildren()
  picker.parentElement.hidden=!teacher
  document.body.classList.add('in-grove')
  dialog.showModal();dialog.scrollTop=0
 }
 function openStudent(p,state){
  if(!p.treePass||p.test)return
  open(false)
  selectGroup(p.group)
  const key='ny-grove.'+p.id
  function visit(pass){
   clearScene()
   const limited=pass===p.viewPass
   const names=dialog.querySelector('#grove-names')
   names.hidden=!limited
   if(limited)names.onclick=join
   const first=sync(p,state,true)
   function expired(){
    try{sessionStorage.removeItem(key)}catch{}
    if(!limited&&p.viewPass)return visit(p.viewPass)
    if(!limited)return join()
    notice.hidden=false
    notice.textContent='Войди в игру заново, чтобы обновить поляну.'
    report('Время просмотра истекло',true)
   }
   start({slot:pending.get(p.id),group:p.group,join:expired,request:async()=>{
    await first
    return api('clearing',p.sid,{pass})
   }})
  }
  function join(){
   clearScene()
   try{sessionStorage.removeItem(key)}catch{}
   const session=run={}
   const input=accessForm.querySelector('input'),error=accessForm.querySelector('.grove-error')
   const button=accessForm.querySelector('[type=submit]'),back=accessForm.querySelector('.link')
   back.hidden=!p.viewPass
   back.onclick=()=>visit(p.viewPass)
   button.textContent=p.viewPass?'Показать имена':'Войти на поляну'
   accessForm.querySelector('p').textContent=p.viewPass?
    'Чтобы увидеть имена и решённые задания, введи восемь цифр от преподавателя.':
    'Попроси у преподавателя восемь цифр. Код нужен только для просмотра ёлок одногруппников.'
   report('Вход по коду группы')
   accessForm.hidden=false;button.disabled=false;input.focus()
   accessForm.onsubmit=async e=>{
    e.preventDefault()
    if(button.disabled)return
    const digits=input.value.replace(/\s/g,'')
    if(!/^\d{8}$/.test(digits)){error.textContent='Введи восемь цифр.';input.focus();return}
    error.textContent='';button.disabled=true
    try{
     const answer=await api('joinClearing',p.sid,{code:digits,pass:p.treePass})
     if(!current(session))return
     try{sessionStorage.setItem(key,answer.pass)}catch{}
     visit(answer.pass)
    }catch(e){
     if(!current(session))return
     error.textContent=e.message==='invalid_code'?'Код не подошёл. Проверь цифры и номер группы.':
      e.message==='verify'?'Войди в игру заново, чтобы обновить доступ.':
      e.message==='slow'?'Слишком много попыток. Подожди минуту.':'Нет связи. Попробуй ещё раз.'
     button.disabled=false;input.select()
    }
   }
  }
  let pass=p.pass
  if(!pass)try{pass=sessionStorage.getItem(key)}catch{}
  if(pass||p.viewPass)visit(pass||p.viewPass)
  else join()
 }
 async function teacherTrees(group){
  const r=await fetch('api/admin?clearing=1&group='+encodeURIComponent(group),
   {cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(r.status===401)throw Error('login')
  if(r.status===403)throw Error('disabled')
  if(!r.ok)throw Error('offline')
  const result=await r.json()
  if(result.group!==group)throw Error('offline')
  return result
 }
 function openTeacher(group,endSession){
  open(true)
  picker.innerHTML=[1,2,3,4,5,6,7,8].map(n=>
   '<button type="button" value="'+n+'" aria-label="Группа '+n+'">'+n+'</button>').join('')
  function choose(selected){
   lastGroup=selected
   selectGroup(selected)
   start({teacher:true,endSession,request:()=>teacherTrees(selected)})
  }
  picker.onclick=e=>{
   const button=e.target.closest('button')
   if(button&&button.value!==lastGroup)choose(button.value)
  }
  choose(/^[1-8]$/.test(group)?group:lastGroup)
 }
 return {sync,openStudent,openTeacher,isOpen:()=>!!dialog?.open}
})()
