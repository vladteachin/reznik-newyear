// Публичные условия находятся в dev/lesson-sets.json. Ключи и разборы — отдельно.
const labels=['','Пробник № 4 · Группы 1–6','','','Адаптация']
export function appendLessons(sets,keys,{bank,order,rows}){
 if(!Array.isArray(sets))throw Error('Нужен список вариантов')
 const used=new Set()
 for(const {variant,tasks} of sets){
  if(!Number.isInteger(variant)||!labels[variant]||used.has(variant))throw Error('Неизвестный или повторный вариант')
  used.add(variant)
  if(!Array.isArray(tasks)||tasks.length===0)throw Error('Нет заданий у варианта '+variant)
  const key='lesson-'+variant,set=[]
  for(const [pos,t] of tasks.entries()){
   const {id,num,title,html,files=[],hint='Ответ'}=t
   if(typeof id!=='string'||!/^[-a-z0-9_]{1,40}$/.test(id)||!id.startsWith(key+'-')||Object.hasOwn(bank,id))throw Error('Проверь идентификатор задачи '+id)
   if(Object.keys(t).some(k=>!['id','num','title','html','files','hint'].includes(k)))throw Error('Лишнее поле в условии '+id)
   if(!num||!title||!html||!Array.isArray(files))throw Error('Неполное условие '+id)
   const record=keys===null?{answer:'1',solution:[{text:'Проверка интерфейса без закрытых материалов.'},{code:'print("example-only")'}]}:keys[id]
   if(!String(record?.answer??'').trim()||!Array.isArray(record?.solution)||
      !record.solution.some(p=>p?.code?.trim()||p?.text?.trim()))throw Error('Нет ответа или разбора для '+id)
   const label=String(num)
   bank[id]=[label,title,html,files,hint]
   rows.push({id,level:key,pos,num:label,title,answer:String(record.answer),solution:record.solution})
   set.push(id)
  }
  order.push({key,variant,title:labels[variant],art:'easy',about:'Задач в варианте — '+set.length,set})
 }
}
