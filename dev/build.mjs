// node dev/build.mjs — собирает tasks.js для игры. Ответы и разборы читает из dev/private, в tasks.js они не попадают.
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {levels,main,extra,hints} from './levels.mjs'
import {doors} from './doors.mjs'
import {appendLessons} from './lesson-sets.mjs'
const at=p=>new URL(p,import.meta.url)
const text=JSON.parse(readFileSync(at('./tasks-text.json'),'utf8'))
export const closed=existsSync(at('./private/answers.json'))
const keys=closed?JSON.parse(readFileSync(at('./private/answers.json'),'utf8')):null,sol={}
if(closed)for(const v of [main,...extra])sol[v]=(await import('./private/'+v+'.mjs')).solutions
const seal=`function seal(id,value){
 let a=0x811c9dc5,b=0x1b873593
 const s='ny27/'+id+'/'+value
 for(let r=0;r<900;r++)for(let i=0;i<s.length;i++){
  a=Math.imul(a^s.charCodeAt(i)^r,0x01000193);b=Math.imul(b^a,0x5bd1e995)^(b>>>13)
 }
 return (a>>>0).toString(36)+(b>>>0).toString(36)
}`
const make=new Function(seal+';return seal')()
const bank={},order=[]
export const rows=[]
function html(v,n){
 if(n!=='20-21')return text[v][n].html
 // Задания 20 и 21 про ту же игру, что и 19, поэтому они в одной карточке.
 return '<details class="recall"><summary>Условие игры из задания 19</summary>'+text[v][19].html+'</details><h3>Задание 20</h3>'+text[v][20].html+'<h3>Задание 21</h3>'+text[v][21].html+'<p class="how">Впиши три числа через пробел: два для задания 20 и одно для задания 21.</p>'
}
for(const {key,title,about,nums} of levels){
 if(nums.length!==7)throw Error(title+': нужно ровно 7 номеров')
 const set=[]
 ;[main,...extra].forEach((v,k)=>nums.forEach((n,i)=>{
  const id=v+'-'+n,label=String(n).replace('-','–')
  bank[id]=[label,n==='20-21'?'Задания 20 и 21':'Задание '+n,html(v,n),n==='20-21'?[]:text[v][n].files,hints[id]||hints[n]||'Ответ']
  set.push(id)
  const answer=!closed?'1':n==='20-21'?keys[v][20]+' '+keys[v][21]:keys[v][n]
  const solution=closed?sol[v][n]:[{text:'Разборы лежат в закрытой папке dev/private.'}]
  if(!answer||!solution)throw Error('нет ответа или разбора: '+id)
  rows.push({id,level:key,pos:k*7+i,num:label+(k?'.'+(k+1):''),title:bank[id][1]+(k?', вариант '+(k+1):''),answer:String(answer),solution})
 }))
 order.push({key,title,about,set})
}
const lessons=JSON.parse(readFileSync(at('./lesson-sets.json'),'utf8'))
export const lessonClosed=existsSync(at('./private/lesson-keys.json'))
if(lessons.length){
 const lessonKeys=lessonClosed?JSON.parse(readFileSync(at('./private/lesson-keys.json'),'utf8')):null
 if(lessonClosed&&(!lessonKeys||typeof lessonKeys!=='object'||Array.isArray(lessonKeys)))throw Error('Нет ключей к уроку')
 appendLessons(lessons,lessonKeys,{bank,order,rows})
}
const cal=doors.map(([pic,omen,trick,question,answer],i)=>[pic,omen,trick,question,make('day'+i,answer)])
// В ученическую игру попадают только варианты по группам. Семь архивных условий оставлены для проверки преподавателем.
const active=order.filter(l=>l.variant)
const demoSet={key:'teacher-demo',title:'Демонстрация',variant:-1,set:order[0].set.slice(0,7)}
const visible=new Set([...active,demoSet].flatMap(l=>l.set))
const publicBank=Object.fromEntries(Object.entries(bank).filter(([id])=>visible.has(id)))
if(process.argv[1]===fileURLToPath(import.meta.url)){
 writeFileSync(at('../tasks.js'),'// Собрано командой node dev/build.mjs, руками не править. Ответы и разборы лежат в базе.\n'+seal+'\nconst levels='+JSON.stringify(active,null,1)+'\nconst demoSet='+JSON.stringify(demoSet,null,1)+'\nconst bank='+JSON.stringify(publicBank,null,1)+'\nconst doors='+JSON.stringify(cal,null,1)+'\nif(typeof module!=="undefined")module.exports=levels\n')
 console.log('Для учеников: вариантов',active.length,'· задач',active.reduce((n,l)=>n+l.set.length,0),'· дверей',cal.length)
}
