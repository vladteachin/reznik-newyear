'use strict';
const {randomBytes, timingSafeEqual, createHmac, pbkdf2} = require('node:crypto');
const derive = require('node:util').promisify(pbkdf2);
const ttl = 8 * 60 * 60;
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
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'nonce-"+nonce+"'; style-src 'self' 'nonce-"+nonce+"'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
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
  const config=(process.env.HNC_TEACHER_AUTH||'').trim();
  if (!/^v1:[a-f0-9]{32}:[a-f0-9]{64}:[a-f0-9]{64}$/.test(config))
    return page(503,loginPage('Вход временно недоступен. Попробуйте позже.',true));
  const [,salt,digest,key]=config.split(':');
  if (req.method==='POST') {
    const origin=req.headers.origin;
    const host=req.headers.host;
    if (!host || (origin && origin!=='https://'+host && !(host.startsWith('127.0.0.1:') && origin==='http://'+host)) ||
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
    const hash=await derive(form.password,Buffer.from(salt,'hex'),600000,32,'sha256');
    if (!timingSafeEqual(hash,Buffer.from(digest,'hex'))) return page(401,loginPage('Неверный пароль. Попробуйте ещё раз.'));
    attempts.delete(ip);
    const payload=(Date.now()+ttl*1000)+'.'+randomBytes(16).toString('hex');
    return redirect(payload+'.'+signature(payload,key),ttl);
  }
  if (!['GET','HEAD'].includes(req.method)) {
    res.setHeader('Allow','GET, HEAD, POST');
    return page(405,'Метод не поддерживается.');
  }
  const expiry=sessionExpiry(req.headers.cookie || '',key);
  if(!expiry) return page(200,loginPage(''));
  return page(200,dashboard.replace('EXPIRES_MS',String(expiry)));
};


