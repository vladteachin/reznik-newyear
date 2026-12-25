// Карточка получает закрытые материалы только после ответа сервера.
const solutionCard=(()=>{
 const icons={
  close:'M6 6l12 12M6 18L18 6',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
  edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
  copy:'M8 8h12v13H8zM15 5V3H4v13h1',
  zoom:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
  back:'M20 12H4m7-7-7 7 7 7',next:'M4 12h16m-7-7 7 7-7 7',
  down:'M6 9l6 6 6-6',tick:'M4 12l5 5L20 6',
  file:'M14 2H5v20h14V7l-5-5v5h5M9 12h6m-6 4h4'
 }
 const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
 const escape=s=>String(s??'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
 const tidy=s=>s.replace(/^(?:Шаг\s*)?\d+\.\s+/i,'')
 function sections(parts){
  const steps=[]
  for(const item of parts){
   if(item.final)continue
   if(item.heading)steps.push({title:tidy(item.text),blocks:[]})
   else{
    if(!steps.length)steps.push({title:'Ход решения',blocks:[]})
    steps[steps.length-1].blocks.push(item)
   }
  }
  return steps.length?steps:[{title:'Ответ',blocks:[]}]
 }
 function table({columns,rows}){
  const cell=(tag,v)=>'<'+tag+'>'+escape(v)+'</'+tag+'>'
  return '<div class="rc-grid" tabindex="0"><table><thead><tr>'+columns.map(c=>cell('th',c)).join('')+
   '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>cell('td',c)).join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 function source(s,label='Python'){
  return '<div class="rc-source"><div><span>'+icon('code')+escape(label)+'</span><button type="button" class="rc-copy">'+icon('copy')+'Копировать</button></div><pre tabindex="0"><code>'+escape(s)+'</code></pre></div>'
 }
 function render(part){
  if(part.code)return source(part.code)
  if(part.img)return '<button type="button" class="rc-image" aria-label="Увеличить изображение"><img src="'+escape(part.img)+'" alt="'+escape(part.alt)+'"><span>'+icon('zoom')+'</span></button>'
  if(part.table)return table(part.table)
  const text=escape(part.text)
  if(part.formula)return '<div class="rc-formula"><code>'+text+'</code></div>'
  if(part.output)return '<div class="rc-result"><b>Вывод</b><samp>'+text+'</samp></div>'
  return '<p>'+text+'</p>'
 }
 async function copy(btn){
  const code=btn.closest('.rc-source').querySelector('code')
  try{
   await navigator.clipboard.writeText(code.textContent)
   btn.innerHTML=icon('tick')+'Скопировано'
  }catch{
   const range=document.createRange(),selection=window.getSelection()
   range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range)
   btn.textContent='Код выделен'
  }
  setTimeout(()=>{btn.innerHTML=icon('copy')+'Копировать'},1800)
 }
 function enlarge(img){
  const big=document.createElement('dialog')
  big.className='rc-zoom'
  big.setAttribute('aria-label',img.alt||'Иллюстрация к задаче')
  big.innerHTML='<div><button class="round" type="button" aria-label="Закрыть изображение">'+icon('close')+'</button></div>'
  const full=img.cloneNode()
  big.append(full);document.body.append(big)
  full.style.width=Math.max(img.naturalWidth||0,Math.min(innerWidth*.88,1400),1000)+'px'
  big.onclick=e=>{
   if(e.target===full)big.classList.toggle('rc-fit')
   else if(e.target===big||e.target.closest('button'))big.close()
  }
  big.onclose=()=>big.remove()
  big.showModal()
 }
 const closeButton='<button type="button" class="round rc-close" aria-label="Закрыть">'+icon('close')+'</button>'
 function header(num,title,status=''){
  return '<div class="rc-sky">'+closeButton+'<div class="rc-label">Задание № '+escape(num)+'</div><h2 id="solutionTitle">'+title+'</h2>'+status+'</div>'
 }
 function show(box,options,result){
  const {num,draft,question}=options
  const {parts,reviewed,finish}=result
  const steps=sections(parts),answer=parts.find(b=>b.final)?.text
  const programs=steps.flatMap(s=>s.blocks.filter(b=>b.code).map(b=>({title:s.title,code:b.code})))
  const views=[['steps','book','Разбор']]
  if(programs.length)views.push(['programs','code','Код'])
  if(question)views.push(['question','file','Условие'])
  if(draft?.code||draft?.answer)views.push(['draft','edit','Моя попытка'])
  const status=reviewed?'0 баллов · без награды':result.solved?'Решено самостоятельно':''
  const tag=status?'<span class="rc-mark '+(reviewed?'':'rc-solved')+'">'+status+'</span>':''
  box.className='rc-reader'
  box.innerHTML=header(num,'Решение',tag)+
   '<div class="rc-views" role="group" aria-label="Материалы задания">'+views.map(([key,pic,text])=>
    '<button type="button" data-view="'+key+'" aria-controls="rcContent">'+icon(pic)+text+'</button>').join('')+'</div>'+
   '<div class="rc-content" id="rcContent" tabindex="0" role="region" aria-label="Материалы решения"></div>'+
   '<div class="rc-foot"></div>'
  const content=box.querySelector('.rc-content'),foot=box.querySelector('.rc-foot')
  const positions=new Map()
  let page=0,mode='steps',current=''
  const final=answer?'<div class="rc-answer"><strong>Ответ</strong><samp>'+escape(answer)+'</samp></div>':''
  function paint(view,index=page,focus=true){
   if(current)positions.set(current,content.scrollTop)
   mode=view;page=index;current=mode+':'+page
   for(const button of box.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===view))
   const step=steps[page],last=page===steps.length-1
   const title=s=>'<h3>'+escape(s)+'</h3>'
   if(mode==='steps'){
    content.innerHTML=title(step.title)+step.blocks.map(render).join('')+(last?final:'')
   }else if(mode==='programs'){
    content.innerHTML=programs.map(o=>title(o.title)+source(o.code)).join('')+final
   }else if(mode==='question'){
    content.innerHTML=title('Условие задания')
    const clone=question.cloneNode(true)
    clone.removeAttribute('id');clone.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'))
    for(const img of clone.querySelectorAll('img')){
     const trigger=document.createElement('button')
     trigger.type='button';trigger.className='rc-image';trigger.setAttribute('aria-label','Увеличить изображение')
     img.replaceWith(trigger);trigger.append(img)
    }
    content.append(clone)
   }else{
    content.innerHTML=title('Моя попытка')+(draft.code?source(draft.code,'Ход решения'):'')+
     (draft.answer?'<div class="rc-result"><b>Мой ответ</b><samp>'+escape(draft.answer)+'</samp></div>':'')+final
   }
   const picker=steps.length>1?'<label class="rc-pick">Шаг '+(page+1)+' из '+steps.length+icon('down')+
    '<select aria-label="Перейти к шагу">'+steps.map((s,i)=>'<option value="'+i+'" '+(i===page?'selected':'')+'>'+(i+1)+'. '+escape(s.title)+'</option>').join('')+'</select></label>':''
   const done=finish?'К Деду Морозу':'К задаче'
   foot.innerHTML=mode==='steps'?
    '<button class="rc-prev" type="button" '+(!page?'disabled':'')+' aria-label="Предыдущий шаг">'+icon('back')+'<span>Назад</span></button>'+picker+
    '<button type="button" class="primary rc-next">'+(last?done:'Далее')+icon('next')+'</button>':
    '<button type="button" class="rc-prev">'+icon('back')+'К разбору</button><button type="button" class="primary rc-exit">'+done+'</button>'
   if(steps.length===1&&mode==='steps')foot.querySelector('.rc-prev').style.visibility='hidden'
   if(foot.querySelector('select'))foot.querySelector('select').onchange=e=>paint('steps',Number(e.target.value))
   foot.querySelector('.rc-prev').onclick=()=>paint('steps',mode==='steps'?page-1:page)
   foot.querySelector('.primary').onclick=()=>mode==='steps'&&!last?paint('steps',page+1):box.close()
   content.setAttribute('aria-label',mode==='steps'?'Шаг '+(page+1)+' из '+steps.length+'. '+step.title:content.querySelector('h3').textContent)
   content.scrollTop=positions.get(current)||0
   if(focus)content.focus({preventScroll:true})
  }
  for(const btn of box.querySelectorAll('[data-view]'))btn.onclick=()=>paint(btn.dataset.view,page,false)
  content.onclick=e=>{
   const b=e.target.closest('button')
   if(b?.classList.contains('rc-copy'))copy(b)
   if(b?.classList.contains('rc-image'))enlarge(b.querySelector('img'))
  }
  box.querySelector('.rc-close').onclick=()=>box.close()
  paint('steps')
 }
 function open(box,options){
  if(box.open)return
  const {num,confirm,load,onClose}=options
  let pending=false,loaded=false
  box.className='rc-confirm'
  box.setAttribute('aria-labelledby','solutionTitle')
  box.innerHTML=header(num,confirm?'Открыть решение?':'Разбор задачи')+
   '<div class="rc-choice">'+(confirm?
    '<p>Если откроешь разбор, за это задание будет <strong>0 баллов</strong>. Получить за него игрушку уже не получится.</p>'+
    '<p>Остальные награды сохранятся. Дед Мороз всё равно придёт в финале.</p>'+
    '<button class="primary" type="button" id="keepTrying" autofocus>Продолжить решать'+icon('next')+'</button>'+
    '<button type="button" id="revealCode">'+icon('book')+'Открыть без награды</button>':'')+
    '<div role="status" class="rc-status"></div></div>'
  const status=box.querySelector('.rc-status')
  box.oncancel=e=>{if(pending&&confirm)e.preventDefault()}
  box.onclose=()=>{
   if(box.open)return
   box.replaceChildren()
   box.oncancel=null;box.onclose=null
   onClose?.(loaded)
  }
  box.querySelector('.rc-close').onclick=()=>box.close()
  async function fetchParts(){
   if(pending)return
   pending=true
   if(confirm)box.querySelectorAll('button').forEach(b=>b.disabled=true)
   status.textContent='Загружаем разбор…'
   try{
    const response=await load()
    if(!box.open||!status.isConnected)return
    if(!response?.parts?.length)throw Error('unavailable')
    loaded=true
    show(box,options,response)
   }catch(error){
    if(!status.isConnected)return
    box.querySelectorAll('button').forEach(b=>b.disabled=false)
    status.textContent=error.message==='unavailable'?'Разбор пока недоступен. Попробуй позже.':
     confirm?'Связь прервалась. Обнови страницу, чтобы проверить, сохранился ли выбор.':'Разбор не загрузился. Закрой окно и попробуй снова.'
   }finally{pending=false}
  }
  if(confirm){
   box.querySelector('#keepTrying').onclick=()=>box.close()
   box.querySelector('#revealCode').onclick=fetchParts
  }
  box.showModal()
  if(!confirm)fetchParts()
 }
 return {open,sections}
})()
