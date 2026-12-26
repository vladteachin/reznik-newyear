'use strict';
const rpc = require('./_rpc.js');
const clientIp = require('./_ip.js');
const groups = require('./_groups.js');
const lessons = require('../tasks.js');
const clearing = require('./_clearing.js');
const {createHmac} = require('node:crypto');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const text = (v, n) => String(v ?? '').slice(0, n);
const actions = {
  ping: b => ['ny_ping', {p_level: text(b.level, 20), p_task: text(b.task, 40)}],
  check: b => ['ny_check', {p_task: text(b.task, 40), p_answer: text(b.answer, 200), p_code: text(b.code, 20000)}],
  startFinale: b => ['ny_start_finale', {p_task: text(b.task, 40)}],
  solution: b => ['ny_solution', {p_task: text(b.task, 40)}],
};
// Несколько учеников могут работать за одним компьютером в школе.
// Номер группы отделяет тёзок, в том числе тех, у кого в журнале нет фамилии.
function studentId(device, identity) {
  const bytes = createHmac('sha256',process.env.NY_SERVER_KEY)
    .update('ny-student-v1\0'+device+'\0'+identity).digest().subarray(0,16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
}

const requests = new Map();
function tooMany(req, action = 'login') {
  const ip = action + ':' + clientIp(req, String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'local'));
  const now = Date.now();
  let current = requests.get(ip);
  if (!current || current.until <= now) {
    if (requests.size >= 2048) requests.delete(requests.keys().next().value);
    requests.set(ip, current = {until:now+60000, count:0});
  }
  return ++current.count > 120; // У всего класса может быть один внешний IP.
}

async function login(req, b, send) {
  if (tooMany(req)) return send(429, {error:'slow'});
  const input = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g,' ').replace(/[‐‑–—]/g,'-').replace(/[’ʼ]/g,"'") : '';
  if (input.length > 80 || !/^\p{L}[\p{L}'-]{1,29}( \p{L}[\p{L}'-]{0,29}){0,3}$/u.test(input))
    return send(400, {error:'invalid'});
  const automatic = groups.automatic();
  let group, name = input, ref;
  if (automatic) {
    // Группа из запроса, URL или старой вкладки не участвует в поиске.
    if (!input.includes(' ')) return send(400,{error:'invalid'});
    let match;
    try { match = await rpc('ny_roster_match',{p_input:input}); }
    catch { return send(503,{error:'roster_offline'}); }
    if (match?.error === 'missing' || match?.error === 'ambiguous')
      return send(400,{error:match.error});
    if (typeof match?.ref !== 'string' || !match.ref || !groups.goal(match.group) ||
        typeof match.name !== 'string' || !/^\p{L}[\p{L}'’ʼ‐‑–—-]{1,29} \p{L}[\p{L}'’ʼ‐‑–—-]{0,29}$/u.test(match.name))
      return send(503,{error:'roster_offline'});
    ({group,name,ref} = match);
  } else {
    group = groups.normalize(b.group);
    if (!group) return send(400,{error:'need_group'});
  }
  const variant = groups.variant(group);
  if (!globalThis.nyRpc) {
    if (!input.includes(' ')) return send(400,{error:'invalid'});
    const lesson=lessons.find(l=>l.variant===variant && l.set.length);
    if (!lesson) return send(409,{error:'pending'});
    try {
      if (await rpc('ny_exam_ready',{p_level:lesson.key,p_tasks:lesson.set}) !== true)
        return send(409,{error:'pending'});
    } catch (e) {
      if (/ny_exam_ready|schema cache/i.test(e.message)) return send(409,{error:'pending'});
      return send(503,{error:'offline'});
    }
  }
  try {
    let verified = false;
    if (!automatic && groups.demo()) {
      const match = await globalThis.nyGroups({action:'find',name:input,hint:group});
      if (['need_name','ambiguous','missing','invalid'].includes(match.error)) return send(400,{error:match.error});
      if (!match.name || match.group !== group) return send(400,{error:'missing'});
      name = match.name;
      verified = true;
    }
    const single = !name.includes(' ');
    // Внешний идентификатор остаётся на сервере. Совпадение имени не открывает
    // чужой прогресс с другого устройства или старый вход с ручным выбором.
    const sid = studentId(b.sid, automatic ? 'roster\0'+ref+'\0'+group : name.toLowerCase().replaceAll('ё','е')+'#'+group);
    // В действующей базе два обязательных слова. Прочерк означает отсутствие фамилии.
    const {solved,missed,revealed,finalSeen} = await rpc('ny_hello',{p_sid:sid,p_name:single ? name+' —' : name,p_group:group});
    if (!Array.isArray(solved)) throw Error();
    const [first,last] = name.split(' ');
    const privateFirst = !single && !input.includes(' ');
    const reviews = Array.isArray(revealed) && Array.isArray(missed) ? {revealed,missed} : {};
    return send(200,{sid,solved,...reviews,group,goal:groups.goal(group),finalSeen:!!finalSeen,...await clearing.access(sid,group,verified),variant,name:privateFirst ? last : name,
      first:privateFirst && solved.length<7 ? '' : first});
  } catch { return send(503,{error:'offline'}); }
}

