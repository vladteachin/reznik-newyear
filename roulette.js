// Рулетка с шариком: 27 ячеек по номерам ЕГЭ, у каждого номера по два факта.
const topics=[
 ['Графы и таблицы дорог',
  'Теория графов началась с прогулки: в 1736 году Эйлер доказал, что нельзя обойти все семь мостов Кёнигсберга, пройдя по каждому ровно один раз.',
  'Если соединить дорогами каждый город с каждым, то для 7 городов хватит 21 дороги, а для 100 понадобится уже 4950.'],
 ['Таблицы истинности',
  'Джордж Буль, в честь которого назван тип bool, никогда не учился в университете. В 1849 году он сразу стал там профессором математики.',
  'Для четырёх переменных в таблице истинности всего 16 строк, а разных логических функций с такими таблицами 65 536.'],
 ['Базы данных',
  'Реляционные базы данных, то есть таблицы со связями, предложил в 1970 году сотрудник IBM Эдгар Кодд.',
  'Из трёх таблиц по 1000 строк можно составить миллиард троек. Поэтому таблицы связывают по ID, а не перебирают всё подряд.'],
 ['Кодирование и условие Фано',
  'В 1951 году студент Дэвид Хаффман вместо экзамена взялся за курсовую и придумал код лучше, чем у его преподавателя. Преподавателем был Роберт Фано.',
  'Азбука Морзе не удовлетворяет условию Фано: буква Е — это одна точка, и с точки начинаются ещё много букв. Спасают паузы.'],
 ['Алгоритмы и двоичная запись',
  'Число 2027 в двоичной системе записывается как 11111101011. Чтобы получить его из записи 2026, хватит поменять последний ноль на единицу.',
  'Умножить число на 2 в двоичной системе — значит дописать справа ноль. На 10 в десятичной умножают точно так же.'],
 ['Исполнитель Черепаха',
  'Черепаха когда-то была настоящим роботом: около 1970 года она ездила по полу и рисовала пером под управлением языка Logo.',
  'В Python своя черепаха встроена сразу. Напиши import turtle, и ничего устанавливать не придётся.'],
 ['Изображения и звук',
  'Человек слышит звуки примерно до 20 000 Гц. Чтобы их записать, нужна частота хотя бы вдвое больше, поэтому на CD она равна 44 100 Гц.',
  'При глубине цвета 24 бита пиксель может быть одного из 16 777 216 цветов.'],
 ['Комбинаторика',
  'Буквы слова ЁЛКА можно переставить 24 способами, а буквы слов НОВЫЙ ГОД — 20 160. Две буквы О уменьшили результат вдвое.',
  'Колоду из 52 карт можно перемешать числом способов, в котором 68 цифр. Скорее всего, твоей перетасовки ещё ни у кого не было.'],
 ['Электронные таблицы',
  'На листе Excel ровно 1 048 576 строк. Это 2 в двадцатой степени.',
  'Последний столбец в Excel называется XFD. Он 16 384-й, и это тоже степень двойки.'],
 ['Поиск в тексте',
  'Копирование и вставку разработали в 1970-х Ларри Теслер и его коллеги из Xerox PARC.',
  'Обычный поиск слова «кот» найдёт ещё и «который», и «скот». Для отдельного слова включай «Слово целиком».'],
 ['Количество информации',
  'Паролей из 8 строчных латинских букв почти 209 миллиардов. Если добавить заглавные, их станет в 256 раз больше.',
  'Слово «байт» придумал в 1956 году инженер IBM Вернер Бухгольц.'],
 ['Машина Тьюринга',
  'Алан Тьюринг описал свою машину в 1936 году, когда электронных компьютеров ещё не было. Ему было 24 года.',
  'Тьюринг доказал: нельзя написать программу, которая для любой другой программы определит, зависнет она или нет.'],
 ['IP-адреса и маски',
  'Адресов IPv4 всего 4 294 967 296. Это меньше, чем людей на Земле.',
  'Адрес 127.0.0.1 всегда ведёт на твой же компьютер. Для таких адресов отдали целую сеть, больше 16 миллионов штук.'],
 ['Системы счисления',
  'Программисты путают Хэллоуин и Рождество: 31 OCT = 25 DEC. Число 31 в восьмеричной системе равно 25 в десятичной.',
  'В часе 60 минут из-за Вавилона: там считали в шестидесятеричной системе.'],
 ['Логические выражения',
  'Огастес де Морган, автор законов де Моргана, говорил, что ему было x лет в году x². В 1849 году ему исполнилось 43.',
  'В Python выражение a <= b для True и False работает как импликация: ложно оно только при a = True и b = False.'],
 ['Рекурсия',
  'Обычная рекурсия считает 30-е число Фибоначчи за 2 692 537 вызовов. Если запоминать ответы, хватит 31.',
  'По умолчанию Python разрешает глубину рекурсии 1000. Поэтому для больших n поднимают sys.setrecursionlimit.'],
 ['Последовательности чисел',
  'В Python остаток -7 % 3 равен 2, а в C++ получится -1. С отрицательными числами в файле это важно.',
  'По легенде, маленький Гаусс сложил числа от 1 до 100 за минуту: разбил их на 50 пар по 101 и получил 5050.'],
 ['Робот на клетчатом поле',
  'На поле 20×20 из угла в угол ведут 35 345 263 800 маршрутов, если ходить только вправо и вниз. Таблица обходится 400 клетками.',
  'Название «динамическое программирование» Ричард Беллман, по его словам, выбрал, чтобы начальство не заметило в работе математику.'],
 ['Теория игр: одна куча',
  'Игру ним с кучками камней полностью разобрал математик Чарльз Бутон ещё в 1901 году.',
  'Если за ход можно взять 1, 2 или 3 камня, а выигрывает взявший последний, то проигрышные кучи — 4, 8, 12 и дальше через четыре.'],
 ['Теория игр: выигрышная стратегия',
  'Английские шашки посчитали полностью в 2007 году. Если оба игрока не ошибаются, будет ничья.',
  'В крестиках-ноликах 3×3 при правильной игре всегда ничья.'],
 ['Теория игр: стратегия Вани',
  'В 1997 году компьютер Deep Blue обыграл в матче чемпиона мира по шахматам Гарри Каспарова.',
  'В шахматах до сих пор не доказано, кто выигрывает при идеальной игре. Вариантов слишком много даже для компьютеров.'],
 ['Параллельные процессы',
  'Если десятую часть программы нельзя распараллелить, она не ускорится больше чем в 10 раз, даже на миллионе процессоров.',
  'За один такт процессора с частотой 3 ГГц свет успевает пройти всего 10 сантиметров.'],
 ['Количество программ',
  'Если бы лист бумаги можно было сложить пополам 42 раза, стопка достала бы до Луны.',
  'За зёрна на шахматной доске, 1 на первой клетке и вдвое больше на каждой следующей, пришлось бы отдать 18 446 744 073 709 551 615 зёрен.'],
 ['Обработка строк',
  'Геном человека можно записать строкой из букв A, C, G и T. В ней около 3 миллиардов символов.',
  'Строки в Python нельзя изменить. Метод replace каждый раз создаёт новую строку, а старая остаётся прежней.'],
 ['Делители и простые числа',
  'В самом большом известном простом числе 41 024 320 цифр. Его нашли в 2024 году.',
  'Делители ходят парами, поэтому перебирать их достаточно до корня. Для миллиарда это 31 622 проверки.'],
 ['Сортировка и жадные алгоритмы',
  'Метод sort в Python много лет работал на Timsort. Этот алгоритм в 2002 году написал Тим Петерс.',
  'В отсортированном списке из миллиарда чисел нужное находится не больше чем за 30 сравнений.'],
 ['Кластеры',
  'В звёздном скоплении Плеяды больше тысячи звёзд. Без телескопа обычно видно шесть или семь.',
  'Звёзды одного созвездия обычно далеко друг от друга, они только на небе кажутся соседями. Скопление же держится вместе гравитацией.']
]
const $=q=>document.querySelector(q)
const disc=$('#disc'),ball=$('#ball'),result=$('#result'),spin=$('#spin'),hub=$('#hub')
const N=topics.length,step=360/N,calm=matchMedia('(prefers-reduced-motion: reduce)')
// Порядок вразнобой, как в казино: красное и чёрное чередуются, зелёная ячейка одна.
const order=[27,14,3,21,8,25,11,18,1,16,6,23,10,19,4,13,26,7,20,2,15,24,9,17,5,22,12]
const place=(r,deg)=>{const a=(deg-90)*Math.PI/180;return [r*Math.cos(a),r*Math.sin(a)]}
const polar=(r,deg)=>place(r,deg).map(v=>v.toFixed(2)).join(' ')
const ring=(r1,r2,a,b)=>'M'+polar(r1,a)+'A'+r1+' '+r1+' 0 0 1 '+polar(r1,b)+'L'+polar(r2,b)+'A'+r2+' '+r2+' 0 0 0 '+polar(r2,a)+'Z'
$('#bowl').innerHTML='<defs>'+
 '<linearGradient id="wood" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#a65f31"/><stop offset=".45" stop-color="#5f2c16"/><stop offset="1" stop-color="#321309"/></linearGradient>'+
 '<radialGradient id="track" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="264"><stop offset=".85" stop-color="#2a0f07"/><stop offset=".93" stop-color="#74391d"/><stop offset="1" stop-color="#3c180b"/></radialGradient>'+
 '<linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0bd"/><stop offset=".45" stop-color="#d9a146"/><stop offset="1" stop-color="#7d4f16"/></linearGradient>'+
 '<radialGradient id="ivory" cx=".35" cy=".3"><stop stop-color="#fff"/><stop offset=".6" stop-color="#ece6da"/><stop offset="1" stop-color="#a39a89"/></radialGradient></defs>'+
 '<circle r="298" fill="url(#wood)"/><circle r="296.5" fill="none" stroke="url(#brass)" stroke-width="3"/><circle r="264" fill="url(#track)"/><circle r="264" fill="none" stroke="url(#brass)" stroke-width="3"/>'+
 Array.from({length:8},(_,i)=>'<path transform="rotate('+(i*45+22.5)+') translate(0 -245)" fill="url(#brass)" d="'+(i%2?'M0-9 4 0 0 9-4 0Z':'M-9 0 0-4 9 0 0 4Z')+'"/>').join('')
