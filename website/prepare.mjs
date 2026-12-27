import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { languages, pages, repository } from './navigation.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = join(root, 'website/.generated')
const assets = join(output, 'public')
const docs = new Map(languages.flatMap(lang => pages.map(([file, route]) => [
  `docs/${lang}/${file}.md`, `/${lang}/${route}`,
])))

// Only copy declared pages and assets. Local design drafts stay outside the site.
await rm(output, { force: true, recursive: true })
await mkdir(join(assets, 'figure'), { recursive: true })
for (const asset of ['axonx-icon.svg', 'axonx-logo.svg']) {
  await copyFile(join(root, 'studio/public', asset), join(assets, asset))
}
for (const asset of ['axonx-research.svg', 'publication.svg']) {
  await copyFile(join(root, 'docs/figure', asset), join(assets, 'figure', asset))
}

function rewrite(file, target) {
  if (/^(https?:|#)/.test(target)) return target
  const [name, anchor] = target.split('#')
  const path = resolve(root, dirname(file), name)
  const key = relative(root, path).replaceAll('\\', '/').replace(/\/$/, '')
  if (key.startsWith('..') || !existsSync(path)) throw Error(`${file} links to ${target}`)
  const suffix = anchor ? '#' + anchor : ''
  if (docs.has(key)) return docs.get(key) + suffix
  if (key.startsWith('docs/figure/')) return '/' + key.slice(5)
  const type = name.endsWith('/') ? 'tree' : 'blob'
  return `${repository}/${type}/main/${key}${suffix}`
}

for (const [file, route] of docs) {
  const md = await readFile(join(root, file), 'utf8')
  const rendered = md.replace(/\]\(([^)\s]+)\)/g, (_, target) => '](' + rewrite(file, target) + ')')
    .replace(/^!\[([^\]]+)\]\((\/figure\/[\w-]+\.svg)\)$/gm,
      (_, alt, src) => '<Diagram src="' + src + '" alt="' + alt.replaceAll('"', '&quot;') + '" />')
  const dest = join(output, route + '.md')
  const label = route.startsWith('/zh/') ? '查看文档源码' : 'View page source'
  await mkdir(dirname(dest), { recursive: true })
  await writeFile(dest, `${rendered}\n---\n\n[${label}](${repository}/blob/main/${file})\n`)
}
for (const lang of languages) {
  await writeFile(join(output, lang, 'index.md'), '---\nlayout: page\nsidebar: false\noutline: false\n---\n\n<Home />\n')
}
await writeFile(join(output, 'index.md'), '---\nlayout: page\nsidebar: false\noutline: false\n---\n\n<Home />\n')
