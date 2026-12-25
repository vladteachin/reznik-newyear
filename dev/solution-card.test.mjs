import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const card=read('solution-card.js'),game=read('game.js'),data=read('data.js')
const {sections}=runInNewContext(card+'\nsolutionCard')

test('Шаги сохраняют порядок таблиц, картинок и кода. Итог остаётся отдельно',()=>{
 const rows=[{heading:true,text:'Шаг 1. Ввод'},{table:{columns:['x'],rows:[['a']]}},
  {img:'diagram.svg'},{heading:true,text:'2. Проверка'},{code:'pass'},{final:true,text:'итог'}]
 const steps=sections(rows)
 assert.deepEqual(Array.from(steps,s=>s.title),['Ввод','Проверка'])
 assert.deepEqual(Array.from(steps.flatMap(s=>s.blocks)),[rows[1],rows[2],rows[4]])
 assert.equal(sections([{text:'Текст без заголовка'}])[0].blocks.length,1)
 assert.equal(sections([{final:true,text:'итог'}])[0].title,'Ответ')
})

// Подставляем только окружение окна и сервер. Прогресс считает сама игра.
function student(){
 const events=[],draft={code:'черновик',answer:'попытка'},box={}
 const ctx={
  solutionCard:{open(node,options){assert.equal(node,box);ctx.options=options}},
  $:name=>name==='#solution'?box:{focus:()=>events.push(name)},
  bank:{first:['1']},draft:()=>draft,game:{querySelector:()=>({})},
  player:{set:['first','second'],sid:'example',goal:2,reviews:true},
  persist:()=>events.push('save'),render:()=>events.push('render'),
  request:async(action,sid,args)=>{
   assert.equal(sid,'example');assert.equal(args.task,'first')
   events.push(action)
   if(action==='solution')return [{text:'текст'}]
   assert.equal(action,'reveal');assert.equal(args.confirm,true)
   return ctx.response
  },
  startIfReady:async p=>{events.push('checkFinale');return p.pending==='first'},
  response:{solution:[{text:'текст'}],revealed:true,solved:false}
 }
 const src=data+'\napi=request;const state=fresh(2,0);\n'+
  game.slice(game.indexOf('function signalFor('),game.indexOf('function showTarget('))+
  game.slice(game.indexOf('function updateReview('),game.indexOf('function retryOptions('))+
  '\n;({state,markDone,openSolution,independent})'
 const logic=runInNewContext(src,ctx)
 return {events,ctx,draft,...logic,open:()=>{logic.openSolution(0);return ctx.options}}
}

test('Отмена сохраняет попытку и не запрашивает материалы',async()=>{
 const s=student(),view=s.open()
 assert.equal(view.confirm,true)
 assert.equal('draft' in view,false)
 await view.onClose(false)
 assert.deepEqual(s.events,['#check input'])
 assert.equal(s.draft.code,'черновик')
 assert.ok(!s.state.reviewed[0])
})

test('Открытие после ошибки не даёт балл. Повторный просмотр только читает',async()=>{
 const s=student(),view=s.open()
 const result=await view.load()
 assert.equal(result.reviewed,true)
 assert.equal(s.independent(s.state),0)
 assert.deepEqual(s.events,['reveal','save'])
 await view.onClose(true)
 assert.deepEqual(s.events.slice(-2),['render','#next'])
 const again=s.open()
 assert.equal(again.confirm,false)
 assert.equal((await again.load()).reviewed,true)
 assert.equal(s.events.at(-1),'solution')
})

test('Ученик сохраняет заработанный балл, в том числе при ответе из другой вкладки',async()=>{
 const s=student()
 s.ctx.response={solution:[{text:'текст'}],solved:true,revealed:false}
 const view=s.open()
 assert.equal((await view.load()).reviewed,false)
 await view.onClose(true)
 const again=s.open()
 assert.equal(again.confirm,false)
 assert.equal((await again.load()).solved,true)
 assert.equal(s.independent(s.state),1)
 assert.equal(s.events.filter(e=>e==='reveal').length,1)
})

test('Пустой ответ сервера не помечает задание как просмотренное',async()=>{
 const s=student()
 s.ctx.response={solution:[],revealed:true}
 await assert.rejects(s.open().load(),/unavailable/)
 assert.deepEqual(s.events,['reveal'])
 assert.ok(!s.state.reviewed[0])
})

test('Назначенный финал ждёт закрытия разбора и не перекрывает его',async()=>{
 const s=student(),view=s.open()
 s.ctx.response.pending='first'
 assert.equal((await view.load()).finish,true)
 assert.deepEqual(s.events,['reveal','save'])
 await view.onClose(true)
 assert.deepEqual(s.events,['reveal','save','checkFinale'])
})