disc.innerHTML='<defs><radialGradient id="cone"><stop stop-color="#b06a38"/><stop offset=".55" stop-color="#69331a"/><stop offset="1" stop-color="#33140a"/></radialGradient></defs><circle r="230" fill="url(#brass)"/>'+
 order.map((n,i)=>{
  const a=i*step,color=i===0?'#137a50':i%2?'#b3202f':'#17171b'
  return '<g data-n="'+n+'"><path class="cell" fill="'+color+'" d="'+ring(227,180,a-step/2,a+step/2)+'"/><path class="cell" fill="'+color+'" d="'+ring(178,134,a-step/2,a+step/2)+'"/><path fill="#0006" d="'+ring(178,134,a-step/2,a+step/2)+'"/>'+
   '<text transform="rotate('+a.toFixed(3)+') translate(0 -204)">'+n+'</text></g>'
 }).join('')+
 order.map((_,i)=>'<path d="M'+polar(227,(i+.5)*step)+'L'+polar(134,(i+.5)*step)+'" stroke="#e6b65e" stroke-width="2"/>').join('')+
 '<circle r="134" fill="url(#cone)"/><circle r="134" fill="none" stroke="url(#brass)" stroke-width="4"/><circle r="92" fill="none" stroke="#e0aa5055" stroke-width="1.5"/>'+
 [0,90,180,270].map(a=>'<g transform="rotate('+a+')"><path d="M-5-20-3-68H3L5-20Z" fill="url(#brass)"/><circle cy="-73" r="9" fill="url(#brass)"/></g>').join('')+
 '<circle r="31" fill="#0005" cy="4"/><circle r="29" fill="url(#brass)"/><circle r="17" fill="url(#brass)" stroke="#8a5a1c" stroke-width="1.5"/>'
