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

test('Примерка открывается за одно решение до цели, сама верхушка только при достижении цели',()=>{
 const studio=read('../studio.js')
 for(const goal of [6,8,9,12,15]){
  const context={player:{lesson:true,goal},document:{querySelector(){}}}
  const lib=runInNewContext(read('../data.js').replace('allToys=true','allToys=false')+'\nconst state=fresh(27,0);\n'+
   studio.slice(studio.indexOf('const panel='),studio.indexOf('function button('))+
   '\n;({state,fitting,lockedTab,rank,target,markDone,markReviewed})',context)
  assert.equal(lib.target(4),goal-1)
  lib.markReviewed(lib.state,0)
  for(let n=0;n<=goal;n++){
   if(n)lib.markDone(lib.state,n)
   assert.equal(lib.fitting(),n===goal-1)
   assert.equal(lib.lockedTab(4),n<goal-1)
   assert.equal(lib.rank()===7,n===goal)
  }
 }
})

test('Когда украшения открыты всем, новичку доступно всё, а звёзды и финал не меняются',()=>{
 const studio=read('../studio.js'),context={player:{lesson:true,goal:12},document:{querySelector(){}}}
 const lib=runInNewContext(read('../data.js').replace(/allToys=\w+/,'allToys=true')+'\nconst state=fresh(27,0);\n'+
  studio.slice(studio.indexOf('const panel='),studio.indexOf('function button('))+
  '\n;({state,fitting,lockedTab,rank,availableToys,stars,reachedFinale})',context)
 for(let i=0;i<5;i++)assert.equal(lib.lockedTab(i),false)
 assert.equal(lib.rank(),7);assert.equal(lib.availableToys(),14);assert.equal(lib.fitting(),false)
 assert.equal(lib.stars(lib.state),0);assert.equal(lib.reachedFinale(lib.state,context.player),false)
})

