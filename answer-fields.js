// В черновике сохраняем отдельные ячейки, в журнал отправляем один ответ на задачу.
const answerFields=(()=>{
 const integer=/^[+-]?\d+$/
 const clean=s=>s.trim().replace(/^[−–]/,'-')
 const split=s=>s.trim().replace(/[\[\]()]/g,' ').trim().split(/[\s,;]+/).filter(Boolean).map(clean)
 const count=spec=>spec.columns?2*(spec.rows||1):spec.size
 const limit=40
 function restore(spec,saved){
  const values=Array.isArray(saved)?saved:split(String(saved||''))
  const n=count(spec)||Math.min(limit,Math.max(1,values.length))
  return Array.from({length:n},(_,i)=>String(values[i]??''))
 }
 function encode(spec,values){
  if(spec.list)return '['+values.join(', ')+']'
  return values.map((value,i)=>(i===0?'':i%2?' ':'\n')+value).join('')
 }
 function parsePaste(spec,raw,start){
  const parts=split(raw),size=count(spec)
  if(!parts.length||parts.some(s=>!integer.test(s)))return {error:'Вставь только целые числа.'}
  if(!size){
   if(parts.length>limit)return {error:'Слишком много чисел в списке.'}
   return {offset:0,parts}
  }
  if(parts.length===size)return {offset:0,parts}
  if(spec.rows&&parts.length===2)return {offset:start-start%2,parts}
  return {error:spec.rows?'Вставь одну пару или все пять пар чисел.':'Вставь все числа в нужном порядке. Всего полей — '+size+'.'}
 }
 function bind(form,spec,draft,onChange,note){
  const host=form.querySelector('.answer-parts')
  let fields=[]
  const values=()=>fields.map(f=>f.value)
  function save(){
   draft.answer=spec?values():fields[0].value
   onChange()
  }
  function warn(field,message){
   note.textContent=message
   field.setAttribute('aria-invalid','true')
   field.focus()
   return null
  }
  function draw(parts){
   const el=(tag,parent,text)=>{
    const node=document.createElement(tag)
    if(text!=null)node.textContent=text
    parent.append(node)
    return node
   }
   function cell(parent,name){
    const f=el('input',parent)
    f.type='text';f.autocomplete='off';f.inputMode=spec.list&&spec.size?'text':'numeric';f.maxLength=200
    f.value=parts[fields.length];f.setAttribute('aria-label',name)
    f.setAttribute('aria-describedby','checkNote')
    fields.push(f)
   }
   fields=[]
   host.replaceChildren()
   if(spec.list){
    const bar=el('div',host,spec.list)
    bar.className='list-head'
    if(!spec.size){
     for(const [delta,label] of [[-1,'Убрать последнее число'],[1,'Добавить число']]){
      const btn=el('button',bar,delta===1?'+':'−')
      btn.type='button';btn.setAttribute('aria-label',label);btn.title=label
      btn.disabled=delta===1?parts.length>=limit:parts.length===1
      btn.onclick=()=>{
       const a=values()
       if(delta===1)a.push('')
       else a.pop()
       draw(a);save();fields.at(-1).focus()
      }
     }
    }
    const row=el('div',host)
    row.className='number-list'
    const items=el('div',row)
    parts.forEach((_,i)=>cell(items,spec.list+', число '+(i+1)))
   }else if(spec.rows){
    const table=el('table',host)
    table.setAttribute('aria-label','Ответ из '+spec.rows+' пар чисел')
    const head=el('tr',el('thead',table))
    for(const title of ['№',...spec.columns])el('th',head,title).scope='col'
    const body=el('tbody',table)
    for(let i=1;i<=spec.rows;i++){
     const row=el('tr',body)
     el('th',row,i).scope='row'
     for(const name of spec.columns)cell(el('td',row),name+', строка '+i)
    }
   }else{
    for(const title of spec.columns)cell(el('label',host,title),title)
   }
  }
  function set(saved){
   if(spec)draw(restore(spec,saved))
   else{
    fields=[form.querySelector('.answer input')]
    fields[0].value=String(saved||'').replace(/[\r\n\t]+/g,' ')
   }
  }
  set(draft.answer)
  form.addEventListener('input',e=>{
   if(!fields.includes(e.target))return
   if(e.target.hasAttribute('aria-invalid')){
    e.target.removeAttribute('aria-invalid');note.textContent=''
   }
   save()
  })
  form.addEventListener('paste',e=>{
   const f=e.target,start=fields.indexOf(f)
   const raw=e.clipboardData?.getData('text')
   if(start<0||!raw)return
   if(!spec){
    if(!/[\r\n\t]/.test(raw))return
    e.preventDefault()
    f.setRangeText(raw.trim().replace(/\s+/g,' '),f.selectionStart,f.selectionEnd,'end')
   }else{
    if(integer.test(raw))return
    e.preventDefault()
    if(integer.test(clean(raw)))f.setRangeText(clean(raw),f.selectionStart,f.selectionEnd,'end')
    else{
     const {parts,offset,error}=parsePaste(spec,raw,start)
     if(error)return warn(f,error)
     if(!count(spec))draw(parts)
     else parts.forEach((part,i)=>{fields[i+offset].value=part})
     fields[offset+parts.length-1].focus()
    }
   }
   fields.forEach(input=>input.removeAttribute('aria-invalid'))
   note.textContent='';save()
  })
  function read(){
   if(!spec)return fields[0].value.trim()||warn(fields[0],'Теперь впиши ответ.')
   const parts=values().map(clean)
   const i=parts.findIndex(v=>!integer.test(v))
   if(i!==-1){
    const label=fields[i].getAttribute('aria-label')
    return warn(fields[i],(parts[i]?'Введи целое число в поле «':'Заполни поле «')+label+'».')
   }
   const answer=encode(spec,parts)
   if(answer.length>200)return warn(fields[0],'Слишком длинный ответ. Проверь числа.')
   return answer
  }
  return {read,fill(value){set(value);save()},select(){fields[0].select()}}
 }
 return {bind,encode,restore,parsePaste}
})()
