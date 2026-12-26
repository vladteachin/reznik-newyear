// Production entry point. No demo database, sample accounts or dependencies.
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {isIP} from 'node:net'
import {readFileSync, readdirSync} from 'node:fs'
import {extname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import admin from '../../api/admin.js'
import game from '../../api/game.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8',
  '.webp':'image/webp', '.png':'image/png', '.gif':'image/gif', '.svg':'image/svg+xml',
  '.doc':'application/msword', '.xls':'application/vnd.ms-excel',
  '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ods':'application/vnd.oasis.opendocument.spreadsheet'
}

// Resolve only known public files on startup. A URL never becomes a filesystem path.
function publicFiles() {
  const entries = new Map()
  function add(name) {
    const body = readFileSync(join(root, name))
    const etag = '"' + createHash('sha256').update(body).digest('hex') + '"'
    entries.set('/'+name, {body, etag, type:types[extname(name)]})
  }
  add('index.html')
  add('roulette.html')
  add('inter.woff2')
  for (const page of ['/index.html','/roulette.html']) for (const [,name] of entries.get(page).body.toString().matchAll(/(?:src|href)="([\w-]+\.(?:js|css))(?:\?[^"]*)?"/g)) add(name)
  function collect(dir, allowed) {
    for (const item of readdirSync(join(root,dir), {withFileTypes:true})) {
      if (item.name.startsWith('.')) continue
      const name = dir+'/'+item.name
      if (item.isDirectory()) collect(name, allowed)
      if (item.isFile() && allowed.includes(extname(name))) add(name)
    }
  }
  collect('art', ['.webp','.png','.gif','.svg'])
  collect('files', ['.png','.txt','.doc','.xls','.xlsx','.ods'])
  return entries
}

function clientAddress(req, trusted) {
  // With NY_TRUST_PROXY=1 the front proxy must replace X-Real-IP on every request.
  const ip = trusted && isIP(req.headers['x-real-ip']) ? req.headers['x-real-ip'] : req.socket.remoteAddress
  delete req.headers['x-vercel-forwarded-for']
  req.headers['x-real-ip'] = req.headers['x-forwarded-for'] = ip
}

export function productionServer({basePath = '', trustProxy = false} = {}) {
  const base = basePath.replace(/\/$/, '')
  if (!/^(?:\/[a-zA-Z0-9_-]+)*$/.test(base)) throw Error('Invalid NY_BASE_PATH')
  const files = publicFiles()
  return createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    function end(code) { res.statusCode = code; res.end() }
    try {
      const path = req.url.split('?')[0]
      if (!path.startsWith('/') || path.startsWith('//')) return end(400)
      if (path === base || path === base+'/admin/' || path === base+'/admin.html') {
        res.setHeader('Location', base+(path === base ? '/' : '/admin')+req.url.slice(path.length))
        return end(308)
      }
      if (!path.startsWith(base+'/')) return end(404)
      const route = path.slice(base.length)
      if (route === '/api/game' || route === '/admin' || route === '/api/admin') {
        clientAddress(req,trustProxy)
        if (!['GET','HEAD','POST'].includes(req.method)) return end(405)
        return await (route === '/api/game' ? game : admin)(req,res)
      }
      const resource = files.get(route === '/' ? '/index.html' : route)
      if (!resource) return end(404)
      if (req.method !== 'GET' && req.method !== 'HEAD') return end(405)
      const {body,etag,type} = resource
      res.setHeader('Content-Type',type)
      res.setHeader('Cache-Control','public, no-cache')
      res.setHeader('ETag',etag)
      if (req.headers['if-none-match'] === etag) return end(304)
      res.setHeader('Content-Length',body.length)
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch {
      if (res.headersSent) res.destroy()
      else end(500)
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env
  for (const name of ['NY_SUPABASE_URL','NY_SUPABASE_KEY','NY_SERVER_KEY']) {
    if (!env[name]?.trim()) throw Error('Missing '+name)
  }
  if (![env.NY_TEACHER_AUTH,env.HNC_TEACHER_AUTH].some(x => /^v1:[a-f0-9]{32}:[a-f0-9]{64}:[a-f0-9]{64}$/.test(x?.trim()))) {
    throw Error('Set NY_TEACHER_AUTH or HNC_TEACHER_AUTH')
  }
  const port = Number(env.PORT || 8027)
  const host = env.NY_HOST || '127.0.0.1'
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT')
  const server = productionServer({basePath:env.NY_BASE_PATH, trustProxy:env.NY_TRUST_PROXY === '1'})
  server.listen(port,host,() => console.log('Happy New Code listening on port',port))
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => server.close())
}
