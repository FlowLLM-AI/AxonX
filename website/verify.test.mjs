import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { base, languages, implementations, pages, repository, sections } from './navigation.mjs'

const read = file => readFileSync(file, 'utf8')
const guides = languages.flatMap(lang => pages.map(([, route]) => lang + '/' + route + '.html'))
const html = ['index.html', ...languages.map(lang => lang + '/index.html'), ...guides]
const url = file => 'https://flowllm-ai.github.io' + base + file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')

test('every guide belongs to one section and has an English and Chinese source', () => {
  for (const lang of languages) {
    assert.deepEqual(readdirSync('../docs/' + lang).sort(), pages.map(([file]) => file + '.md').sort())
  }
  assert.deepEqual(readdirSync('dist', { recursive: true })
    .filter(file => file.endsWith('.html') && file !== '404.html')
    .map(file => file.replaceAll('\\', '/')).sort(), html.toSorted())
  for (const [name] of pages) {
    const examples = languages.map(lang => [...read('../docs/' + lang + '/' + name + '.md')
      .matchAll(/```(sh|bash|python|toml|yaml|json)\n([\s\S]+?)```/g)].map(([, type, source]) => {
        // Display labels are localized. Field names, IDs and values must agree.
        if (type === 'json') return JSON.parse(source, (key, value) =>
          key === 'label' && typeof value === 'string' && value.trim() ? '<label>' : value)
        return [type, source]
      }))
    assert.deepEqual(...examples, name)
  }
})

test('built links stay on the project base and point to real fragments or repository files', () => {
  const documents = new Map(html.map(file => [url(file), read('dist/' + file)]))
  for (const [from, body] of documents) {
    for (const [, target] of body.matchAll(/<(?:a|img|script|link)\b[^>]*?\b(?:href|src)="([^"]+)"/g)) {
      const link = new URL(target, from)
      const message = from + ' → ' + target
      if (link.href.startsWith(repository + '/')) {
        const path = link.pathname.replace(/^\/FlowLLM-AI\/AxonX\/(tree|blob)\/main\//, '')
        if (!path.startsWith('/')) assert.ok(existsSync(resolve('..', decodeURIComponent(path))), message)
        continue
      }
      if (link.origin !== new URL(from).origin) continue
      assert.ok(link.pathname.startsWith(base), message)
      const page = documents.get(link.origin + link.pathname)
      if (!page) {
        assert.ok(existsSync('dist/' + link.pathname.slice(base.length)), message)
        continue
      }
      if (link.hash) assert.ok(page.includes('id="' + decodeURIComponent(link.hash.slice(1)) + '"'), message)
    }
  }
})

test('the guide, source link and language switch refer to the same page', () => {
  for (const lang of languages) {
    for (const [file, route] of pages) {
      const body = read('dist/' + lang + '/' + route + '.html')
      assert.ok(body.includes(repository + '/blob/main/docs/' + lang + '/' + file + '.md'), file)
      const other = languages.find(key => key !== lang)
      const locale = body.match(/<a class="locale" hreflang="([^"]+)" href="([^"]+)"/)
      assert.equal(locale?.[1], other, file)
      const current = url(lang + '/' + route + '.html')
      const alternate = base + other + '/' + route
      assert.equal(new URL(locale[2], current).pathname, alternate, file)
      const translations = [...body.matchAll(/<a [^>]*href="([^"]+)"/g)]
        .filter(([, href]) => new URL(href, current).pathname === alternate)
      assert.equal(translations.length, 1, file)
    }
  }
})

test('every guide links to its implementation and its translated Markdown source', () => {
  assert.deepEqual(Object.keys(implementations).sort(), pages.map(([key]) => key).sort())
  for (const [key, route] of pages) {
    for (const lang of languages) {
      const other = languages.find(candidate => candidate !== lang)
      const source = read('../docs/' + lang + '/' + key + '.md')
      assert.ok(source.includes('](../' + other + '/' + key + '.md)'), key)
      const body = read('dist/' + lang + '/' + route + '.html')
      assert.ok(body.includes('class="implementation" href="' + repository + '/blob/main/' + implementations[key] + '"'), key)
    }
  }
})

