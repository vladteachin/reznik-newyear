import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {localServer} from './test-server.mjs'
import {sampleRoster} from './demo-groups.mjs'

const {post,admin,request,device}=localServer(false,true)
const login=(name,group,sid=device)=>post('hello',{name,group,variant:9},sid)
const data=async()=>(await (await admin('/api/admin?data=1')).json()).students

test('без точного совпадения нет входа или подсказки чужих групп',async()=>{
 assert.deepEqual(await(await request('/api/game?entry=1')).json(),{automatic:true})
 assert.deepEqual(await login('Вера Метель','7'),{error:'ambiguous'})
 assert.deepEqual(await login('Мила Север','1'),{error:'ambiguous'})
 assert.deepEqual(await login('Зоя','1'),{error:'invalid'})
 assert.deepEqual(await login('Неизвестный Ученик','2'),{error:'missing'})
 assert.equal((await data()).length,0)
 const page=await(await admin('/admin')).text()
 assert.match(page,/Групп в списке 8 из 8/)
 assert.doesNotMatch(page,/Вера Метель|Игоревна|twin-a/)
})
test('имя и фамилия определяют все восемь групп, вариант и порог независимо от запроса',async()=>{
 const goals=[15,9,12,9,9,9,6,8]
 for(const row of sampleRoster.slice(0,8)){
  const name=row.first_name+' '+row.last_name
  const p=await login(name,row.grp==='8'?'1':'8')
  assert.equal(p.group,row.grp)
  assert.equal(p.variant,+row.grp>=7?+row.grp:1)
  assert.equal(p.goal,goals[+row.grp-1])
  assert.equal(p.name,name)
  assert.equal(p.first,row.first_name)
  assert.ok(p.viewPass&&p.treePass&&!p.pass)
  assert.equal(p.ref,undefined)
  const reversed=(' '+row.last_name+'   '+row.first_name+' ').toUpperCase().replaceAll('Ё','Е').replace('-','‑')
  assert.equal((await login(reversed)).sid,p.sid)
  assert.notEqual((await login(name,null,randomUUID())).sid,p.sid)
 }
 const a=await login('Метель Вера Игоревна'),b=await login('Вера Петровна Метель')
 assert.equal(a.group,'7');assert.equal(b.group,'8');assert.notEqual(a.sid,b.sid)
 assert.doesNotMatch(JSON.stringify(a),/Игоревна|twin-a/)
 assert.equal((await login('Вера Метель Игоревна')).sid,a.sid)
})
test('вход открывает только свои ёлки, а имена и результаты требуют отдельного допуска',async()=>{
 const a=await login('ОЛЯ МОРОЗОВА'),b=await login('Ёлкин Леша')
 const design={items:[],shape:0,palette:1,pattern:1,lights:true,gift:3,star:2}
 const save=p=>post('tree',{pass:p.treePass,level:'lesson-'+p.variant,design},p.sid)
 assert.deepEqual(await save(a),{saved:true})
 const see=(p,pass=p.viewPass)=>post('clearing',{pass,group:'7',teacher:true},p.sid)
 assert.deepEqual(await see(b),{trees:[]})
 assert.deepEqual(await see(b,a.viewPass),{error:'verify'})
 assert.deepEqual(await see(a,a.treePass),{error:'verify'})
 const result=await see(a)
 assert.equal(result.trees.length,1)
 assert.deepEqual(Object.keys(result.trees[0]).sort(),['design','rank'])
 assert.doesNotMatch(JSON.stringify(result),/name|solved|Морозова|sid|code|answer/)
 assert.deepEqual(await save(b),{saved:true})
 const {code,trees}=await(await admin('/api/admin?clearing=1&group=7')).json()
 assert.equal(trees[0].name,a.name)
 const join=p=>post('joinClearing',{pass:p.treePass,code},p.sid)
 assert.deepEqual(await join(b),{error:'invalid_code'})
 assert.deepEqual(await see(a,(await join(a)).pass),{trees})
})
test('на поляне своей группы повторная попытка даёт те же ползвезды, что и в игре',async()=>{
 const p=await login('Лев Снежков')
 const check=answer=>post('check',{task:'lesson-1-exam4-1',code:'synthetic_code',answer},p.sid)
 assert.equal((await check('wrong')).ok,false)
 assert.equal((await check('1')).ok,true)
 const items=[0,1].map(at=>({kind:'ball',color:1,at}))
 const design={items,shape:1,palette:1,pattern:1,lights:true,gift:3,star:2}
 await post('tree',{pass:p.treePass,level:'lesson-1',design},p.sid)
 const {trees}=await post('clearing',{pass:p.viewPass},p.sid)
 assert.equal(trees[0].design.items.length,1)
})
test('замена списка закрыта для клиентов, атомарна и не меняет результаты занятия',async()=>{
 const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replaceAll('\r','').trimEnd()
 const schema=read('schema.sql'),sql=read('migrations/20261226-roster.sql')
 assert.ok(schema.includes(sql))
 const db=new PGlite()
 const key=randomUUID(),sid=randomUUID()
 const value=async(expr,args=[])=>(await db.query('select (select '+expr+') as v',args)).rows[0].v
 const replace=(rows,ts)=>value('ny_roster_replace($1,$2)',[JSON.stringify(rows),ts])
 const find=name=>value('ny_roster_match($1,$2)',[key,name])
 try{
  await db.exec('create role anon;create role authenticated;create role service_role;'+schema)
  await db.query("insert into ny_config values('server',$1)",[createHash('sha256').update(key).digest('hex')])
  await db.query("select ny_hello($1,$2,'Тест Урок','2')",[key,sid])
  assert.deepEqual(await find('Зоя Ёлкина'),{error:'roster_offline'})
  await db.exec('set role service_role')
  assert.equal(await replace(sampleRoster,'2026-12-20T11:00:00Z'),sampleRoster.length)
  await db.exec('reset role')
  await db.exec(sql)
  for(const role of ['anon','authenticated']){
   assert.equal(await value("has_table_privilege($1,'ny_roster','select,insert,update,delete')",[role]),false)
   assert.equal(await value("has_function_privilege($1,'ny_roster_replace(jsonb,timestamptz)','execute')",[role]),false)
  }
  await db.exec('set role anon')
  await assert.rejects(value("ny_roster_match('bad','Зоя Ёлкина')"),/forbidden/)
  await assert.rejects(value("ny_roster_status('bad')"),/forbidden/)
  assert.equal((await find('елкина  зоя')).group,'1')
  await db.exec('reset role')
  await assert.rejects(replace([],'2026-12-21'),/invalid roster/)
  await assert.rejects(replace(sampleRoster,'2026-12-19'),/outdated roster/)
  await assert.rejects(replace([sampleRoster[0],{...sampleRoster[1],grp:'9'}],'2026-12-21'),/constraint/)
  assert.equal((await find('Оля Морозова')).group,'7')
  assert.equal(await replace([{...sampleRoster[0],grp:'8'}],'2026-12-21'),1)
  assert.equal((await find('Зоя Ёлкина')).group,'8')
  assert.deepEqual(await find('Оля Морозова'),{error:'missing'})
  assert.equal(await value('count(*) from ny_entries where sid=$1',[sid]),1)
  assert.equal(await value('grp from ny_students where sid=$1',[sid]),'2')
 }finally{await db.close()}
})
