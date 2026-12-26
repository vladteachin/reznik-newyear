// Нагрузка на рабочую игру: node dev/load.mjs <адрес> [учеников] [во сколько раз спокойнее темп]. Создаёт учеников «Нагрузка …», их потом удаляют из базы.
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {homedir} from 'node:os'
const base=process.argv[2].replace(/\/$/,''),N=+(process.argv[3]||60),pace=+(process.argv[4]||1),keys=JSON.parse(readFileSync(new URL('private/lesson-keys.json',import.meta.url)))
const times={},bad={},wait=ms=>new Promise(r=>setTimeout(r,ms))
async function timed(kind,f){
 const t=performance.now()
 try{const r=await f();(times[kind]??=[]).push(performance.now()-t);return r}
 catch(e){const k=kind+': '+(e.cause?.code||e.message);bad[k]=(bad[k]||0)+1}
}
let repeats=0
const post=(kind,b)=>timed(kind,async()=>{
 for(let left=kind==='пинг'?0:2;;left--)try{return await send(b)}catch(e){
  if(!left||e.name==='TimeoutError'||e.known)throw e
  repeats++;await wait(500+Math.random()*1000)
 }
})
async function send(b){
 const r=await fetch(base+'/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal:AbortSignal.timeout(20000)})
 const inner=/game;dur=(\d+), tries;dur=(\d+)/.exec(r.headers.get('server-timing')||'');if(inner){waits.push(+inner[1]);if(inner[2]>1)hops++}
 const d=await r.json();if(!r.ok||d.error)throw Object.assign(Error(r.status+' '+d.error),{known:true});return d
}
const letters=i=>String.fromCharCode(1072+i%32)+String.fromCharCode(1072+(i>>5))+'а'
const waits=[];let hops=0
let right=0,wrong=0,reveals=0,live=true
async function pupil(i){
 await wait(Math.random()*4000)
 await Promise.all(['/','/game.js','/tasks.js','/art/village.webp','/art/tree.webp','/art/toys.webp'].map(p=>timed('страница',async()=>{const r=await fetch(base+p);await r.arrayBuffer();if(!r.ok)throw Error(r.status)})))
 const group=String(1+i%8),level='lesson-'+(group>6?group:1),task=n=>level+(group>6?'-adapt-':'-exam4-')+n
 const me=await post('вход',{a:'hello',sid:randomUUID(),name:'Нагрузка Тест'+letters(i),group});if(!me)return
 const code='# решение '+i+'\n'+'for x in range(100):\n    print(x)\n'.repeat(25)
 let cur=task(1);const ping=()=>post('пинг',{a:'ping',sid:me.sid,level,task:cur})
 const timer=setInterval(ping,15000);ping()
 for(const n of [1,2,3,4]){
  cur=task(n);await wait((2000+Math.random()*5000)*pace)
  if(n%2){const r=await post('проверка',{a:'check',sid:me.sid,task:cur,answer:'1234567',code});if(r&&!r.ok)wrong++;await wait(2500+Math.random()*2500)}
  if(n===3){const r=await post('решение',{a:'reveal',sid:me.sid,task:cur,confirm:true});if(r)reveals++}
  else{const r=await post('проверка',{a:'check',sid:me.sid,task:cur,answer:keys[cur].answer,code});if(r?.ok)right++}
  if(me.treePass)await post('ёлка',{a:'tree',sid:me.sid,pass:me.treePass,level,design:{items:[{kind:'ball',color:n%5,at:n}],lights:true,shape:0,palette:0,pattern:0,gift:0,star:0,snowAt:null,snowType:0}})
 }
 clearInterval(timer)
}
async function teacher(){
 const password=/^ADMIN_PASSWORD=['"]?(.*?)['"]?$/m.exec(readFileSync(homedir()+'/ключи/новогодняя-игра.env','utf8'))[1]
 const r=await fetch(base+'/admin',{method:'POST',redirect:'manual',headers:{Origin:new URL(base).origin},body:new URLSearchParams({password})})
 const cookie=(r.headers.get('set-cookie')||'').split(';')[0];console.log('вход преподавателя',r.status)
 const get=q=>timed('админка',async()=>{const r=await fetch(base+'/api/admin?'+q,{headers:{cookie}});if(!r.ok)throw Error(r.status);return r.json()})
 let last
 while(live){last=await get('data=1')||last;if(last.students.length)await get('clearing=1&group='+(1+Math.floor(Math.random()*8)));await wait(3000)}
 last=await get('data=1')
 const mine=last.students.filter(x=>x.name.startsWith('Нагрузка')),one=mine[0]
 const work=one&&await get('code='+one.sid+'&task='+(one.grp>6?'lesson-'+one.grp+'-adapt-1':'lesson-1-exam4-1'))
 console.log('в админке учеников',mine.length,'· у первого попыток',work?.length,'· знаков кода',work?.[0]?.code?.length)
}
const boss=teacher();await Promise.all(Array.from({length:N},(_,i)=>pupil(i)));live=false;await boss
console.log('верных',right,'из',N*3,'· ошибок',wrong,'из',N*2,'· решений',reveals,'из',N)
for(const [k,a] of Object.entries(times)){a.sort((x,y)=>x-y);const q=p=>Math.round(a[Math.min(a.length-1,Math.floor(a.length*p))]);console.log(k.padEnd(10),String(a.length).padStart(4),'обычно',q(.5),'мс, медленнее всего',q(1),'мс, 95%',q(.95))}
if(waits.length){waits.sort((x,y)=>x-y);console.log('из них от хостинга до сервера игры: обычно',waits[waits.length>>1],'мс, 95%',waits[Math.floor(waits.length*.95)],'мс, медленнее всего',waits.at(-1),'мс, смен адреса',hops)}
console.log('повторов',repeats,'· сбои',bad)