function loginPage(error, disabled=false) {
  return String.raw`<!doctype html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Вход для преподавателя · Happy New Code</title>
<link rel="stylesheet" href="/style.css">
<style nonce="NONCE_VALUE">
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
<script src="/winter.js" defer></script></head>
<body>
<div class="land" aria-hidden="true"><canvas id="scene"></canvas><canvas id="air"></canvas></div>
<header><a href="/" class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path id="ray" d="M20 20V2 M14 6L20 12 26 6 M16 15L20 19 24 15"/><use href="#ray" transform="rotate(60 20 20)"/><use href="#ray" transform="rotate(120 20 20)"/><use href="#ray" transform="rotate(180 20 20)"/><use href="#ray" transform="rotate(240 20 20)"/><use href="#ray" transform="rotate(300 20 20)"/></svg><span>REZNIK <b>EDUCATION</b></span></a><a class="secondary" href="/">К игре →</a></header>
<main><section>
<div class="kicker"><i>✦</i><span lang="en" translate="no">Happy New Code</span></div>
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
<meta name="robots" content="noindex"><title>Ход урока · Happy New Code · Reznik Education</title>
<link rel="stylesheet" href="/style.css">
<style nonce="NONCE_VALUE">
body{background:radial-gradient(ellipse at 80% 0%,#12365d,transparent 65%),#071730}
main{width:90%;max-width:1180px;margin:6vh auto}
h1{font-size:clamp(44px,6vw,80px)}
#filters{display:flex;flex-wrap:wrap;gap:12px;margin:30px 0 18px}
#filters>*{height:46px;width:auto;flex:1}
#filters select{background:#112948}
#filters button{max-width:180px;white-space:nowrap;font-size:15px}
.table{overflow:auto;border-radius:16px;border:1px solid var(--line);margin:18px 0}
table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:center;background:#091d39}
th,td{padding:18px 12px;border-bottom:1px solid #ffffff17}
th{background:#102847;font-weight:530;font-size:14px;color:#cde2fb}
td:first-child,th:first-child{text-align:left;padding-left:22px}
td span,.legend span{display:inline-grid;width:34px;height:34px;border-radius:9px;place-items:center;background:#162f50;color:#abc1dd}
span.ok{background:#105449;color:#bbffe6}span.err{background:#612f40;color:#ffbaa8}
span.now{outline:2px solid #ffcf79;outline-offset:2px}
.legend{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;color:#c1d5e9}.legend span{margin-right:8px}
#total{color:var(--gold)}.on{color:#74f1b1}small{display:block;color:var(--muted)}
@media(max-width:799px){main{margin:3vh auto}#filters>*{min-width:120px}#filters button{max-width:100%}}
@media(max-width:540px){nav{gap:9px}.secondary{padding:7px 12px}.brand{display:block}.legend{gap:8px}.kicker:after{display:none}#filters button{flex-basis:100%}}
</style></head>
<body><header><a href="/" class="brand">REZNIK <b>EDUCATION</b></a><nav><a href="/">К игре →</a><form method="post" action="/admin"><button name="action" value="logout" class="secondary">Выйти</button></form></nav></header>
<main><div class="kicker">✦ <span lang="en" translate="no">Happy New Code</span></div><h1>Ход урока</h1>
<p>Деморежим. Здесь видны только игры, открытые в этом браузере на этом устройстве.</p>
<div id="filters"><input id="query" type="search" placeholder="Поиск по имени" aria-label="Поиск по имени"><select id="group" aria-label="Группа"><option value="">Все группы</option><option>А</option><option>Б</option></select><button class="primary" id="csv">Скачать CSV ↓</button></div>
<div id="total"></div><div class="table"><table><thead><tr><th>Ученик</th><th>Группа</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>Решено</th></tr></thead><tbody></tbody></table></div>
<div class="legend"><div><span class="ok">2</span>Решено за 2 попытки</div><div><span class="err">1</span>Пока неверно</div><div><span class="now">·</span>Открыто сейчас</div><div><span>–</span>Нет попыток</div></div>
</main><script src="/data.js"></script><script nonce="NONCE_VALUE">
const expires=EXPIRES_MS
function endSession(){document.body.hidden=true;location.replace('/admin')}
setTimeout(endSession,Math.max(0,expires-Date.now()))
window.addEventListener('pageshow',e=>{if(e.persisted)endSession()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()>=expires)endSession()})
window.addEventListener('storage',e=>{if(e.key==='hnc-logout')endSession()})
document.querySelector('header form').addEventListener('submit',()=>{try{localStorage.setItem('hnc-logout',String(Date.now()))}catch{}})
const query=document.querySelector('#query'),group=document.querySelector('#group')
function list(){return demo.filter(p=>(!group.value||group.value===p.group)&&p.name.toLowerCase().includes(query.value.toLowerCase().trim())).map(p=>({...read(p.id),...p}))}
const online=p=>p.active&&Date.now()-p.last<120000
function draw(){
 const players=list()
 document.querySelector('#total').textContent='Учеников в списке — '+players.length+'   ·   Онлайн — '+players.filter(online).length+'   ·   Зажгли звезду — '+players.filter(p=>score(p)===7).length
 document.querySelector('tbody').innerHTML=players.map(p=>'<tr><td>'+p.name+'<small class="'+(online(p)?'on':'')+'">'+(online(p)?'● Онлайн':p.last?'Вне игры':'Ещё не заходил')+'</small></td><td>'+p.group+'</td>'+p.tries.map((t,i)=>'<td><span title="ЕГЭ №'+bank[p.set[i]][0]+' · Попыток '+Number(t)+'" class="'+(p.solved[i]?'ok':t?'err':'')+(online(p)&&score(p)<7&&i===p.current?' now':'')+'">'+(Number(t)||'–')+'</span></td>').join('')+'<td>'+score(p)+' / 7</td></tr>').join('')||'<tr><td colspan="10">По этим условиям никого нет</td></tr>'
}
query.oninput=group.onchange=draw;addEventListener('storage',draw);setInterval(draw,10000);draw()
document.querySelector('#csv').onclick=()=>{
 const rows=[['Имя','Группа','Решено',...Array.from({length:7},(_,i)=>['ЕГЭ '+(i+1),'Попытки '+(i+1),'Решено '+(i+1)]).flat()],...list().map(p=>[p.name,p.group,score(p),...p.set.flatMap((id,i)=>[bank[id][0],Number(p.tries[i]),p.solved[i]?'да':'нет'])])]
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));link.download='newyear-demo.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
</script></body></html>`;
