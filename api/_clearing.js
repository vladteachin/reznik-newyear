'use strict';
const {createHmac, timingSafeEqual} = require('node:crypto');
const rpc = require('./_rpc.js');
const groups = require('./_groups.js');
// На сайте поляны выключены по решению Влада (26.12.2026), локально их можно посмотреть.
// Чтобы вернуть, убрать проверку VERCEL.
const enabled = () => !process.env.VERCEL && process.env.NY_CLEARING_ENABLED === '1' && !!process.env.NY_SERVER_KEY;
const groupId = /^[1-8]$/;

// Устаревшая или отсутствующая миграция поляны не должна блокировать сам урок.
let checking, expires = 0, available = false;
async function ready() {
  if (!enabled()) return false;
  if (Date.now() < expires) return available;
  if (!checking) checking = rpc('ny_clearing_ready',{}).then(ok => ok === true, () => false)
    .then(ok => {
      available = ok;
      expires = Date.now() + (ok ? 60000 : 10000);
      checking = undefined;
      return ok;
    });
  return checking;
}
const digest = (...args) => createHmac('sha256',process.env.NY_SERVER_KEY).update(args.join('\0')).digest();

// Запись собственной ёлки не даёт права получить список группы.
function issue(sid,group,scope) {
  const until = Date.now() + 3 * 60 * 60 * 1000;
  return group + '.' + until + '.' + digest('ny-grove-v2',scope,sid,group,until).toString('base64url');
}
function verifiedGroup(sid,pass,scope) {
  if (!enabled() || typeof pass !== 'string') return null;
  const m = /^([1-8])\.(\d{13})\.([\w-]{43})$/.exec(pass);
  if (!m || +m[2] <= Date.now()) return null;
  const signature = digest('ny-grove-v2',scope,sid,m[1],m[2]).toString('base64url');
  return timingSafeEqual(Buffer.from(m[3]),Buffer.from(signature)) ? m[1] : null;
}
async function access(sid,group,verified) {
  if (!await ready()) return {};
  // Имя определяет поляну, но не подтверждает личность. Без кода видны только ёлки.
  return {treePass:issue(sid,group,'tree'),pass:verified ? issue(sid,group,'visit') : undefined,
    viewPass:groups.automatic() ? issue(sid,group,'view') : undefined};
}
// Код меняется в полночь по Екатеринбургу. Его получает только кабинет.
function groupCode(group) {
  const day = Math.floor((Date.now() + 5*3600000)/86400000);
  const value = digest('ny-group-code-v1',day,group).readUInt32BE(0) % 12500000;
  return String(value*8+Number(group)-1).padStart(8,'0');
}

// На сервере собираем новый объект только из известных параметров.
// Ключи нельзя брать из произвольного объекта ученика.
const colors = {ball:5, cookie:3, bow:5, cane:4, bells:2, heart:4, mini:3, crystal:3};
const between = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
const amounts = [0,2,5,7,10,12,14,14];
function clean(d, rank = 7, count = amounts[rank]) {
  if (!d || !Array.isArray(d.items) || d.items.length > 14 ||
      !between(d.shape,3) || !between(d.palette,4) || !between(d.pattern,3) ||
      !between(d.gift,6) || !between(d.star,4) || typeof d.lights !== 'boolean') return null;
  const occupied = new Set(), items = [];
  for (const item of d.items.slice(0,count)) {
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
  if (!groupId.test(group)) throw Error('bad group');
  const rows = await rpc('ny_clearing',{p_group:group});
  const trees = [], goal = groups.goal(group);
  for (const row of rows) {
    if (!Array.isArray(row.solved) || (!row.lesson && !groups.demo())) continue;
    // Те же пороги, что и у личной ёлки. Учитываем только подтверждённые решения из базы.
    const n = row.rank;
    const rank = row.lesson ? (n ? Math.max(1,Math.min(7,Math.floor(7*n/goal))) : 0) : row.rank;
    if (!between(rank,8)) continue;
    const count = row.lesson && n < goal ? (n ? Math.min(13,Math.max(1,Math.round(14*n/goal))) : 0) : amounts[rank];
    const design = clean(row.design,rank,count);
    if (design) trees.push({name:row.name,solved:row.solved,rank,design});
  }
  return {trees};
}
async function student(b,send) {
  if (b.a === 'clearing' && groups.automatic()) {
    const view = verifiedGroup(b.sid,b.pass,'view');
    if (view) {
      const {trees} = await read(view);
      return send(200,{trees:trees.map(({rank,design})=>({rank,design}))});
    }
  }
  const group = verifiedGroup(b.sid,b.pass,b.a === 'clearing' ? 'visit' : 'tree');
  if (!group) return send(403,{error:'verify'});
  if (b.a === 'joinClearing') {
    if (typeof b.code !== 'string' || !/^\d{8}$/.test(b.code) ||
        !timingSafeEqual(Buffer.from(groupCode(group)),Buffer.from(b.code)))
      return send(403,{error:'invalid_code'});
    return send(200,{pass:issue(b.sid,group,'visit')});
  }
  if (b.a === 'clearing') return send(200,await read(group));
  const design = clean(b.design);
  const legacy = groups.demo() && ['easy','mid','hard'].includes(b.level);
  if (!design || (!legacy && b.level !== 'lesson-'+groups.variant(group))) return send(400,{error:'design'});
  const result = await rpc('ny_tree_save',{p_sid:b.sid,p_group:group,p_level:b.level,p_design:design});
  return send(200,result);
}
module.exports = {access,student,ready,read,groupCode};