test('После первого финала переходим дальше, после повтора сохраняем номер задачи и прокрутку',()=>{
 const src=read('../game.js'),task={scrollTop:425,scrollTo(x,y){this.scrollTop=y}}
 let plays=0
 const ctx={player:{},game:{querySelector:()=>true},$:q=>q==='.task-text'?task:null,
  window:{scrollTo(){}},celebrate(){plays++},chime(){},persist(){},ping(){},setReading(){},
  render(){task.scrollTop=0}}
 const lib=runInNewContext(read('../data.js')+'\nconst state=fresh(12,0);\n'+
  src.slice(src.indexOf('let replayPlace='),src.indexOf('function celebrate('))+
  '\n;({state,watchFireworks,resumeLesson})',ctx)
 lib.watchFireworks()
 assert.equal(plays,0)
 lib.state.finalSeen=true
 lib.state.solved[0]=true
 lib.resumeLesson()
 assert.equal(lib.state.current,1)
 for(const all of [false,true]){
  if(all)lib.state.solved.fill(true)
  const before=JSON.stringify(lib.state)
  task.scrollTop=425
  lib.watchFireworks()
  lib.resumeLesson()
  assert.equal(JSON.stringify(lib.state),before)
  assert.equal(task.scrollTop,425)
 }
 assert.equal(plays,2)
})
const send=async()=>await (await admin('/api/admin',command())).json()
test('проверка связи ничего не записывает, восемь групп получают свои варианты',async()=>{
 assert.deepEqual(await(await request('/api/game?ready=1')).json(),{ready:true})
 assert.equal((await data()).students.length,0)
 const ids=new Set()
 const device=randomUUID()
 for(const [group,expected] of [['1',1],['2',1],['3',1],['4',1],['5',1],['6',1],['7',7],['8',8]]){
  const u=await hello('Ученик Примерный',group,device)
  assert.equal(u.group,group);assert.equal(u.variant,expected)
  assert.equal(u.pass,undefined);ids.add(u.sid)
 }
 assert.equal(ids.size,8)
 assert.deepEqual(await post('clearing',{},[...ids][0]),{error:'verify'})
 assert.equal((await hello('Тест Снег','9')).error,'need_group')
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
 const first=(await hello('Первая Звезда')).sid,second=(await hello('Второй Снег','7')).sid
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
 const lessons=[],calls=[],modules={'./_ip.js':(req,ip)=>ip,'./_groups.js':(await import('../api/_groups.js')).default,
  './_clearing.js':{access:async()=>({})},'node:crypto':await import('node:crypto'),'../tasks.js':lessons}
 let ready=false
 modules['./_rpc.js']=async(name,args)=>{
  calls.push(name)
  if(name==='ny_exam_ready'){
   assert.equal(args.p_level,'lesson-1')
   assert.deepEqual(args.p_tasks,['lesson-1-1'])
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
 lessons.push({key:'lesson-1',variant:1,set:['lesson-1-1']})
 assert.deepEqual(await run(),[409,'pending'])
 assert.deepEqual(calls,['ny_exam_ready'])
 ready=true
 assert.deepEqual(await run(),[200,1])
 assert.deepEqual(calls,['ny_exam_ready','ny_exam_ready','ny_hello'])
})
test('после входа сразу открывается назначенный вариант, пустая группа не получает запасных задач',async()=>{
 const groupMap=[['1',1],['2',1],['3',1],['4',1],['5',1],['6',1],['7',7],['8',8]]
 const sample={bank:{},order:[],rows:[]}
 appendLessons([1,7,8].map(variant=>({variant,tasks:[{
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
 const signIn=runInNewContext(read('../data.js')+setup+src.slice(src.indexOf('async function signIn'),src.indexOf("async function enterByName"))+'\nsignIn',context)
 for(const [group,variant] of groupMap){
  opened=null
  await signIn('Пример Зимний',group)
  assert.equal(opened?.level,'lesson-'+variant)
  assert.equal(opened?.group,group)
  assert.equal(opened?.set[0],'lesson-'+variant+'-demo')
 }
 opened=null;context.levels=sample.order.slice(0,1)
 await signIn('Пример Зимний','8')
 assert.equal(opened,null);assert.equal(pending,'8')
 context.levels=[]
 await signIn('Пример Зимний','2')
 assert.equal(opened,null);assert.equal(pending,'2');assert.equal(calls,8)
})
test('принимаем текстовый разбор без программы и отклоняем пустые разборы',()=>{
 const id='lesson-1-example',sets=[{variant:1,tasks:[{id,num:1,title:'Пример',html:'<p>Пример</p>'}]}]
 const parse=solution=>{
  const result={bank:{},order:[],rows:[]}
  appendLessons(sets,{[id]:{answer:'example',solution}},result)
  return result.rows[0].solution
 }
 const steps=[{text:'Шаг',heading:true},{text:'Объяснение'},{img:'sample.png',alt:'Схема'}]
 assert.deepEqual(parse(steps),steps)
 for(const empty of [[],[{text:' \t\n'}],[{code:' '},{img:'sample.png'}]])assert.throws(()=>parse(empty),/Нет ответа или разбора/)
})
test('варианты разной длины, варианты с разборами и финал с нулём баллов',()=>{
 const sample={bank:{},order:[],rows:[]}
 const lengths=[3,16]
 appendLessons(lengths.map((n,k)=>({variant:k?7:1,tasks:Array.from({length:n},(_,i)=>({
   id:'lesson-'+(k?7:1)+'-'+(i+1),num:i+1,title:'Пример',html:'<p>Пример</p>'}))})),null,sample)
 const context={levels:sample.order}
 const code=read('../data.js')+'\n;({makePlayer,fresh,markReviewed,markDone,completed,stars,score,nextTask,toyCount,lessonFor})'
 const lib=runInNewContext(code,context)
 for(const [k,n] of lengths.entries()){
   const p=lib.makePlayer({sid:'demo'},lib.lessonFor(k?7:1).key)
   assert.equal(p.required,n);assert.ok(p.lesson)
   for(let wins=0;wins<=n;wins++){
    const s=lib.fresh(n,0)
    for(let i=0;i<n;i++){
     assert.equal(lib.completed(s),false)
     const before=lib.toyCount(s,true)
     if(i<wins)lib.markDone(s,i)
     else{lib.markReviewed(s,i);assert.equal(lib.toyCount(s,true),before)}
    }
    assert.equal(lib.completed(s),true);assert.equal(lib.stars(s),wins)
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
  await db.exec("insert into ny_tasks(id,level,pos,num,title,answer) values('demo','lesson-1',0,'1','Пример','demo'),('other','lesson-4',0,'2','Другая','demo')")
  const ready=async ids=>(await query("select ny_exam_ready($1,'lesson-1',$2) ok",[secret,ids]))[0].ok
  assert.equal(await ready([]),false)
  assert.equal(await ready(['demo']),false)
  await query("update ny_tasks set solution=$1 where id='demo'",[JSON.stringify([{text:' \t\n'},{img:'sample.png'}])])
  assert.equal(await ready(['demo']),false)
  await db.exec(`update ny_tasks set solution='[{"text":"Ручной разбор"}]' where id='demo'`)
  assert.equal(await ready(['demo']),true)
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
  assert.deepEqual(rows.map(r=>Number(r.points)).sort(),[0,.5])
  assert.equal((await query(report,['2000-01-01','2001-01-01'])).length,0)
 }finally{await db.close()}
})

test('переполнение памяти или отказ чтения не сбрасывают задачу после финала',()=>{
 let cached=null
 const localStorage={
  getItem(){return cached},setItem(){throw Error('quota')}
 }
 const lib=runInNewContext(read('../data.js')+'\n;({read,store,key,markDone,nextTask})',{localStorage})
 const player={id:'demo',required:27,set:Array(27)}
 const state=lib.read(player)
 cached=JSON.stringify(state)
 for(let i=0;i<9;i++)lib.markDone(state,i)
 state.current=8;state.finalSeen=true
 lib.store.set(lib.key(player.id),JSON.stringify(state))
 const saved=lib.read(player)
 assert.equal(lib.nextTask(saved),9)
 assert.equal(saved.finalSeen,true)
 localStorage.setItem=(_,s)=>{cached=s}
 lib.store.set(lib.key(player.id),JSON.stringify(saved))
 localStorage.getItem=()=>{throw Error('unavailable')}
 assert.equal(lib.read(player,saved),saved)
})

test('единый пробник, три цели и продолжение без повторного финала',async()=>{
 const rows=JSON.parse(read('lesson-sets.json'))
 const tasks=rows.find(l=>l.variant===1).tasks
 assert.equal(tasks.length,27)
 assert.equal(tasks.flatMap(t=>t.files).length,9)
 assert.ok(tasks.every(t=>!('answer' in t)&&!('solution' in t)&&!t.html.includes('<summary>Ответ')))
 const ids=tasks.map(t=>t.id)
 const lib=runInNewContext(read('../data.js')+'\n;({makePlayer,fresh,markReviewed,markDone,stars,score,nextTask,toyCount,reachedFinale})',
  {levels:[{variant:1,key:'lesson-1',set:ids}]})
 const db=new PGlite(),secret=randomUUID()
 const query=async(q,values=[])=>(await db.query(q,values)).rows
 try{
 await db.exec(read('schema.sql'))
 await query("insert into ny_config values('server',$1)",[createHash('sha256').update(secret).digest('hex')])
 await query("insert into ny_tasks(id,level,pos,num,title,answer,solution) select id,'lesson-1',num,num::text,'Пример','example','[{\"code\":\"example\"}]' from unnest($1::text[]) with ordinality as x(id,num)",[ids])
 const claim=async(sid,id)=>(await query("select ny_start_finale($1,$2,$3) r",[secret,sid,id]))[0].r
 const enter=async(sid,group)=>(await query("select ny_hello($1,$2,'Зимний Пример',$3) r",[secret,sid,group]))[0].r
 const compare=async(sid,id,answer='example')=>(await query("select ny_check($1,$2,$3,$4,'print(123456)') r",[secret,sid,id,answer]))[0].r
 const command=async()=>(await query("select ny_show_finales($1) r",[secret]))[0].r
 const pingTask=async(sid,id)=>(await query("select ny_ping($1,$2,'lesson-1',$3) r",[secret,sid,id]))[0].r
 const groups=(await import('../api/_groups.js')).default
 for(const [group,goal] of [['1',15],['3',12],['2',9],['4',9],['5',9],['6',9]]){
  const sid=randomUUID(),u={sid,variant:groups.variant(group),goal:groups.goal(group),...await enter(sid,group)}
  assert.equal(u.variant,1);assert.equal(u.goal,goal);assert.equal(u.finalSeen,false)
  const p=lib.makePlayer(u,'lesson-1'),s=lib.fresh(27,0)
  assert.equal(p.goal,goal)
  await compare(sid,ids[0],'wrong');await query('select ny_reveal($1,$2,$3)',[secret,sid,ids[0]]);lib.markReviewed(s,0)
  assert.equal(lib.toyCount(s,true,goal),0)
  for(let n=1;n<=goal;n++){
   // Разносим тестовые попытки во времени, как во время урока.
   await query("update ny_attempts set at=now()-interval '1 minute' where sid=$1",[sid])
   const r=await compare(sid,ids[n])
   assert.equal(r.ok,true)
   s.current=n;lib.markDone(s,n)
   assert.equal(lib.reachedFinale(s,p),n===goal)
   assert.equal(lib.score(s,goal)===7,n===goal)
   assert.equal(lib.toyCount(s,true,goal)===14,n===goal)
   if(n===goal-1)assert.equal((await claim(sid,ids[n])).start,false)
  }
  assert.equal(lib.nextTask(s),goal+1)
  const race=await Promise.all([claim(sid,ids[goal]),claim(sid,ids[goal])])
  assert.equal(race.filter(r=>r.start).length,1)
  s.finalSeen=true
  assert.equal(lib.reachedFinale(s,p),false)
  assert.equal((await enter(sid,group)).finalSeen,true)
  await pingTask(sid,ids[goal+1])
  assert.equal((await compare(sid,ids[goal+1])).ok,true)
  assert.equal((await claim(sid,ids[goal+1])).start,false)
 }
 const other=randomUUID()
 await enter(other,'3')
 await pingTask(other,ids[4])
 assert.equal((await command()).scheduled,1)
 assert.equal((await pingTask(other,ids[4])).pending,ids[4])
 assert.equal((await compare(other,ids[4])).ok,true)
 assert.equal((await claim(other,ids[4])).start,true)
 assert.equal((await command()).scheduled,0)
 }finally{await db.close()}
})

test('группы 7 и 8 получают общую часть, отдельный прогресс и финал после 6 и 8 самостоятельных решений',async()=>{
 const rows=JSON.parse(read('lesson-sets.json'))
 const sets=rows.filter(l=>[7,8].includes(l.variant)).map(l=>l.tasks)
 const withoutId=({id,...rest})=>rest
 assert.deepEqual(sets[0].map(withoutId),sets[1].slice(0,12).map(withoutId))
 assert.equal(new Set(sets.flat().map(t=>t.id)).size,28)
 assert.ok(sets.flat().every(t=>!('answer' in t)&&!('solution' in t)))
 const groups=(await import('../api/_groups.js')).default
 const levels=rows.map(({variant,tasks})=>({key:'lesson-'+variant,variant,set:tasks.map(t=>t.id)}))
 const lib=runInNewContext(read('../data.js')+'\n;({makePlayer,fresh,markReviewed,markDone,score,nextTask,toyCount,reachedFinale,variantFor,teacher})',{levels})
 const db=new PGlite(),key=randomUUID()
 const run=async(sql,args)=>(await db.query(sql,args)).rows[0]?.r
 try{
  await db.exec(read('schema.sql'))
  await run("insert into ny_config values('server',$1)",[createHash('sha256').update(key).digest('hex')])
  const check=(sid,id,answer='example')=>run("select ny_check($1,$2,$3,$4,'print(123456)') r",[key,sid,id,answer])
  const finale=(sid,id)=>run('select ny_start_finale($1,$2,$3) r',[key,sid,id])
  const join=(sid,g)=>run("select ny_hello($1,$2,'Зимний Пример',$3) r",[key,sid,g])
  const tick=sid=>run("update ny_attempts set at=now()-interval '1 minute' where sid=$1",[sid])
  const show=()=>run('select ny_show_finales($1) r',[key])
  for(const g of ['7','8']){
   const {key:level,set}=levels.find(l=>l.variant===Number(g))
   await run("insert into ny_tasks(id,level,pos,num,title,answer,solution) select id,$1,num,num::text,'Пример','example','[{\"text\":\"пример\"}]' from unnest($2::text[]) with ordinality as x(id,num)",[level,set])
   assert.equal(await run('select ny_exam_ready($1,$2,$3) r',[key,level,set]),true)
  }
  for(const [g,n,goal] of [['7',12,6],['8',16,8]]){
   const {key:level,set}=levels.find(l=>l.variant===Number(g))
   assert.equal(set.length,n)
   assert.equal(groups.goal(g),goal);assert.equal(groups.variant(g),Number(g))
   assert.equal(lib.variantFor(g),Number(g))
   const sid=randomUUID(),u=await join(sid,g)
   const p=lib.makePlayer({sid,...u,group:g,goal:groups.goal(g)},level),s=lib.fresh(n,0)
   assert.equal(p.goal,goal);assert.equal(p.required,n)
   const other=sets[g==='7'?1:0][0].id
   await assert.rejects(check(sid,other),/unknown task/)
   await check(sid,set[0],'miss')
   await run('select ny_reveal($1,$2,$3)',[key,sid,set[0]])
   lib.markReviewed(s,0)
   assert.equal((await check(sid,set[0])).ok,false)
   for(let j=1;j<=goal;j++){
    await tick(sid)
    assert.equal((await check(sid,set[j])).ok,true)
    s.current=j;lib.markDone(s,j)
    assert.equal(lib.toyCount(s,true,goal)===14,j===goal)
    assert.equal(lib.score(s,goal)===7,j===goal)
    assert.equal(lib.reachedFinale(s,p),j===goal)
    assert.equal((await finale(sid,set[j])).start,j===goal)
   }
   assert.equal(lib.nextTask(s),goal+1)
   assert.equal((await join(sid,g)).finalSeen,true)
   assert.equal((await check(sid,set[goal+1])).ok,true)
   assert.equal((await finale(sid,set[goal+1])).start,false)
   assert.equal((await show()).scheduled,0)
   const early=randomUUID()
   await join(early,g)
   assert.equal((await run('select ny_ping($1,$2,$3,$4) r',[key,early,level,set[0]])).known,true)
   assert.equal((await show()).scheduled,1)
   assert.equal((await finale(early,set[0])).start,false)
   assert.equal((await check(early,set[0])).ok,true)
   assert.equal((await finale(early,set[0])).start,true)
   assert.equal((await show()).scheduled,0)
   const zero=randomUUID()
   await join(zero,g)
   for(const [j,id] of set.entries()){
    if(j%5===0)await tick(zero)
    await check(zero,id,'miss')
    await run('select ny_reveal($1,$2,$3)',[key,zero,id])
    assert.equal((await finale(zero,id)).start,j===n-1)
   }
   for(const [num,expected,wrong,right] of [[8,'Q','q',' Q '],[9,'[1, 11]','[11, 1]','[ 1,11 ]'],[10,'[-11, 7]','[-1 1,7]','[-11,7]']]){
    const id=set[num-1],who=randomUUID()
    await join(who,g)
    await run('update ny_tasks set answer=$1 where id=$2',[expected,id])
    lib.teacher.keys={[id]:{answer:expected}}
    for(const [answer,ok] of [[wrong,false],[right,true]]){
     assert.equal((await check(who,id,answer)).ok,ok)
     assert.equal(lib.teacher.reply('check',{task:id,answer}).ok,ok)
    }
    await run("select ny_ping($1,$2,'','')",[key,who])
   }
  }
 }finally{await db.close()}
})

test('Поля соответствуют варианту, ссылки на группы и ответы не смешиваются',()=>{
 const groups=JSON.parse(read('lesson-sets.json'))
 const {bank}=runInNewContext(read('../tasks.js')+'\n;({bank})')
 const {encode,restore,parsePaste}=runInNewContext(read('../answer-fields.js')+'\n;answerFields')
 for(const {tasks,variant} of groups){
  const formats=tasks.filter(t=>t.fields)
  assert.deepEqual(formats.map(t=>+t.num),variant===1?[17,18,20,25,26,27]:variant===9?[17,18,20]:[3,5,9,10])
  for(const {id,fields} of formats){
   assert.equal(JSON.stringify(bank[id][5]),JSON.stringify(fields))
   const size=fields.columns?2*(fields.rows||1):fields.size||7
   const values=Array.from({length:size},(_,i)=>String(i-2))
   const expected=fields.rows?'-2 -1\n0 1\n2 3\n4 5\n6 7':fields.list?'['+values.join(', ')+']':'-2 -1'
   assert.equal(encode(fields,values),expected)
   for(const v of [expected,values.join('\t'),values.join(' ; ')]){
    assert.deepEqual([...restore(fields,v)],values)
    assert.deepEqual([...parsePaste(fields,v,1).parts],values)
   }
   const partial=values.slice()
   partial[0]=''
   assert.deepEqual([...restore(fields,partial)],partial)
   assert.ok(parsePaste(fields,'1.2 xxx',0).error)
   if(fields.size||fields.columns)assert.ok(parsePaste(fields,values.join(' ')+' 10',0).error)
   if(fields.rows){
    assert.equal(parsePaste(fields,'44\t18',7).offset,6)
    assert.equal(parsePaste(fields,expected,9).offset,0)
   }
  }
 }
 const bad=[{variant:1,tasks:[{...groups[0].tasks[0],fields:{columns:['a','b'],answer:'example'}}]}]
 assert.throws(()=>appendLessons(bad,null,{bank:{},order:[],rows:[]}),/Проверь поля/)
})

test('Одна таблица, пара или список записываются как одна попытка. Порядок чисел важен',async()=>{
 const groups=JSON.parse(read('lesson-sets.json'))
 const {encode}=runInNewContext(read('../answer-fields.js')+'\n;answerFields')
 const {teacher}=runInNewContext(read('../data.js')+'\n;({teacher})')
 const secret=randomUUID(),db=new PGlite()
 const run=async(sql,params)=>(await db.query(sql,params)).rows[0]?.r
 try{
  await db.exec(read('schema.sql'))
  await run("insert into ny_config values('server',$1)",[createHash('sha256').update(secret).digest('hex')])
  for(const {variant,tasks} of groups.filter(l=>l.variant<9)){
   for(const {id,num,fields} of tasks.filter(t=>t.fields)){
    const parts=Array.from({length:fields.rows?10:fields.size||2},(_,i)=>String(31+i))
    const expected=fields.list?'['+parts.join(',')+']':parts.join(' ')
    const sid=randomUUID()
    await run("insert into ny_tasks(id,level,pos,num,title,answer) values($1,$2,$3,$4,'Пример',$5)",[id,'lesson-'+variant,+num,num,expected])
    await run("select ny_hello($1,$2,'Проверка Макета',$3)",[secret,sid,String(variant)])
    teacher.keys={[id]:{answer:expected}}
    for(const ok of [false,true]){
     const answer=encode(fields,ok?parts:parts.slice().reverse())
     assert.equal(teacher.reply('check',{task:id,answer}).ok,ok)
     assert.equal((await run("select ny_check($1,$2,$3,$4,'print(123456)') r",[secret,sid,id,answer])).ok,ok)
    }
    const rows=await run('select ny_admin_code($1,$2,$3) r',[secret,sid,id])
    assert.equal(rows.length,2)
    assert.equal(rows[0].answer,encode(fields,parts))
   }
  }
 }finally{await db.close()}
})

test('После ошибки решение даёт 0,5 звезды в игре и в базе, вариант преподавателя ученикам закрыт',async()=>{
 const tasks=JSON.parse(read('lesson-sets.json')).find(l=>l.variant===1).tasks.map(t=>t.id)
 const lib=runInNewContext(read('../data.js')+'\n;({makePlayer,fresh,markDone,markReviewed,reconcile,stars,reachedFinale})',
  {levels:[{variant:1,key:'lesson-1',set:tasks}]})
 const db=new PGlite(),secret=randomUUID(),sid=randomUUID()
 const run=async(q,v=[])=>(await db.query(q,v)).rows[0]?.r
 try{
  await db.exec(read('schema.sql'))
  await run("insert into ny_config values('server',$1)",[createHash('sha256').update(secret).digest('hex')])
  await run("insert into ny_tasks(id,level,pos,num,title,answer,solution) select id,'lesson-1',num,num::text,'Пример','example','[{\"code\":\"example\"}]' from unnest($1::text[]) with ordinality as x(id,num)",[tasks])
  await run("insert into ny_tasks(id,level,pos,num,title,answer) values('lesson-9-x','lesson-9',0,'1','Пример','example')")
  const enter=()=>run("select ny_hello($1,$2,'Зимний Пример','2') r",[secret,sid])
  const check=async(id,answer='example')=>{
   await run("update ny_attempts set at=now()-interval '1 minute' where sid=$1",[sid])
   return run("select ny_check($1,$2,$3,$4,'print(123456)') r",[secret,sid,id,answer])
  }
  const claim=id=>run("select ny_start_finale($1,$2,$3) r",[secret,sid,id])
  const state=async()=>{
   const u=await enter(),p=lib.makePlayer({sid,reviews:true,goal:9,...u},'lesson-1')
   return {p,s:lib.reconcile(lib.fresh(27,0),p,u.solved)}
  }
  await enter()
  // Две задачи после ошибки и восемь с первого раза дают девять звёзд.
  for(let i=0;i<10;i++){
   if(i<2)assert.equal((await check(tasks[i],'wrong')).ok,false)
   assert.equal((await check(tasks[i])).ok,true)
   const {p,s}=await state(),n=i<2?(i+1)/2:i
   assert.equal(lib.stars(s),n);assert.equal(lib.reachedFinale(s,p),n>=9)
   assert.equal((await claim(tasks[i])).start,n>=9)
  }
  await assert.rejects(check('lesson-9-x'),/unknown task/)
 }finally{await db.close()}
})
test('Без кода принимаются только задания 1, 3, 4, 7, 11, 12, 18 и две задачи адаптации, база и игра согласны',async()=>{
 const sets=JSON.parse(read('lesson-sets.json')).filter(l=>l.variant<9)
 const optional=runInNewContext(read('../data.js')+'\n;codeOptional',{levels:[]})
 const nums=v=>sets.find(l=>l.variant===v).tasks.map(t=>t.id).filter(optional).map(id=>+id.split('-').pop())
 assert.deepEqual([...nums(1)],[1,3,4,7,11,12,18]);assert.deepEqual([...nums(7)],[11,12]);assert.deepEqual([...nums(8)],[11,12])
 const db=new PGlite(),secret=randomUUID()
 try{
  await db.exec(read('schema.sql'))
  await db.query("insert into ny_config values('server',$1)",[createHash('sha256').update(secret).digest('hex')])
  for(const {variant,tasks} of sets){
   const sid=randomUUID()
   await db.query("select ny_hello($1,$2,'Зимний Пример',$3)",[secret,sid,String(variant)])
   for(const [pos,{id}] of tasks.entries()){
    await db.query("insert into ny_tasks(id,level,pos,num,title,answer) values($1,$2,$3,$4,'Пример','example')",[id,'lesson-'+variant,pos,String(pos+1)])
    for(const code of ['','x = 1']){
     await db.query("update ny_attempts set at=now()-interval '1 minute' where sid=$1",[sid])
     const r=(await db.query("select ny_check($1,$2,$3,'example',$4) r",[secret,sid,id,code])).rows[0].r
     assert.equal(optional(id)?r.ok:r.error,optional(id)?true:'code',id)
    }
   }
  }
 }finally{await db.close()}
})
test('Кнопка праздника открывается и закрывается командой преподавателя, без входа команда не проходит',async()=>{
 const party=(on,options={})=>({method:'POST',headers:{'X-HNC-Action':'party',...options},body:new URLSearchParams({action:'party',on})})
 const {sid}=await hello('Зимний Праздник')
 assert.equal((await ping(sid,'v3-1')).party,false)
 assert.equal((await request('/api/admin',party('yes'))).status,401)
 assert.equal((await admin('/api/admin',party('yes',{'X-HNC-Action':''}))).status,400)
 assert.equal((await (await admin('/api/admin',party('yes'))).json()).party,true)
 assert.equal((await ping(sid,'v3-1')).party,true);assert.equal((await data()).party,true)
 assert.equal((await (await admin('/api/admin',party('no'))).json()).party,false)
 assert.equal((await ping(sid,'v3-1')).party,false)
})
