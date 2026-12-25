'use strict';
const {createHmac, timingSafeEqual} = require('node:crypto');
const rpc = require('./_rpc.js');

// Допуск выдаётся только после успешной сверки. Вкладка хранит его в памяти.
// Новый вход с другого устройства или в другую группу даёт другой sid.
const groups = require('./_groups.js');
const enabled = () => groups.demo() && process.env.NY_CLEARING_ENABLED === '1';
const signature = (sid, group, until) => createHmac('sha256', process.env.NY_SERVER_KEY)
  .update(['ny-clearing-v1', sid, group, until].join('\0')).digest('base64url');

function issue(sid, group) {
  if (!enabled()) return undefined;
  const until = Date.now() + 3 * 60 * 60 * 1000;
  return group + '.' + until + '.' + signature(sid, group, until);
}
function verifiedGroup(sid, pass) {
  if (!enabled() || typeof pass !== 'string') return null;
  const m = /^([1-6])\.(\d{13})\.([\w-]{43})$/.exec(pass);
  if (!m || +m[2] <= Date.now()) return null;
  return timingSafeEqual(Buffer.from(m[3]), Buffer.from(signature(sid, m[1], m[2]))) ? m[1] : null;
}

// На сервере собираем новый объект только из известных параметров.
// Ключи нельзя брать из произвольного объекта ученика.
const colors = {ball:5, cookie:3, bow:5, cane:4, bells:2, heart:4, mini:3, crystal:3};
const between = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
const amounts = [0,2,5,7,10,12,14,14];
function clean(d, rank = 7) {
  if (!d || !Array.isArray(d.items) || d.items.length > 14 ||
      !between(d.shape,3) || !between(d.palette,4) || !between(d.pattern,3) ||
      !between(d.gift,6) || !between(d.star,4) || typeof d.lights !== 'boolean') return null;
  const occupied = new Set(), items = [];
  for (const item of d.items.slice(0,amounts[rank])) {
    if (!item || typeof item.kind !== 'string' || !Object.hasOwn(colors,item.kind) ||
        !between(item.color,colors[item.kind]) ||
        (item.at !== null && (!between(item.at,14) || occupied.has(item.at)))) return null;
    if (item.at !== null) occupied.add(item.at);
    items.push({kind:item.kind,color:item.color,at:item.at});
  }
  return {items,shape:d.shape,palette:d.palette,pattern:d.pattern,lights:rank>0 && d.lights,
    gift:rank>=6 ? d.gift : 0,star:rank>=7 ? d.star : 0};
}
async function read(group) {
  const rows = await rpc('ny_clearing',{p_group:group});
  const trees = [];
  for (const row of rows) {
    if (!between(row.rank,8)) continue;
    const design = clean(row.design,row.rank);
    if (design) trees.push({name:row.name,solved:row.solved,rank:row.rank,design});
  }
  return {trees};
}
async function student(b,send) {
  const group = verifiedGroup(b.sid,b.pass);
  if (!group) return send(403,{error:'verify'});
  if (b.a === 'clearing') return send(200,await read(group));
  const design = clean(b.design);
  if (!design || !['easy','mid','hard'].includes(b.level)) return send(400,{error:'design'});
  const result = await rpc('ny_tree_save',{p_sid:b.sid,p_group:group,p_level:b.level,p_design:design});
  return send(200,result);
}
module.exports = {issue,student,enabled,read};
