import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync, readdirSync} from 'node:fs'
import {relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pbkdf2Sync, randomBytes, randomUUID} from 'node:crypto'
import {productionServer} from './hosting/server.mjs'
import {importStudents} from './hosting/lessons.mjs'
import levels from '../tasks.js'

const sets = JSON.parse(readFileSync(new URL('lesson-sets.json',import.meta.url)))
const students = sets.filter(s => [1,7,8].includes(s.variant))
function fixture() {
  return Object.fromEntries(students.flatMap(s => s.tasks).map(({id,fields}) => {
    const n = fields?.columns ? 2*(fields.rows || 1) : fields?.size || 1
    return [id,{answer:Array(n).fill('sample').join(' '),solution:[{text:'fixture'}]}]
  }))
}

async function start(t,basePath) {
  const app = productionServer({basePath})
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(() => new Promise(resolve => app.close(resolve)))
  return 'http://127.0.0.1:'+app.address().port
}

test('В переносимой сборке доступны все публичные файлы и варианты',async t => {
  const origin = await start(t,'/')
  const index = await (await fetch(origin+'/')).text()
  const assets = new Set(['inter.woff2','index.html'])
  for (const [,url] of index.matchAll(/(?:src|href)="([^"#?]+)/g)) assets.add(url)
  for (const dir of ['art','files']) {
    const root = fileURLToPath(new URL('../',import.meta.url))
    const files = readdirSync(new URL('../'+dir+'/',import.meta.url),{recursive:true,withFileTypes:true})
    for (const file of files) if (file.isFile()) {
      assets.add(relative(root,file.parentPath).replaceAll('\\','/')+'/'+file.name)
    }
  }
  for (const {variant,tasks} of sets) {
    assert.deepEqual(levels.find(l => l.variant === variant).set,tasks.map(q => q.id))
    for (const q of tasks) {
      for (const [,url] of q.files || []) assets.add(url)
      for (const [,url] of q.html.matchAll(/src="([^"]+)"/g)) assets.add(url)
    }
  }
  for (const url of assets) {
    const r = await fetch(origin+'/'+url,{method:'HEAD'})
    assert.equal(r.status,200,url)
    assert.ok(+r.headers.get('content-length') > 0,url)
    assert.ok(r.headers.has('content-type'),url)
  }
  const resp = await fetch(origin+'/tasks.js?v=1')
  assert.equal(await resp.text(),readFileSync(new URL('../tasks.js',import.meta.url),'utf8'))
  assert.equal((await fetch(origin+'/tasks.js',{headers:{'If-None-Match':resp.headers.get('etag')}})).status,304)
  for (const url of ['.git/config','.env','README.md','dev/schema.sql','dev/private/lesson-keys.json',
    'api/game.js','api/admin.js','files/%2e%2e/dev/build.mjs','api.php','package.json','dev/hosting/server.mjs']) {
    assert.equal((await fetch(origin+'/'+url)).status,404,url)
  }
  assert.equal((await fetch(origin+'/game.js',{method:'POST'})).status,405)
  assert.throws(() => productionServer({basePath:'//other'}))
})

test('Ученик и кабинет в /newyear/ работают по относительным адресам',async t => {
  const password = randomUUID(), salt = randomBytes(16)
  process.env.NY_TEACHER_AUTH = ['v1',salt.toString('hex'),pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex'),randomBytes(32).toString('hex')].join(':')
  process.env.NY_SERVER_KEY = randomUUID()
  process.env.NY_ROSTER_ENABLED = '1'
  process.env.NY_CLEARING_ENABLED = '1'
  globalThis.nyRpc = async name => {
    if (name === 'ny_solution') return null
    if (name === 'ny_clearing_ready') return true
    if (name === 'ny_clearing') return []
    if (name === 'ny_roster_status') return {groups:8,updated:new Date().toISOString()}
    if (name === 'ny_roster_match') return {ref:'fixture',group:'7',name:'Ученик Седьмой'}
    if (name === 'ny_hello') return {solved:[]}
    throw Error('unexpected RPC '+name)
  }
  t.after(() => { delete globalThis.nyRpc })
  const origin = await start(t,'/newyear/')
  const request = (path,options) => fetch(origin+'/newyear'+path,options)
  assert.equal((await fetch(origin+'/')).status,404)
  assert.equal((await request('?teacher')).url,origin+'/newyear/?teacher')
  assert.equal((await request('/admin/')).url,origin+'/newyear/admin')
  assert.equal((await request('/clearing.js?v=2')).status,200)
  assert.deepEqual(await (await request('/api/game?ready=1')).json(),{ready:true})
  assert.deepEqual(await (await request('/api/game?entry=1')).json(),{automatic:true})
  const student = await (await request('/api/game',{method:'POST',body:JSON.stringify({
    a:'hello', name:'Ученик Седьмой', group:'1', sid:randomUUID()
  })})).json()
  assert.equal(student.group,'7')
  assert.ok(student.viewPass)
  for (const q of ['data=1','keys=1','clearing=1&group=7']) {
    assert.equal((await request('/api/admin?'+q)).status,401)
  }
  const login = origin => request('/admin',{method:'POST',redirect:'manual',headers:{origin},body:new URLSearchParams({password})})
  assert.equal((await login('https://other.invalid')).status,403)
  const r = await login(origin)
  assert.equal(r.status,303)
  assert.equal(new URL(r.headers.get('location'),r.url).pathname,'/newyear/admin')
  assert.match(r.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/)
  const cookie = r.headers.get('set-cookie').split(';')[0]
  assert.match(await (await request('/admin',{headers:{cookie}})).text(),/id="openGrove"/)
  const grove = await request('/api/admin?clearing=1&group=7',{headers:{cookie}})
  assert.equal(grove.status,200)
  assert.match(grove.headers.get('cache-control'),/no-store/)
  assert.deepEqual((await grove.json()).trees,[])
})

test('Импорт 55 карточек не затрагивает кабинет и по умолчанию не обращается в сеть',async t => {
  const calls = []
  globalThis.nyRpc = async (name,args) => {
    calls.push(name)
    if (name === 'ny_seed') {
      assert.ok(args.p_rows.every(r => ['lesson-1','lesson-7','lesson-8'].includes(r.level)))
      return args.p_rows.length
    }
    return name === 'ny_exam_ready'
  }
  t.after(() => { delete globalThis.nyRpc })
  const keys = fixture()
  assert.equal(await importStudents(keys),55)
  await assert.rejects(importStudents(null,true))
  await assert.rejects(importStudents({...keys,extra:{}},true))
  const first = Object.keys(keys)[0]
  await assert.rejects(importStudents({...keys,[first]:{answer:'x',solution:[]}},true))
  assert.deepEqual(calls,[])
  assert.equal(await importStudents(keys,true),55)
  assert.deepEqual(calls,['ny_seed','ny_exam_ready','ny_exam_ready','ny_exam_ready'])
})