test('both READMEs show the self-contained English diagram and independent installs', () => {
  for (const name of ['README.md', 'README_ZH.md']) {
    const md = read('../' + name)
    const lang = name === 'README.md' ? 'en' : 'zh'
    for (const [, route] of pages) {
      assert.ok(md.includes('](' + url(lang + '/' + route + '.html') + ')'), name + ' → ' + route)
    }
    assert.match(md, /docs\/figure\/axonx-research\.svg/)
    const quickstart = read('../docs/' + lang + '/quickstart.md')
    const install = lang + '/getting-started/quickstart.html'
    assert.ok(md.includes('](' + url(install) + '#docker)'))
    assert.ok(read('dist/' + install).includes('id="docker"'))
    assert.ok(quickstart.includes('docker compose exec axonx axonx list_task_runs'))
    for (const target of [lang + '/index.html', lang + '/getting-started/studio.html', lang + '/research/workflow.html']) {
      assert.ok(md.includes('href="' + url(target) + '"'), name + ' → ' + target)
    }
    const home = read('dist/' + lang + '/index.html')
    const commands = [...home.matchAll(/<pre><code data-language="sh">([\s\S]*?)<\/code><\/pre>/g)]
      .map(([, text]) => text.replace(/<\/?span[^>]*>/g, '').replaceAll('&amp;', '&').replaceAll('&quot;', '"').replace(/&#(?:39|x27);/g, "'"))
    assert.equal(commands.length, 5)
    for (const guide of [md, quickstart]) {
      for (const command of commands) assert.ok(guide.includes(command), command)
      assert.match(guide, /^pip install axonx$[\s\S]*^git clone [\s\S]*npm run build[\s\S]*^pip install -e "\.\[dev\]"$/m)
    }
    const workflow = read('../docs/' + lang + '/workflow.md')
    const demo = workflow.match(/^```sh\n[\s\S]*?^```$/m)?.[0]
    assert.ok(demo && md.includes(demo), name + ' → A158 demo')
    const prose = md.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, '')
    for (const [, target] of prose.matchAll(/(?:href="|src="|\]\()([^" )#]+)/g)) {
      if (!target.startsWith('http')) assert.ok(existsSync('../' + target), target)
    }
  }
  const diagram = read('dist/figure/axonx-research.svg')
  assert.match(diagram, /prefers-reduced-motion:\s*no-preference/)
  assert.match(diagram, /@keyframes/)
  for (const file of ['axonx-icon.svg', 'axonx-logo.svg', 'figure/axonx-research.svg', 'figure/publication.svg', 'figure/cutoff.svg']) {
    const svg = read('dist/' + file)
    const [, w, h] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)
    for (const [rect] of svg.matchAll(/<rect [^>]*>/g)) {
      if (/fill="(none|transparent)"/.test(rect)) continue
      const size = name => Number(rect.match(new RegExp(name + '="([0-9.]+)"'))?.[1])
      assert.ok(!((size('width') >= w * 0.98 && size('height') >= h * 0.98) ||
        (rect.includes('width="100%"') && rect.includes('height="100%"'))), file + ' has an opaque canvas')
    }
    assert.doesNotMatch(svg, /[\p{Script=Han}]|<script|href="https?:/u)
  }
})

test('each sidebar follows the current tab, including sections spanning multiple paths', () => {
  for (const lang of languages) {
    for (const section of sections) {
      const expected = section.pages.map(([, route]) => base + lang + '/' + route)
      for (const [, route] of section.pages) {
        const body = read('dist/' + lang + '/' + route + '.html')
        const sidebar = body.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/)?.[1]
        assert.ok(sidebar, route)
        const links = [...sidebar.matchAll(/href="([^"]+)"/g)].map(match =>
          new URL(match[1], url(lang + '/' + route + '.html')).pathname)
        assert.deepEqual(links, expected, route)
      }
    }
  }
})

test('Studio, site and README ship the same AxonX mark', () => {
  const mark = svg => svg.match(/<g id="axonx-mark">[\s\S]*?<\/g>/)?.[0].replace(/\s+/g, ' ')
  const icon = mark(read('../studio/public/axonx-icon.svg'))
  assert.ok(icon)
  for (const file of ['axonx-icon.svg', 'axonx-logo.svg', 'figure/axonx-research.svg']) {
    assert.equal(mark(read('dist/' + file)), icon, file)
  }
  for (const lang of languages) {
    for (const page of ['index', 'concepts/architecture']) {
      const body = read('dist/' + lang + '/' + page + '.html')
      assert.ok(body.includes('aria-haspopup="dialog"') && body.includes('<dialog'), page)
    }
  }
})
