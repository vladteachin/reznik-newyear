// Вымышленные ученики для автономного запуска. В рабочую сборку dev не входит.
const demo = [
 ['Зоя Ёлкина','1'],['Лев Снежков','2'],['Олег Снежков','3'],['Мира Иней-Зима','6'],
 ['Искра','4'],['Искра','5'],['Злата Морозова','1'],['Лада Морозова','1']
]
export function demoGroups({action,name,hint}) {
 if(action==='status'){
  const groups={}
  for(const [,group] of demo)groups[group]=(groups[group]||0)+1
  return {groups,total:demo.length}
 }
 const key=s=>s.toLowerCase().replaceAll('ё','е')
 const found=demo.filter(([n,g])=>{
  if(g!==hint)return false
  const [first,last]=key(n).split(' ')
  return last?[last,first+' '+last,last+' '+first].includes(key(name)):first===key(name)
 })
 if(!found.length)return {error:'missing'}
 if(found.length>1)return {error:name.includes(' ')?'ambiguous':'need_name'}
 return {name:found[0][0],group:hint}
}
