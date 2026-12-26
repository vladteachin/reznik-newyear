// Изолированный импорт трёх ученических наборов. Без --apply сети и записи нет.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {appendLessons} from '../lesson-sets.mjs'
import rpc from '../../api/_rpc.js'

const sets = JSON.parse(readFileSync(new URL('../lesson-sets.json',import.meta.url),'utf8'))
const counts = new Map([[1,27],[7,12],[8,16]])
const students = sets.filter(s => counts.has(s.variant))

export function studentRows(keys) {
  if (students.length !== counts.size || students.some(s => s.tasks.length !== counts.get(s.variant)))
    throw Error('Изменились состав или размеры ученических вариантов. Сверьте комплект.')
  if (!keys || typeof keys !== 'object' || Array.isArray(keys))
    throw Error('Нужен файл student-keys.json')
  const rows = []
  appendLessons(students,keys,{bank:{}, order:[], rows})
  if (Object.keys(keys).length !== rows.length) throw Error('Лишние ключи в комплекте')
  for (const {tasks} of students) for (const {id,fields} of tasks) {
    const {answer,solution} = keys[id]
    const size = fields?.columns ? 2*(fields.rows || 1) : fields?.size
    if (typeof answer !== 'string' || (size && answer.trim().split(/\s+/).length !== size))
      throw Error('Проверьте формат ответа для '+id)
    if (solution.some(s => !s || s.code?.includes('example-only') ||
      ('img' in s && !/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/]+=*$/.test(s.img))))
      throw Error('Проверьте разбор для '+id)
  }
  return rows
}

export async function importStudents(keys, apply = false) {
  const rows = studentRows(keys)
  if (!apply) return rows.length
  if (await rpc('ny_seed',{p_rows:rows}) !== rows.length)
    throw Error('Сверьте количество записей в базе')
  for (const {variant,tasks} of students) {
    if (await rpc('ny_exam_ready',{p_level:'lesson-'+variant,p_tasks:tasks.map(t => t.id)}) !== true)
      throw Error('После записи вариант '+variant+' не прошёл проверку готовности')
  }
  return rows.length
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file,flag,...extra] = process.argv.slice(2)
  if (!file || file.startsWith('--') || (flag !== undefined && flag !== '--apply') || extra.length)
    throw Error('node dev/hosting/lessons.mjs /private/student-keys.json [--apply]')
  let keys
  try { keys = JSON.parse(readFileSync(file,'utf8')) }
  catch { throw Error('Не удалось прочитать файл с закрытыми материалами') }
  const apply = flag === '--apply'
  const count = await importStudents(keys,apply)
  console.log(apply ? 'Записано и проверено заданий' : 'Проверено локально, без записи в базу',count)
}
