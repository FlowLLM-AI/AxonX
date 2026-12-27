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
        <p>{{ zh ? '在本地运行 A158 策略。沿着每一步保存的文件回看研究过程，再到只读 Studio 核对持仓、订单和净值。' : 'Run A158 locally. Trace each step through the files it saves, then check holdings, orders and net value in the read-only Studio.' }}</p>
        <div class="entry">
          <a :href="url('getting-started/quickstart')">{{ zh ? '安装与启动' : 'Install and start' }}</a>
          <a :href="url('research/workflow')">{{ zh ? '试跑合成行情' : 'Try synthetic data' }} →</a>
        </div>
      </div>
      <Diagram src="/figure/axonx-research.svg"
        :alt="zh ? '从准备特征到发布回测账户的五步 A158 研究流程' : 'The five A158 tasks from feature preparation to a published backtest'" />
    </section>
    <section class="trace">
      <h2>{{ zh ? '一次研究，五个执行 ID' : 'One run, five execution IDs' }}</h2>
      <p>{{ zh ? '选择研究阶段，查看它保存的文件。' : 'Select a stage to see what it saves.' }}</p>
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
    <nav class="directory" :aria-label="zh ? '文档目录' : 'Documentation'">
      <section v-for="group in sections" :key="group.en">
        <h2>{{ zh ? group.zh : group.en }}</h2>
        <a v-for="item in group.pages" :key="item[0]" :href="url(item[1])">{{ item[zh ? 3 : 2] }}</a>
      </section>
    </nav>
  </main>
</template>