// Радиус задан в единицах рисунка: шарик диаметром 21 из 600, сдвиг считается от его размера.
const spot=(r,deg)=>'rotate('+deg.toFixed(3)+'deg) translateY('+(-r/21*100).toFixed(2)+'%) rotate('+(-deg).toFixed(3)+'deg)'
const OUT=247,IN=155

// Звук выключен, пока его не включат кнопкой, как в самой игре.
let audio,muted=true
function note(freq,volume,length,delay=0){
 if(muted)return
 const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+delay
 o.frequency.value=freq;v.gain.setValueAtTime(volume,t);v.gain.exponentialRampToValueAtTime(.0001,t+length)
 o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+length+.05)
}
const chime=()=>[523,659,784,1047].forEach((f,i)=>note(f,.085,1.4,i*.13))
$('#sound').onclick=()=>{
 audio??=new AudioContext()
 audio.resume();muted=!muted
 $('#sound').setAttribute('aria-pressed',String(!muted))
 $('#sound').setAttribute('aria-label',muted?'Включить звуки':'Выключить звуки')
 $('#waves').setAttribute('d',muted?'M16 10L21 15M21 10L16 15':'M16 8Q20 12 16 16M19 5Q26 12 19 19')
 chime()
}

// Номера не повторяются, пока не выпадут все 27. Во втором круге у каждого другой факт.
let bag=[],angle=0,rest=0,turning=false
const seen=Array(N).fill(0)
function next(){
 if(!bag.length)bag=topics.map((_,i)=>i)
 return bag.splice(Math.floor(Math.random()*bag.length),1)[0]
}
function show(i){
 const [topic,...facts]=topics[i],fact=facts[seen[i]++%facts.length]
 result.innerHTML='<p class="number"></p><p class="topic"></p><p class="fact"></p>'
 result.children[0].textContent='Номер '+(i+1)
 result.children[1].textContent=topic
 result.children[2].textContent=fact
 result.classList.add('shown')
}
const mod=x=>((x%360)+360)%360
// Отскоки шарика, пока он скатывается в ячейку.
function drop(t){
 const n=7.5625,d=2.75
 if(t<1/d)return n*t*t
 if(t<2/d)return n*(t-=1.5/d)*t+.75
 if(t<2.5/d)return n*(t-=2.25/d)*t+.9375
 return n*(t-=2.625/d)*t+.984375
}
// Слабый компьютер: без наклона и снега. Запоминаем до следующего захода.
const weak='reznik.ny27.lite'
try{if(localStorage.getItem(weak))document.body.classList.add('lite')}catch{}
let rolling=[]
async function roll(){
 if(turning)return
 turning=true;spin.disabled=hub.disabled=true
 disc.querySelector('.hit')?.classList.remove('hit')
 result.replaceChildren();result.classList.remove('shown')
 const i=next(),cell=order.indexOf(i+1)*step,from=angle
 // Барабан крутится в одну сторону, шарик в другую. Выпавшая ячейка останавливается сверху.
 const top=(Math.random()-.5)*50,length=7600
 const to=from+720+mod(top-cell-from),laps=360*9+mod(rest-cell)
 const wheelAt=t=>from+(to-from)*(1-(1-t)**2.2)
 const gapAt=t=>cell+laps*(1-Math.min(1,t/.8))**2.1
 const fallAt=t=>Math.max(0,(Math.min(1,t/.8)-.6)/.4)
 // В начале шарик выкатывается из прошлой ячейки на дорожку.
 const radius=t=>t<.05?IN+(OUT-IN)*(t/.05):OUT+(IN-OUT)*drop(fallAt(t))
 // Весь путь считается заранее, а крутит его сам браузер: так плавно и на слабых компьютерах.
 const K=240,track=f=>Array.from({length:K+1},(_,k)=>({transform:f(k/K)}))
 const opts={duration:length,fill:'forwards'}
 const old=rolling
 rolling=[disc.animate(track(t=>'rotate('+wheelAt(t).toFixed(3)+'deg)'),opts),
  ball.animate(track(t=>spot(radius(t),wheelAt(t)+gapAt(t))),opts)]
 old.forEach(a=>a.cancel())
 rest=cell
 let sector=null,frames=0
 const began=performance.now()
 const watch=now=>{
  const t=Math.min(1,(now-began)/length)
  if(!turning)return
  frames++
  if(!muted&&t<.8){
   const here=Math.floor(gapAt(t)/step+.5),fall=fallAt(t)
   if(sector!==null&&here!==sector)note(fall>0?1500:900,fall>0?.04:.012,.04)
   sector=here
  }
  requestAnimationFrame(watch)
 }
 requestAnimationFrame(watch)
 await Promise.all(rolling.map(a=>a.finished))
 turning=false
 if(!document.hidden&&frames/length*1000<32){
  document.body.classList.add('lite')
  try{localStorage.setItem(weak,'1')}catch{}
 }
 angle=mod(to)
 disc.querySelector('[data-n="'+(i+1)+'"]').classList.add('hit')
 show(i);chime();burst()
 spin.disabled=hub.disabled=false;spin.textContent='Крутить ещё'
}
ball.style.transform=spot(IN,0)
spin.onclick=hub.onclick=roll

