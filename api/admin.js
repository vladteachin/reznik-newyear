'use strict';
const {randomBytes, timingSafeEqual, createHmac, pbkdf2} = require('node:crypto');
const derive = require('node:util').promisify(pbkdf2);
const ttl = 8 * 60 * 60;
const rpc = require('./_rpc.js');
const clearing = require('./_clearing.js');
const groups = require('./_groups.js');

async function rosterLabel() {
  if (!groups.automatic()) return 'Группу выбирает ученик';
  try {
    const status = await rpc('ny_roster_status',{});
    if (status?.updated && Number.isInteger(status.groups) && status.groups>0 && status.groups<=8) {
      const updated = new Date(status.updated).toLocaleString('ru-RU',{
        day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Yekaterinburg'});
      return 'Вход по имени · Групп в списке '+status.groups+' из 8 · Обновлено '+updated+' (Екб)';
    }
  } catch {}
  return 'Вход по имени приостановлен. Проверьте загрузку списка групп.';
}
const clientIp = require('./_ip.js');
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
    res.setHeader('Location','admin');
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
    if (form?.action==='finales') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      if(!sessionExpiry(req.headers.cookie || '',key)) return page(401,'{"error":"login"}');
      if(form.confirm!=='yes'||req.headers['x-hnc-action']!=='finales') return page(400,'{"error":"confirm"}');
      try {
        const result=await rpc('ny_show_finales',{});
        return res.end(JSON.stringify({scheduled:result.scheduled}));
      }catch{ return page(503,'{"error":"unavailable"}'); }
    }
    if (form?.action==='party') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      if(!sessionExpiry(req.headers.cookie || '',key)) return page(401,'{"error":"login"}');
      if(!['yes','no'].includes(form.on)||req.headers['x-hnc-action']!=='party') return page(400,'{"error":"confirm"}');
      try { return res.end(JSON.stringify(await rpc('ny_show_party',{p_on:form.on==='yes'}))); }
      catch { return page(503,'{"error":"unavailable"}'); }
    }
    if (form?.action==='logout') return redirect('',0);
    if (!form || typeof form.password!=='string' || !form.password || form.password.length>256)
      return page(400,loginPage('Введите пароль.'));
    const ip=clientIp(req,(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim());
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
    if(/[?&](data|code|keys|clearing)=/.test(req.url)) return page(401,'{"error":"login"}');
    return page(200,loginPage(''));
  }
  const query=new URL(req.url,'http://x').searchParams;
  if(query.has('clearing')) {
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const group=query.get('group') || '';
    if(!await clearing.ready()) return page(403,'{"error":"disabled"}');
    if(!/^[1-8]$/.test(group) || query.getAll('group').length!==1) return page(400,'{"error":"group"}');
    try { return res.end(JSON.stringify({...await clearing.read(group),group,code:clearing.groupCode(group)})); }
    catch { return page(503,'{"error":"offline"}'); }
  }
  if(query.has('data') || query.has('code') || query.has('keys')) {
    res.setHeader('Content-Type','application/json; charset=utf-8');
    try {
      const data=query.has('keys') ? await rpc('ny_admin_keys',{}) : query.has('data') ? await rpc('ny_admin',{}) : await rpc('ny_admin_code',{p_sid:query.get('code'),p_task:query.get('task')});
      // Ставки со страницы рулетки. Если они не прочитались, аналитика всё равно открывается.
      if(query.has('data')) data.bets=await rpc('ny_bet',{p_voter:null,p_choice:''}).catch(()=>null);
      return res.end(JSON.stringify(data));
    } catch(e) {
      console.error('ny admin',e.message);
      res.statusCode=502;
      return res.end('{"error":"offline"}');
    }
  }
  const [roster,groveReady]=await Promise.all([rosterLabel(),clearing.ready()]);
  return page(200,dashboard.replace('EXPIRES_MS',String(expiry)).replace('ROSTER_LABEL',roster).replace('GROVE_ACTION',groveReady ? '<button id="openGrove" class="grove-action secondary">Поляны групп</button>' : ''));
};


