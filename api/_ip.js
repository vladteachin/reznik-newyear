'use strict';
const {createHmac, timingSafeEqual} = require('node:crypto');
const token = () => createHmac('sha256',process.env.NY_SERVER_KEY).update('ny-proxy-v1').digest('hex');
// Запросы с сайта школы идут через его сервер. Настоящий адрес ученика он передаёт
// в заголовке, и верим мы ему только вместе с подписью. Иначе вся школа считалась бы одним адресом.
module.exports = function ip(req, fallback) {
  const sign = Buffer.from(String(req.headers['x-ny-proxy'] || ''));
  if (sign.length === 64 && process.env.NY_SERVER_KEY && timingSafeEqual(sign,Buffer.from(token())))
    return String(req.headers['x-ny-ip'] || 'proxy').slice(0,64);
  return fallback;
};
module.exports.token = token;
