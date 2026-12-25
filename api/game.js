'use strict';
const rpc = require('./_rpc.js');
const groups = require('./_groups.js');
const {createHmac} = require('node:crypto');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const text = (v, n) => String(v ?? '').slice(0, n);
const actions = {
  ping: b => ['ny_ping', {p_level: text(b.level, 20), p_task: text(b.task, 40)}],
  check: b => ['ny_check', {p_task: text(b.task, 40), p_answer: text(b.answer, 200), p_code: text(b.code, 20000)}],
  solution: b => ['ny_solution', {p_task: text(b.task, 40)}],
};
// Несколько учеников могут работать за одним компьютером в школе.
// Номер записи зависит от браузера и проверенного ФИО, но не от порядка слов или группы.
function studentId(device, name) {
  const identity = name.toLowerCase().replaceAll('ё','е');
  const bytes = createHmac('sha256',process.env.NY_SERVER_KEY)
    .update('ny-student-v1\0'+device+'\0'+identity).digest().subarray(0,16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
}

const requests = new Map();
function tooMany(req) {
  const ip = String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'local');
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
  const input = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g,' ') : '';
  if (input.length > 80 || !/^\p{L}[\p{L}'’ʼ‐‑–—-]{1,29}( \p{L}[\p{L}'’ʼ‐‑–—-]{0,29}){0,3}$/u.test(input))
    return send(400, {error:'invalid'});
  try {
    const hint = typeof b.hint === 'string' && b.hint.length<=30 ? b.hint.trim() : '';
    const {name, group, error} = await groups.find(input,hint);
    if (['need_name','need_group','ambiguous','missing','invalid'].includes(error)) return send(400,{error});
    if (typeof name !== 'string' || name.length>80 || !/^[\p{L}' -]{2,80}$/u.test(name) ||
        typeof group !== 'string' || !group || group.length>20) throw Error();
    const single = !name.includes(' ');
    if (single && !hint) return send(400,{error:'need_group'});
    const sid = studentId(b.sid, single ? name+'#'+group : name);
    // В действующей базе два обязательных слова. Прочерк означает отсутствие фамилии.
    const {solved} = await rpc('ny_hello',{p_sid:sid,p_name:single ? name+' —' : name,p_group:group});
    if (!Array.isArray(solved)) throw Error();
    if (single) return send(200,{sid,solved,name,first:name,group});
    const [first, last] = name.split(' '), full = input.includes(' ');
    // При входе по фамилии не раскрываем другие части ФИО и группу.
    // Имя для персонального поздравления доступно после решения семи задач.
    return send(200,{sid,solved,name:full ? first+' '+last : last,
      first:full || solved.length>=7 ? first : '',group:full ? group : ''});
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
  if (req.method === 'GET' && new URL(req.url,'http://x').searchParams.has('ready')) {
    try { await groups.status(); return send(200,{ready:true}); }
    catch (e) {
      const stage = /^(identity|environment|analytics \d{3}|empty)$/.test(e.message) ? e.message : 'offline';
      return send(503,{ready:false,stage});
    }
  }
  if (req.method !== 'POST') return send(405, {error: 'method'});
  let b;
  try { b = await body(req); } catch { return send(400, {error: 'body'}); }
  if (b?.a === 'hello' && typeof b.sid === 'string' && uuid.test(b.sid)) return login(req,b,send);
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