// Снег на фоне и искры в момент остановки.
const sky=$('#snow'),c=sky.getContext('2d')
let w,h,flakes=[],sparks=[],past=0
function size(){
 w=innerWidth;h=innerHeight
 const ratio=Math.min(devicePixelRatio,1.5)
 sky.width=w*ratio;sky.height=h*ratio;c.setTransform(ratio,0,0,ratio,0,0)
 flakes=Array.from({length:Math.min(150,Math.round(w*.1))},()=>({x:Math.random()*w,y:Math.random()*h,r:.7+Math.random()*1.8,a:.25+Math.random()*.55}))
 if(calm.matches)draw(0)
}
function burst(){
 if(calm.matches||document.body.classList.contains('lite'))return
 const at=$('#wheel').getBoundingClientRect(),x=at.left+at.width/2,y=at.top+at.height/2,r=at.width/2
 sparks=Array.from({length:70},()=>{
  const a=Math.random()*Math.PI*2,v=70+Math.random()*190
  return {x:x+Math.cos(a)*r,y:y+Math.sin(a)*r,vx:Math.cos(a)*v,vy:Math.sin(a)*v-50,life:1,color:['#ffda8b','#fff3cf','#ff8d7c','#8fe3c6'][Math.floor(Math.random()*4)]}
 })
}
function draw(dt){
 c.clearRect(0,0,w,h);c.fillStyle='#fff'
 for(const f of flakes){
  f.y+=(14+f.r*13)*dt;f.x+=Math.sin(f.y*.012+f.r*9)*9*dt
  if(f.y>h+4){f.y=-4;f.x=Math.random()*w}
  c.globalAlpha=f.a;c.beginPath();c.arc(f.x,f.y,f.r,0,7);c.fill()
 }
 sparks=sparks.filter(s=>(s.life-=dt*.75)>0)
 for(const s of sparks){
  s.vy+=130*dt;s.x+=s.vx*dt;s.y+=s.vy*dt
  c.globalAlpha=s.life;c.fillStyle=s.color;c.beginPath();c.arc(s.x,s.y,3*s.life+.8,0,7);c.fill()
 }
 c.globalAlpha=1
}
addEventListener('resize',size);size()
// Снег идёт 30 кадров в секунду, а пока крутится рулетка, замирает и не отнимает силы у колеса.
if(!calm.matches)requestAnimationFrame(function loop(now){
 if(!turning&&now-past>30&&(sparks.length||!document.body.classList.contains('lite'))){draw(Math.min(.05,(now-past)/1000));past=now}
 requestAnimationFrame(loop)
})

