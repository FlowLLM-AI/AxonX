// Each page has one Markdown source per language. Keep published routes stable.
export const sections = [
  {
    en: 'Get started', zh: '快速开始',
    pages: [
      ['quickstart', 'getting-started/quickstart', 'Install and start', '安装与启动'],
      ['studio', 'getting-started/studio', 'Read Studio', '读懂 Studio'],
    ],
  },
  {
    en: 'Research', zh: '研究流程',
    pages: [
      ['workflow', 'research/workflow', 'Run A158', 'A158 五步研究'],
      ['tushare', 'research/tushare', 'Market inputs', '行情输入'],
      ['backtest', 'research/backtest', 'Audit a backtest', '核对回测'],
    ],
  },
  {
    en: 'Operations', zh: '运行手册',
    pages: [
      ['queries', 'guides/overview', 'Query Studio', '查询接口'],
      ['studio-components', 'guides/deployment', 'Workspaces and schedules', '工作区与调度'],
      ['troubleshooting', 'guides/operations', 'Troubleshooting', '按现象排查'],
    ],
  },
  {
    en: 'How it works', zh: '工作原理',
    pages: [
      ['architecture', 'concepts/architecture', 'Jobs and tasks', '应用与任务'],
      ['task-protocol', 'reference/task-contracts', 'Display protocol', '展示协议'],
    ],
  },
  {
    en: 'Developers', zh: '开发者',
    pages: [
      ['plugins', 'plugins/management', 'Write a plugin', '编写任务插件'],
      ['code-layout', 'dev_guide', 'Code map', '代码导航'],
    ],
  },
]
export const languages = ['en', 'zh']
export const pages = sections.flatMap(section => section.pages)
export const repository = 'https://github.com/FlowLLM-AI/AxonX'
export const base = '/AxonX/'

// One implementation entry per guide, shared by both translations.
export const implementations = {
  quickstart: 'axonx/builtin/config/default.yaml',
  studio: 'studio/src/selection.ts',
  workflow: 'axonx/core/tasks/research.py',
  tushare: 'axonx/plugins/a158/data/dataset.py',
  backtest: 'axonx/plugins/a158/strategy/simulation.py',
  queries: 'axonx/plugins/studio/components/studio_reader/local.py',
  'studio-components': 'axonx/plugins/daily/steps/clock.py',
  troubleshooting: 'axonx/core/result/local.py',
  architecture: 'axonx/core/tasks/offline.py',
  'task-protocol': 'axonx/core/schema/result.py',
  plugins: 'axonx/plugins/a158/plugin.yaml',
  'code-layout': 'axonx/core/application.py',
}
