// Только для dev/serve.mjs в режиме «память поляна».
// Изображаем 39 других участников. Сороковой входит через форму игры.
import {randomUUID} from 'node:crypto'
export async function demoClearing(db){
 const toys=['ball','cookie','heart','cane','bells','bow','mini','crystal']
 const slots=[1,5,3,11,2,4,12,0,7,8,9,10,13,6]
 for(let i=0;i<39;i++){
  const group=String(1+i%8),sid=randomUUID(),goal=[15,9,12,9,9,9,6,8][i%8]
  const level='lesson-'+(i%8<6?'1':group)
  const solved=Math.ceil(goal*[7,5,4,6,2,7,3,7,6,5,7][i%11]/7)
  const name=['Вьюга','Гром','Иней','Снежинка','Льдинка'][Math.floor(i/8)]+
   ' '+['Мороз','Сугроб','Снег','Снегирь','Зима','Ветер','Январь','Север'][i%8]
  await db.query('insert into ny_students(sid,name,grp,level) values ($1,$2,$3,$4)',[sid,name,group,level])
  await db.query("insert into ny_attempts(sid,task,answer,code,ok) select $1,id,'demo','demo',true from ny_tasks where level=$2 and pos<$3",[sid,level,solved])
  const items=slots.map((_,k)=>({kind:toys[(i+k*3)%8],at:slots[(k+i)%14],color:(i+k)%2}))
  const design={items,lights:true,shape:i%3,pattern:Math.floor(i/3)%3,palette:i%4,star:i%4,gift:i%6}
  await db.query("insert into ny_trees(sid,grp,level,design) values ($1,$2,$3,$4)",[sid,group,level,JSON.stringify(design)])
 }
}
