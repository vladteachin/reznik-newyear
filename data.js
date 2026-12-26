// Прогресс хранится в этом браузере. Если память недоступна, игра работает до закрытия вкладки.
// Режим проверки для преподавателя: /?teacher после входа в /admin. В базу он ничего не пишет.
const teacher={keys:null,misses:{},opened:new Set(),
 reply(a,{task,answer}){
  const norm=v=>String(v).toLowerCase().replace(/[,;]/g,' ').replace(/[ухн]/g,c=>({у:'y',х:'x',н:'h'})[c]).trim().replace(/\s+/g,' ')
  if(a==='hello')return {solved:[]}
  if(a==='startFinale')return {start:true}
  if(a==='solution')return this.keys[task].solution
  if(a==='reveal'){
   const solution=this.keys[task].solution
   if(!solution?.length||!this.misses[task])throw Error('unavailable')
   this.opened.add(task)
   return {solution,solved:false,revealed:true}
  }
  if(a!=='check')return {}
  if(this.opened.has(task))return {ok:false,revealed:true}
  const compare=/^lesson-[78]-adapt-(6|8)$/.test(task)?v=>String(v).trim():
    /^lesson-[78]-adapt-(9|10)$/.test(task)?v=>String(v).trim().replace(/\s*([\[\],])\s*/g,'$1'):norm
  const ok=compare(answer)===compare(this.keys[task].answer)
  if(!ok)this.misses[task]=(this.misses[task]||0)+1
  return {ok,misses:this.misses[task]||0,canReveal:!!this.keys[task].solution?.length}
 }}
const store=(()=>{
 const spare=new Map()
 return {
  get(name){
   if(spare.has(name))return spare.get(name)
   try{return localStorage.getItem(name)}catch{return null}
  },
  set(name,value){try{localStorage.setItem(name,value);spare.delete(name)}catch{spare.set(name,value)}},
  remove(name){spare.delete(name);try{localStorage.removeItem(name)}catch{}}
 }
})()
function parse(name,fallback){
 try{return JSON.parse(store.get(name))??fallback}catch{return fallback}
}
const key=id=>'reznik.ny27.v3.'+id
// Архивный пример доступен только в режиме преподавателя.
// У каждого комплекта урока свой ключ, длина и список задач из банка.
const variantFor=group=>group==='7'||group==='8'?Number(group):1
const lessonFor=variant=>Number.isInteger(variant)?levels.find(l=>l.variant===variant&&l.set.length):undefined
const levelOf=name=>levels.find(l=>l.key===name)||(teacher.keys&&name===demoSet.key?demoSet:null)
function makePlayer(profile,level){
 const {key:k,set,variant}=levelOf(level)
 return {...profile,test:!!teacher.keys,id:(teacher.keys?'~test-'+(profile.group||'demo'):profile.sid)+'.'+k,
  level:k,set,lesson:!!variant,required:variant?set.length:7,
  goal:Math.min(set.length,profile.goal||set.length)}
}
const fresh=(required=7,extra=14)=>({tries:Array(required).fill(0),solved:Array(required).fill(false),
 more:Array(extra).fill(false),reviewed:[],help:[],current:0,last:0,active:false})