function loginPage(error, disabled=false) {
  return String.raw`<!doctype html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Вход для преподавателя · Happy New Code</title>
<link rel="stylesheet" href="style.css">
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
<header><a href="./" class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path id="ray" d="M20 20V2 M14 6L20 12 26 6 M16 15L20 19 24 15"/><use href="#ray" transform="rotate(60 20 20)"/><use href="#ray" transform="rotate(120 20 20)"/><use href="#ray" transform="rotate(180 20 20)"/><use href="#ray" transform="rotate(240 20 20)"/><use href="#ray" transform="rotate(300 20 20)"/></svg><span>REZNIK <b>EDUCATION</b></span></a><a class="secondary" href="./">К игре</a></header>
<main><section>
<h1>Панель <em>преподавателя</em></h1>
<form method="post" action="admin">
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
<meta name="robots" content="noindex"><title>Аналитика · Happy New Code</title>
<link rel="stylesheet" href="style.css">
<style nonce="NONCE_VALUE">
body{background:radial-gradient(ellipse at 80% 0%,#12365d,transparent 65%),#071730}
main{width:94%;max-width:1500px;margin:3vh auto;display:block;padding:0}
h1{font-size:clamp(34px,4vw,56px);margin:0 0 6px}h2{font-size:22px;margin:34px 0 10px}
.final-tools,.final-buttons{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.final-control{display:grid;justify-items:end;gap:6px;max-width:100%}
#showFinales{display:inline-flex;align-items:center;gap:8px;color:var(--gold);border-color:#ffda8b80;background:#ffda8b0d;font-weight:600}
.grove-action:disabled,#showFinales:disabled{opacity:.68;cursor:default}
#showFinales:enabled:hover{background:#ffda8b20}
#partyStatus:empty{display:none}#partyStatus{color:#74f1b1;font-size:13px}#partyToggle{width:auto;padding:10px 18px;min-height:44px}
#finalStatus{color:var(--muted);font-size:13px;white-space:pre-wrap}
#finalPrompt{max-width:min(500px,92vw)}
#finalPrompt h2{margin-top:0;font:400 33px/1.1 Georgia,serif}
#finalCount{color:var(--gold)}
.final-buttons{margin-top:24px}
#confirmFinal{width:auto;padding:8px 18px;min-height:44px}
@media(max-width:820px){.final-control{justify-items:start}#finalPrompt{padding:20px}}
@media(max-width:600px){header{flex-wrap:wrap;gap:8px 14px}header nav{width:100%;flex-wrap:wrap;gap:8px 16px;justify-content:space-between}header nav a{white-space:nowrap}}
.roster-status{margin-top:5px;color:var(--muted);font-size:13px;line-height:1.55}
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
td button.reviewed{background:#453862;color:#efe4ff}
#pendingNames{margin-top:12px;color:#cde2fb}
#pendingNames summary{cursor:pointer;width:fit-content}
#pendingNames p{margin:8px 0;overflow-wrap:anywhere}
td button.ok{background:#105449;color:#bbffe6}td button.err{background:#612f40;color:#ffbaa8}
.now{outline:2px solid #ffcf79;outline-offset:2px}.on{color:#74f1b1}small{display:block;color:var(--muted)}
#feed{list-style:none;padding:0;margin:0;display:grid;gap:6px}
#feed button{display:flex;gap:14px;flex-wrap:wrap;width:100%;text-align:left;padding:10px 16px;border-radius:12px;background:#0c2342}
#feed .ok{color:#74f1b1}#feed .err{color:#ffbaa8}#feed time{color:var(--muted)}
dialog{max-width:min(900px,94vw);width:100%}dialog pre{background:#061226;border-radius:12px;padding:14px;overflow:auto;max-height:46vh;font:14px/1.5 ui-monospace,Menlo,monospace;white-space:pre;tab-size:4}
#tries b{white-space:pre-line;font-variant-numeric:tabular-nums}
#peek{position:fixed;z-index:5;width:min(560px,92vw);max-height:46vh;overflow:hidden;pointer-events:none;padding:12px 14px;border-radius:14px;background:#061226;border:1px solid var(--line);box-shadow:0 12px 34px #000a}
#peek pre{margin:8px 0 0;font:13px/1.45 ui-monospace,Menlo,monospace;white-space:pre;overflow:hidden;tab-size:4}
#shut{position:absolute;right:18px;top:18px}
</style><link rel="stylesheet" href="clearing.css?v=46"></head>
<body><header><a href="./" class="brand">REZNIK <b>EDUCATION</b></a><nav>GROVE_ACTION<a href="./?teacher&my">Мой вариант</a><a href="./?teacher&elka">Нарядить ёлку</a><a id="testLink" href="./?teacher">Проверить игру</a><form method="post" action="admin"><button name="action" value="logout" class="secondary">Выйти</button></form></nav></header>
<main><div class="final-tools">
 <div><h1>Аналитика</h1><div id="total" role="status">Загружаю…</div><div class="roster-status">ROSTER_LABEL</div><div id="bets" class="roster-status"></div></div>
 <div class="final-control">
  <button type="button" class="primary" disabled id="partyToggle" aria-describedby="partyStatus">Показать кнопку Нового года</button>
  <div id="partyStatus" role="status"></div>
  <button type="button" class="secondary" disabled id="showFinales" aria-describedby="finalStatus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3c0 6-2 8-8 9 6 1 8 3 8 9 1-6 3-8 8-9-5-1-7-3-8-9ZM19 2v6m-3-3h6m-2 12v4m-2-2h4"/></svg> Показать финалы</button>
  <div id="finalStatus" role="status">Проверяю доступность…</div>
 </div>
</div>
<dialog id="finalPrompt" aria-labelledby="finalTitle">
 <h2 id="finalTitle">Показать финалы?</h2>
 <p id="finalCount"></p>
 <p>Команда действует только для тех, кто ещё не видел финал. Дед Мороз появится после решения текущей задачи или просмотра готового кода. Ошибка не прервёт работу. Остальные задания можно дорешать позже.</p>
 <p>Команда действует на все группы, даже если в таблице выбран фильтр.</p>
 <div class="final-buttons"><button id="cancelFinal" class="secondary" autofocus>Отмена</button><button id="confirmFinal" class="primary">Показать финалы</button></div>
</dialog>
<div id="filters"><input id="query" type="search" placeholder="Фамилия или имя" aria-label="Поиск"><select id="group" aria-label="Группа"></select><select id="level" aria-label="Вариант"></select><button class="primary" id="csv">Скачать CSV</button></div>
<details id="pendingNames" hidden><summary></summary><p></p></details>
<div id="tables"></div><h2>Последние ответы</h2><ul id="feed"></ul></main>
<div id="peek" hidden></div>
<dialog id="work"><button id="shut" class="round" aria-label="Закрыть">×</button><div id="tries"></div></dialog>
<script src="decor.js?v=43"></script><script src="tree-painter.js?v=44"></script><script src="clearing.js?v=46"></script>
<script src="tasks.js?v=51"></script><script nonce="NONCE_VALUE">
// Вариант преподавателя (9) в таблицах учеников не нужен.
levels.splice(0,levels.length,...levels.filter(l=>l.variant<9))
const expires=EXPIRES_MS,$=q=>document.querySelector(q)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
function endSession(){document.body.hidden=true;location.replace('admin')}
if($('#openGrove'))$('#openGrove').onclick=()=>grove.openTeacher($('#group').value,endSession)
setTimeout(endSession,Math.max(0,expires-Date.now()))
addEventListener('pageshow',e=>{if(e.persisted)endSession()})
addEventListener('storage',e=>{if(e.key==='hnc-logout')endSession()})
$('header form').addEventListener('submit',()=>{try{localStorage.setItem('hnc-logout',String(Date.now()))}catch{}})
let data=null
$('#level').innerHTML='<option value="">Все варианты</option>'+levels.map(l=>'<option value="'+l.key+'">'+l.title+'</option>').join('')
const online=s=>new Date(data.now)-new Date(s.seen)<60000
const title=id=>{const t=data.tasks.find(t=>t.id===id);return t?t.title:id}
const shown=()=>data.students.filter(s=>s.name.toLowerCase().includes($('#query').value.trim().toLowerCase())&&(!$('#group').value||s.group===$('#group').value))
 .sort((a,b)=>a.group.localeCompare(b.group,'ru',{numeric:true})||a.name.localeCompare(b.name,'ru'))
// Список групп собирается из тех, кто уже вошёл.
function groups(){
 const box=$('#group'),old=box.value,all=[...new Set(data.students.map(s=>s.group))].sort((a,b)=>a.localeCompare(b,'ru',{numeric:true}))
 const html='<option value="">Все группы</option>'+all.map(g=>'<option value="'+esc(g)+'">'+(g==='Адаптация'?'Адаптация':'Группа '+esc(g||'не указана'))+'</option>').join('')
 if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html;box.value=all.includes(old)?old:''}
}
// С первого раза 1, после ошибки 0,5, открытый разбор 0.
const starsOf=r=>r?.ok?(r.tries>1?.5:1):0
const mine=(s,l)=>s.level===l.key||data.tasks.some(t=>t.level===l.key&&s.tasks[t.id])
let partyBusy=false
function drawParty(){
 const button=$('#partyToggle'),on=!!data?.party
 button.disabled=!data||partyBusy
 button.textContent=on?'Скрыть кнопку Нового года':'Показать кнопку Нового года'
 if(!partyBusy)$('#partyStatus').textContent=on?'Кнопка видна всем ученикам':''
}
$('#partyToggle').onclick=async()=>{
 const on=!data.party
 partyBusy=true;drawParty()
 try{
  const r=await fetch('api/admin',{method:'POST',headers:{'X-HNC-Action':'party'},body:new URLSearchParams({action:'party',on:on?'yes':'no'})})
  if(r.status===401)return endSession()
  if(!r.ok)throw 0
  data.party=(await r.json()).party
  partyBusy=false
 }catch{$('#partyStatus').textContent='Не получилось. Нажми ещё раз.';partyBusy=false;$('#partyToggle').disabled=false;return}
 drawParty()
}
let sending=false,finalMessage='',upTo=0
function drawFinalTools(){
 const f=data?.finales
 const btn=$('#showFinales'),status=$('#finalStatus')
 btn.disabled=sending||!f?.active
 if(sending){status.textContent='Отправляю…';return}
 if(Date.now()<upTo){status.textContent=finalMessage;return}
 status.textContent=f?('В игре без команды · '+f.active+'   /   Завершают · '+f.waiting+'   /   Начали финал · '+f.started):'Ожидает обновления базы игры'
}
$('#showFinales').onclick=()=>{
 if(!data?.finales?.active||sending)return
 $('#finalCount').textContent='Сейчас смогут получить команду · '+data.finales.active
 $('#finalPrompt').showModal()
}
$('#cancelFinal').onclick=()=>$('#finalPrompt').close()
$('#confirmFinal').onclick=async()=>{
 if(sending)return
 $('#finalPrompt').close()
 sending=true
 drawFinalTools()
 try{
  const r=await fetch('api/admin',{method:'POST',headers:{'X-HNC-Action':'finales'},body:new URLSearchParams({action:'finales',confirm:'yes'})})
  if(r.status===401)return endSession()
  if(!r.ok)throw Error('offline')
  const {scheduled}=await r.json()
  finalMessage=scheduled?'Получат поздравление после задачи · '+scheduled:'Новых участников в игре пока нет'
 }catch{finalMessage='Не удалось подтвердить отправку. Повтор не запустит финал дважды.'}
 finally{sending=false;upTo=Date.now()+6500;drawFinalTools()}
}
function draw(){
 if(!data)return
 drawFinalTools();drawParty()
 groups()
 const list=shown()
 const selected=levels.find(l=>l.key===$('#level').value)
 const group=$('#group').value
 const rehearsal=selected?.variant>=7?selected.variant:
  (/^[1-8]$/.test(group)&&(!selected||Number(group)<=6)?group:2)
 $('#testLink').href='./?teacher&group='+rehearsal
 $('#level').hidden=!levels.length
 $('#total').className='';$('#total').textContent='Всего '+data.students.length+', сейчас в игре '+data.students.filter(online).length
 const waiting=list.filter(s=>!Object.keys(s.tasks).length&&(!$('#level').value||s.level===$('#level').value))
 const pending=$('#pendingNames')
 pending.hidden=!waiting.length
 pending.querySelector('summary').textContent='Вошли без отправки ответа · '+waiting.length
 pending.querySelector('p').textContent=waiting.map(s=>s.name+' ('+s.group+')').join(' · ')
 $('#tables').innerHTML=levels.length?levels.filter(l=>!$('#level').value||l.key===$('#level').value).map(l=>{
  const tasks=data.tasks.filter(t=>t.level===l.key),rows=list.filter(s=>mine(s,l))
  return '<h2>'+esc(l.title)+'</h2><div class="table"><table><thead><tr><th>Ученик</th><th>Группа</th>'+tasks.map(t=>'<th title="'+esc(t.title)+', ответ '+esc(t.answer)+'">№'+esc(t.num)+'</th>').join('')+'<th>Звёзды</th></tr></thead><tbody>'+
   (rows.map(s=>'<tr><td>'+esc(s.name)+'<small class="'+(online(s)?'on':'')+'">'+(online(s)?'в игре':new Date(s.seen).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))+'</small></td><td>'+esc(s.group)+'</td>'+
    tasks.map(t=>{const r=s.tasks[t.id],now=online(s)&&s.task===t.id?' now':''
     return '<td>'+(r?'<button data-sid="'+s.sid+'" data-task="'+esc(t.id)+'" title="'+(r.revealed?'Открыто решение, 0 звёзд':'Последний ответ '+esc(r.last))+'" class="'+(r.revealed?'reviewed':r.ok?'ok':'err')+now+'">'+(r.revealed?'Разбор':r.tries)+'</button>':'<i class="'+now+'">–</i>')+'</td>'}).join('')+
    '<td>'+String(tasks.reduce((n,t)=>n+starsOf(s.tasks[t.id]),0)).replace('.',',')+'<small>решено '+tasks.filter(t=>s.tasks[t.id]?.ok).length+' из '+tasks.length+'</small></td></tr>').join('')||'<tr><td colspan="'+(tasks.length+3)+'">Пока никого</td></tr>')+'</tbody></table></div>'
 }).join('')
  :'<p>Комплекты для групп ещё не загружены. В режиме «Проверить игру» можно проверить механику на примерах без записи результатов.</p>'
 $('#feed').innerHTML=data.feed.filter(f=>!$('#group').value||f.group===$('#group').value).map(f=>{
  return '<li><button data-sid="'+f.sid+'" data-task="'+esc(f.task)+'"><time>'+new Date(f.at).toLocaleTimeString('ru')+'</time><b>'+esc(f.name)+'</b><span>группа '+esc(f.group)+'</span><span>'+esc(title(f.task))+'</span><span class="'+(f.ok?'ok':'err')+'">'+esc(f.answer)+(f.ok?' верно':' мимо')+'</span></button></li>'}).join('')||'<li>Ответов ещё нет</li>'
}
document.querySelector('main').onclick=async e=>{
 const b=e.target.closest('[data-sid]');if(!b||!b.dataset.sid)return
 hidePeek()
 const {sid,task}=b.dataset,name=data.students.find(s=>s.sid===sid)?.name
 $('#tries').innerHTML='<h2>'+esc(name)+'</h2><p>'+esc(title(task))+'</p><p id="wait">Загружаю…</p>';$('#work').showModal()
 try{
  const r=await fetch('api/admin?code='+sid+'&task='+encodeURIComponent(task));if(!r.ok)throw 0
  $('#wait').outerHTML=(await r.json()).map(a=>'<p><b>'+esc(a.answer)+'</b> '+(a.ok?'верно':'неверно')+', '+new Date(a.at).toLocaleString('ru')+'</p>'+(a.code.trim()?'<pre>'+esc(a.code)+'</pre>':'<p>Без кода</p>')).join('')
 }catch{$('#wait').textContent='Не загрузилось, попробуй ещё раз.'}
}
// При наведении виден код последней попытки, по клику открываются все.
let peekTimer=0,peekKey=''
const hidePeek=()=>{clearTimeout(peekTimer);peekKey='';$('#peek').hidden=true}
document.querySelector('main').addEventListener('pointerover',e=>{
 if(e.pointerType==='touch')return
 const b=e.target.closest('[data-sid]')
 if(!b?.dataset.sid)return hidePeek()
 const {sid,task}=b.dataset,key=sid+task,{clientX:x,clientY:y}=e
 if(key===peekKey)return
 hidePeek();peekKey=key
 peekTimer=setTimeout(async()=>{
  try{
   const r=await fetch('api/admin?code='+sid+'&task='+encodeURIComponent(task));if(!r.ok)return
   const [last]=await r.json();if(!last||key!==peekKey)return
   const box=$('#peek');box.innerHTML='<b>'+esc(last.answer)+'</b> '+(last.ok?'верно':'неверно')+(last.code.trim()?'<pre>'+esc(last.code)+'</pre>':' · без кода')
   box.hidden=false
   box.style.left=Math.max(8,Math.min(x+14,innerWidth-box.offsetWidth-8))+'px'
   box.style.top=(y+18+box.offsetHeight>innerHeight?Math.max(8,y-box.offsetHeight-14):y+18)+'px'
  }catch{}
 },250)
})
document.querySelector('main').addEventListener('pointerleave',hidePeek)
addEventListener('scroll',hidePeek,true)
$('#shut').onclick=()=>$('#work').close()
$('#query').oninput=$('#level').onchange=$('#group').onchange=draw
async function load(){
 if(!document.hidden&&!grove.isOpen())try{
  const r=await fetch('api/admin?data=1');if(r.status===401)return endSession()
  if(!r.ok)throw 0
  data=await r.json();draw()
  const {yes=0,no=0}=data.bets||{},all=yes+no,share=n=>Math.round(n*100/all)+'% ('+n+')'
  $('#bets').textContent=all?'Ставки, будет ли ЕГЭ 2027 самым сложным: да '+share(yes)+', нет '+share(no):''
 }catch{$('#total').className='lost';$('#total').textContent='Нет связи с базой. Пробую снова.'}
 setTimeout(load,3000)
}
load();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()>=expires)endSession()})
function resultRows(list){
 const chosen=$('#level').value
 const header=['Ученик','Группа','Вариант','Номер ЕГЭ','Задача','Попыток','Решено','Последний ответ','Звёзды','Статус','Последний вход','Последняя активность','Сверить имя']
 const names=new Map()
 const tag=s=>s.group+'|'+s.name.toLowerCase().replaceAll('ё','е')
 for(const s of data.students)names.set(tag(s),(names.get(tag(s))||0)+1)
 const rows=[header]
 for(const s of list){
  const suffix=[s.entered||'',s.seen,names.get(tag(s))>1?'Да':'']
  const tasks=data.tasks.filter(t=>(!chosen||chosen===t.level)&&s.tasks[t.id])
  if(!tasks.length){
   if(chosen&&s.level!==chosen)continue
   rows.push([s.name,s.group,levels.find(l=>l.key===s.level)?.title||'','','',0,'нет','',0,'Без попыток',...suffix])
  }
  for(const t of tasks){
   const r=s.tasks[t.id]
   rows.push([s.name,s.group,levels.find(l=>l.key===t.level)?.title||t.level,t.num,t.title,r.tries,r.ok?'да':'нет',r.last,
    String(starsOf(r)).replace('.',','),r.ok?(r.tries>1?'После ошибки':'С первого раза'):r.revealed?'Открыто решение':'Есть попытки',...suffix])
  }
 }
 return rows
}
$('#csv').onclick=()=>{
 if(!data)return
 const cell=v=>{v=String(v??'');return '"'+(/^[=+@\-\t]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'}
 const rows=resultRows(shown())
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='новогодняя-игра.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script></body></html>`;
