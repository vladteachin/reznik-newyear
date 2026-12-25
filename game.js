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
 if(player.pass&&state.decor)grove.sync(player,state,!active)
}
const views=[home,game]
function view(active){
 for(const el of views)el.hidden=el!==active
 document.body.classList.toggle('playing',active===game)
 window.scrollTo(0,0)
}
function leave(){
 pauseTask()
 if(player)persist(false)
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
function solutionText(parts){
 return parts.map(p=>{
  if(p.code)return '<pre><code>'+esc(p.code)+'</code></pre>'
  if(p.img)return '<img src="'+esc(p.img)+'" alt="'+esc(p.alt||'')+'" loading="lazy">'
  const text=esc(p.text)
  if(p.heading)return '<h3>'+text+'</h3>'
  if(p.output)return '<pre class="solution-result"><samp>'+text+'</samp></pre>'
  if(p.formula)return '<p class="solution-formula"><code>'+text+'</code></p>'
  return '<p>'+text+'</p>'
 }).join('')
}
function reviewShell(box,title){
 box.innerHTML='<button class="round shut" aria-label="Закрыть">×</button><h2 id="solutionTitle">'+title+'</h2>'
 box.setAttribute('aria-labelledby','solutionTitle')
 box.querySelector('.shut').onclick=()=>box.close()
}
function updateReview(i,solved){
 if(solved)markDone(state,i)
 else markReviewed(state,i)
 persist()
}
async function openSolution(i){
 const p=player,box=$('#solution'),id=p.set[i]
 if(box.open)return
 const forfeit=p.reviews&&!isDone(state,i)&&!isReviewed(state,i)
 box.classList.toggle('confirm-review',forfeit)
 box.oncancel=null;box.onclose=null
 function present(parts){
  box.classList.remove('confirm-review')
  reviewShell(box,'Разбор задачи')
  const note=isReviewed(state,i)?'<p class="review-note">Разобрано с подсказкой. За эту задачу 0 баллов.</p>':''
  const finish=!state.finalSeen&&(completed(state)||player.pending===id)
  box.insertAdjacentHTML('beforeend',note+solutionText(parts)+'<button class="primary review-return">'+(finish?'К Деду Морозу':'К задачам')+'</button>')
  box.querySelector('.review-return').onclick=()=>box.close()
  box.scrollTop=0
  box.querySelector('.shut').focus({preventScroll:true})
 }
 if(!forfeit){
  reviewShell(box,'Разбор задачи')
  box.insertAdjacentHTML('beforeend','<p>Достаю из мешка…</p>');box.showModal()
  try{
   const parts=await api('solution',p.sid,{task:id})
   if(!Array.isArray(parts)||!parts.length)throw Error('empty')
   if(box.open&&player===p&&state.current===i)present(parts)
  }catch{if(box.open&&box.querySelector('p'))box.querySelector('p').textContent='Разбор не загрузился. Попробуй ещё раз.'}
  return
 }
 reviewShell(box,'Открыть решение?')
 box.insertAdjacentHTML('beforeend','<p class="review-warning">За эту задачу будет 0 баллов. Игрушку за неё уже не получить.</p><p>Ты увидишь пошаговый разбор задачи. Дед Мороз всё равно придёт в финале.</p><div class="review-actions"><button class="primary" id="keepTrying" autofocus>Продолжить решать</button><button class="link" id="revealCode">Открыть решение и получить 0 баллов</button></div><p class="review-status" role="status"></p>')
 $('#keepTrying').onclick=()=>box.close()
 box.onclose=()=>{if(player===p&&state.current===i)$('#check input')?.focus()}
 $('#revealCode').onclick=async()=>{
  if($('#revealCode').disabled)return
  box.oncancel=e=>e.preventDefault()
  for(const b of box.querySelectorAll('button'))b.disabled=true
  box.querySelector('.review-status').textContent='Загружаю решение…'
  try{
   const r=await api('reveal',p.sid,{task:id,confirm:true})
   if(!Array.isArray(r.solution)||!r.solution.length||(!r.solved&&!r.revealed))throw Error('unavailable')
   if(player!==p||!box.open)return
   updateReview(i,r.solved)
   signalFor(p,r)
   const finish=reachedFinale(state,p)
   box.oncancel=null
   box.onclose=async()=>{
    if(player!==p)return
    if(await startIfReady(p,finish))return
    render()
    $('#next')?.focus()
   }
   present(r.solution)
  }catch(error){
   box.oncancel=null
   for(const b of box.querySelectorAll('button'))b.disabled=false
   box.querySelector('.review-status').textContent=error.message==='unavailable'?
    'Разбор пока недоступен. Баллы сохранены.':'Связь прервалась. Обнови страницу, чтобы проверить, сохранился ли выбор.'
  }
 }
 box.showModal()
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
const groupLabel=g=>g==='Адаптация'?g:'Группа '+g
const groupField=$('#group')
const groupNumber=value=>value==='Адаптация'?value:/^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-6])$/iu.exec((value||'').trim())?.[1]||''
groupField.value=groupNumber(store.get('reznik.ny27.group'))
const entryErrors={
 need_group:'Выбери свою группу или адаптацию.',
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
 if(!lessonFor(group==='Адаптация'?4:1)){showPending(group);return}
 button.disabled=student.readOnly=groupField.disabled=true
 button.textContent='Входим в игру…';warning.textContent=''
 try{
  const {solved,...result}=await api('hello',deviceId(),{name:input,group})
  if(!result.sid||result.group!==group||!Array.isArray(solved))throw Error('offline')
  const reviews=Array.isArray(result.revealed)&&Array.isArray(result.missed)
  const lesson=lessonFor(result.variant)
  if(!lesson){showPending(group);return}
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
 $('#groupHelp').textContent=groupField.value==='Адаптация'?'Выбирай адаптацию, если у тебя пока нет номера группы.':groupHint
}
groupField.onchange()
$('#toCalendar').onclick=()=>calendar.open(()=>winter.show(7))
function addGroveLink(selector){
 if(!player?.pass || player.test)return
 const button=document.createElement('button')
 button.className='link grove-link'
 button.textContent='Поляна'
 button.setAttribute('aria-label','Поляна моей группы')
 button.onclick=()=>grove.openStudent(player,state)
 game.querySelector(selector).prepend(button)
}
// В примерке используется отдельное состояние без записи в профиль.
function celebrate(preview=false,still=false){
 if(!preview)pauseTask()
 document.body.classList.add('celebrating')
 const ornaments=state.decor.items.slice(0,preview?14:availableToys()).filter(item=>item.at!==null)
 const detail=ornaments.some(t=>t.kind==='cookie')?'Пряничный человечек мне даже подмигнул.':
  ornaments.some(t=>t.kind==='bells')?'Твои бубенцы я ещё из леса услышал.':
  state.decor.snowAt!=null?'Снеговик встретил меня как родного.':'Верхушку видно аж из леса.'
 const ending=preview?
  '<button id="toStudio" class="link">К примерке</button>':
  (rank()>0?'<button class="link" id="decorate">Перевесить игрушки</button>':'')
 const links=preview?'<a href="./">На главную</a>':
  '<button id="openCalendar">Прогнозы на ЕГЭ</button><button class="continue-lesson" id="review">'+(nextTask(state)<0?'К задачам':'Далее')+'</button><button id="again">Начать заново</button>'
 const greeting=Date.now()<new Date(2027,0,1).getTime()?'С наступающим':'С Новым годом'
 game.innerHTML='<article class="letter" aria-labelledby="salutation">'+
  '<h2 id="salutation" tabindex="-1">'+greeting+',<br><em></em></h2>'+
  '<p>Ну и ёлка у тебя! '+detail+'</p>'+
  '<p>Пусть летом на экзамене будет так же: читаешь условие и уже знаешь, с чего начать. А пока отдыхай, каникулы всё-таки.</p>'+
  '<div class="signature">Дед Мороз</div>'+
  '<div class="encore"><button id="replay" class="primary"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.4 7.1M3 4v7h7"/></svg>Ещё раз салют</button>'+ending+'</div>'+
  '<div class="afterword">'+links+'</div></article>'
 const first=preview?'Анна':player.first
 if(first)$('#salutation em').textContent=first+'!'
 else $('#salutation').textContent=greeting+'!'
 const show=(rest=false,replay=false)=>{
  window.scrollTo(0,0)
  winter.show(preview?7:rank(),state.decor,false,rest,replay)
 }
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)$('#replay').lastChild.textContent='Запустить салют'
 $('#replay').onclick=()=>{show(false,true);chime(7)}
 if(preview)$('#toStudio').onclick=()=>studio.tryAll(true)
 else{
  addGroveLink('.afterword')
  if($('#decorate'))$('#decorate').onclick=()=>studio.open(rank())
  $('#review').onclick=()=>{const k=nextTask(state);if(k>=0)state.current=k;persist();render();ping();window.scrollTo(0,0)}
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
function render(won=false){
 document.body.classList.remove('celebrating')
 const n=score(state),i=state.current,done=isDone(state,i),review=isReviewed(state,i),more=i>=player.required
 const id=player.set[i],[,title,prompt,files,hint]=bank[id]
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
 const body='<h2>'+esc(title)+'</h2><div class="prompt">'+prompt+'</div>'+
  (files.length?'<p class="files">'+files.map(([name,url])=>'<a href="'+esc(url)+'" download="'+esc(name)+'">'+esc(name)+'</a>').join('')+'</p>':'')+
  (done||review?'<div class="'+(review?'review-note':'good')+'" role="status">'+message+'</div><button id="next" class="primary">'+(ending?'К своей ёлке':'Дальше')+'</button>'+helpButton:
   '<form id="check" data-task="'+visit+'"><label for="code">Код или ход решения</label><textarea id="code" rows="7" maxlength="20000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Вставь код или опиши, как получил ответ"></textarea>'+
   '<div class="answer"><input aria-label="Ответ" placeholder="'+esc(hint)+'" maxlength="200" autocomplete="off"><button class="primary">Проверить</button></div></form><div class="bad" role="status"></div>'+(player.reviews?'':helpButton))
 const tabs='<div class="tabs'+(player.lesson?' assigned':'')+'">'+row(0,player.required)+'</div>'+
    (state.more.length?'<div class="tabs more"><span>Добавка</span>'+row(player.required,player.set.length)+'</div>':'')
 game.innerHTML='<div class="row"><strong>'+esc(player.name)+(player.group?'<small>'+esc(groupLabel(player.group))+'</small>':'')+'</strong><span class="links"><button class="link" id="openCalendar">Прогнозы на ЕГЭ</button><button class="link" id="leave">На главную</button></span></div><button hidden id="pendingTask" class="link"></button>'+progress+tabs+'<article class="card">'+body+'</article>'
 addGroveLink('.links')
 showTarget()
 studio.bind(won)
 winter.show(rank(),state.decor)
 $('#leave').onclick=()=>player.test?location.assign('/admin'):leave()
 $('#openCalendar').onclick=()=>calendar.open(()=>render())
 if($('#openSolution'))$('#openSolution').onclick=()=>openSolution(i)
 game.querySelectorAll('[data-idx]').forEach(b=>b.onclick=()=>{state.current=Number(b.dataset.idx);persist();render();ping()})
 if(done||review){
  $('#next').onclick=()=>{const k=nextTask(state);if(ending||k<0)return studio.open(rank());state.current=k;persist();render();ping()}
  return
 }
 const field=$('#check input'),code=$('#code'),note=$('.bad'),button=$('#check .primary')
 code.value=d.code;field.value=d.answer
 if(player.reviews&&canSee)retryOptions(i)
 field.oninput=()=>{d.answer=field.value;saveDrafts()}
 field.onpaste=e=>{
  const raw=e.clipboardData?.getData('text')
  if(!raw||!/[\r\n\t]/.test(raw))return
  e.preventDefault()
  field.setRangeText(raw.trim().replace(/\s+/g,' '),field.selectionStart,field.selectionEnd,'end')
  field.oninput()
 }
 code.oninput=()=>{d.code=code.value;saveDrafts()}
 code.onkeydown=e=>{
  if(e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return
  e.preventDefault();code.setRangeText('    ',code.selectionStart,code.selectionEnd,'end');code.oninput()
 }
 $('#check').onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  if(code.value.replace(/\s/g,'').length<10){note.textContent='Вставь код или напиши ход решения. Нужно хотя бы 10 символов без пробелов.';code.focus();return}
  if(!field.value.trim()){note.textContent='Теперь впиши ответ.';field.focus();return}
  const p=player,data={task:id,answer:field.value.trim(),code:code.value}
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
     if($('#salutation'))$('#salutation').textContent=(Date.now()<new Date(2027,0,1).getTime()?'С наступающим':'С Новым годом')+', '+p.first+'!'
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
   note.textContent=state.help[i]?'Ответ пока не сошёлся. Попробуй ещё раз или открой решение.':'Ответ пока не сошёлся. Попробуй ещё раз.'
   field.select()
   return
  }
  if(r.misses>=3&&!$('#openSolution')){
   note.insertAdjacentHTML('afterend','<button class="link" id="openSolution">Посмотреть разбор</button>');$('#openSolution').onclick=()=>openSolution(i)
  }
  note.textContent=r.misses===1?'Не сходится. Пересчитай.':r.misses===2?'Опять мимо. Перечитай условие.':'Снова мимо. Можно открыть разбор и сравнить со своим решением.'
  field.select()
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
 if(s.reviewed.join()!=state.reviewed.join()||s.solved.join()!=state.solved.join()||s.more.join()!=state.more.join()||s.tries.join()!=state.tries.join()||JSON.stringify(s.decor)!==JSON.stringify(state.decor)){
  if(!$('#studio').hidden)studio.close()
  state=s;render()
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
   form.querySelector('input').value=String(teacher.keys[id].answer).replace(/\s+/g,' ');if(!$('#code').value)$('#code').value=cheat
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
 const selected=lessonFor(group==='Адаптация'?4:1)||demoSet
 const goal=selected===demoSet||group==='Адаптация'?selected.set.length:group==='1'?15:group==='3'?12:9
 if(!selected.set.every(id=>teacher.keys[id])){
  bar.querySelector('b').textContent='Демо без ключей'
  bar.querySelector('[data-t="answer"]').hidden=true
  for(const id of selected.set)teacher.keys[id]={answer:'демонстрация',solution:[{text:'Разбор появится после согласования.'}]}
 }
 const preview={name:'Проверка',first:'Учитель',group,goal,sid:'test',reviews:true,simulate:true}
 enter(makePlayer(preview,selected.key))
}
if(new URLSearchParams(location.search).has('teacher'))teacher.start()
