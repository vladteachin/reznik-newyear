'use strict';
const {randomBytes, timingSafeEqual, createHmac, pbkdf2} = require('node:crypto');
const derive = require('node:util').promisify(pbkdf2);
const ttl = 8 * 60 * 60;
const roster = require('./_groups.js');
const rpc = require('./_rpc.js');
const cookie = '__Host-hnc-teacher';
const cookieFlags = '; Path=/; HttpOnly; Secure; SameSite=Strict';
const attempts = new Map();

// Limit repeated failures on each warm instance, without storing passwords.
function throttled(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.until <= now) {
    if (attempts.size >= 2048) attempts.delete(attempts.keys().next().value);
    attempts.set(ip, {count:1, until:now+60000});
    return false;
  }
  return ++entry.count > 6;
}

function signature(payload, key) {
  return createHmac('sha256',key).update(payload).digest('hex');
}
function sessionExpiry(header, key) {
  const value = header.split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1);
  if (!value || !/^\d{13}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(value)) return 0;
  const [expires,id,mac] = value.split('.');
  if (Number(expires) <= Date.now()) return 0;
  return timingSafeEqual(Buffer.from(mac),Buffer.from(signature(expires+'.'+id,key))) ? Number(expires) : 0;
}
async function readForm(req) {
  const type = (req.headers['content-type']||'').split(';')[0].trim();
  if (type !== 'application/x-www-form-urlencoded' || Number(req.headers['content-length'])>4096) return null;
  let body = req.body;
  if (body === undefined) {
    body='';
    for await (const chunk of req) {
      body+=chunk;
      if (body.length>4096) return null;
    }
  }
  if (typeof body==='string' || Buffer.isBuffer(body)) {
    const params=new URLSearchParams(String(body));
    if (params.getAll('password').length>1) return null;
    return Object.fromEntries(params);
  }
  return body;
}

