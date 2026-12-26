import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {localServer} from './test-server.mjs'
const {post,device,request,admin}=localServer(false)
test('локальный сервер открывает игру и скрывает вспомогательные файлы',async()=>{
 for(const path of ['/','/game.js','/art/tree.webp'])assert.equal((await request(path)).status,200,path)
 for(const path of ['/dev/schema.sql','/dev/tasks-text.json','/api/game.js','/dev/serve.mjs','/node_modules/pkg/index.js'])
  assert.equal((await request(path)).status,404,path)
})
test('пустая группа, другой формат и номера вне диапазона отклоняются до записи',async()=>{
 for(const group of [undefined,'','0','9','11','Адаптация','2.1','класс 1','Адаптация 2',{},['1']])
  assert.deepEqual(await post('hello',{name:'Искра',group}),{error:'need_group'})
 assert.deepEqual(await post('hello',{name:'<test>',group:'1'}),{error:'invalid'})
 const rows=await (await admin('/api/admin?data=1')).json()
 assert.equal(rows.students.length,0)
})
test('доступны шесть основных групп, номер нормализуется, тёзки не смешиваются',async()=>{
 const ids=new Set()
 for(const group of ['1','2','3','4','5','6']){
  const a=await post('hello',{name:'Искра',group,variant:99})
  assert.equal(a.group,group)
  assert.equal(a.variant,1)
  assert.ok(a.sid)
  assert.equal(a.pass,undefined)
  assert.deepEqual(await post('clearing',{group},a.sid),{error:'verify'})
  ids.add(a.sid)
  assert.equal((await post('hello',{name:'искра',group:' Группа № 0'+group+' '})).sid,a.sid)
 }
 assert.equal(ids.size,6)
 const rows=await (await admin('/api/admin?data=1')).json()
 assert.equal(rows.students.length,6)
 assert.ok(rows.students.every(s=>s.name==='искра —'&&ids.has(s.sid)))
})
test('повторный вход и разделение результатов на одном компьютере',async()=>{
 const name='Зоя Ёлкина'
 const a=await post('hello',{name,group:'1'})
 const b=await post('hello',{name,group:'6'})
 assert.equal(a.first,'Зоя')
 assert.notEqual(a.sid,b.sid)
 const answer=await post('check',{task:'v3-1',code:'print("test-only")',answer:'1'},a.sid)
 assert.equal(answer.ok,true)
 const again=await post('hello',{name:'Зоя  Елкина',group:'№1'})
 assert.equal(again.sid,a.sid)
 assert.deepEqual(again.solved,['v3-1'])
 assert.deepEqual((await post('hello',{name,group:'6'})).solved,[])
 assert.notEqual((await post('hello',{name,group:'1'},randomUUID())).sid,a.sid)
})
test('в локальной демонстрации поляны доступ ограничен вымышленным списком',async()=>{
 const {default:game}=await import('../api/game.js')
 const {demoGroups}=await import('./demo-groups.mjs')
 const oldKey=process.env.NY_SERVER_KEY
 try{
  process.env.NY_SERVER_KEY=randomUUID()
  globalThis.nyGroups=demoGroups
  let writes=0
  globalThis.nyRpc=async()=>{writes++;return {solved:[]}}
  const sign=async(name,group)=>{
   const res={setHeader(){},end(s){this.payload=JSON.parse(s)}}
   await game({headers:{},method:'POST',body:{a:'hello',sid:device,name,group}},res)
   return res.payload
  }
  assert.equal((await sign('Ёлкина','2')).error,'missing')
  assert.equal((await sign('Искра','6')).error,'missing')
  assert.equal((await sign('Искра','5')).group,'5')
  assert.equal((await sign('Елкина','1')).group,'1')
  assert.equal((await sign('Морозова','1')).error,'need_name')
  assert.equal((await sign('Морозова Злата','1')).first,'Злата')
  assert.equal((await sign('Ёлкина','1')).first,'')
  assert.equal((await sign('Ёлкина','1')).sid,(await sign('Зоя Елкина','1')).sid)
  assert.equal((await sign('Ёлкинаа','1')).error,'missing')
  for(const [name,group,variant] of [
   ['Зоя Ёлкина','1',1],['Снежков','2',1],['Снежков','3',1],['Искра','4',1],['Искра','5',1],['Иней-Зима','6',1]
  ])assert.equal((await sign(name,group)).variant,variant)
  assert.equal(writes,12)
  globalThis.nyGroups=async()=>{throw Error('offline')}
  assert.equal((await sign('Искра','5')).error,'offline')
  assert.equal(writes,12)
 }finally{
  delete globalThis.nyGroups;delete globalThis.nyRpc
  if(oldKey===undefined)delete process.env.NY_SERVER_KEY;else process.env.NY_SERVER_KEY=oldKey
 }
})

