import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {PGlite} from '@electric-sql/pglite'
import {localServer} from './test-server.mjs'
const {post,request,admin}=localServer(true)
const login=(name,group,device)=>post('hello',{name,group},device)
const design={shape:1,palette:2,pattern:1,lights:true,gift:5,star:2,snowAt:1,snowType:1,
 items:[{kind:'heart',color:1,at:0,extra:'test'},{kind:'mini',color:2,at:8},{kind:'cane',color:3,at:2}]}
const save=(p,d=design,level='easy')=>post('tree',{pass:p.treePass,level,design:d,rank:7,group:'5'},p.sid)
const see=(p,more={})=>post('clearing',{pass:p.pass,...more},p.sid)
const byTeacher=async(group='')=>(await admin('/api/admin?clearing=1&group='+group)).json()

test('вход, подпись, чужая группа и закрытый доступ к обзору преподавателя',async()=>{
 const p=await login('Елкина','1'),q=await login('Искра','5')
 assert.ok(p.pass)
 assert.equal((await login('Елкина','2')).error,'missing')
 assert.equal((await request('/api/admin?clearing=1')).status,401)
 for(const g of ['','9','0','7&group=8']){
  assert.equal((await admin('/api/admin?clearing=1&group='+g)).status,400)
 }
 assert.equal((await admin('/api/admin?clearing=1')).status,400)
 assert.deepEqual((await byTeacher('7')).trees,[])
 for(const pass of [null,undefined,'',q.pass,p.pass.replace(/^1/,'2'),p.pass.replace(/\.\d+\./,'.1000000000000.')]){
  assert.deepEqual(await see(p,{pass}),{error:'verify'})
  assert.deepEqual(await save({...p,treePass:pass}),{error:'verify'})
 }
 assert.deepEqual(await save(q),{saved:true})
 assert.deepEqual(await see(p,{group:'5',teacher:true}),{trees:[]})
 assert.deepEqual(await save(p),{saved:true})
 const {trees}=await see(p,{group:''})
 assert.equal(trees.length,1)
 assert.deepEqual(trees[0],{name:'Зоя Ёлкина',solved:[],rank:0,design:{items:[],lights:false,shape:1,palette:2,pattern:1,gift:0,star:0}})
 assert.deepEqual((await byTeacher('1')).trees,trees)
 assert.equal((await byTeacher('5')).trees[0].name,'Искра')
 assert.equal((await byTeacher('4')).trees.length,0)
})
test('другой ученик видит изменения, баллы только из верных решений, личные данные и снеговик не передаются',async()=>{
 const p=await login('Зоя Ёлкина','1'),friend=await login('Морозова Лада','1')
 const check=(task,answer)=>post('check',{task,answer,code:'synthetic_code'},p.sid)
 await save(p)
 await check('v3-1','1')
 await check('v3-1','1')
 await check('v3-2','wrong')
 await check('v1-4','1')
 const [tree]=(await see(friend)).trees
 assert.equal(tree.rank,1)
 assert.deepEqual(tree.solved,['1','4.2'])
 assert.deepEqual(tree.design.items,[{kind:'heart',color:1,at:0},{kind:'mini',color:2,at:8}])
 assert.doesNotMatch(JSON.stringify(tree),/sid|group|answer|code|snow|pass|tries|extra|task|level|wrong/)
 await save(p,{...design,pattern:2})
 assert.equal((await see(friend)).trees[0].design.pattern,2)
 await save(p,design,'hard')
 assert.equal((await see(friend)).trees[0].design.pattern,2)
 const other=await login('Ёлкина','1',randomUUID())
 await save(other)
 assert.equal((await see(friend)).trees.length,1)
 assert.equal((await see(friend)).trees[0].rank,1)
})
test('запрещены неизвестные украшения, подмена ранга и занятые позиции',async()=>{
 const p=await login('Искра','4')
 for(const d of [{...design,items:[{kind:'__proto__',at:2,color:0}]},{...design,palette:4},
  {...design,items:Array(15).fill(design.items[0])},{...design,items:[design.items[0],design.items[0]]},
  {...design,items:[{kind:'ball',color:7,at:0}]},{...design,lights:'yes'},null])
  assert.deepEqual(await save(p,d),{error:'design'})
 assert.deepEqual(await save(p,design,'unknown'),{error:'design'})
 assert.equal((await see(p)).trees.length,0)
})
test('миграция поверх данных, повторное применение, права, 40 ёлок, 7 наград и срок видимости',async()=>{
 const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replaceAll('\r','').trimEnd()
 const schema=read('schema.sql'),sql=read('migrations/20261225-clearing.sql')
 assert.ok(schema.endsWith(sql))
 const db=new PGlite()
 const key=randomUUID(),sid=randomUUID()
 try{
  await db.exec('create role anon; create role authenticated;'+schema.slice(0,-sql.length))
  await db.query("insert into ny_config values('server',$1)",[createHash('sha256').update(key).digest('hex')])
  await db.query("select ny_hello($1,$2,'Тест Снег Иней','2')",[key,sid])
  await db.exec("insert into ny_tasks(id,level,pos,num,title,answer) select 'demo-'||i,'hard',i-1,i::text,'Пример','demo' from generate_series(1,7) i")
  await db.query("insert into ny_attempts(sid,task,answer,code,ok) select $1,id,'test','only',true from ny_tasks",[sid])
  await db.exec(sql)
  await db.exec("alter table ny_trees drop constraint ny_trees_grp_check,drop constraint ny_trees_level_check; alter table ny_trees add check(grp ~ '^[1-6]$'),add check(level in ('easy','mid','hard'))")
  await db.query("insert into ny_trees(sid,grp,level,design) values($1,'2','hard',$2)",[sid,design])
  await db.exec(sql)
  await db.exec(sql)
  const value=async(s,params=[])=>(await db.query('select (select '+s+') as val',params)).rows[0].val
  assert.equal(await value('count(*) from ny_attempts'),7)
  assert.equal(await value('count(*) from ny_trees'),1)
  assert.equal(await value('ny_clearing_ready($1)',[key]),true)
  assert.equal(await value("relrowsecurity from pg_class where relname='ny_trees'"),true)
  for(const role of ['anon','authenticated']){
   assert.equal(await value("has_table_privilege($1,'ny_trees','select,insert,update,delete')",[role]),false)
   assert.equal(await value("has_function_privilege($1,'ny_clearing(text,text)','execute')",[role]),role==='anon')
  }
  await db.exec("set role anon")
  await assert.rejects(value("ny_clearing('invalid','')"),/forbidden/)
  await assert.rejects(value("ny_tree_save($1,$2,'3','hard','{}')",[key,sid]),/unknown student/)
  await value("ny_tree_save($1,$2,'2','hard',$3)",[key,sid,JSON.stringify(design)])
  const row=(await value("ny_clearing($1,'2')",[key]))[0]
  assert.equal(row.name,'Тест Снег')
  assert.equal(row.rank,7)
  assert.equal(row.solved.length,7)
  await db.exec("reset role")
  await db.exec("insert into ny_students(sid,name,grp) select gen_random_uuid(),'Демо '||i,'5' from generate_series(1,39) i")
  await db.query("insert into ny_trees(sid,grp,level,design) select sid,grp,'easy',$1 from ny_students where grp='5'",[JSON.stringify(design)])
  await assert.rejects(value("ny_clearing($1,'')",[key]),/bad group/)
  await assert.rejects(value("ny_clearing($1,'9')",[key]),/bad group/)
  assert.equal((await value("ny_clearing($1,'5')",[key])).length,39)
  assert.equal((await value("ny_clearing($1,'2')",[key])).length,1)
  await db.exec("update ny_trees set changed_at=now()-interval '25 hours' where grp='5'")
  assert.equal((await value("ny_clearing($1,'5')",[key])).length,0)
  assert.equal((await value("ny_clearing($1,'2')",[key])).length,1)
 }finally{await db.close()}
})

test('без флага или при старой базе урок доступен без поляны',async()=>{
 const src=readFileSync(new URL('../api/_clearing.js',import.meta.url),'utf8')
 for(const mode of ['off','old','missing']){
  let calls=0
  const rpc=async name=>{
   calls++
   assert.equal(name,'ny_clearing_ready')
   if(mode==='missing')throw Error('schema cache')
   return false
  }
  const env={NY_CLEARING_ENABLED:mode==='off'?'0':'1',NY_SERVER_KEY:randomUUID()}
  const modules={'node:crypto':await import('node:crypto'),'./_groups.js':{},'./_rpc.js':rpc}
  const context={module:{},require:k=>modules[k],process:{env}}
  runInNewContext(src,context)
  const clearing=context.module.exports
  const [ok,access]=await Promise.all([clearing.ready(),clearing.access(randomUUID(),'7',true)])
  assert.equal(ok,false)
  assert.deepEqual(Object.keys(access),[])
  assert.equal(calls,mode==='off'?0:1)
 }
})
