'use strict';
// Номер варианта относится к уроку. Он не обозначает сложность тренировки.
const goals = new Map([['1',15],['2',9],['3',12],['4',9],['5',9],['6',9]]);
const variant = group => goals.has(group) ? 1 : group === 'Адаптация' ? 4 : undefined;
function normalize(value) {
  if (typeof value !== 'string' || value.length > 20) return '';
  const label = value.trim();
  if (/^адаптация$/iu.test(label)) return 'Адаптация';
  return /^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-6])$/iu.exec(label)?.[1] || '';
}
// Вымышленные ученики доступны только в локальной демонстрации поляны.
const demo = () => !process.env.VERCEL && typeof globalThis.nyGroups === 'function';
module.exports = {normalize,variant,goal:group=>goals.get(group),demo};
