'use strict';
// Единственный путь к базе: функции ny_*. Ключ сервера живёт в настройках Vercel, в код не попадает.
module.exports = async function rpc(name, args) {
  if (globalThis.nyRpc) return globalThis.nyRpc(name, args); // локальный запуск
  const {NY_SUPABASE_URL: url, NY_SUPABASE_KEY: key, NY_SERVER_KEY: secret} = process.env;
  if (!url || !key || !secret) throw Error('offline');
  const r = await fetch(url + '/rest/v1/rpc/' + name, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: {apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
    body: JSON.stringify({p_key: secret, ...args}),
  });
  if (!r.ok) throw Error((await r.json().catch(() => ({}))).message || 'db ' + r.status);
  return r.json();
};
