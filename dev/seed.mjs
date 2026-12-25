// Заливает задачи, ответы и разборы в рабочую базу: node --env-file=<файл с NY_*> dev/seed.mjs
// Без папки dev/private не запускается, чтобы не затереть ответы.
import {rows as bank,closed,lessonClosed} from './build.mjs'
const {NY_SUPABASE_URL:url,NY_SUPABASE_KEY:key,NY_SERVER_KEY:secret}=process.env
const lesson=process.argv.includes('--lesson')
const rows=bank.filter(t=>t.level.startsWith('lesson-')===lesson)
if(!rows.length)throw Error('Нет заданий для загрузки')
if(lesson?!lessonClosed:!closed)throw Error('Нет закрытых ответов для выбранных заданий')
if(!url||!key||!secret)throw Error('Нужны NY_SUPABASE_URL, NY_SUPABASE_KEY и NY_SERVER_KEY')
const r=await fetch(url+'/rest/v1/rpc/ny_seed',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_key:secret,p_rows:rows})})
if(!r.ok)throw Error('Ошибка загрузки: '+r.status)
if(await r.json()!==rows.length)throw Error('Проверьте число обновлённых заданий')
console.log('Обновлено заданий:',rows.length)
