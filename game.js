const $=q=>document.querySelector(q)
const home=$('#home'),game=$('#game'),student=$('#student'),rules=$('#rules'),levelScreen=$('#levels')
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
const views=[home,levelScreen,game]
function view(active){
 for(const el of views)el.hidden=el!==active
 document.body.classList.toggle('playing',active===game)
 document.body.classList.toggle('choosing',active===levelScreen)
 window.scrollTo(0,0)
}
function leave(){
 if(player)persist(false)
 player=null;sessionStorage.removeItem('ny-player')
 document.body.classList.remove('celebrating');view(home);winter.show(7)
 $('#warning').textContent=''
}
function enter(p){
 player=p;state=read(p.id);decor.init(state);drafts=parse(draftKey(),{})
 if(!p.test)sessionStorage.setItem('ny-player',JSON.stringify({name:p.input,level:p.level,group:p.group}))
 document.body.classList.remove('celebrating');view(game)
 persist();render();window.scrollTo(0,0)
}
let drafts={}
const draftKey=()=>'reznik.ny27.draft.'+player.id
const draft=id=>drafts[id]||(drafts[id]={code:'',answer:''})
const saveDrafts=()=>store.set(draftKey(),JSON.stringify(drafts))
// Подхватываем решения для каждого уровня и прежнюю ёлку из этого браузера.
function restore(profile,solved){
 const normalize=name=>name.toLowerCase().replaceAll('ё','е')
 const legacy=normalize(profile.input)
 const migrate=!store.get('reznik.ny27.migrated')&&
  profile.group===groupNumber(store.get('reznik.ny27.group'))&&
  legacy===normalize(store.get('reznik.ny27.name')||'')
 for(const l of levels){
  const id=makePlayer(profile,l.key).id
  if(migrate&&!store.get(key(id))){
   const old=legacy+'.'+l.key
   const previous=store.get(key(old)),draft=store.get('reznik.ny27.draft.'+old)
   if(previous)store.set(key(id),previous)
   if(draft)store.set('reznik.ny27.draft.'+id,draft)
  }
  const s=read(id)
  let changed=false
  l.set.forEach((task,i)=>{if(solved.includes(task)&&!isDone(s,i)){markDone(s,i);changed=true}})
  if(changed)store.set(key(id),JSON.stringify(s))
 }
 store.set('reznik.ny27.migrated','1')
}
const ping=()=>{if(player&&!document.hidden)api('ping',player.sid,{level:player.level,task:player.set[state.current]}).catch(()=>{})}
setInterval(ping,20000)
const esc=v=>String(v).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
async function openSolution(i){
 const box=$('#solution'),id=player.set[i]
 box.innerHTML='<button class="round shut" aria-label="Закрыть">×</button><h2>Разбор</h2><p>Достаю из мешка…</p>'
 box.querySelector('.shut').onclick=()=>box.close();box.showModal()
 try{
  const parts=await api('solution',player.sid,{task:id})
  if(!parts)throw Error('early')
  box.querySelector('p').outerHTML=parts.map(p=>p.code?'<pre>'+esc(p.code)+'</pre>':p.img?'<img src="'+esc(p.img)+'" alt="'+esc(p.alt||'')+'" loading="lazy">':'<p>'+esc(p.text)+'</p>').join('')
 }catch{box.querySelector('p').textContent='Разбор не загрузился. Проверь интернет и открой ещё раз.'}
}
const visitorName=()=>{const n=store.get('reznik.ny27.name')||'';return validName(n)?n:''}
student.value=visitorName()
window.extraWins=()=>player?state.more.filter(Boolean).length:0
function choose(profile){
 if(player)persist(false)
 player=null;sessionStorage.removeItem('ny-player')
 document.body.classList.remove('celebrating')
 levelScreen.innerHTML='<div class="row"><h2 tabindex="-1">'+(profile.first?esc(profile.first)+', выбирай погоду':'Выбирай погоду')+'</h2><button class="link" id="rename">Сменить имя или группу</button></div><div class="weather">'+
  levels.map(l=>{
   const n=score(read(makePlayer(profile,l.key).id))
   return '<button data-level="'+l.key+'"><img src="art/level-'+l.key+'.webp" alt=""><span><b>'+l.title+'</b>'+l.about+(n===7?'<i>Ёлка наряжена</i>':n?'<i>Ёлка тебя ждёт</i>':'')+'</span></button>'
  }).join('')+'</div>'
 if(profile.pass){
  const info=document.createElement('p')
  info.className='grove-sharing'
  info.textContent='Когда выберешь уровень, преподаватель и ребята из твоей группы увидят на поляне твою ёлку, имя, фамилию и номера решённых заданий.'
  levelScreen.querySelector('.weather').before(info)
 }
 $('#rename').onclick=leave
 levelScreen.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>enter(makePlayer(profile,b.dataset.level)))
 view(levelScreen);winter.show(7);levelScreen.querySelector('h2').focus({preventScroll:true})
}
const groupField=$('#group')
const groupNumber=value=>/^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-6])$/iu.exec((value||'').trim())?.[1]||''
groupField.value=groupNumber(store.get('reznik.ny27.group'))
const entryErrors={
 need_group:'Введи номер группы от 1 до 6.',
 invalid:'Напиши имя и фамилию буквами. Если в журнале только имя, введи его.',
 missing:'В этой группе нет такого ученика. Проверь имя и номер группы.',
 need_name:'Есть однофамильцы. Допиши своё имя после фамилии.',
 ambiguous:'Совпадают и фамилия, и имя. Введи ФИО полностью или обратись к преподавателю.',
 slow:'Много запросов. Подожди минуту и попробуй снова.',
 offline:'Не удалось войти. Проверь подключение и попробуй ещё раз.'
}
async function signIn(input,group,level){
 const button=$('#start'),warning=$('#warning')
 if(button.disabled)return
 if(!validName(input)){warning.textContent=entryErrors.invalid;student.focus();return}
 if(!group){warning.textContent=entryErrors.need_group;groupField.focus();return}
 button.disabled=student.readOnly=groupField.readOnly=true
 button.textContent='Входим в игру…';warning.textContent=''
 try{
  const {solved,...result}=await api('hello',deviceId(),{name:input,group})
  if(!result.sid||result.group!==group||!Array.isArray(solved))throw Error('offline')
  const profile={...result,input}
  restore(profile,solved)
  groupField.value=group
  store.set('reznik.ny27.name',input);store.set('reznik.ny27.group',group)
  if(level)enter(makePlayer(profile,level))
  else choose(profile)
 }catch(e){
  warning.textContent=entryErrors[e.message]||entryErrors.offline
  if(e.message==='need_name'&&!student.value.endsWith(' '))student.value+=' '
  if(e.message==='need_group')groupField.focus()
  else student.focus()
 }finally{
  button.disabled=student.readOnly=groupField.readOnly=false;button.textContent='Наряжать ёлку'
 }
}
$('#login').onsubmit=e=>{
 e.preventDefault()
 signIn(student.value.trim().replace(/\s+/g,' '),groupNumber(groupField.value))
}
groupField.oninput=student.oninput=()=>$('#warning').textContent=''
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
 document.body.classList.add('celebrating')
 const ornaments=state.decor.items.filter(item=>item.at!==null)
 const detail=ornaments.some(t=>t.kind==='cookie')?'Пряничный человечек мне даже подмигнул.':
  ornaments.some(t=>t.kind==='bells')?'Твои бубенцы я ещё из леса услышал.':
  state.decor.snowAt!=null?'Снеговик встретил меня как родного.':'Верхушку видно аж из леса.'
 const ending=preview?
  '<button id="toStudio" class="link">К примерке</button>':
  '<button class="link" id="decorate">Перевесить игрушки</button>'
 const next=preview?null:levels[levels.findIndex(l=>l.key===player.level)+1]
 const links=preview?'<a href="./">На главную</a>':
  (next?'<button id="harder">Попробовать «'+next.title+'»</button>':'')+'<button id="openCalendar">Прогнозы на ЕГЭ</button><button id="review">'+(nextTask(state)<0?'К задачам':'Решать дальше')+'</button><button id="again">Начать заново</button>'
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
  winter.show(7,state.decor,false,rest,replay)
 }
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)$('#replay').lastChild.textContent='Запустить салют'
 $('#replay').onclick=()=>{show(false,true);chime(7)}
 if(preview)$('#toStudio').onclick=()=>studio.tryAll(true)
 else{
  addGroveLink('.afterword')
  $('#decorate').onclick=()=>studio.open(7)
  $('#review').onclick=()=>{const k=nextTask(state);if(k>=0)state.current=k;persist();render(false,false);window.scrollTo(0,0)}
  if(next)$('#harder').onclick=()=>enter(makePlayer(player,next.key))
  $('#openCalendar').onclick=()=>calendar.open(()=>celebrate(false,true))
  $('#again').onclick=()=>{if(confirm('Снять игрушки и начать заново? Решения этого уровня сотрутся.')){store.remove(key(player.id));enter(player)}}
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
 if(!preview)finale.choose({easy:'',mid:'tree',hard:'sleigh'}[player.level])
 show(still)
 if(!still)$('#salutation').focus({preventScroll:true})
}
function render(won=false,finish=score(state)===7){
 if(finish)return celebrate()
 document.body.classList.remove('celebrating')
 const n=score(state),i=state.current,done=isDone(state,i),more=i>6
 const id=player.set[i],[,title,prompt,files,hint]=bank[id]
 const tab=k=>{const v=isDone(state,k),num=bank[player.set[k]][0];return '<button data-idx="'+k+'" class="'+(v?'done ':'')+(i===k?'current':'')+'" aria-label="Задание '+num+(k>6?', добавка':'')+(v?', решено':'')+'">'+num+'</button>'}
 const row=(from,to)=>Array.from({length:to-from},(_,k)=>tab(from+k)).join('')
 const d=draft(id),helpButton=done||state.help?.[i]?'<button class="link" id="openSolution">Посмотреть разбор</button>':''
 const body='<h2>'+title+'</h2><div class="prompt">'+prompt+'</div>'+
  (files.length?'<p class="files">'+files.map(([name,url])=>'<a href="'+url+'" download="'+name+'">'+name+'</a>').join('')+'</p>':'')+
  (done?'<div class="good" role="status">'+(won?'Верно! '+(more?'Под ёлку прикатился мандарин.':rewards[n-1]):'Эта задача уже решена.')+'</div><button id="next" class="primary">'+(n===7&&!more&&won||nextTask(state)<0?'К Деду Морозу':'Дальше')+'</button>'+helpButton:
   '<form id="check" data-task="'+(i+1)+'"><label for="code">Твой код</label><textarea id="code" rows="7" maxlength="20000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Вставь сюда программу, которой решал"></textarea>'+
   '<div class="answer"><input aria-label="Ответ" placeholder="'+hint+'" maxlength="100" autocomplete="off"><button class="primary">Проверить</button></div></form><div class="bad" role="status"></div>'+helpButton)
 game.innerHTML='<div class="row"><strong>'+esc(player.name)+(player.group?'<small>группа '+esc(player.group)+'</small>':'')+'</strong><span class="links"><button class="link" id="openCalendar">Прогнозы на ЕГЭ</button><button class="link" id="leave">Сменить уровень</button></span></div><div class="tabs">'+row(0,7)+'</div><div class="tabs more"><span>Добавка</span>'+row(7,21)+'</div><article class="card">'+body+'</article>'
 addGroveLink('.links')
 studio.bind(won)
 winter.show(rank(),state.decor)
 $('#leave').onclick=()=>choose(player)
 $('#openCalendar').onclick=()=>calendar.open(()=>render(false,false))
 if($('#openSolution'))$('#openSolution').onclick=()=>openSolution(i)
 game.querySelectorAll('[data-idx]').forEach(b=>b.onclick=()=>{state.current=Number(b.dataset.idx);persist();render(false,false);ping()})
 if(done){
  $('#next').onclick=()=>{const k=nextTask(state);if(n===7&&!more&&won||k<0)return celebrate();state.current=k;persist();render(false,false);ping()}
  return
 }
 const field=$('#check input'),code=$('#code'),note=$('.bad'),button=$('#check .primary')
 code.value=d.code;field.value=d.answer
 field.oninput=()=>{d.answer=field.value;saveDrafts()}
 code.oninput=()=>{d.code=code.value;saveDrafts()}
 code.onkeydown=e=>{
  if(e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return
  e.preventDefault();code.setRangeText('    ',code.selectionStart,code.selectionEnd,'end');code.oninput()
 }
 $('#check').onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  if(code.value.replace(/\s/g,'').length<10){note.textContent='Сначала вставь свой код, без него ответ не приму.';code.focus();return}
  if(!field.value.trim()){note.textContent='Теперь впиши ответ.';field.focus();return}
  const p=player,data={task:id,answer:field.value.trim(),code:code.value}
  button.disabled=true;note.textContent='Проверяю…'
  let r
  try{
   r=await api('check',p.sid,data).catch(async err=>{
    if(err.message!=='unknown student')throw err
    const again=await api('hello',deviceId(),{name:p.input,group:p.group})
    if(again.sid!==p.sid)throw err
    return api('check',p.sid,data)
   })
  }catch{
   button.disabled=false;note.textContent='Нет связи, ответ не ушёл. Код сохранён, нажми «Проверить» ещё раз.';return
  }
  const here=player===p&&state.current===i&&code.isConnected
  if(player!==p)return
  if(r.error){button.disabled=false;note.textContent=r.error==='slow'?'Слишком часто. Подожди немного и попробуй снова.':'Проверь код и ответ, чего-то не хватает.';return}
  if(!more)state.tries[i]++
  if(r.ok){
   const before=score(state);markDone(state,i);persist();const count=score(state)
   if(!here)return
   const finish=count===7&&before<7
   chime(finish?7:3)
   if(finish){
    if(!p.first&&!p.test)api('hello',deviceId(),{name:p.input,group:p.group}).then(result=>{
     if(player!==p||result.sid!==p.sid||!result.first)return
     p.first=result.first
     if($('#salutation'))$('#salutation').textContent=(Date.now()<new Date(2027,0,1).getTime()?'С наступающим':'С Новым годом')+', '+p.first+'!'
    }).catch(()=>{})
    await show.tree();if(player!==p)return
   }
   render(true,finish)
   if(more)magic.mandarin()
   else if(count<7)magic.toys(state.decor.items.slice(decor.amount(count-1),decor.amount(count)).slice(0,3).map(decor.art),$('.card'))
   return
  }
  if(r.misses>=3){state.help=state.help||[];state.help[i]=true}
  persist();button.disabled=false
  if(!here)return
  magic.snowball($('.card'))
  if(r.misses>=3&&!$('#openSolution')){
   note.insertAdjacentHTML('afterend','<button class="link" id="openSolution">Посмотреть разбор</button>');$('#openSolution').onclick=()=>openSolution(i)
  }
  note.textContent=r.misses===1?'Не сходится. Пересчитай.':r.misses===2?'Опять мимо. Перечитай условие.':'Снова мимо. Можно открыть разбор и сравнить со своим кодом.'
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
 signIn(saved.name,groupField.value,saved.level)
}
setInterval(()=>{if(player&&!document.hidden){state=read(player.id);persist()}},20000)
addEventListener('pagehide',()=>{if(player){state=read(player.id);persist(false)}})
addEventListener('storage',e=>{
 if(!player||e.key!==key(player.id))return
 const s=read(player.id);decor.init(s)
 if(s.solved.join()!=state.solved.join()||s.more.join()!=state.more.join()||s.tries.join()!=state.tries.join()||JSON.stringify(s.decor)!==JSON.stringify(state.decor)){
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
 bar.innerHTML='<b>Режим проверки</b><button data-t="answer">Показать ответ</button><button data-t="solve">Решить эту</button><button data-t="all">Решить все</button><button data-t="finale">Финал</button><button data-t="clear">Сбросить</button><a href="/admin">В админку</a>'
 document.body.append(bar);document.body.classList.add('testing')
 const cheat='print("режим проверки")'
 bar.onclick=e=>{
  const act=e.target.dataset?.t;if(!act)return
  if(!player){$('#announce').textContent='Сначала выбери уровень.';return}
  calendar.close();if(!$('#studio').hidden)studio.close()
  const form=$('#check'),id=player.set[state.current]
  if(act==='answer'||act==='solve'){
   if(!form)return
   form.querySelector('input').value=teacher.keys[id].answer;if(!$('#code').value)$('#code').value=cheat
   if(act==='solve')form.requestSubmit()
  }
  if(act==='all'){state.solved.fill(true);state.more.fill(true);persist();render(false,false)}
  if(act==='finale')celebrate(false)
  if(act==='clear'){store.remove(key(player.id));store.remove(draftKey());teacher.misses={};enter(player)}
 }
 choose({name:'Проверка',first:'Проверка',group:'',sid:'test'})
}
if(new URLSearchParams(location.search).has('teacher'))teacher.start()
