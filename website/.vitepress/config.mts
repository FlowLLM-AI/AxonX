import { defineConfig } from 'vitepress'
import { base, repository, sections } from '../navigation.mjs'

const themeKey = 'axonx-theme'

function locale(lang: 'en' | 'zh') {
  const zh = lang === 'zh'
  const groups = sections.map(section => ({
    collapsed: false,
    text: section[lang],
    items: section.pages.map(([, route, enTitle, zhTitle]) => ({
      text: zh ? zhTitle : enTitle,
      link: '/' + lang + '/' + route,
    })),
  }))
  return {
    label: zh ? '简体中文' : 'English',
    lang: zh ? 'zh-CN' : 'en-US',
    description: zh ? '从行情快照到可复查的回测账户。' : 'Trace an A158 backtest from market inputs to a published account.',
    themeConfig: {
      logoLink: base + lang + '/',
      nav: groups.map(group => ({ text: group.text, link: group.items[0].link,
        activeMatch: '^(' + group.items.map(item => item.link).join('|') + ')$' })),
      sidebar: Object.fromEntries(groups.flatMap(group =>
        group.items.map(item => [item.link, [group]])
      )),
      outline: { label: zh ? '本页内容' : 'On this page' },
      sidebarMenuLabel: zh ? '目录' : 'Menu',
      returnToTopLabel: zh ? '回到顶部' : 'Return to top',
      docFooter: { prev: zh ? '上一页' : 'Previous', next: zh ? '下一页' : 'Next' },
    },
  }
}
export default defineConfig({
  base,
  srcDir: '.generated',
  outDir: 'dist',
  title: 'AxonX',
  cleanUrls: true,
  appearance: { storageKey: themeKey },
  head: [
    ['link', { rel: 'icon', href: base + 'axonx-icon.svg' }],
    ['script', {}, `try {
      const key = '${themeKey}'
      if (!localStorage.getItem(key)) localStorage.setItem(key, 'light')
    } catch {}`],
  ],
  transformHead({ head }) {
    // VitePress 1.6 uses its global key before hydration, even with a custom storageKey.
    const check = head.find(([, attrs]) => attrs.id === 'check-dark-mode')
    if (check?.[2]) check[2] = check[2].replace('vitepress-theme-appearance', themeKey)
  },
  locales: { en: locale('en'), zh: locale('zh') },
  themeConfig: {
    ...locale('en').themeConfig,
    siteTitle: false,
    logo: { src: '/axonx-logo.svg', alt: 'AxonX' },
    socialLinks: [{ icon: 'github', link: repository }],
    search: { provider: 'local', options: { locales: { zh: { translations: {
      button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
      modal: { noResultsText: '没有结果', resetButtonTitle: '清空', footer: {
        selectText: '选择', navigateText: '切换', closeText: '关闭',
      } },
    } } } } },
  },
})
