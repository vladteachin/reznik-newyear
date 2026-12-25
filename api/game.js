'use strict';
const rpc = require('./_rpc.js');
const groups = require('./_groups.js');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const text = (v, n) => String(v ?? '').slice(0, n);
const actions = {
  hello: b => ['ny_hello', {p_name: text(b.name, 80), p_group: text(b.group, 20)}],
  ping: b => ['ny_ping', {p_level: text(b.level, 20), p_task: text(b.task, 40)}],
  check: b => ['ny_check', {p_task: text(b.task, 40), p_answer: text(b.answer, 200), p_code: text(b.code, 20000)}],
  solution: b => ['ny_solution', {p_task: text(b.task, 40)}],
};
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