test('восемь отдельных полян, код преподавателя и доступ только к группе своего входа',async()=>{
 const names=['Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
 const design={items:Array.from({length:14},(_,at)=>({kind:'ball',color:1,at})),
  shape:0,palette:1,pattern:1,lights:true,gift:3,star:2}
 const users=[],codes=new Set()
 const gallery=async group=>(await admin('/api/admin?clearing=1&group='+group)).json()
 assert.equal((await request('/api/admin?clearing=1&group=8')).status,401)
 for(const i of names.keys()){
  const group=String(i+1),name=names[i]+' Зимний'
  const u=await post('hello',{name,group})
  assert.ok(u.treePass&&!u.pass)
  const {code,trees}=await gallery(group)
  assert.deepEqual(trees,[])
  assert.match(code,/^\d{8}$/)
  codes.add(code)
  const level='lesson-'+u.variant
  const save=(level,pass=u.treePass)=>post('tree',{pass,level,group:'5',design},u.sid)
  assert.deepEqual(await save(i===7?'lesson-1':'lesson-8'),{error:'design'})
  assert.deepEqual(await save(level),{saved:true})
  const task=level+(i<6?'-exam4-':'-adapt-')
  const check=(n,answer='1')=>post('check',{task:task+n,code:'synthetic_code',answer},u.sid)
  const total=i===6?6:1
  for(let j=1;j<=total;j++)assert.equal((await check(j)).ok,true)
  if(i===7){
   assert.equal((await check(2,'wrong')).ok,false)
   await post('reveal',{task:task+2,confirm:true},u.sid)
  }
  users.push({...u,code,save,level})
 }
 assert.equal(codes.size,8)
 for(const [i,u] of users.entries()){
  const other=users[(i+1)%users.length]
  const join=(code,pass=u.treePass)=>post('joinClearing',{pass,code,group:other.group},u.sid)
  const see=pass=>post('clearing',{pass,group:other.group,teacher:true},u.sid)
  assert.deepEqual(await join(other.code),{error:'invalid_code'})
  assert.deepEqual(await join(u.code,other.treePass),{error:'verify'})
  assert.deepEqual(await see(u.treePass),{error:'verify'})
  const {pass}=await join(u.code)
  assert.ok(pass)
  assert.deepEqual(await u.save(u.level,pass),{error:'verify'})
  assert.deepEqual(await post('clearing',{pass},other.sid),{error:'verify'})
  const view=await see(pass)
  assert.deepEqual(view,{trees:(await gallery(u.group)).trees})
  assert.doesNotMatch(JSON.stringify(view),/sid|group|answer|code|pass|task|level|wrong|synthetic/)
  assert.equal(view.trees.length,1)
  const [fir]=view.trees
  assert.equal(fir.name,u.name)
  assert.equal(fir.solved.length,i===6?6:1)
  assert.equal(fir.rank,i===6?7:1)
  assert.equal(fir.design.items.length,[1,2,1,2,2,2,14,2][i])
  assert.equal(fir.design.star,i===6?2:0)
 }
})
