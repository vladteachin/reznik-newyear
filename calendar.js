// Адвент-календарь: 14 дверей с 25 декабря по 7 января. Все открываются сразу, ждать даты не нужно.
const calendar=(()=>{
 const panel=document.querySelector('#calendar'),box=document.querySelector('#fortune')
 const slot='reznik.ny27.calendar'
 const months=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря']
 const date=i=>new Date(2026,11,25+i)
 const title=i=>date(i).getDate()+' '+months[date(i).getMonth()]
 function load(){
  const s=parse(slot,{}),list=a=>Array.isArray(a)?a.filter(i=>Number.isInteger(i)&&i>=0&&i<doors.length):[]
  return {open:list(s.open),won:list(s.won)}
 }
 const save=s=>store.set(slot,JSON.stringify(s))
 const mandarins=()=>new Set(load().won).size+(window.extraWins?.()||0)
 function draw(){
  const s=load()
  panel.innerHTML='<div class="row"><h2 tabindex="-1">Прогнозы на ЕГЭ</h2><span class="links">'+(s.open.length>1?'<button class="link" id="leaf">Перелистать открытые</button>':'')+'<button class="link" id="fromCalendar">Назад</button></span></div>'+
   '<div id="clock"></div><p class="calendar-lead">Открывай любую дверь. За ней предсказание, лайфхак для ЕГЭ и короткий вопрос. Ответишь верно, и под ёлкой прибавится мандарин.</p>'+
   '<div class="fairy" aria-hidden="true">'+'<i></i>'.repeat(15)+'</div><div class="doors">'+doors.map(([pic],i)=>{
    const open=s.open.includes(i)
    return '<button class="door'+' ready'+(open?' open':'')+(s.won.includes(i)?' won':'')+'" data-door="'+i+'" aria-label="'+title(i)+(open?', открыта':'')+'">'+
     '<span class="inside" style="background-image:url(art/day-'+pic+'.webp)"></span>'+
     '<span class="leaf"><b>'+date(i).getDate()+'</b><small>'+months[date(i).getMonth()]+'</small></span></button>'
   }).join('')+'</div>'
  panel.querySelector('#fromCalendar').onclick=close
  show.countdown(panel.querySelector('#clock'))
  if(s.open.length>1)panel.querySelector('#leaf').onclick=leafThrough
  panel.querySelectorAll('.door').forEach(b=>b.onclick=()=>press(b,+b.dataset.door))
 }
 function leafThrough(){
  const list=[...new Set(load().open)].sort((a,b)=>a-b)
  panel.innerHTML='<div class="row"><h2 tabindex="-1">Твои прогнозы</h2><button class="link" id="toDoors">К дверям</button></div><div id="fanBox"></div>'
  panel.querySelector('#toDoors').onclick=draw
  show.fan(panel.querySelector('#fanBox'),list.map(i=>({img:'art/day-'+doors[i][0]+'.webp',title:title(i),text:doors[i][1]})),list.length-1)
  panel.querySelector('.fan').focus({preventScroll:true})
 }
 function press(button,i){
  const s=load(),first=!s.open.includes(i)
  if(first){s.open.push(i);save(s);button.classList.add('open');chime(2);magic.door(button)}
  const wait=first&&!matchMedia('(prefers-reduced-motion: reduce)').matches?650:0
  setTimeout(()=>{if(!panel.hidden)tell(i)},wait)
 }
 function tell(i){
  const [pic,text,trick,question,answer]=doors[i],won=load().won.includes(i)
  box.innerHTML='<img src="art/day-'+pic+'.webp" alt="" width="418" height="418"><div class="fortune-text"><button class="round shut" aria-label="Закрыть">×</button>'+
   '<h2>'+title(i)+'</h2><p class="omen">'+text+'</p><p class="trick"><b>Лайфхак</b>'+trick+'</p><p class="quick">'+question+'</p>'+
   (won?'<p class="good" role="status">Мандарин уже под ёлкой.</p>':
    '<form><input aria-label="Ответ" placeholder="Ответ" inputmode="numeric" maxlength="6" required autocomplete="off"><button class="primary">Ответить</button></form><div class="bad" role="status"></div>')+'</div>'
  box.querySelector('.shut').onclick=()=>box.close()
  const form=box.querySelector('form')
  if(form)form.onsubmit=e=>{
   e.preventDefault()
   const input=form.querySelector('input'),value=input.value.trim()
   if(!/^\d+$/.test(value)||seal('day'+i,Number(value))!==answer){box.querySelector('.bad').textContent='Нет, подумай ещё.';input.select();return}
   const s=load();if(!s.won.includes(i))s.won.push(i);save(s);chime(3);magic.mandarin()
   box.querySelector('.bad').remove()
   form.outerHTML='<p class="good" role="status">Верно! Мандарин уже под ёлкой.</p>'
   panel.querySelector('[data-door="'+i+'"]').classList.add('won')
  }
  if(!box.open)box.showModal()
 }
 box.onclick=e=>{if(e.target===box)box.close()}
 let back=null
 function open(after){
  back=after
  document.body.classList.add('advent');panel.hidden=false;draw();window.scrollTo(0,0)
  panel.querySelector('h2').focus({preventScroll:true})
 }
 function close(){
  if(panel.hidden)return
  panel.hidden=true;document.body.classList.remove('advent');back?.()
 }
 return {open,close,mandarins}
})()
