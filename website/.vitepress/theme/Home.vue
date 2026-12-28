<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { sections } from '../../navigation.mjs'

const { lang } = useData()
const zh = computed(() => lang.value.startsWith('zh'))
const url = (route: string) => withBase((zh.value ? '/zh/' : '/en/') + route)
const stages = [
  ['ETL', 'features.parquet', 'Prepare 158 features and keep the quotes needed for valuation.', '计算 158 列特征，另存用于估值的行情。'],
  ['Train', 'model.txt', 'Fit LightGBM on outcomes known before the cutoff.', '只用截止日前已知的标签训练 LightGBM。'],
  ['Predict', 'scores.parquet', 'Score each stock by date with the saved model.', '用保存的模型逐日计算每只股票的得分。'],
  ['Rank', 'ranks.parquet', 'Rank the full market and CSI 300 pools separately.', '为全市场和沪深 300 分别生成排名。'],
  ['Backtest', 'commit.json', 'Publish validated accounts. Studio can now read holdings and orders.', '账户校验通过后整组发布。此时 Studio 才能查询持仓和订单。'],
]
const selected = ref(0)
const current = computed(() => stages[selected.value])
</script>

<template>
  <main class="research-home">
    <section class="intro">
      <div>
        <img :src="withBase('/axonx-logo.svg')" alt="AxonX" class="wordmark" width="572" height="128">
        <h1 v-if="zh">从一份行情快照，<br>复现一次回测</h1>
        <h1 v-else>Trace a backtest<br>to its inputs</h1>
        <p>{{ zh ? 'AxonX 在本地运行量化研究。用内置 A158 策略从行情生成排名，打开只读 Studio 核对持仓、订单和净值。' : 'AxonX runs quantitative research locally. Use the built-in A158 strategy to rank stocks, then check holdings, orders and net value in the read-only Studio.' }}</p>
        <div class="entry">
          <a href="#quickstart">{{ zh ? '安装与启动' : 'Install and start' }}</a>
          <a :href="url('research/workflow')">{{ zh ? '试跑合成行情' : 'Try synthetic data' }} →</a>
        </div>
      </div>
      <Diagram src="/figure/axonx-research.svg"
        :alt="zh ? '从准备特征到发布回测账户的五步 A158 研究流程' : 'The five A158 tasks from feature preparation to a published backtest'" />
    </section>
    <section class="trace">
      <h2>{{ zh ? '为什么分五步运行？' : 'Why split a run into five tasks?' }}</h2>
      <p>{{ zh ? '每步都有自己的执行 ID 和产物。想比较持有 10 只和 20 只股票的结果？复用已有排名，只重跑回测。选择下方阶段，查看它保存的文件。' : 'Each task saves its own files under a separate execution ID. To compare 10 holdings with 20, reuse the ranking and rerun just the backtest. Pick a stage to inspect its output.' }}</p>
      <div class="stages">
        <button v-for="(stage,i) in stages" :key="stage[0]" type="button"
          :aria-pressed="i === selected" @click="selected = i">
          <span>0{{ i+1 }}</span>{{ stage[0] }}
        </button>
      </div>
      <div class="result" aria-live="polite">
        <code>{{ current[1] }}</code>
        <span>{{ current[zh ? 3 : 2] }}</span>
      </div>
    </section>
    <section id="quickstart" class="start">
      <h2>{{ zh ? '快速开始' : 'Quick start' }}</h2>
      <p>{{ zh ? '在 Linux、macOS 或 WSL 上准备 Python 3.12+。任选一种安装方式，无需行情就能打开 Studio。' : 'Use Python 3.12+ on Linux, macOS or WSL. Choose one install method. You can open Studio without market data.' }}</p>
      <div class="installs">
        <div>
          <h3>{{ zh ? '从 PyPI 安装' : 'Install from PyPI' }}</h3>
          <p>{{ zh ? '发布包包含 Studio 和 A158。' : 'The wheel includes Studio and A158.' }}</p>
          <pre><code>pip install axonx</code></pre>
        </div>
        <div>
          <h3>{{ zh ? '从源码安装' : 'Install from source' }}</h3>
          <p>{{ zh ? '先用 Node.js 22.13+ 和 npm 构建 Studio。' : 'Build Studio first with Node.js 22.13+ and npm.' }}</p>
          <pre><code>git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio &amp;&amp; npm ci &amp;&amp; npm run build)
pip install -e ".[dev]"</code></pre>
        </div>
      </div>
      <details>
        <summary>{{ zh ? '启动 Studio 并验证连接' : 'Start Studio and verify the connection' }}</summary>
        <p>{{ zh ? '在相同目录和 Python 环境中打开两个终端。各执行一次下面的命令，输入同一个私密令牌。' : 'Open two terminals in the same directory and Python environment. Run this command in each and enter the same private token.' }}</p>
        <pre><code>export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"</code></pre>
        <p>{{ zh ? '终端 A · 启动服务并保持运行。' : 'Terminal A · Leave the service running.' }}</p>
        <pre><code>axonx start workspace.root=./.axonx/research</code></pre>
        <p>{{ zh ? '终端 B · 检查服务是否就绪。' : 'Terminal B · Check that the service is ready.' }}</p>
        <pre><code>axonx health_check --url http://127.0.0.1:8081</code></pre>
        <p>{{ zh ? '看到 ready 为 true 后，打开 http://127.0.0.1:8081/，用用户名 studio 和刚才的令牌登录。完成后在终端 A 按 Ctrl+C。' : 'When ready is true, open http://127.0.0.1:8081/ and sign in as studio with your token. Press Ctrl+C in terminal A when done.' }}</p>
      </details>
      <a :href="url('getting-started/quickstart')">{{ zh ? '完整安装指南' : 'Full installation guide' }} →</a>
    </section>
    <nav class="directory" :aria-label="zh ? '文档目录' : 'Documentation'">
      <section v-for="group in sections" :key="group.en">
        <h2>{{ zh ? group.zh : group.en }}</h2>
        <a v-for="item in group.pages" :key="item[0]" :href="url(item[1])">{{ item[zh ? 3 : 2] }}</a>
      </section>
    </nav>
  </main>
</template>