module.exports = async function admin(req,res) {
  const nonce=randomBytes(18).toString('base64');
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('Vercel-CDN-Cache-Control','no-store');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'nonce-"+nonce+"'; style-src 'self' 'nonce-"+nonce+"'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
  function page(status,html) {
    res.statusCode=status;
    res.end(req.method==='HEAD' ? undefined : html.replaceAll('NONCE_VALUE',nonce));
  }
  function redirect(token,age) {
    res.setHeader('Set-Cookie',cookie+'='+token+cookieFlags+'; Max-Age='+age);
    res.setHeader('Location','/admin');
    res.statusCode=303;
    res.end();
  }
  // Подходит любой из двух паролей: новый (NY_) или заданный раньше (HNC_).
  const configs=[process.env.NY_TEACHER_AUTH,process.env.HNC_TEACHER_AUTH].map(v=>(v||'').trim())
    .filter(v=>/^v1:[a-f0-9]{32}:[a-f0-9]{64}:[a-f0-9]{64}$/.test(v)).map(v=>v.split(':'));
  if (!configs.length)
    return page(503,loginPage('Вход временно недоступен. Попробуйте позже.',true));
  const key=configs[0][3];
  if (req.method==='POST') {
    const origin=req.headers.origin;
    const host=req.headers.host;
    if (!host || (origin && origin!=='https://'+host && !(/^(127\.0\.0\.1|localhost):/.test(host) && origin==='http://'+host)) ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
      return page(403,'Запрос отклонён.');
    const form=await readForm(req);
    if (form?.action==='logout') return redirect('',0);
    if (!form || typeof form.password!=='string' || !form.password || form.password.length>256)
      return page(400,loginPage('Введите пароль.'));
    const ip=(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
    if (throttled(ip)) {
      res.setHeader('Retry-After','60');
      return page(429,loginPage('Слишком много попыток. Попробуйте через минуту.'));
    }
    let good=false;
    for (const [,salt,digest] of configs) {
      const hash=await derive(form.password,Buffer.from(salt,'hex'),600000,32,'sha256');
      if (timingSafeEqual(hash,Buffer.from(digest,'hex'))) good=true;
    }
    if (!good) return page(401,loginPage('Неверный пароль. Попробуйте ещё раз.'));
    attempts.delete(ip);
    const payload=(Date.now()+ttl*1000)+'.'+randomBytes(16).toString('hex');
    return redirect(payload+'.'+signature(payload,key),ttl);
  }
  if (!['GET','HEAD'].includes(req.method)) {
    res.setHeader('Allow','GET, HEAD, POST');
    return page(405,'Метод не поддерживается.');
  }
  const expiry=sessionExpiry(req.headers.cookie || '',key);
  if(!expiry) {
    if(/[?&](data|code|keys|groups)=/.test(req.url)) return page(401,'{"error":"login"}');
    return page(200,loginPage(''));
  }
  const query=new URL(req.url,'http://x').searchParams;
  if(query.has('groups') || query.has('data') || query.has('code') || query.has('keys')) {
    res.setHeader('Content-Type','application/json; charset=utf-8');
    try {
      const data=query.has('groups') ? await roster.status() : query.has('keys') ? await rpc('ny_admin_keys',{}) : query.has('data') ? await rpc('ny_admin',{}) : await rpc('ny_admin_code',{p_sid:query.get('code'),p_task:query.get('task')});
      return res.end(JSON.stringify(data));
    } catch(e) {
      console.error('ny admin',query.has('groups') ? 'groups unavailable' : e.message);
      res.statusCode=502;
      return res.end('{"error":"offline"}');
    }
  }
  return page(200,dashboard.replace('EXPIRES_MS',String(expiry)));
};


function loginPage(error, disabled=false) {
  return String.raw`<!doctype html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Вход для преподавателя · Happy New Code</title>
<link rel="stylesheet" href="/style.css">
<style nonce="NONCE_VALUE">
body{background:#071730 url(/art/village.webp) center bottom/cover fixed}
main{max-width:1530px;width:82%;margin:auto;padding:5vh 0 12vh}
section{width:min(420px,100%)}
h1{font-size:clamp(54px,5.3vw,94px);line-height:1.04;margin:22px 0 34px}
h1 em{margin-top:5px}
.field input{padding:0 56px 0 18px}
#toggle{position:absolute;right:5px;width:44px;height:44px;display:grid;place-items:center;color:#c1d5e9;border-radius:10px}
#toggle:hover{color:var(--gold)}
#toggle svg{position:static}
.primary{margin-top:16px}
#warning:empty{display:none}
@media(max-width:799px){
 .land{height:100%;top:0;opacity:.5}.land:after{background:linear-gradient(180deg,#07173066,#071730ed 68%)}
 main{width:90%;padding:20px 0 60px}section{margin:auto}
 h1{font-size:clamp(40px,10.5vw,60px);margin:18px 0 26px}h1 em{display:block}
 .secondary{font-size:14px;padding:8px 14px}
}
</style>
</head>
<body>
<header><a href="/" class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path id="ray" d="M20 20V2 M14 6L20 12 26 6 M16 15L20 19 24 15"/><use href="#ray" transform="rotate(60 20 20)"/><use href="#ray" transform="rotate(120 20 20)"/><use href="#ray" transform="rotate(180 20 20)"/><use href="#ray" transform="rotate(240 20 20)"/><use href="#ray" transform="rotate(300 20 20)"/></svg><span>REZNIK <b>EDUCATION</b></span></a><a class="secondary" href="/">К игре</a></header>
<main><section>
<h1>Панель <em>преподавателя</em></h1>
<form method="post" action="/admin">
<label for="password">Пароль</label>
<div class="field"><input type="password" id="password" name="password" maxlength="256" autocomplete="current-password" required aria-describedby="warning" placeholder="Введите пароль" DISABLED_FLAG>
<button type="button" id="toggle" aria-label="Показать пароль" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
<div role="alert" id="warning">ERROR_TEXT</div>
<button class="primary" type="submit" DISABLED_FLAG>Войти в панель <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12H21M14 5L21 12L14 19"/></svg></button>
</form>
</section></main>
<script nonce="NONCE_VALUE">
const field=document.getElementById('password'), toggle=document.getElementById('toggle');
toggle.onclick=()=>{
 const show=field.type==='password';
 field.type=show?'text':'password';
 toggle.setAttribute('aria-pressed',String(show));
 toggle.setAttribute('aria-label',show?'Скрыть пароль':'Показать пароль');
 field.focus();
};
</script></body></html>`.replace("ERROR_TEXT",error).replaceAll("DISABLED_FLAG",disabled?"disabled":"");
}

const dashboard = String.raw`<!doctype html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Кто что решает · Happy New Code</title>
<link rel="stylesheet" href="/style.css">
<style nonce="NONCE_VALUE">
body{background:radial-gradient(ellipse at 80% 0%,#12365d,transparent 65%),#071730}
main{width:94%;max-width:1500px;margin:3vh auto;display:block;padding:0}
h1{font-size:clamp(34px,4vw,56px);margin:0 0 6px}h2{font-size:22px;margin:34px 0 10px}
#total{color:var(--gold);min-height:1.5em}#total.lost{color:#ffbaa8}
#filters{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}
#filters>*{height:46px;width:auto;flex:1;min-width:150px}#filters select{background:#112948}
#filters button{max-width:180px;white-space:nowrap;font-size:15px}
.table{overflow:auto;border-radius:16px;border:1px solid var(--line)}
table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:center;background:#091d39}
th,td{padding:12px 10px;border-bottom:1px solid #ffffff17}
th{background:#102847;font-weight:530;font-size:14px;color:#cde2fb}
td:first-child,th:first-child{text-align:left;padding-left:20px;position:sticky;left:0;background:#0c2342}
td button,td i{display:inline-grid;font-style:normal;min-width:34px;height:34px;padding:0 7px;border-radius:9px;place-items:center;background:#162f50;color:#abc1dd}
td button.ok{background:#105449;color:#bbffe6}td button.err{background:#612f40;color:#ffbaa8}
.now{outline:2px solid #ffcf79;outline-offset:2px}.on{color:#74f1b1}small{display:block;color:var(--muted)}
#feed{list-style:none;padding:0;margin:0;display:grid;gap:6px}
#feed button{display:flex;gap:14px;flex-wrap:wrap;width:100%;text-align:left;padding:10px 16px;border-radius:12px;background:#0c2342}
#feed .ok{color:#74f1b1}#feed .err{color:#ffbaa8}#feed time{color:var(--muted)}
dialog{max-width:min(900px,94vw);width:100%}dialog pre{background:#061226;border-radius:12px;padding:14px;overflow:auto;max-height:46vh;font:14px/1.5 ui-monospace,Menlo,monospace;white-space:pre;tab-size:4}
#roster{margin:16px 0;color:var(--muted)}#roster summary{cursor:pointer;color:var(--gold)}#roster p{margin:8px 0 0;line-height:1.55}
#shut{position:absolute;right:18px;top:18px}
</style></head>
<body><header><a href="/" class="brand">REZNIK <b>EDUCATION</b></a><nav><a href="/?teacher">Проверить игру</a><form method="post" action="/admin"><button name="action" value="logout" class="secondary">Выйти</button></form></nav></header>
<main><h1>Кто что решает</h1><div id="total" role="status">Загружаю…</div>
<details id="roster"><summary>Группы из аналитики</summary><p role="status"></p></details>
<div id="filters"><input id="query" type="search" placeholder="Фамилия или имя" aria-label="Поиск"><select id="group" aria-label="Группа"></select><select id="level" aria-label="Уровень"></select><button class="primary" id="csv">Скачать CSV</button></div>
<div id="tables"></div><h2>Последние ответы</h2><ul id="feed"></ul></main>
<dialog id="work"><button id="shut" class="round" aria-label="Закрыть">×</button><div id="tries"></div></dialog>
<script src="/tasks.js"></script><script nonce="NONCE_VALUE">
const expires=EXPIRES_MS,$=q=>document.querySelector(q)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
function endSession(){document.body.hidden=true;location.replace('/admin')}
setTimeout(endSession,Math.max(0,expires-Date.now()))
addEventListener('pageshow',e=>{if(e.persisted)endSession()})
addEventListener('storage',e=>{if(e.key==='hnc-logout')endSession()})
$('header form').addEventListener('submit',()=>{try{localStorage.setItem('hnc-logout',String(Date.now()))}catch{}})
let data=null
$('#level').innerHTML='<option value="">Все уровни</option>'+levels.map(l=>'<option value="'+l.key+'">'+l.title+'</option>').join('')
const online=s=>new Date(data.now)-new Date(s.seen)<60000
const title=id=>{const t=data.tasks.find(t=>t.id===id);return t?t.title:id}
const shown=()=>data.students.filter(s=>s.name.toLowerCase().includes($('#query').value.trim().toLowerCase())&&(!$('#group').value||s.group===$('#group').value))
 .sort((a,b)=>a.group.localeCompare(b.group,'ru',{numeric:true})||a.name.localeCompare(b.name,'ru'))
// Список групп собирается из тех, кто уже вошёл.
function groups(){
 const box=$('#group'),old=box.value,all=[...new Set(data.students.map(s=>s.group))].sort((a,b)=>a.localeCompare(b,'ru',{numeric:true}))
 const html='<option value="">Все группы</option>'+all.map(g=>'<option value="'+esc(g)+'">Группа '+esc(g||'не указана')+'</option>').join('')
 if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html;box.value=all.includes(old)?old:''}
}
const mine=(s,l)=>s.level===l.key||data.tasks.some(t=>t.level===l.key&&s.tasks[t.id])
function draw(){
 if(!data)return
 groups()
 const list=shown()
 $('#total').className='';$('#total').textContent='Всего '+data.students.length+', сейчас в игре '+data.students.filter(online).length
 $('#tables').innerHTML=levels.filter(l=>!$('#level').value||l.key===$('#level').value).map(l=>{
  const tasks=data.tasks.filter(t=>t.level===l.key),rows=list.filter(s=>mine(s,l))
  return '<h2>'+l.title+'</h2><div class="table"><table><thead><tr><th>Ученик</th><th>Группа</th>'+tasks.map(t=>'<th title="'+esc(t.title)+', ответ '+esc(t.answer)+'">№'+t.num+'</th>').join('')+'<th>Решено</th></tr></thead><tbody>'+
   (rows.map(s=>'<tr><td>'+esc(s.name)+'<small class="'+(online(s)?'on':'')+'">'+(online(s)?'в игре':'был '+new Date(s.seen).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))+'</small></td><td>'+esc(s.group)+'</td>'+
    tasks.map(t=>{const r=s.tasks[t.id],now=online(s)&&s.task===t.id?' now':''
     return '<td>'+(r?'<button data-sid="'+s.sid+'" data-task="'+esc(t.id)+'" title="Последний ответ '+esc(r.last)+'" class="'+(r.ok?'ok':'err')+now+'">'+r.tries+'</button>':'<i class="'+now+'">–</i>')+'</td>'}).join('')+
    '<td>'+tasks.filter(t=>s.tasks[t.id]?.ok).length+' из '+tasks.length+'</td></tr>').join('')||'<tr><td colspan="'+(tasks.length+3)+'">Пока никого</td></tr>')+'</tbody></table></div>'
 }).join('')
 $('#feed').innerHTML=data.feed.filter(f=>!$('#group').value||f.group===$('#group').value).map(f=>{
  return '<li><button data-sid="'+f.sid+'" data-task="'+esc(f.task)+'"><time>'+new Date(f.at).toLocaleTimeString('ru')+'</time><b>'+esc(f.name)+'</b><span>группа '+esc(f.group)+'</span><span>'+esc(title(f.task))+'</span><span class="'+(f.ok?'ok':'err')+'">'+esc(f.answer)+(f.ok?' верно':' мимо')+'</span></button></li>'}).join('')||'<li>Ответов ещё нет</li>'
}
document.querySelector('main').onclick=async e=>{
 const b=e.target.closest('[data-sid]');if(!b||!b.dataset.sid)return
 const {sid,task}=b.dataset,name=data.students.find(s=>s.sid===sid)?.name
 $('#tries').innerHTML='<h2>'+esc(name)+'</h2><p>'+esc(title(task))+'</p><p id="wait">Загружаю…</p>';$('#work').showModal()
 try{
  const r=await fetch('/api/admin?code='+sid+'&task='+encodeURIComponent(task));if(!r.ok)throw 0
  $('#wait').outerHTML=(await r.json()).map(a=>'<p><b>'+esc(a.answer)+'</b> '+(a.ok?'верно':'мимо')+', '+new Date(a.at).toLocaleString('ru')+'</p><pre>'+esc(a.code)+'</pre>').join('')
 }catch{$('#wait').textContent='Не загрузилось, попробуй ещё раз.'}
}
$('#shut').onclick=()=>$('#work').close()
$('#query').oninput=$('#level').onchange=$('#group').onchange=draw
$('#roster').ontoggle=async()=>{
 if(!$('#roster').open)return
 const note=$('#roster p')
 note.textContent='Сверяю группы…'
 try{
  const r=await fetch('/api/admin?groups=1')
  if(r.status===401)return endSession()
  if(!r.ok)throw 0
  const {groups,total}=await r.json()
  const entries=Object.entries(groups).sort(([a],[b])=>a.localeCompare(b,'ru',{numeric:true}))
  const missing=total-entries.reduce((sum,[,n])=>sum+n,0)
  note.textContent=entries.map(([g,n])=>(/^\d+$/.test(g)?'Группа '+g:g)+' — '+n).join(' · ')+
   (missing?' · Без полного имени или группы — '+missing:'')
 }catch{note.textContent='Не удалось связаться с аналитикой. Открой раздел ещё раз.'}
}
async function load(){
 if(!document.hidden)try{
  const r=await fetch('/api/admin?data=1');if(r.status===401)return endSession()
  if(!r.ok)throw 0
  data=await r.json();draw()
 }catch{$('#total').className='lost';$('#total').textContent='Нет связи с базой. Пробую снова.'}
 setTimeout(load,3000)
}
load();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()>=expires)endSession()})
$('#csv').onclick=()=>{
 if(!data)return
 const cell=v=>{v=String(v??'');return '"'+(/^[=+@\-\t]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'}
 const rows=[['Ученик','Группа','Уровень','Номер ЕГЭ','Задача','Попыток','Решено','Последний ответ'],...shown().flatMap(s=>data.tasks.filter(t=>s.tasks[t.id]).map(t=>{const r=s.tasks[t.id];return [s.name,s.group,levels.find(l=>l.key===t.level)?.title,t.num,t.title,r.tries,r.ok?'да':'нет',r.last]}))]
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='новогодняя-игра.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script></body></html>`;