// Из задачи рулетка открывается в новой вкладке: «Назад» закрывает её, задача осталась в соседней.
$('#back').onclick=e=>{if(window.opener){e.preventDefault();close()}}

// Ставка: один голос с устройства, фишку можно передвинуть. После неё видны доли, число голосов видит только преподаватель.
const fields=[...document.querySelectorAll('[data-bet]')],betNote=$('#betNote')
function voter(){
 const key='reznik.ny27.device'
 try{
  let id=localStorage.getItem(key)
  if(!id)localStorage.setItem(key,id=crypto.randomUUID())
  return id
 }catch{return crypto.randomUUID()}
}
const me=voter()
let betting=false
async function bet(choice){
 const r=await fetch('api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'bet',sid:me,choice}),signal:AbortSignal.timeout(15000)})
 const out=await r.json()
 if(!r.ok)throw Error(out.error)
 return out
}
function chosen({choice,percent}){
 if(!choice)return
 fields.forEach(f=>{
  f.setAttribute('aria-pressed',String(f.dataset.bet===choice))
  f.querySelector('.share').textContent=(f.dataset.bet==='yes'?percent:100-percent)+'%'
 })
 betNote.textContent='Ставка принята'
}
fields.forEach(f=>f.onclick=async()=>{
 if(betting)return
 betting=true
 const before=fields.map(x=>x.getAttribute('aria-pressed'))
 fields.forEach(x=>{x.setAttribute('aria-pressed',String(x===f));x.classList.toggle('thrown',x===f)})
 note(620,.06,.12);note(930,.05,.16,.07)
 try{chosen(await bet(f.dataset.bet))}
 catch{
  fields.forEach((x,i)=>x.setAttribute('aria-pressed',before[i]))
  betNote.textContent='Ставка не дошла. Нажми ещё раз.'
 }
 betting=false
})
bet('').then(out=>{if(!betting)chosen(out)}).catch(()=>{})
