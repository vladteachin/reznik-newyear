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

// Снимок для проверки автоматического входа, включая тёзок и две группы у одной записи.
export const sampleRoster=[
 ['one','Зоя','Ёлкина','1'],['two','Лев','Снежков','2'],['three','Олег','Снежков','3'],
 ['four','Марта','Снежко','4'],['five','Олег','Снежко','5'],['six','Мира','Иней-Зима','6'],
 ['seven','Оля','Морозова','7'],['eight','Лёша','Ёлкин','8'],
 ['twin-a','Вера','Метель','7','Игоревна'],['twin-b','Вера','Метель','8','Петровна'],
 ['both','Мила','Север','1'],['both','Мила','Север','2']
].map(([student_ref,first_name,last_name,grp,middle_name])=>({student_ref,first_name,last_name,grp,middle_name}))
