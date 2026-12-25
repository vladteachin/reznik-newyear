import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {PGlite} from '@electric-sql/pglite'
import {appendLessons} from './lesson-sets.mjs'
import {localServer} from './test-server.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replaceAll('\r','').trimEnd()
const {post,request,admin}=localServer(false)
const hello=(name,group='1',device=randomUUID())=>post('hello',{name,group,variant:77},device)
const check=(sid,task,answer='wrong')=>post('check',{task,answer,code:'print("example-only")'},sid)
const reveal=(sid,task,confirm=true)=>post('reveal',{task,confirm},sid)
const ping=(sid,task)=>post('ping',{level:'easy',task},sid)
const start=(sid,task)=>post('startFinale',{task},sid)
const data=async()=>await (await admin('/api/admin?data=1')).json()
const command=()=>({method:'POST',headers:{'X-HNC-Action':'finales'},body:new URLSearchParams({action:'finales',confirm:'yes'})})
const send=async()=>await (await admin('/api/admin',command())).json()
test('проверка связи ничего не записывает, шесть групп и адаптация получают четыре варианта',async()=>{
 assert.deepEqual(await(await request('/api/game?ready=1')).json(),{ready:true})
 assert.equal((await data()).students.length,0)
 const ids=new Set()
 const device=randomUUID()
 for(const [group,expected] of [['1',1],['2',2],['3',3],['4',2],['5',2],['6',2],['Адаптация',4]]){
  const u=await hello('Ученик Примерный',group,device)
  assert.equal(u.group,group);assert.equal(u.variant,expected)
  assert.equal(u.pass,undefined);ids.add(u.sid)
 }
 assert.equal(ids.size,7)
 assert.deepEqual(await post('clearing',{},[...ids][0]),{error:'verify'})
 assert.equal((await hello('Тест Снег','7')).error,'need_group')
})
test('первая ошибка, отказ от разбора, повторные попытки, просмотр после успеха не отнимает балл',async()=>{
 const device=randomUUID(),name='Алёна Тестовая',task='v3-1'
 const {sid}=await hello(name,'1',device)
 assert.equal((await reveal(sid,task)).error,'unavailable')
 for(let n=1;n<=3;n++){
  const result=await check(sid,task)
  assert.equal(result.ok,false);assert.equal(result.canReveal,true)
  assert.equal(result.misses,n);assert.equal('solution' in result,false)
  assert.equal(await post('solution',{task},sid),null)
 }
 assert.equal((await reveal(sid,task,false)).error,'request')
 assert.equal((await check(sid,task,'1')).ok,true)
 assert.equal((await reveal(sid,task)).revealed,false)
 assert.ok((await post('solution',{task},sid)).length)
 const again=await hello(name,'1',device)
 assert.deepEqual(again.solved,[task]);assert.deepEqual(again.revealed,[])
})
test('просмотр после одной ошибки даёт ноль только за эту задачу и сохраняется после входа',async()=>{
 const device=randomUUID(),name='Зоя Декабрьская',task='v3-2'
 const {sid}=await hello(name,'3',device)
 await check(sid,task)
 const result=await reveal(sid,task)
 assert.equal(result.revealed,true);assert.ok(result.solution.length)
 assert.deepEqual((await reveal(sid,task)).solution,result.solution)
 assert.deepEqual(await check(sid,task,'1'),{ok:false,revealed:true})
 assert.equal((await check(sid,'v3-1','1')).ok,true)
 const again=await hello(name,'3',device)
 assert.deepEqual(again.solved,['v3-1']);assert.deepEqual(again.revealed,[task])
 const row=(await data()).students.find(s=>s.sid===sid)
 assert.equal(row.tasks[task].ok,false);assert.equal(row.tasks[task].tries,1)
 assert.ok(row.tasks[task].revealed)
})
test('команда преподавателя закрепляет конкретную задачу, исключает неактивных и срабатывает один раз',async()=>{
 const first=(await hello('Первая Звезда')).sid,second=(await hello('Второй Снег','Адаптация')).sid
 const absent=(await hello('Третий Ветер','6')).sid
 const x='v3-7',y='v3-8'
 await ping(first,x);await ping(second,y);await ping(absent,x);await ping(absent,'')
 assert.equal((await request('/api/admin',command())).status,401)
 assert.equal((await admin('/api/admin',{...command(),headers:{}})).status,400)
 assert.equal((await admin('/api/admin',{...command(),headers:{...command().headers,Origin:'https://example.org'}})).status,403)
 assert.equal((await data()).finales.active,2)
 assert.equal((await send()).scheduled,2)
 assert.equal((await send()).scheduled,0)
 assert.equal((await ping(absent,x)).pending,null)
 const late=(await hello('Поздний Гость')).sid
 assert.equal((await ping(late,x)).pending,null)
 assert.equal((await start(first,x)).start,false)
 assert.equal((await check(first,x)).pending,x)
 assert.equal((await start(first,x)).start,false)
 assert.equal((await ping(first,y)).pending,x)
 assert.equal((await check(first,y,'1')).pending,x)
 assert.equal((await start(first,y)).start,false)
 assert.equal((await start(first,x)).start,false)
 assert.equal((await check(first,x,'1')).pending,x)
 const tabs=await Promise.all([start(first,x),start(first,x)])
 assert.equal(tabs.filter(r=>r.start).length,1)
 assert.equal((await ping(first,x)).pending,null)
 await check(second,y)
 assert.equal((await reveal(second,y)).pending,y)
 assert.equal((await start(second,y)).start,true)
 assert.equal((await start(second,y)).start,false)
 const summary=(await data()).finales
 assert.equal(summary.started,2);assert.equal(summary.waiting,0)
 assert.equal((await check(second,'v3-1','1')).ok,true)
})
test('рабочий вход не записывает посещение до готовности комплекта и не принимает архивные задания',async()=>{
 const lessons=[],calls=[],modules={'./_groups.js':(await import('../api/_groups.js')).default,
  './_clearing.js':{},'node:crypto':await import('node:crypto'),'../tasks.js':lessons}
 let ready=false
 modules['./_rpc.js']=async(name,args)=>{
  calls.push(name)
  if(name==='ny_lesson_ready'){
   assert.equal(args.p_level,'lesson-2')
   assert.deepEqual(args.p_tasks,['lesson-2-1'])
   return ready
  }
  assert.equal(name,'ny_hello')
  return {solved:[],revealed:[],missed:[]}
 }
 const context={module:{},require:k=>modules[k],process:{env:{NY_SERVER_KEY:randomUUID()}}}
 runInNewContext(read('../api/game.js'),context)
 const body={a:'hello',sid:randomUUID(),name:'Тест Пример',group:'6',variant:3}
 async function run(extra={}){
  let result
  const res={setHeader(){},end(s){result=JSON.parse(s)}}
  await context.module.exports({headers:{},method:'POST',body:{...body,...extra}},res)
  return [res.statusCode,result.error||result.variant]
 }
 assert.deepEqual(await run(),[409,'pending'])
 assert.deepEqual(await run({a:'check',task:'v3-1'}),[409,'pending'])
 assert.deepEqual(calls,[])
 lessons.push({key:'lesson-2',variant:2,set:['lesson-2-1']})
 assert.deepEqual(await run(),[409,'pending'])
 assert.deepEqual(calls,['ny_lesson_ready'])
 ready=true
 assert.deepEqual(await run(),[200,2])
 assert.deepEqual(calls,['ny_lesson_ready','ny_lesson_ready','ny_hello'])
})
test('после входа сразу открывается назначенный вариант, пустая группа не получает запасных задач',async()=>{
 const groupMap=[['1',1],['2',2],['3',3],['4',2],['5',2],['6',2],['Адаптация',4]]
 const sample={bank:{},order:[],rows:[]}
 appendLessons([1,2,3,4].map(variant=>({variant,tasks:[{
   id:'lesson-'+variant+'-demo',num:1,title:'Пример',html:'<p>Проверка</p>'}]})),null,sample)
 const src=read('../game.js'),controls={}
 let opened,pending,calls=0
 const context={
   levels:sample.order,device:()=>randomUUID(),student:{focus(){}},groupField:{},entryErrors:{offline:'offline'},
   $:key=>controls[key]??={},clearEntryWarning(){},restore(){},enter(p){opened=p},showPending(g){pending=g},
   login:async(action,sid,{group})=>{
    ++calls
    return {sid,group,variant:new Map(groupMap).get(group),solved:[],missed:[],revealed:[]}
   }
 }
 const setup='\napi=login; deviceId=device;\n'
 const signIn=runInNewContext(read('../data.js')+setup+src.slice(src.indexOf('async function signIn'),src.indexOf("$('#login').onsubmit"))+'\nsignIn',context)
 for(const [group,variant] of groupMap){
  opened=null
  await signIn('Пример Зимний',group)
  assert.equal(opened?.level,'lesson-'+variant)
  assert.equal(opened?.group,group)
  assert.equal(opened?.set[0],'lesson-'+variant+'-demo')
 }
 opened=null;context.levels=sample.order.slice(0,3)
 await signIn('Пример Зимний','Адаптация')
 assert.equal(opened,null);assert.equal(pending,'Адаптация')
 context.levels=[]
 await signIn('Пример Зимний','2')
 assert.equal(opened,null);assert.equal(pending,'2');assert.equal(calls,8)
})
test('варианты разной длины, варианты с разборами и финал с нулём баллов',()=>{
 const sample={bank:{},order:[],rows:[]}
 const lengths=[3,5,10,16]
 appendLessons(lengths.map((n,k)=>({variant:k+1,tasks:Array.from({length:n},(_,i)=>({
   id:'lesson-'+(k+1)+'-'+(i+1),num:i+1,title:'Пример',html:'<p>Пример</p>'}))})),null,sample)
 const context={levels:sample.order}
 const code=read('../data.js')+'\n;({makePlayer,fresh,markReviewed,markDone,completed,independent,score,nextTask,toyCount,lessonFor})'
 const lib=runInNewContext(code,context)
 for(const [k,n] of lengths.entries()){
   const p=lib.makePlayer({sid:'demo'},lib.lessonFor(k+1).key)
   assert.equal(p.required,n);assert.ok(p.lesson)
   for(let wins=0;wins<=n;wins++){
    const s=lib.fresh(n,0)
    for(let i=0;i<n;i++){
     assert.equal(lib.completed(s),false)
     const before=lib.toyCount(s,true)
     if(i<wins)lib.markDone(s,i)
     else{lib.markReviewed(s,i);assert.equal(lib.toyCount(s,true),before)}
    }
    assert.equal(lib.completed(s),true);assert.equal(lib.independent(s),wins)
    assert.equal(lib.nextTask(s),-1)
    assert.equal(lib.score(s)===7,wins===n)
    assert.equal(lib.toyCount(s,true)===14,wins===n)
    assert.equal(lib.toyCount(s,true)===0,wins===0)
   }
 }
 assert.throws(()=>appendLessons([{variant:1,tasks:[{id:'lesson-1-1',num:1,title:'Пример',html:'<p>Тест</p>',answer:'dummy'}]}],null,{bank:{},order:[],rows:[]}))
})
test('сверка доступа, повторная миграция, временные границы, пустой разбор и совпадения имени',async()=>{
 const schema=read('schema.sql'),sql=read('migrations/20261225-lesson.sql')
 assert.ok(schema.includes(sql))
 const db=new PGlite(),secret=randomUUID(),sid=randomUUID(),other=randomUUID()
 const query=async(q,values=[])=>(await db.query(q,values)).rows
 try{
  await db.exec('create role anon;create role authenticated;'+schema)
  await query("insert into ny_config values('server',$1)",[createHash('sha256').update(secret).digest('hex')])
  for(const id of [sid,other])await query("select ny_hello($1,$2,'Тест Пример','2')",[secret,id])
  await db.exec(sql)
  await db.exec("insert into ny_tasks(id,level,pos,num,title,answer) values('demo','lesson-2',0,'1','Пример','demo'),('other','lesson-3',0,'2','Другая','demo')")
  const ready=async ids=>(await query("select ny_lesson_ready($1,'lesson-2',$2) ok",[secret,ids]))[0].ok
  assert.equal(await ready([]),false)
  assert.equal(await ready(['demo']),false)
  await db.exec(`update ny_tasks set solution='[{"code":"example"}]' where id='demo'`)
  assert.equal(await ready(['demo']),true)
  assert.equal(await ready(['demo','missing']),false)
  assert.equal(await ready(['other']),false)
  await db.exec(`update ny_tasks set solution='[]' where id='demo'`)
  await assert.rejects(query("select ny_check($1,$2,'other','demo','print(123456)')",[secret,sid]),/unknown task/)
  await query("select ny_check($1,$2,'demo','wrong','print(123456)')",[secret,sid])
  assert.equal((await query("select ny_reveal($1,$2,'demo') r",[secret,sid]))[0].r,null)
  await query("select ny_check($1,$2,'demo','demo','print(123456)')",[secret,sid])
  await db.exec(sql)
  assert.equal((await query("select has_table_privilege('anon','ny_reveals','select') as ok"))[0].ok,false)
  await assert.rejects(query("select ny_show_finales('wrong')"),/forbidden/)
  const report=read('lesson-report.sql').replace('null::timestamptz as starts, null::timestamptz as ends','$1::timestamptz as starts, $2::timestamptz as ends')
  const rows=await query(report,['2000-01-01','2099-01-01'])
  assert.equal(rows.length,2)
  assert.ok(rows.every(row=>row.check_duplicate&&!('answer' in row)&&!('code' in row)))
  assert.deepEqual(rows.map(r=>r.points).sort(),[0,1])
  assert.equal((await query(report,['2000-01-01','2001-01-01'])).length,0)
 }finally{await db.close()}
})