async function body(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const parts = [];
  let size = 0;
  for await (const c of req) { parts.push(c); size += c.length; if (size > 120000) throw Error('big'); }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
module.exports = async function game(req, res) {
  const send = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'GET' && new URL(req.url,'http://x').searchParams.has('entry'))
    return send(200,{automatic:groups.automatic()});
  if (req.method === 'GET' && new URL(req.url,'http://x').searchParams.has('ready')) {
    const ready = await rpc.ready();
    return send(ready ? 200 : 503,{ready});
  }
  if (req.method !== 'POST') return send(405, {error: 'method'});
  let b;
  try { b = await body(req); } catch { return send(400, {error: 'body'}); }
  if (b?.a === 'hello' && typeof b.sid === 'string' && uuid.test(b.sid)) return login(req,b,send);
  if (b?.a === 'bet') {
    if (typeof b.sid !== 'string' || !uuid.test(b.sid) || !['yes','no',''].includes(b.choice ?? '')) return send(400,{error:'request'});
    if (tooMany(req,'bet')) return send(429,{error:'slow'});
    try {
      const {yes,no,mine} = await rpc('ny_bet',{p_voter:b.sid,p_choice:b.choice || ''});
      // Ученику уходят только доли и только после своей ставки. Число голосов видит преподаватель.
      return send(200,mine ? {choice:mine,percent:Math.round(yes*100/(yes+no))} : {choice:null});
    }
    catch { return send(503,{error:'offline'}); }
  }
  // Старая вкладка не должна засчитывать архивные задания за новый урок.
  if (!globalThis.nyRpc && (b?.a === 'reveal' || Object.hasOwn(actions, b?.a)) &&
      !(b.a === 'ping' && b.task === '' && b.level === '') &&
      !lessons.some(l => l.set.includes(b.task) && (b.a !== 'ping' || b.level === l.key)))
    return send(409,{error:'pending'});
  if (b?.a === 'reveal') {
    if (b.confirm !== true || typeof b.sid !== 'string' || !uuid.test(b.sid) ||
        typeof b.task !== 'string' || !b.task || b.task.length>40)
      return send(400,{error:'request'});
    try {
      const result = await rpc('ny_reveal',{p_sid:b.sid,p_task:b.task});
      if (!result?.solution?.length) return send(409,{error:'unavailable'});
      return send(200,result);
    } catch { return send(503,{error:'offline'}); }
  }
  if (b?.a === 'tree' || b?.a === 'clearing' || b?.a === 'joinClearing') {
    if (b.a === 'joinClearing' && tooMany(req,'clearing')) return send(429,{error:'slow'});
    if (typeof b.sid !== 'string' || !uuid.test(b.sid)) return send(400,{error:'request'});
    try { return await clearing.student(b,send); }
    catch { return send(503,{error:'offline'}); }
  }
  const make = b && Object.hasOwn(actions, b.a) && actions[b.a];
  if (!make || !uuid.test(b.sid)) return send(400, {error: 'request'});
  const [name, args] = make(b);
  try { send(200, await rpc(name, {p_sid: b.sid, ...args})); }
  catch (e) {
    const known = /bad name|bad group|unknown student|unknown task/.exec(e.message)?.[0];
    if (!known) console.error('ny', name, e.message);
    send(known ? 400 : 502, {error: known || 'offline'});
  }
};
