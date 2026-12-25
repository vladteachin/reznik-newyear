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

// Проверка соединения и серверного ключа без записи, выбора ученика или задания.
// ny_solution вызывает ny_guard. Сравнение с NULL не выбирает ни одной попытки.
let pending, checkedUntil = 0, healthy = false;
module.exports.ready = async function ready() {
  if (Date.now() < checkedUntil) return healthy;
  if (!pending) pending = module.exports('ny_solution',{p_sid:null,p_task:null})
    .then(result => result === null, () => false)
    .then(ok => {
      healthy = ok;
      checkedUntil = Date.now() + (ok ? 30000 : 5000);
      pending = undefined;
      return ok;
    });
  return pending;
};
