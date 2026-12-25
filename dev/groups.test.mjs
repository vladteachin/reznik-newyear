import {test,after,before} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'
let child,url,cookie
const device=randomUUID()
const request=async (path,options={})=>fetch(url+path,options)
async function post(a,data={},sid=device){
 const r=await request('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a,sid,...data})})
 return r.json()
}
before(async()=>{
 const listener=createServer().listen(0,'127.0.0.1')
 await once(listener,'listening')
 const port=listener.address().port
 listener.close()
 child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),String(port),'память'],{stdio:['ignore','pipe','inherit'],env:{...process.env,NY_VERIFY_GROUPS:'0'}})
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server exited')})])
 url='http://127.0.0.1:'+port
 const r=await request('/admin',{method:'POST',redirect:'manual',body:new URLSearchParams({password:'test-local-only'})})
 assert.equal(r.status,303)
 cookie=r.headers.get('set-cookie').split(';')[0]
},{timeout:30000})
after(()=>child?.kill())
test('пустая группа, другой формат и номера вне диапазона отклоняются до записи',async()=>{
 for(const group of [undefined,'','0','7','11','2.1','класс 1','Адаптация',{},['1']])
  assert.deepEqual(await post('hello',{name:'Искра',group}),{error:'need_group'})
 assert.deepEqual(await post('hello',{name:'<test>',group:'1'}),{error:'invalid'})
 const rows=await (await request('/api/admin?data=1',{headers:{cookie}})).json()
 assert.equal(rows.students.length,0)
})
test('доступны 6 групп, номер нормализуется, тёзки не смешиваются',async()=>{
 const ids=new Set()
 for(const group of ['1','2','3','4','5','6']){
  const a=await post('hello',{name:'Искра',group,variant:99})
  assert.equal(a.group,group)
  assert.equal(a.variant,[1,2,3,2,2,2][Number(group)-1])
  assert.ok(a.sid)
  ids.add(a.sid)
  assert.equal((await post('hello',{name:'искра',group:' Группа № 0'+group+' '})).sid,a.sid)
 }
 assert.equal(ids.size,6)
 const rows=await (await request('/api/admin?data=1',{headers:{cookie}})).json()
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
test('если сверка включена, группа должна совпасть, при сбое вход не разрешается',async()=>{
 const {default:game}=await import('../api/game.js')
 const {demoGroups}=await import('./demo-groups.mjs')
 const oldKey=process.env.NY_SERVER_KEY,oldVerify=process.env.NY_VERIFY_GROUPS
 try{
  process.env.NY_SERVER_KEY=randomUUID()
  process.env.NY_VERIFY_GROUPS='1'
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
  globalThis.nyGroups=async()=>{throw Error('offline')}
  assert.equal((await sign('Искра','5')).error,'offline')
  assert.equal(writes,2)
 }finally{
  delete globalThis.nyGroups;delete globalThis.nyRpc
  if(oldKey===undefined)delete process.env.NY_SERVER_KEY;else process.env.NY_SERVER_KEY=oldKey
  if(oldVerify===undefined)delete process.env.NY_VERIFY_GROUPS;else process.env.NY_VERIFY_GROUPS=oldVerify
 }
})
