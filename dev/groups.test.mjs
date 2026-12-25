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
 child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),String(port),'память'],{stdio:['ignore','pipe','inherit']})
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server exited')})])
 url='http://127.0.0.1:'+port
 const r=await request('/admin',{method:'POST',redirect:'manual',body:new URLSearchParams({password:'test-local-only'})})
 assert.equal(r.status,303)
 cookie=r.headers.get('set-cookie').split(';')[0]
},{timeout:30000})
after(()=>child?.kill())
test('публичная проверка не содержит списков, статистика только после входа',async()=>{
 assert.deepEqual(await (await request('/api/game?ready=1')).json(),{ready:true})
 assert.equal((await request('/api/admin?groups=1')).status,401)
 const r=await request('/api/admin?groups=1',{headers:{cookie}})
 assert.equal((await r.json()).total,6)
})
test('неизвестный ученик и однофамильцы не получают случайную группу',async()=>{
 assert.deepEqual(await post('hello',{name:'Нетакого'}),{error:'missing'})
 assert.deepEqual(await post('hello',{name:'Снежков'}),{error:'need_name'})
 assert.deepEqual(await post('hello',{name:'<test>'}),{error:'invalid'})
 assert.equal((await post('hello',{name:'Снежков Лев'})).group,'2')
 assert.equal((await post('hello',{name:'Олег Снежков'})).group,'3')
})
test('фамилия, ФИО, повторный вход и смена устройства',async()=>{
 const byLast=await post('hello',{name:'елкина',group:'999'})
 assert.ok(byLast.sid)
 assert.equal(byLast.first,'')
 assert.equal(byLast.group,'')
 assert.equal(byLast.name,'Ёлкина')
 const full=await post('hello',{name:'Зоя  Ёлкина',group:'999'})
 assert.equal(full.sid,byLast.sid)
 assert.equal(full.group,'1')
 assert.equal(full.first,'Зоя')
 const other=await post('hello',{name:'елкина'},randomUUID())
 assert.notEqual(other.sid,full.sid)
 const answer=await post('check',{task:'v3-1',code:'print("test-only")',answer:'1'},full.sid)
 assert.equal(answer.ok,true)
 assert.deepEqual((await post('hello',{name:'Елкина'})).solved,['v3-1'])
 assert.equal((await post('hello',{name:'Иней-Зима Мира'})).group,'Адаптация')
 const {students}=await (await request('/api/admin?data=1',{headers:{cookie}})).json()
 assert.equal(students.find(s=>s.sid===full.sid).group,'1')
 assert.ok(!students.some(s=>s.group==='999'||s.name==='Нетакого'))
})

test('имя без фамилии требует подтверждённую группу, одноимённые записи не смешиваются',async()=>{
 assert.deepEqual(await post('hello',{name:'Искра'}),{error:'need_group'})
 assert.deepEqual(await post('hello',{name:'Искра',hint:'2'}),{error:'missing'})
 const a=await post('hello',{name:'Искра',hint:'4'}),b=await post('hello',{name:'Искра',hint:'5'})
 assert.equal(a.group,'4')
 assert.equal(b.group,'5')
 assert.notEqual(a.sid,b.sid)
 const rows=await (await request('/api/admin?data=1',{headers:{cookie}})).json()
 assert.equal(rows.students.find(s=>s.sid===a.sid).name,'Искра —')
})
