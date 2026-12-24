const $=q=>document.querySelector(q)
const home=$('#home'),game=$('#game'),student=$('#student'),rules=$('#rules')
let player,state,audio,muted=true
const rewards=['Зажглась гирлянда! У тебя первые две игрушки.','Открылись ещё три игрушки.','Ещё две игрушки для твоей ёлки!','Добавились три игрушки.','Две игрушки и снеговик! Поставь его слева или справа.','Теперь хватит игрушек на все 14 мест! Под ёлкой три подарка. Расставь их как хочешь.','Звезда зажглась! Можно выбрать другую верхушку.']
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
 localStorage.setItem(key(player.id),JSON.stringify(state))
}
function leave(){
 if(player)persist(false)
 player=null;sessionStorage.removeItem('ny-player')
 document.body.classList.remove('playing','celebrating');home.hidden=false;game.hidden=true;winter.show(7)
 student.value='';$('#warning').textContent='';window.scrollTo(0,0)
}
function enter(p){
 player=p;state=read(p.id);decor.init(state)
 sessionStorage.setItem('ny-player',p.id)
 document.body.classList.add('playing');home.hidden=true;game.hidden=false
 persist();render();window.scrollTo(0,0)
}
function normalize(name){return name.trim().replace(/\s+/g,' ').toLowerCase().replaceAll('ё','е')}
$('#login').onsubmit=e=>{
 e.preventDefault()
 const str=normalize(student.value),matches=demo.filter(p=>[p.name,p.name.split(' ')[0],p.name.split(' ').reverse().join(' ')].map(normalize).includes(str))
 if(matches.length===1)enter(matches[0])
 else $('#warning').textContent='В демоверсии доступны два имени. Выбери одно под кнопкой.'
}
student.oninput=()=>$('#warning').textContent=''
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>enter(demo[b.dataset.demo]))
function pick(i){state.current=i;persist();render()}
// В примерке используется отдельное состояние без записи в профиль.
function celebrate(preview=false,still=false){
 document.body.classList.add('celebrating')
 const ornaments=state.decor.items.filter(item=>item.at!==null)
 const detail=ornaments.some(t=>t.kind==='cookie')?'Мне даже пряничный человечек подмигнул!':
  ornaments.some(t=>t.kind==='bells')?'Звон твоих бубенцов я услышал ещё в лесу.':
  state.decor.snowAt!=null?'И снеговик уже встречает гостей!':'Я ещё из леса увидел, как сияет её верхушка.'
 const ending=preview?
  '<button id="toStudio" class="link">К примерке →</button>':
  '<button class="link" id="decorate">Мои украшения</button>'
 const links=preview?'<a href="./">На главную</a>':
  '<button id="review">К заданиям</button><button id="leave">Сменить игрока</button><button id="again">Начать заново</button>'
 game.innerHTML='<article class="letter" aria-labelledby="salutation">'+
  '<div class="kicker"><i>✦</i> Все 7 задач решены</div>'+
  '<h2 id="salutation" tabindex="-1">С наступающим,<br><em></em></h2>'+
  '<p>Молодец! Все задачи тебе по плечу, а ёлка получилась на загляденье! '+detail+'</p>'+
  '<p>Пусть в новом году сбудется твоя заветная мечта. Желаю тебе уверенности на экзаменах и отличных баллов на ЕГЭ!</p>'+
  '<div class="signature">Твой Дед Мороз <span>✧</span></div>'+
  '<div class="encore"><button id="replay" class="primary"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.4 7.1M3 4v7h7"/></svg>Повторить финал</button>'+ending+'</div>'+
  '<div class="afterword">'+links+'</div></article>'
 $('#salutation em').textContent=(preview?demo[0]:player).name.trim().split(/\s+/)[0]+'!'
 const show=(rest=false,replay=false)=>{
  window.scrollTo(0,0)
  winter.show(7,state.decor,false,rest,replay)
 }
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)$('#replay').lastChild.textContent='Запустить салют'
 $('#replay').onclick=()=>{show(false,true);chime(7)}
 if(preview)$('#toStudio').onclick=()=>studio.tryAll(true)
 else{
  $('#decorate').onclick=()=>studio.open(7)
  $('#review').onclick=()=>{render(false,false);window.scrollTo(0,0)}
  $('#leave').onclick=leave
  $('#again').onclick=()=>{if(confirm('Начать заново? Текущий результат этого демоигрока будет сброшен.')){localStorage.removeItem(key(player.id));enter(player)}}
 }
 if(preview&&previewMode==='entrance'){
  const paths=[['tree','Из-за ёлки'],['forest','Из леса'],['magic','Снежный вихрь'],['sleigh','На санях']]
  const query=new URLSearchParams(location.search)
  const buttons=document.createElement('div')
  buttons.className='entrances'
  buttons.setAttribute('role','group')
  buttons.setAttribute('aria-label','Выход Деда Мороза')
  $('.letter').classList.add('audition')
  $('.letter .kicker').textContent='Выход Деда Мороза'
  $('.letter .kicker').after(buttons)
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
  $('#toStudio').replaceWith(Object.assign(document.createElement('a'),{href:'?preview=finale',className:'link',textContent:'Текущий финал →'}))
 }
 show(still)
 if(!still)$('#salutation').focus({preventScroll:true})
}
function render(won=false,finish=score(state)===7){
 if(finish)return celebrate()
 document.body.classList.remove('celebrating')
 const n=score(state),i=state.current,done=state.solved[i]
 const [num,title,prompt,hint]=bank[player.set[i]]
 const tabs=state.solved.map((v,k)=>'<button data-idx="'+k+'" '+(available(k,n)?'':'disabled')+' class="'+(v?'done ':'')+(i===k&&!finish?'current':'')+'" aria-label="Задача '+(k+1)+(v?', решено':!available(k,n)?', закрыто':'')+'">'+(v?'✓':available(k,n)?k+1:lock)+'</button>').join('')
 const body=
  '<div class="kicker">Задача '+(i+1)+' · ЕГЭ №'+num+'</div><h2>'+title+'</h2><p>'+prompt+'</p>'+
  (done?'<div class="good" role="status">Верно! '+(won?rewards[n-1]:'Задача уже решена.')+'</div><button id="next" class="primary">'+(n===7?'К поздравлению':'Следующая задача →')+'</button>':
   '<form id="check" data-task="'+(i+1)+'"><input aria-label="Ответ" placeholder="Ответ" inputmode="numeric" maxlength="10" required autocomplete="off"><button class="primary">Проверить</button></form><div class="bad" role="status"></div><details><summary>Подсказка</summary>'+hint+'</details>')
 game.innerHTML='<div class="row"><strong>'+player.name+' · Группа '+player.group+'</strong><button class="link" id="leave">Сменить игрока</button></div><div class="tabs">'+tabs+'</div><article class="card">'+body+'</article><div class="row foot muted"><span>Решено '+n+' из 7</span><span>'+(n<5?'После 5 задач откроется снеговик':n===5?'Задача 6 · Ещё 2 игрушки и подарки':n===6?'Задача 7 · Звезда':'Все награды получены')+'</span></div>'
 studio.bind(won)
 winter.show(n,state.decor)
 $('#leave').onclick=leave
 game.querySelectorAll('[data-idx]').forEach(b=>b.onclick=()=>{state.current=Number(b.dataset.idx);persist();render(false,false)})
 if(done){
  $('#next').onclick=()=>n===7?render():pick(state.solved.findIndex(v=>!v))
 }else{
  $('#check').onsubmit=e=>{
   e.preventDefault()
   const input=e.target.querySelector('input'),answer=input.value.trim()
   if(!/^\d+$/.test(answer)){$('.bad').textContent='Введи целое неотрицательное число.';return}
   state.tries[i]++
   if(Number(answer)===bank[player.set[i]][4]){
    state.solved[i]=true;persist();chime(n===6?7:3);render(true)
   }else{
    persist();$('.bad').textContent='Пока неверно. Попробуй ещё раз.';input.select()
   }
  }
 }
}
const current=demo.find(p=>p.id===sessionStorage.getItem('ny-player'))
const previewMode=new URLSearchParams(location.search).get('preview')
if(previewMode==='visits')visits.preview()
else if(previewMode==='finale'||previewMode==='entrance'){
 state=decor.sample();home.hidden=true;game.hidden=false
 document.body.classList.add('playing')
 celebrate(true)
}else if(previewMode==='tree')studio.tryAll()
else if(current)enter(current)
setInterval(()=>{if(player&&!document.hidden){state=read(player.id);persist()}},20000)
addEventListener('pagehide',()=>{if(player){state=read(player.id);persist(false)}})
addEventListener('storage',e=>{
 if(!player||e.key!==key(player.id))return
 const s=read(player.id);decor.init(s)
 if(s.solved.join()!=state.solved.join()||s.tries.join()!=state.tries.join()||JSON.stringify(s.decor)!==JSON.stringify(state.decor)){
  if(!$('#studio').hidden)studio.close()
  state=s;render()
 }
})

