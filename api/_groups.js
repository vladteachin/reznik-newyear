'use strict';
// Номер варианта относится к уроку. Он не обозначает сложность тренировки.
const variants = new Map([
  ['1',1], ['2',2], ['3',3], ['4',2], ['5',2], ['6',2], ['Адаптация',4]
]);
function normalize(value) {
  if (typeof value !== 'string' || value.length > 20) return '';
  const label = value.trim();
  if (/^адаптация$/iu.test(label)) return 'Адаптация';
  return /^(?:(?:группа|гр\.?)\s*)?[№#]?\s*0?([1-6])$/iu.exec(label)?.[1] || '';
}
// Вымышленные ученики доступны только в локальной демонстрации поляны.
const demo = () => !process.env.VERCEL && typeof globalThis.nyGroups === 'function';
module.exports = {normalize,variant:group=>variants.get(group),demo};
