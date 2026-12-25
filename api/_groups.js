'use strict';
// Внешний запрос может уйти только из рабочего проекта и только по этому адресу.
const url = 'https://reznikeducation.ru/analytics/api/data?game=newyear';
async function query(payload) {
  if (globalThis.nyGroups && !process.env.VERCEL) return globalThis.nyGroups(payload);
  if (process.env.VERCEL_ENV !== 'production') throw Error('environment');
  const {getVercelOidcToken} = require('@vercel/oidc');
  const signal = AbortSignal.timeout(9500);
  const token = await getVercelOidcToken({audience:url, signal}).catch(()=>{throw Error('identity')});
  const response = await fetch(url, {
    method:'POST', redirect:'error', signal, cache:'no-store',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(payload)
  });
  if (!response.ok) throw Error('analytics '+response.status);
  return response.json();
}

let statusCache, pending;
async function status() {
  if (statusCache?.until > Date.now()) return statusCache.data;
  if (!pending) pending = query({action:'status'}).then(data=>{
    if (!data?.groups || !Object.keys(data.groups).length || !(data.total>0)) throw Error('empty');
    statusCache = {data, until:Date.now()+30000};
    return data;
  }).finally(()=>{pending=null});
  return pending;
}
module.exports = {status, find:(name,hint)=>query({action:'find',name,hint})};
