// Заливает задачи, ответы и разборы в рабочую базу: node --env-file=<файл с NY_*> dev/seed.mjs
// Без папки dev/private не запускается, чтобы не затереть ответы.
import {rows,closed} from './build.mjs'
const {NY_SUPABASE_URL:url,NY_SUPABASE_KEY:key,NY_SERVER_KEY:secret}=process.env
if(!closed)throw Error('Нет dev/private с ответами')
if(!url||!key||!secret)throw Error('Нужны NY_SUPABASE_URL, NY_SUPABASE_KEY и NY_SERVER_KEY')
const r=await fetch(url+'/rest/v1/rpc/ny_seed',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_key:secret,p_rows:rows})})
console.log(r.status,await r.text())