function read(p,fallback){
 const s=parse(key(p.id),null),n=p.required,extra=p.set.length-n
 const valid=s&&Array.isArray(s.tries)&&s.tries.length===n&&Array.isArray(s.solved)&&s.solved.length===n&&
   Number.isInteger(s.current)&&s.current>=0&&s.current<p.set.length
 if(!valid)return fallback??fresh(n,extra)
 if(!Array.isArray(s.more)||s.more.length!==extra)s.more=Array(extra).fill(false)
 if(!Array.isArray(s.reviewed))s.reviewed=[]
 if(!Array.isArray(s.help))s.help=[]
 return s
}
// Задания, которые решают и без программы. Тот же список проверяет база в ny_check.
const codeOptional=id=>/^lesson-(1-exam4|9-povt4)-(1|3|4|7|11|12|18)$|^lesson-[78]-adapt-(11|12)$/.test(id)
const validName=name=>typeof name==='string'&&name.length<=80&&/^\p{L}[\p{L}'’ʼ‐‑–—-]{1,29}( \p{L}[\p{L}'’ʼ‐‑–—-]{0,29}){0,3}$/u.test(name)
function deviceId(){
 const key='reznik.ny27.device'
 let value=store.get(key)
 if(!value){value=crypto.randomUUID();store.set(key,value)}
 return value
}
async function api(a,sid,data={},keepalive=false){
 if(teacher.keys)return teacher.reply(a,data)
 // Если хостинг перегружен, он отвечает страницей ошибки, и запрос до игры не доходит. Повторяем сами.
 for(let left=a==='ping'?0:2;;left--){
  let r,out
  try{
   r=await fetch('api/game',{method:'POST',keepalive,headers:{'Content-Type':'application/json'},body:JSON.stringify({a,sid,...data}),signal:AbortSignal.timeout(a==='hello'?20000:15000)})
   out=await r.json()
  }catch(e){
   if(!left||e.name==='TimeoutError')throw e
   await new Promise(done=>setTimeout(done,500+Math.random()*1000))
   continue
  }
  if(!r.ok)throw Error(out.error||'offline')
  return out
 }
}
// Решено с первого раза — звезда, после ошибки — половина, открытый разбор — ноль. Финал учитывает и разборы.
const starFor=(s,i)=>isDone(s,i)?(s.help?.[i]?.5:1):0
const stars=s=>s.solved.reduce((n,_,i)=>n+starFor(s,i),0)
const starText=n=>String(n).replace('.',',')
const isDone=(s,i)=>i<s.solved.length?s.solved[i]:s.more[i-s.solved.length]
const isReviewed=(s,i)=>!!s.reviewed?.[i]
const completed=s=>s.solved.every((ok,i)=>ok||isReviewed(s,i))
const nextTask=s=>{
 const n=s.solved.length+s.more.length
 for(let k=1;k<=n;k++){
  const i=(s.current+k)%n
  if(!isDone(s,i)&&!isReviewed(s,i))return i
 }
 return -1
}
const reachedFinale=(s,p)=>!s.finalSeen&&(stars(s)>=p.goal||completed(s))
function markDone(s,i,value=true){
 if(i<s.solved.length)s.solved[i]=value
 else s.more[i-s.solved.length]=value
 if(value)s.reviewed[i]=false
}
function markReviewed(s,i){
 markDone(s,i,false)
 s.reviewed[i]=true
}
function reconcile(s,p,solved){
 if(typeof p.finalSeen==='boolean')s.finalSeen=p.finalSeen
 p.set.forEach((task,i)=>{
  if(p.reviews){
   markDone(s,i,solved.includes(task))
   s.reviewed[i]=!isDone(s,i)&&p.revealed.includes(task)
   s.help[i]=p.missed.includes(task)
  }else if(solved.includes(task))markDone(s,i)
 })
 return s
}
// Рисунок ёлки использует семь этапов независимо от длины учебного варианта.
function score(s,goal=s.solved.length){
 const n=stars(s)
 return n?Math.max(1,Math.min(7,Math.floor(7*n/goal))):0
}
function toyCount(s,lesson,total=s.solved.length){
 if(!lesson)return decor.amount(score(s))
 const solved=stars(s)
 if(!solved)return 0
 return solved>=total?14:Math.min(13,Math.max(1,Math.round(14*solved/total)))
}
// Перед праздником ученик может открыть все украшения сразу. Звёзды и ответы от этого не меняются.
const allToys=true // Украшения открыты всем сразу, без звёзд. Чтобы вернуть открытие за звёзды, поставь false.
const rank=()=>allToys||state.party||teacher.keys&&!player?.simulate?7:score(state,player?.goal)
const availableToys=()=>allToys||state.party||teacher.keys&&!player?.simulate?14:toyCount(state,player?.lesson,player?.goal)
