import {before,after} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'
export function localServer(verified,automatic=false) {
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
  child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),String(port),'память'],{stdio:['ignore','pipe','inherit'],env:{...process.env,NY_DEMO_GROUPS:verified?'1':'0',NY_ROSTER_ENABLED:automatic?'1':'0',NY_CLEARING_ENABLED:'1'}})
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server exited')})])
  url='http://127.0.0.1:'+port
  const r=await request('/admin',{method:'POST',redirect:'manual',body:new URLSearchParams({password:'test-local-only'})})
  assert.equal(r.status,303)
  cookie=r.headers.get('set-cookie').split(';')[0]
 },{timeout:30000})
 after(()=>child?.kill())
 return {post,device,request,admin:(path,options={})=>request(path,{...options,headers:{...options.headers,cookie}})}
}
