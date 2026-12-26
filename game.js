const $=q=>document.querySelector(q)
const home=$('#home'),game=$('#game'),student=$('#student'),rules=$('#rules')
let player,state,audio,muted=true
const rewards=['Гирлянда зажглась, и вот первые две игрушки.','Держи ещё три игрушки.','Ещё две игрушки. Куда повесишь?','Плюс три игрушки.','Пришёл снеговик и принёс две игрушки.','Под ёлкой появились подарки. Игрушек теперь хватит на все ветки.']
const lock='<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/></svg>'
function chime(n){
 if(muted)return
 const notes=[523,659,784,1047,784,1047,1319]
 notes.slice(0,n).forEach((freq,i)=>{
  const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+i*.14
  o.frequency.value=freq;v.gain.setValueAtTime(.085,t);v.gain.exponentialRampToValueAtTime(.0001,t+1.4)
  o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+1.45)
 })
}
$('#sound').onclick=()=>{
 if(!audio)audio=new AudioContext()
 audio.resume();muted=!muted
 $('#sound').setAttribute('aria-pressed',String(!muted))
 $('#sound').setAttribute('aria-label',muted?'Включить звуки':'Выключить звуки')
 $('#waves').setAttribute('d',muted?'M16 10L21 15M21 10L16 15':'M16 8Q20 12 16 16M19 5Q26 12 19 19')
 chime(3)
}
$('#help').onclick=()=>rules.showModal()
$('#ok').onclick=$('#close').onclick=()=>rules.close()
function persist(active=true){
 state.active=active;state.last=Date.now()
 store.set(key(player.id),JSON.stringify(state))
 if(player.treePass&&state.decor)grove.sync(player,state,!active)
}
const views=[home,game]
function view(active){
 for(const el of views)el.hidden=el!==active
 document.body.classList.toggle('playing',active===game)
 window.scrollTo(0,0)
}
function leave(){
 pauseTask()
 if(player){
  persist(false)
  sessionStorage.removeItem('ny-grove.'+player.id)
 }
 player=null;sessionStorage.removeItem('ny-player')
 document.body.classList.remove('celebrating');view(home);winter.show(7)
 $('#warning').textContent=''
}
function enter(p){
 player=p;state=read(p);decor.init(state);drafts=parse(draftKey(),{})
 if(!p.test)sessionStorage.setItem('ny-player',JSON.stringify({name:p.input,level:p.level,group:p.group}))
 document.body.classList.remove('celebrating');view(game)
 persist();render();ping();window.scrollTo(0,0)
}
let drafts={}
const draftKey=()=>'reznik.ny27.draft.'+player.id
const draft=id=>drafts[id]||(drafts[id]={code:'',answer:''})
const saveDrafts=()=>store.set(draftKey(),JSON.stringify(drafts))
// На этом устройстве у ученика отдельное сохранение для каждого варианта.
function restore(participant,solved){
 const s=read(participant)
 reconcile(s,participant,solved)
 store.set(key(participant.id),JSON.stringify(s))
}
// Команда преподавателя относится к заданию, открытому в момент нажатия.
// Все вкладки видят один и тот же статус. Право запустить сцену получит только одна.
function pauseTask(){
 if(player&&!player.test&&player.reviews)api('ping',player.sid,{level:'',task:''},true).catch(()=>{})
}
function signalFor(p,reply){
 if(typeof reply?.pending==='string'&&p.set.includes(reply.pending)&&!state.finalSeen)p.pending=reply.pending
}
function showTarget(){
 const replay=$('#watchFireworks')
 if(replay)replay.hidden=!state.finalSeen
 const bar=$('#pendingTask')
 if(!bar||!player)return
 const i=player.set.indexOf(player.pending)
 bar.hidden=i<0||state.finalSeen
 if(bar.hidden)return
 bar.textContent=i===state.current?'Закончи это задание, и начнётся финал.':'К заданию № '+bank[player.set[i]][0]+' для финала'
 bar.disabled=i===state.current
 bar.onclick=()=>game.querySelector('[data-idx="'+i+'"]')?.click()
}
async function startIfReady(p,natural=reachedFinale(state,p)){
 if(player!==p||p.finishing||document.body.classList.contains('celebrating'))return true
 if(state.finalSeen)return false
 const i=p.set.indexOf(p.pending),asked=i>=0&&(isDone(state,i)||isReviewed(state,i))
 if(!natural&&!asked)return false
 if(document.hidden||game.hidden||document.querySelector('dialog[open]')||!$('#studio').hidden)return false
 const done=k=>isDone(state,k)||isReviewed(state,k)
 const k=asked?i:done(state.current)?state.current:p.set.findIndex((_,j)=>done(j))
 if(k<0)return false
 p.finishing=true
 try{
  // Сервер выдаёт одно разрешение на сцену для обеих причин и всех вкладок.
  const reply=await api('startFinale',p.sid,{task:p.set[k]})
  if(player!==p)return true
  if(!reply.start){
   if(reply.seen){state.finalSeen=true;p.pending=null;persist();showTarget()}
   return false
  }
  p.pending=null;state.finalSeen=true;persist()
  await show.tree()
  if(player===p)celebrate()
  return true
 }catch{
  // Сохранённое решение не теряется. Следующий ping повторит запрос.
  return false
 }finally{p.finishing=false}
}
async function ping(){
 const p=player
 // Многие пишут код в другом окне. Сохраняем текущее задание и в фоновой вкладке.
 if(!p||p.test||p.finishing||document.body.classList.contains('celebrating'))return
 const task=p.set[state.current]
 try{
  const result=await api('ping',p.sid,{level:p.level,task})
  if(player!==p||p.finishing)return
  signalFor(p,result)
  if(result?.seen&&!state.finalSeen){
   p.pending=null;state.finalSeen=true;persist();showTarget()
  }
  if(p.pending)showTarget()
  await startIfReady(p)
 }catch{}
}
setInterval(ping,10000)
document.addEventListener('visibilitychange',()=>ping())
const esc=v=>String(v).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
function updateReview(i,solved){
 if(solved)markDone(state,i)
 else markReviewed(state,i)
 persist()
}
function openSolution(i){
 const p=player,id=p.set[i],confirm=p.reviews&&!isDone(state,i)&&!isReviewed(state,i)
 solutionCard.open($('#solution'),{
  num:bank[id][0],confirm,question:game.querySelector('.prompt'),
  async load(){
   let parts
   if(confirm){
    const r=await api('reveal',p.sid,{task:id,confirm:true})
    if(!Array.isArray(r.solution)||!r.solution.length||(!r.solved&&!r.revealed))throw Error('unavailable')
    if(player!==p)return
    updateReview(i,r.solved)
    signalFor(p,r)
    parts=r.solution
   }else{
    parts=await api('solution',p.sid,{task:id})
   }
   if(player!==p||!Array.isArray(parts))throw Error('unavailable')
   const finish=!state.finalSeen&&(reachedFinale(state,p)||p.pending===id)
   return {parts,reviewed:isReviewed(state,i),solved:isDone(state,i),finish}
  },
  async onClose(loaded){
   if(player!==p)return
   if(confirm&&!loaded){
    if(state.current===i)$('#check input')?.focus()
    return
   }
   if(await startIfReady(p))return
   if(confirm&&loaded){
    render()
    $('#next')?.focus()
   }
  }
 })
}
function retryOptions(i){
 const block=document.createElement('div')
 block.className='try-options'
 block.innerHTML='<button type="button" class="secondary" id="retry">Продолжить решать</button><button type="button" class="link" id="openSolution">Посмотреть решение</button>'
 block.querySelector('#retry').onclick=()=>{const f=$('#check input');f.focus();f.select()}
 block.querySelector('#openSolution').onclick=()=>openSolution(i)
 $('.bad').after(block)
}
const visitorName=()=>{const n=store.get('reznik.ny27.name')||'';return validName(n)?n:''}
student.value=visitorName()
window.extraWins=()=>player?state.more.filter(Boolean).length:0
const groupLabel=g=>'Группа '+g
const groupField=$('#group')
const groupNumber=value=>/^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-8])$/iu.exec((value||'').trim())?.[1]||''
groupField.value=groupNumber(store.get('reznik.ny27.group'))
const entryErrors={
 need_group:'Выбери свою группу.',
 invalid:'Введи имя и фамилию через пробел, например Маша Иванова.',
 missing:'В этой группе нет такого ученика. Проверь имя и номер группы.',
 need_name:'Есть однофамильцы. Допиши своё имя после фамилии.',
 ambiguous:'Совпадают и фамилия, и имя. Введи ФИО полностью или обратись к преподавателю.',
 slow:'Много запросов. Подожди минуту и попробуй снова.',
 offline:'Не удалось войти. Проверь подключение и попробуй ещё раз.'
}
async function signIn(input,group){
 const button=$('#start'),warning=$('#warning')
 if(button.disabled)return
 clearEntryWarning()
 if(!validName(input)||!input.includes(' ')){warning.textContent=entryErrors.invalid;student.focus();return}
 if(!group){warning.textContent=entryErrors.need_group;groupField.focus();return}
 const expected=lessonFor(variantFor(group))
 if(!expected){showPending(group);return}
 button.disabled=student.readOnly=groupField.disabled=true
 button.textContent='Входим в игру…';warning.textContent=''
 try{
  const {solved,...result}=await api('hello',deviceId(),{name:input,group})
  if(!result.sid||result.group!==group||!Array.isArray(solved))throw Error('offline')
  const reviews=Array.isArray(result.revealed)&&Array.isArray(result.missed)
  const lesson=lessonFor(result.variant)
  if(lesson!==expected){showPending(group);return}
  const profile={...result,input,reviews}
  if(reviews)$('#helpScoring').textContent='После ошибки можешь пробовать снова или открыть решение. За задачу с открытым решением будет 0 баллов и не будет награды.'
  const participant=makePlayer(profile,lesson.key)
  restore(participant,solved)
  groupField.value=group
  store.set('reznik.ny27.name',input);store.set('reznik.ny27.group',group)
  enter(participant)
 }catch(e){
  if(e.message==='pending'){showPending(group);return}
  warning.textContent=entryErrors[e.message]||entryErrors.offline
  if(e.message==='need_name'&&!student.value.endsWith(' '))student.value+=' '
  if(e.message==='need_group')groupField.focus()
  else student.focus()
 }finally{
  button.disabled=student.readOnly=groupField.disabled=false;button.textContent='Наряжать ёлку'
 }
}
$('#login').onsubmit=e=>{
 e.preventDefault()
 signIn(student.value.trim().replace(/\s+/g,' '),groupNumber(groupField.value))
}
function showPending(group){
 const message=$('#warning')
 message.classList.add('pending')
 message.textContent=groupLabel(group)+' · Задания ещё готовятся. Пока можешь заглянуть в «Прогнозы на ЕГЭ».'
}
function clearEntryWarning(){
 $('#warning').classList.remove('pending')
 $('#warning').textContent=''
}
student.oninput=clearEntryWarning
const groupHint=$('#groupHelp').textContent
groupField.onchange=()=>{
 clearEntryWarning()
 $('#groupHelp').textContent=groupField.value==='7'?'Все украшения и финал откроются за 6 самостоятельных решений из 12.':
  groupField.value==='8'?'Все украшения и финал откроются за 8 самостоятельных решений из 16.':groupHint
}
groupField.onchange()
$('#toCalendar').onclick=()=>calendar.open(()=>winter.show(7))
function addGroveLink(selector){
 if(!player?.treePass || player.test)return
 const button=document.createElement('button')
 button.className='link grove-link'
 button.textContent='Поляна'
 button.setAttribute('aria-label','Поляна моей группы')
 button.onclick=()=>grove.openStudent(player,state)
 game.querySelector(selector).prepend(button)
}
// Повтор — только просмотр. Не запрашиваем второй финал и не переходим на другую задачу.
let replayPlace=null
function watchFireworks(){
 if(!player||!state.finalSeen||player.finishing||game.hidden||!game.querySelector('.card')||$('#check .primary')?.disabled)return
 const scroll=['main','#game','.card','.task-text','#code'].map(selector=>{
  const el=$(selector)
  return [selector,el?.scrollTop||0,el?.scrollLeft||0]
 })
 replayPlace={index:state.current,scroll,reading:!!game.querySelector('.card.reading')}
 chime(7)
 celebrate()
}
function resumeLesson(){
 const back=replayPlace
 const k=back?back.index:nextTask(state)
 if(k>=0)state.current=k
 persist();render();ping();window.scrollTo(0,0)
 if(back){
  if(back.reading)setReading(true)
  for(const [selector,top,left] of back.scroll)$(selector)?.scrollTo(left,top)
  $('#watchFireworks')?.focus({preventScroll:true})
 }
}
// В примерке используется отдельное состояние без записи в профиль.
function celebrate(preview=false,still=false){
 if(!preview)pauseTask()
 document.body.classList.add('celebrating')
 const ornaments=state.decor.items.slice(0,preview?14:availableToys()).filter(item=>item.at!==null)
 const detail=ornaments.some(t=>t.kind==='cookie')?'Пряничный человечек мне даже подмигнул.':
  ornaments.some(t=>t.kind==='bells')?'Твои бубенцы я ещё из леса услышал.':
  state.decor.snowAt!=null?'Снеговик встретил меня как родного.':
  (preview||rank()===7)?'Верхушку видно аж из леса.':'Как хорошо, что мы встретились на этой поляне!'
 const ending=preview?
  '<button id="toStudio" class="link">К примерке</button>':
  (rank()>0?'<button class="link" id="decorate">Нарядить ёлку</button>':'')
 const resume=preview?'':'<button class="primary continue-lesson" id="review">'+
  (nextTask(state)<0?'К задачам':'Далее')+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>'
 const links=preview?'<a href="./">На главную</a>':
  ending+'<button id="openCalendar">Прогнозы на ЕГЭ</button><button id="again">Начать заново</button>'
 const waiting=!preview&&!still&&!matchMedia('(prefers-reduced-motion: reduce)').matches
 const greeting='С Новым годом'
 game.innerHTML='<article class="letter" aria-labelledby="salutation">'+
  '<h2 id="salutation" tabindex="-1">'+greeting+',<br><em></em></h2>'+
  '<p>'+detail+'</p>'+
  '<p>Желаю, чтобы в новом году у тебя всё получалось. Пусть и на экзамене при первом взгляде на задачу сразу приходит идея, как её решить!</p>'+
  '<div class="signature">Дед Мороз</div>'+
  '<div class="final-actions'+(waiting?' waiting':'')+'">'+
  (waiting?'<button type="button" class="link" id="skipFlight">Пропустить анимацию</button>':'')+
  '<div class="encore">'+resume+'<button id="replay" class="'+(preview?'primary':'link')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.4 7.1M3 4v7h7"/></svg>Ещё раз салют</button>'+(preview?ending:'')+'</div>'+
  '<div class="afterword">'+links+'</div></div></article>'
 const first=preview?'Анна':player.first
 if(first)$('#salutation em').textContent=first+'!'
 else $('#salutation').textContent=greeting+'!'
 const actions=game.querySelector('.final-actions'),skip=actions.querySelector('#skipFlight')
 const allowNext=()=>{
  if(!actions.isConnected||!actions.classList.contains('waiting'))return
  const focused=document.activeElement===skip
  actions.classList.remove('waiting')
  skip.remove()
  if(focused)$('#review').focus({preventScroll:true})
 }
 const show=(rest=false,replay=false)=>{
  window.scrollTo(0,0)
  winter.show(preview?7:rank(),state.decor,false,rest,replay,waiting&&!rest&&!replay?allowNext:null)
 }
 if(skip)skip.onclick=()=>{allowNext();show(true)}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)$('#replay').lastChild.textContent='Запустить салют'
 $('#replay').onclick=()=>{show(false,true);chime(7)}
 if(preview)$('#toStudio').onclick=()=>studio.tryAll(true)
 else{
  addGroveLink('.afterword')
  if($('#decorate'))$('#decorate').onclick=()=>studio.open(rank())
  $('#review').onclick=resumeLesson
  $('#openCalendar').onclick=()=>calendar.open(()=>celebrate(false,true))
  if(player.reviews){
   $('#again').textContent='На главную'
   $('#again').onclick=()=>player.test?location.assign('/admin'):leave()
  }else $('#again').onclick=()=>{if(confirm('Снять игрушки и начать заново?')){store.remove(key(player.id));enter(player)}}
 }
 if(preview&&previewMode==='entrance'){
  const paths=[['tree','Из-за ёлки'],['forest','Из леса'],['magic','Снежный вихрь'],['sleigh','На санях']]
  const query=new URLSearchParams(location.search)
  const buttons=document.createElement('div')
  buttons.className='entrances'
  buttons.setAttribute('role','group')
  buttons.setAttribute('aria-label','Выход Деда Мороза')
  $('.letter').classList.add('audition')
  $('.letter h2').before(buttons)
  const snow=document.createElement('label')
  snow.className='snow-side'
  snow.textContent='Снеговик'
  const picker=document.createElement('select')
  for(const [key,text] of [['left','Слева'],['right','Справа'],['none','Без снеговика']]){
   picker.add(new Option(text,key))
  }
  const positions={left:0,right:1,none:null}
  const choice=query.get('snow')
  picker.value=Object.hasOwn(positions,choice)?choice:'right'
  snow.append(picker)
  buttons.after(snow)
  picker.onchange=()=>{
   state.decor.snowAt=positions[picker.value]
   query.set('snow',picker.value)
   history.replaceState(null,'','?'+query)
   show(false,true)
  }
  function select(name){
   snow.hidden=name!=='sleigh'
   state.decor.snowAt=snow.hidden?1:positions[picker.value]
   finale.choose(name)
   for(const button of buttons.children)button.setAttribute('aria-pressed',String(button.dataset.path===name))
  }
  for(const [name,label] of paths){
   const button=document.createElement('button')
   button.textContent=label
   button.dataset.path=name
   button.onclick=()=>{
    select(name)
    query.set('way',name)
    history.replaceState(null,'','?'+query)
    show(false,true)
   }
   buttons.append(button)
  }
  select(paths.find(([name])=>name===query.get('way'))?.[0]||'tree')
  $('#replay').lastChild.textContent=matchMedia('(prefers-reduced-motion: reduce)').matches?'Показать выход':'Повторить выход'
  $('#toStudio').replaceWith(Object.assign(document.createElement('a'),{href:'?preview=finale',className:'link',textContent:'Обычный финал'}))
 }
 if(!preview)finale.choose('sleigh')
 show(still)
 if(!still)$('#salutation').focus({preventScroll:true})
}
// Разворачиваем условие в той же колонке. Поля остаются в DOM со всем введённым текстом.
function setReading(expanded){
 const card=game.querySelector('.card'),btn=$('#expandTask')
 if(!btn)return
 card.classList.toggle('reading',expanded)
 btn.hidden=false
 btn.setAttribute('aria-expanded',String(expanded))
 btn.querySelector('span').textContent=expanded?'Свернуть условие':'Развернуть условие'
}
const taskSizer=new ResizeObserver(()=>{
 const text=$('#taskText'),btn=$('#expandTask')
 if(!text||!btn||!text.clientHeight)return
 btn.hidden=btn.getAttribute('aria-expanded')!=='true'&&text.scrollHeight<=text.clientHeight+1
})
function bindReading(){
 const btn=$('#expandTask'),card=game.querySelector('.card')
 taskSizer.disconnect()
 taskSizer.observe($('#taskText'))
 taskSizer.observe(card.querySelector('.prompt'))
 btn.onclick=()=>setReading(!card.classList.contains('reading'))
 card.onkeydown=e=>{
  if(e.key==='Escape'&&card.classList.contains('reading')){
   setReading(false)
   btn.focus({preventScroll:true})
  }
 }
}
function render(won=false){
 replayPlace=null
 document.body.classList.remove('celebrating')
 const n=score(state),i=state.current,done=isDone(state,i),review=isReviewed(state,i),more=i>=player.required
 const id=player.set[i],[,title,prompt,files,hint,spec]=bank[id]
 const format=spec?(spec.rows?'matrix':spec.list?'list':'pair'):'single'
 const tab=k=>{
  const answered=isDone(state,k),viewed=isReviewed(state,k),num=bank[player.set[k]][0]
  return '<button data-idx="'+k+'" class="'+(answered?'done ':viewed?'reviewed ':'')+(i===k?'current':'')+'" aria-label="Задание '+esc(num)+(k>=player.required?', добавка':'')+(answered?', решено':viewed?', разбор, 0 баллов':'')+'">'+esc(num)+'</button>'
 }
 const row=(from,to)=>Array.from({length:to-from},(_,k)=>tab(from+k)).join('')
 const d=draft(id),canSee=done||review||state.help[i]
 const helpButton=canSee?'<button type="button" class="link" id="openSolution">Посмотреть разбор</button>':''
 const award=more?'Под ёлку прикатился мандарин.':player.lesson?'Самостоятельно решено '+independent(state)+' из '+player.required+'.':rewards[n-1]
 const message=review?'Ты открыл решение. За эту задачу 0 баллов, награда не начислена.':won?'Верно! '+award:'Эта задача уже решена.'
 const ending=nextTask(state)<0
 const count=independent(state),goal=player.goal
 const caption=count>=goal?'Все украшения открыты':(state.finalSeen?'Для всех украшений':'До финала')+' · '+count+' из '+goal
 const progress='<div class="lesson-progress"><div><strong>'+caption+'</strong><span>Решено '+count+' из '+player.required+'</span></div><progress aria-label="Награды за решения" max="'+goal+'" value="'+Math.min(goal,count)+'"></progress></div>'
 const visit=more?0:Math.min(7,1+Math.floor(6*count/Math.max(1,goal-1)))
 const body='<div class="task-heading"><h2>'+esc(title)+'</h2>'+
  '<button type="button" id="expandTask" aria-expanded="false" aria-controls="taskText" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/></svg><span>Развернуть условие</span></button></div>'+
  '<div class="task-text" id="taskText" role="region" aria-label="Условие задания" tabindex="0"><div class="prompt">'+prompt+'</div>'+
  (files.length?'<p class="files">'+files.map(([name,url])=>'<a href="'+esc(url)+'" download="'+esc(name)+'">'+esc(name)+'</a>').join('')+'</p>':'')+
  '</div>'+
  (done||review?'<div class="'+(review?'review-note':'good')+'" role="status">'+message+'</div><button id="next" class="primary">'+(ending?'К своей ёлке':'Дальше')+'</button>'+helpButton:
   '<form id="check" class="'+format+'" data-task="'+visit+'"><label for="code">Код или ход решения</label><textarea id="code" rows="'+(spec?.rows?1:7)+'" maxlength="20000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Сюда можно добавить код к заданию"></textarea>'+
   (spec?'<div class="answer-parts"></div><div class="answer">':'<div class="answer"><input aria-label="Ответ" placeholder="'+esc(hint)+'" maxlength="200" autocomplete="off">')+
   '<button class="primary">Проверить</button></div></form><div class="bad" id="checkNote" role="status"></div>'+(player.reviews?'':helpButton))
 const tabs='<div class="tabs'+(player.lesson?' assigned':'')+'">'+row(0,player.required)+'</div>'+
    (state.more.length?'<div class="tabs more"><span>Добавка</span>'+row(player.required,player.set.length)+'</div>':'')
 game.innerHTML='<div class="row"><strong>'+esc(player.name)+(player.group?'<small>'+esc(groupLabel(player.group))+'</small>':'')+'</strong><span class="links"><button class="link" id="openCalendar">Прогнозы на ЕГЭ</button><button class="link" id="leave">На главную</button></span></div><button hidden id="pendingTask" class="link"></button>'+progress+tabs+'<article class="card">'+body+'</article>'
 addGroveLink('.links')
 studio.bind(won)
 bindReading()
 $('#watchFireworks').onclick=watchFireworks
 showTarget()
 $('main').scrollTop=game.scrollTop=0
 winter.show(rank(),state.decor)
 $('#leave').onclick=()=>player.test?location.assign('/admin'):leave()
 $('#openCalendar').onclick=()=>calendar.open(()=>render())
 if($('#openSolution'))$('#openSolution').onclick=()=>openSolution(i)
 game.querySelectorAll('[data-idx]').forEach(b=>b.onclick=()=>{state.current=Number(b.dataset.idx);persist();render();ping()})
 if(done||review){
  if(won&&matchMedia('(max-width:799px)').matches)$('#next').scrollIntoView({block:'nearest'})
  $('#next').onclick=()=>{const k=nextTask(state);if(ending||k<0)return studio.open(rank());state.current=k;persist();render();ping()}
  return
 }
 const form=$('#check'),code=$('#code'),note=$('.bad'),button=$('#check .primary')
 const answers=form.answers=answerFields.bind(form,spec,d,saveDrafts,note)
 code.value=d.code
 if(player.reviews&&canSee)retryOptions(i)
 code.oninput=()=>{d.code=code.value;saveDrafts()}
 code.onkeydown=e=>{
  if(e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return
  e.preventDefault();code.setRangeText('    ',code.selectionStart,code.selectionEnd,'end');code.oninput()
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  if(code.value.replace(/\s/g,'').length<10){note.textContent='Вставь код или напиши ход решения. Нужно хотя бы 10 символов без пробелов.';code.focus();return}
  const answer=answers.read()
  if(answer===null)return
  const p=player,data={task:id,answer,code:code.value}
  button.disabled=true;note.textContent='Проверяю…'
  const reviewButton=$('#openSolution')
  if(reviewButton)reviewButton.disabled=true
  let r
  try{
   r=await api('check',p.sid,data).catch(async err=>{
    if(err.message!=='unknown student')throw err
    const again=await api('hello',deviceId(),{name:p.input,group:p.group})
    if(again.sid!==p.sid)throw err
    return api('check',p.sid,data)
   })
  }catch{
   if(reviewButton)reviewButton.disabled=false
   button.disabled=false;note.textContent='Нет связи, ответ не ушёл. Код сохранён, нажми «Проверить» ещё раз.';return
  }
  const here=player===p&&state.current===i&&code.isConnected
  if(player!==p)return
  if(reviewButton)reviewButton.disabled=false
  signalFor(p,r)
  if(r.revealed){updateReview(i,false);if(here)render();return}
  if(r.error){button.disabled=false;note.textContent=r.error==='slow'?'Слишком часто. Подожди немного и попробуй снова.':'Проверь код и ответ, чего-то не хватает.';return}
  if(!more)state.tries[i]++
  if(r.ok){
   const previous=availableToys();markDone(state,i);persist()
   if(!here){ping();return}
   const finish=reachedFinale(state,p)
   chime(finish?7:3)
   if(finish){
    if(!p.first&&!p.test)api('hello',deviceId(),{name:p.input,group:p.group}).then(result=>{
     if(player!==p||result.sid!==p.sid||!result.first)return
     p.first=result.first
     if($('#salutation'))$('#salutation').textContent='С Новым годом, '+p.first+'!'
    }).catch(()=>{})
   }
   if(await startIfReady(p,finish))return
   render(true)
   if(more)magic.mandarin()
   else if(!finish&&availableToys()>previous)magic.toys(state.decor.items.slice(previous,availableToys()).slice(0,3).map(decor.art),$('.card'))
   return
  }
  if(p.reviews?r.canReveal:r.misses>=3)state.help[i]=true
  persist();button.disabled=false
  if(!here)return
  showTarget()
  magic.snowball($('.card'))
  if(p.reviews){
   if(state.help[i]&&!$('#openSolution'))retryOptions(i)
   note.textContent=spec?'Пока не сходится. Проверь числа и их порядок.':
    state.help[i]?'Пока не сходится. Можешь исправить ответ или посмотреть разбор.':'Ответ пока не сошёлся. Попробуй ещё раз.'
   answers.select()
   return
  }
  if(r.misses>=3&&!$('#openSolution')){
   note.insertAdjacentHTML('afterend','<button class="link" id="openSolution">Посмотреть разбор</button>');$('#openSolution').onclick=()=>openSolution(i)
  }
  note.textContent=r.misses===1?'Не сходится. Пересчитай.':r.misses===2?'Опять мимо. Перечитай условие.':'Снова мимо. Можно открыть разбор и сравнить со своим решением.'
  answers.select()
 }
}
let saved=null
try{saved=JSON.parse(sessionStorage.getItem('ny-player'))}catch{}
const current=saved&&validName(saved.name)&&typeof saved.group==='string'&&groupNumber(saved.group)&&levels.some(l=>l.key===saved.level)
// Примерки открываются только на своём компьютере, чтобы финал не подсмотрели.
const previewMode=['localhost','127.0.0.1'].includes(location.hostname)?new URLSearchParams(location.search).get('preview'):null
if(previewMode==='visits')visits.preview()
else if(previewMode==='finale'||previewMode==='entrance'){
 state=decor.sample();home.hidden=true;game.hidden=false
 document.body.classList.add('playing')
 celebrate(true)
}else if(previewMode==='tree')studio.tryAll()
else if(current&&!new URLSearchParams(location.search).has('teacher')){
 student.value=saved.name
 groupField.value=groupNumber(saved.group)
 groupField.onchange()
 signIn(saved.name,groupField.value)
}
// Если браузер временно не может прочитать запись, не обнуляем текущий урок.
setInterval(()=>{if(player&&!document.hidden){state=read(player,state);persist()}},20000)
addEventListener('pagehide',()=>{if(player){state=read(player,state);persist(false);pauseTask()}})
addEventListener('storage',e=>{
 if(!player||e.key!==key(player.id))return
 const s=read(player,state);decor.init(s)
 if(s.finalSeen!==state.finalSeen||s.reviewed.join()!=state.reviewed.join()||s.solved.join()!=state.solved.join()||s.more.join()!=state.more.join()||s.tries.join()!=state.tries.join()||JSON.stringify(s.decor)!==JSON.stringify(state.decor)){
  if(!$('#studio').hidden)studio.close()
  state=s
  if(!document.body.classList.contains('celebrating'))render()
 }
})

// Панель режима проверки
teacher.start=async()=>{
 try{
  const r=await fetch('/api/admin?keys=1')
  if(r.status===401)return location.replace('/admin')
  if(!r.ok)throw 0
  teacher.keys=await r.json()
 }catch{$('#warning').textContent='Режим проверки не открылся. Обнови страницу.';return}
 const bar=document.createElement('aside');bar.id='teacher'
 bar.innerHTML='<b>Режим проверки</b><button data-t="answer">Показать ответ</button><button data-t="solve">Решить эту</button><button data-t="reach">До финала</button><button data-t="all">Решить все</button><button data-t="schedule">После этой задачи</button><button data-t="finale">Финал</button><button data-t="clear">Сбросить</button><a href="/admin">В админку</a>'
 document.body.append(bar);document.body.classList.add('testing')
 const cheat='print("режим проверки")'
 bar.onclick=e=>{
  const act=e.target.dataset?.t;if(!act)return
  if(!player)return
  calendar.close();if(!$('#studio').hidden)studio.close()
  const form=$('#check'),id=player.set[state.current]
  if(act==='answer'||act==='solve'){
   if(!form)return
   form.answers.fill(teacher.keys[id].answer)
   if(!$('#code').value){$('#code').value=cheat;$('#code').oninput()}
   if(act==='solve')form.requestSubmit()
  }
  if(act==='reach'){
   for(let j=0;j<player.required&&independent(state)<player.goal;j++){
    if(!isDone(state,j)&&!isReviewed(state,j)){markDone(state,j);state.current=j}
   }
   persist();render();startIfReady(player)
  }
  if(act==='all'){state.reviewed=[];state.solved.fill(true);state.more.fill(true);persist();render()}
  if(act==='schedule'){
   if(state.finalSeen)return
   player.pending=id
   showTarget()
   startIfReady(player)
  }
  if(act==='finale')celebrate(false)
  if(act==='clear'){store.remove(key(player.id));store.remove(draftKey());teacher.misses={};teacher.opened.clear();player.pending=null;enter(player)}
 }
 const group=groupNumber(new URLSearchParams(location.search).get('group'))||'2'
 const selected=lessonFor(variantFor(group))||(group==='7'||group==='8'?null:demoSet)
 if(!selected){bar.remove();showPending(group);return}
 const goal=selected===demoSet?selected.set.length:({1:15,2:9,3:12,4:9,5:9,6:9,7:6,8:8})[group]
 if(!selected.set.every(id=>teacher.keys[id])){
  bar.querySelector('b').textContent='Демо без ключей'
  bar.querySelector('[data-t="answer"]').hidden=true
  for(const id of selected.set){
   const spec=bank[id][5]
   const answer=spec?answerFields.encode(spec,answerFields.restore(spec,'').fill('1')):'демонстрация'
   teacher.keys[id]={answer,solution:[{text:'Разбор появится после согласования.'}]}
  }
 }
 const preview={name:'Проверка',first:'Учитель',group,goal,sid:'test',reviews:true,simulate:true}
 enter(makePlayer(preview,selected.key))
}
if(new URLSearchParams(location.search).has('teacher'))teacher.start()
