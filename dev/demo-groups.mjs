// Вымышленные ученики для автономного запуска. В рабочую сборку dev не входит.
const demo = [
 ['Зоя Ёлкина','1'],['Лев Снежков','2'],['Олег Снежков','3'],['Мира Иней-Зима','Адаптация']
]
export function demoGroups({action,name,hint}) {
 if(action==='status')return {groups:{'1':1,'2':1,'3':1,'4':1,'5':1,'Адаптация':1},total:6}
 const key=s=>s.toLowerCase().replaceAll('ё','е')
 if(key(name)==='искра'){
  if(!hint)return {error:'need_group'}
  return ['4','5'].includes(hint)?{name:'Искра',group:hint}:{error:'missing'}
 }
 const found=demo.filter(([n])=>{
  const [first,last]=key(n).split(' ')
  return [last,first+' '+last,last+' '+first].includes(key(name))
 })
 if(!found.length)return {error:'missing'}
 if(found.length>1)return {error:'need_name'}
 return {name:found[0][0],group:found[0][1]}
}
