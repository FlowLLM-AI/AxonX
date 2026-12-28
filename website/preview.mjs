import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import { base } from './navigation.mjs'

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
}
const routes = new Map()
for (const path of await readdir('dist', { recursive: true })) {
  if (!types[extname(path)]) continue
  const url = base + path.replaceAll('\\', '/')
  routes.set(url, path)
  routes.set(url.replace(/\/index\.html$/, '/').replace(/\.html$/, ''), path)
}
const server = createServer(async (req, res) => {
  const path = routes.get(req.url.split('?')[0])
  try {
    const body = await readFile('dist/' + (path ?? '404.html'))
    res.writeHead(path ? 200 : 404, { 'Content-Type': types[extname(path ?? '404.html')] })
    res.end(body)
  } catch {
    res.writeHead(500).end()
  }
})
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}${base}`)
})
