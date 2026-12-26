// Игра с базой и админкой на этом компьютере: npm install --prefix dev, потом node dev/serve.mjs [порт] [память]
// «память» — временная база для проверок, без неё данные лежат в dev/data.
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {randomBytes,pbkdf2Sync,createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {join,normalize,extname,sep} from 'node:path'
import {PGlite} from '@electric-sql/pglite'
import {rows} from './build.mjs'
import {demoGroups} from './demo-groups.mjs'
const here=fileURLToPath(new URL('.',import.meta.url)),root=join(here,'..')
const port=+process.argv[2]||8027,temp=process.argv[3]==='память'
const rosterDemo=temp&&process.argv[4]==='список'
const groveDemo=temp&&(process.argv[4]==='поляна'||rosterDemo)
if(rosterDemo)process.env.NY_ROSTER_ENABLED='1'
if(groveDemo){
 process.env.NY_CLEARING_ENABLED='1'
}
if(process.env.NY_DEMO_GROUPS==='1')globalThis.nyGroups=demoGroups
process.env.NY_SERVER_KEY='development-only-student-identities'
const db=new PGlite(temp?undefined:join(here,'data'))
await db.exec(readFileSync(join(here,'schema.sql'),'utf8'))
const secret='local-'+randomBytes(8).toString('hex')
await db.query("insert into ny_config values('server',$1) on conflict(key) do update set value=excluded.value",[createHash('sha256').update(secret).digest('hex')])
for(const r of rows)await db.query('insert into ny_tasks(id,level,pos,num,title,answer,solution) values($1,$2,$3,$4,$5,$6,$7) on conflict(id) do update set level=excluded.level,pos=excluded.pos,num=excluded.num,title=excluded.title,answer=excluded.answer,solution=excluded.solution',[r.id,r.level,r.pos,r.num,r.title,r.answer,JSON.stringify(r.solution)])
await db.query('delete from ny_tasks t where id<>all($1) and not exists(select 1 from ny_attempts a where a.task=t.id)',[rows.map(r=>r.id)])
if(groveDemo)await (await import('./demo-clearing.mjs')).demoClearing(db)
if(temp&&process.env.NY_ROSTER_ENABLED==='1'){
 const {sampleRoster}=await import('./demo-groups.mjs')
 await db.query('select ny_roster_replace($1,now())',[JSON.stringify(sampleRoster)])
}
globalThis.nyRpc=async(name,args)=>{
 const keys=['p_key',...Object.keys(args)]
 return (await db.query('select '+name+'('+keys.map((k,i)=>k+' => $'+(i+1)).join(',')+') r',[secret,...Object.values(args)])).rows[0].r
}
// Пароль админки создаётся один раз и лежит в папке ключей.
const file=process.env.NY_ADMIN_FILE||join(here,'private/admin.env')
if(!temp){
 mkdirSync(join(here,'private'),{recursive:true})
 if(!existsSync(file))writeFileSync(file,'# Пароль преподавателя в новогодней игре, страница /admin\nADMIN_PASSWORD='+randomBytes(9).toString('base64url')+'\n',{mode:0o600})
}
const password=temp?'test-local-only':/^ADMIN_PASSWORD=(.+)$/m.exec(readFileSync(file,'utf8'))[1].trim()
const salt=randomBytes(16)
process.env.HNC_TEACHER_AUTH=['v1',salt.toString('hex'),pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex'),randomBytes(32).toString('hex')].join(':')
const require=createRequire(join(root,'x.js')),game=require('./api/game.js'),admin=require('./api/admin.js')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.xlsx':'application/octet-stream','.ods':'application/octet-stream','.xls':'application/octet-stream','.zip':'application/zip'}
types['.doc']='application/msword'
createServer(async(req,res)=>{
 try{
  const pth=decodeURIComponent(new URL(req.url,'http://x').pathname).replaceAll('\\','/')
  let p=normalize(pth).split(sep).join('/')
  if(p==='/api/game')return await game(req,res)
  if(p==='/admin'||p==='/api/admin')return await admin(req,res)
  if(p.endsWith('/'))p+='index.html'
  const path=join(root,p);if(!types[extname(path)]||!path.startsWith(root+sep)||/^\/(?:api|dev|node_modules)\//i.test(p)||p.includes('/.'))throw 0
  const body=await readFile(path);res.writeHead(200,{'content-type':types[extname(path)],'cache-control':'no-store'});res.end(body)
 }catch(e){if(e?.message)console.error(e.message);if(!res.headersSent)res.writeHead(404);res.end('404')}
}).listen(port,'127.0.0.1',()=>console.log('Игра: http://127.0.0.1:'+port))
