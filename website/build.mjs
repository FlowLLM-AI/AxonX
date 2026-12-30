import { buildSite, chip } from '@flowllm-ai/docs'
import { implementations, pages, repository, sections, base } from './navigation.mjs'
import { landing } from './landing.mjs'

const routes = new Map(pages.map(([key, route]) => [key, route]))

// AxonX headings use dashes for punctuation and a prefix for numbered sections.
function headingId(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}·。，、：！？【】]+/gu, '-')
    .replace(/^-|-$/g, '').replace(/^(\d)/, '_$1').toLowerCase()
}

buildSite(new URL('../', import.meta.url), {
  name: 'AxonX',
  repo: repository,
  homepage: 'https://flowllm-ai.github.io' + base,
  themeKey: 'axonx-theme',
  title: t => t('Trace an A158 backtest from market inputs to a published account.', '从行情快照到可复查的回测账户。'),
  mark: 'axonx-icon.svg',
  wordmark: 'axonx-logo.svg',
  rootHome: 'en',
  prefix: lang => lang + '/',
  implementation: ({ key }) => implementations[key],
  headingId, landing,
  landingScript: false,
  footer: t => [['quickstart', t('Install', '安装')], ['workflow', t('Research', '研究流程')], ['plugins', t('Plugins', '插件')]],
  prepare({ copy, write, read }) {
    for (const name of ['axonx-icon.svg', 'axonx-logo.svg']) copy('studio/public/' + name, name)
    for (const name of ['axonx-research.svg', 'publication.svg', 'cutoff.svg']) copy('docs/figure/' + name, 'figure/' + name)
    write('404.html', `<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found · AxonX</title>
      <h1>404</h1><a href="${base}en/">AxonX documentation</a> · <a href="${base}zh/">AxonX 中文文档</a></html>`)
    return { illustration: chip(read('studio/public/axonx-icon.svg')) }
  },
  navigation(t, lang) {
    const tabs = sections.map(section => {
      const title = section[lang]
      const keys = section.pages.map(([key]) => key)
      return { id: keys[0], title, groups: [{ title, keys }] }
    })
    return { tabs, labels: Object.fromEntries(pages.map(([key, , en, zh]) => [key, t(en, zh)])) }
  },
  route({ key, folder, prefix }) {
    return { file: folder + key + '.md', url: prefix + routes.get(key) }
  },
})
