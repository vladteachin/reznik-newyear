// Прогресс хранится в этом браузере. Если память недоступна, игра работает до закрытия вкладки.
// Режим проверки для преподавателя: /?teacher после входа в /admin. В базу он ничего не пишет.
const teacher={keys:null,misses:{},
 reply(a,{task,answer}){
  const norm=v=>String(v).toLowerCase().replace(/[,;]/g,' ').replace(/[ухн]/g,c=>({у:'y',х:'x',н:'h'})[c]).trim().replace(/\s+/g,' ')
  if(a==='hello')return {solved:[]}
  if(a==='solution')return this.keys[task].solution
  if(a!=='check')return {}
  const ok=norm(answer)===norm(this.keys[task].answer)
  if(!ok)this.misses[task]=(this.misses[task]||0)+1
  return {ok,misses:this.misses[task]||0}
 }}
const store=(()=>{
 const spare=new Map()
 return {
  get(name){try{return localStorage.getItem(name)}catch{return spare.get(name)??null}},
  set(name,value){try{localStorage.setItem(name,value)}catch{spare.set(name,value)}},
  remove(name){spare.delete(name);try{localStorage.removeItem(name)}catch{}}
 }
})()
function parse(name,fallback){
 try{return JSON.parse(store.get(name))??fallback}catch{return fallback}
}
const key=id=>'reznik.ny27.v3.'+id
// solved: семь задач для ёлки. more: остальные задачи уровня.
const fresh=()=>({tries:Array(7).fill(0),solved:Array(7).fill(false),more:Array(14).fill(false),current:0,last:0,active:false})
function read(id){
 const s=parse(key(id),null)
 const valid=s&&Array.isArray(s.tries)&&s.tries.length===7&&Array.isArray(s.solved)&&s.solved.length===7&&s.current>=0&&s.current<21
 if(valid&&s.more?.length!==14)s.more=Array(14).fill(false)
 return valid?s:fresh()
}
const levelOf=name=>levels.find(l=>l.key===name)||levels[0]
function makePlayer(profile,level){
 const {key:k,set}=levelOf(level)
 return {...profile,test:!!teacher.keys,id:(teacher.keys?'~test':profile.sid)+'.'+k,level:k,set}
}
const validName=name=>typeof name==='string'&&name.length<=80&&/^\p{L}[\p{L}'’ʼ‐‑–—-]{1,29}( \p{L}[\p{L}'’ʼ‐‑–—-]{0,29}){0,3}$/u.test(name)
function deviceId(){
 const key='reznik.ny27.device'
 let value=store.get(key)
 if(!value){value=crypto.randomUUID();store.set(key,value)}
 return value
}
async function api(a,sid,data={}){
 if(teacher.keys)return teacher.reply(a,data)
 const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a,sid,...data}),signal:AbortSignal.timeout(a==='hello'?20000:12000)})
 const out=await r.json()
 if(!r.ok)throw Error(out.error||'offline')
 return out
}
const score=s=>s.solved.filter(Boolean).length
const isDone=(s,i)=>i<7?s.solved[i]:s.more[i-7]
const markDone=(s,i)=>{if(i<7)s.solved[i]=true;else s.more[i-7]=true}
// Первая нерешённая: сначала задачи для ёлки, потом добавка. Нет таких — вернёт -1.
const nextTask=s=>[...s.solved,...s.more].indexOf(false)
// В режиме проверки все украшения открыты сразу.
const rank=()=>teacher.keys?7:score(state)
