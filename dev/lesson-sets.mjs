// Публичные условия находятся в dev/lesson-sets.json. Ключи и разборы — отдельно.
const labels={1:'Группы 1–6',7:'Группа 7',8:'Группа 8',9:'Вариант преподавателя'}
export function appendLessons(sets,keys,{bank,order,rows}){
 if(!Array.isArray(sets))throw Error('Нужен список вариантов')
 const used=new Set()
 for(const {variant,tasks} of sets){
  if(!Number.isInteger(variant)||!labels[variant]||used.has(variant))throw Error('Неизвестный или повторный вариант')
  used.add(variant)
  if(!Array.isArray(tasks)||tasks.length===0)throw Error('Нет заданий у варианта '+variant)
  const key='lesson-'+variant,set=[]
  for(const [pos,t] of tasks.entries()){
   const {id,num,title,html,files=[],hint='Ответ',fields}=t
   if(typeof id!=='string'||!/^[-a-z0-9_]{1,40}$/.test(id)||!id.startsWith(key+'-')||Object.hasOwn(bank,id))throw Error('Проверь идентификатор задачи '+id)
   if(Object.keys(t).some(k=>!['id','num','title','html','files','hint','fields'].includes(k)))throw Error('Лишнее поле в условии '+id)
   if(!num||!title||!html||!Array.isArray(files))throw Error('Неполное условие '+id)
   const record=keys===null?{answer:'1',solution:[{text:'Проверка интерфейса без закрытых материалов.'},{code:'print("example-only")'}]}:keys[id]
   if(!String(record?.answer??'').trim()||!Array.isArray(record?.solution)||
      !record.solution.some(p=>p?.code?.trim()||p?.text?.trim()))throw Error('Нет ответа или разбора для '+id)
   const label=String(num)
   bank[id]=[label,title,html,files,hint]
   if(fields!==undefined){
    const text=v=>typeof v==='string'&&v.trim().length>0
    const pair=Array.isArray(fields?.columns)&&fields.columns.length===2&&fields.columns.every(text)
    const keys=pair?['columns','rows']:['list','size']
    const size=pair?fields.rows:fields?.size
    if((!pair&&!text(fields?.list))||Object.keys(fields).some(k=>!keys.includes(k))||
       (size!==undefined&&(!Number.isInteger(size)||size<1||size>40)))throw Error('Проверь поля ответа '+id)
    bank[id].push(fields)
   }
   rows.push({id,level:key,pos,num:label,title,answer:String(record.answer),solution:record.solution})
   set.push(id)
  }
  order.push({key,variant,title:labels[variant],art:'easy',about:'Задач в варианте — '+set.length,set})
 }
}
