'use strict';
// Номер варианта относится к уроку. Он не обозначает сложность тренировки.
const goals = new Map([['1',15],['2',9],['3',12],['4',9],['5',9],['6',9],['7',6],['8',8]]);
const variant = group => group === '7' || group === '8' ? Number(group) : goals.has(group) ? 1 : undefined;
function normalize(value) {
  if (typeof value !== 'string' || value.length > 20) return '';
  const label = value.trim();
  return /^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-8])$/iu.exec(label)?.[1] || '';
}
// Вымышленные ученики доступны только в локальной демонстрации поляны.
const demo = () => !process.env.VERCEL && typeof globalThis.nyGroups === 'function';
// Флаг включает Влад после первой полной синхронизации списка.
const automatic = () => process.env.NY_ROSTER_ENABLED === '1';
module.exports = {normalize,variant,goal:group=>goals.get(group),demo,automatic};
