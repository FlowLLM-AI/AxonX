import { choices, panels, more, codeBlock, icon, visual } from '@flowllm-ai/docs'

const stages = [
  ['ETL', 'features.parquet', 'Prepare 158 features and keep the quotes needed for valuation.', '计算 158 列特征，另存用于估值的行情。'],
  ['Train', 'model.txt', 'Fit LightGBM on outcomes known before the cutoff.', '只用截止日前已知的标签训练 LightGBM。'],
  ['Predict', 'scores.parquet', 'Score each stock by date with the saved model.', '用保存的模型逐日计算每只股票的得分。'],
  ['Rank', 'ranks.parquet', 'Rank the full market and CSI 300 pools separately.', '为全市场和沪深 300 分别生成排名。'],
  ['Backtest', 'commit.json', 'Publish validated accounts. Studio can now read holdings and orders.', '账户校验通过后整组发布。此时 Studio 才能查询持仓和订单。'],
]

export function landing(page, site, link) {
  const { t, root } = page
  const ports = [
    ['file', 'Inputs', link('tushare')], ['steps', 'A158', link('workflow')],
    ['sliders', 'Plugins', link('plugins')], ['timeline', 'Studio', link('studio')],
    ['cli', 'CLI', link('quickstart')], ['clock', 'Backtest', link('backtest')],
  ]
  const items = stages.map(([name, file, en, zh], i) => [
    name, `<span>0${i + 1}</span>${name}`, `<code>${file}</code><span>${t(en, zh)}</span>`,
  ])
  return `<main id="main">
    <section class="hero"><div class="wrap">
      <div class="headline">
        <div class="product">AxonX <span>A158</span></div>
        <h1>${t('Trace a backtest', '从一份行情快照')} <span>${t('to its inputs', '复现一次回测')}</span></h1>
        <p class="lead">${t('AxonX runs quantitative research locally. Use the built-in A158 strategy to rank stocks, then check holdings, orders and net value in the read-only Studio.', 'AxonX 在本地运行量化研究。用内置 A158 策略从行情生成排名，打开只读 Studio 核对持仓、订单和净值。')}</p>
        <div class="actions">
          <a class="primary" href="#quickstart">${t('Install and start', '安装与启动')}${icon('arrow')}</a>
          ${more(link('workflow'), t('Try synthetic data', '试跑合成行情'))}
        </div>
      </div>
      ${visual(page, t('Explore AxonX', '探索 AxonX'), ports)}
    </div></section>
    <section class="trace"><div class="wrap">
      <div class="eyebrow">A158</div>
      <h2>${t('Why split a run into five tasks?', '为什么分五步运行？')}</h2>
      <p>${t('Each task saves its own files under a separate execution ID. To compare 10 holdings with 20, reuse the ranking and rerun just the backtest. Pick a stage to inspect its output.', '每步都有自己的执行 ID 和产物。想比较持有 10 只和 20 只股票的结果？复用已有排名，只重跑回测。选择下方阶段，查看它保存的文件。')}</p>
      <img data-diagram src="${root}figure/axonx-research.svg" width="1120" height="456"
        alt="${t('The five A158 tasks from feature preparation to a published backtest', '从准备特征到发布回测账户的五步 A158 研究流程')}">
      ${choices('stage', t('Research stages', '研究阶段'), items)}
      ${panels('stage', items)}
    </div></section>
    <section id="quickstart" class="start wrap">
      <h2>${t('Quick start', '快速开始')}</h2>
      <p>${t('Use Python 3.12+ on Linux, macOS or WSL. Use the source install to try Studio without market data.', '在 Linux、macOS 或 WSL 上准备 Python 3.12+。按下方源码步骤安装，无需行情就能打开 Studio。')}</p>
      <div class="installs">
        <div>
          <h3>${t('Install from PyPI', '从 PyPI 安装')}</h3>
          <p>${t('Inspect the published CLI with axonx --help.', '安装后用 axonx --help 查看已发布的命令。')}</p>
          ${codeBlock(`pip install axonx`, 'sh', t)}
        </div>
        <div>
          <h3>${t('Install from source', '从源码安装')}</h3>
          <p>${t('Build Studio first with Node.js 22.13+ and npm.', '先用 Node.js 22.13+ 和 npm 构建 Studio。')}</p>
          ${codeBlock(`git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"`, 'sh', t)}
        </div>
      </div>
      <details>
        <summary>${t('Start Studio after installing from source', '从源码安装后启动 Studio 并验证连接')}</summary>
        <p>${t('Open two terminals in the same directory and Python environment. Run this command in each and enter the same private token.', '在相同目录和 Python 环境中打开两个终端。各执行一次下面的命令，输入同一个私密令牌。')}</p>
        ${codeBlock(`export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"`, 'sh', t)}
        <p>${t('Terminal A · Leave the service running.', '终端 A · 启动服务并保持运行。')}</p>
        ${codeBlock(`axonx start workspace.root=./.axonx/research`, 'sh', t)}
        <p>${t('Terminal B · Check that the service is ready.', '终端 B · 检查服务是否就绪。')}</p>
        ${codeBlock(`axonx health_check --url http://127.0.0.1:8081`, 'sh', t)}
        <p>${t('When ready is true, open http://127.0.0.1:8081/ and sign in as studio with your token. Press Ctrl+C in terminal A when done.', '看到 ready 为 true 后，打开 http://127.0.0.1:8081/，用用户名 studio 和刚才的令牌登录。完成后在终端 A 按 Ctrl+C。')}</p>
      </details>
      ${more(link('quickstart'), t('Full installation guide', '完整安装指南'))}
    </section>
    <nav class="directory wrap" aria-label="${t('Documentation', '文档目录')}">
      ${site.tabs.map(tab => `<section><h2>${tab.title}</h2>
        ${tab.groups[0].keys.map(key => `<a href="${link(key)}">${site.pages.get(key).label}</a>`).join('')}
      </section>`).join('')}
    </nav>
  </main>`
}
