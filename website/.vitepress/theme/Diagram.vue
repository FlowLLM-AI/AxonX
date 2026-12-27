<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'

defineProps<{ src: string; alt: string }>()
const { lang } = useData()
const zh = computed(() => lang.value.startsWith('zh'))
const viewer = ref<HTMLDialogElement>()
const enlarged = ref(false)
</script>

<template>
  <div class="diagram">
    <a :href="withBase(src)" aria-haspopup="dialog" :title="zh ? '放大查看' : 'Enlarge diagram'"
       @click.prevent="viewer?.showModal()">
      <img :src="withBase(src)" :alt="alt">
    </a>
    <dialog ref="viewer" :aria-label="alt" @click.self="viewer?.close()" @close="enlarged = false">
      <div class="controls">
        <button type="button" @click="enlarged = !enlarged">
          {{ enlarged ? (zh ? '查看全图' : 'Fit to window') : (zh ? '放大' : 'Zoom in') }}
        </button>
        <button type="button" autofocus @click="viewer?.close()">{{ zh ? '关闭' : 'Close' }}</button>
      </div>
      <div class="canvas" :class="{ enlarged }" tabindex="0">
        <img :src="withBase(src)" :alt="alt">
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.diagram { width: 100%; min-width: 0; }
.diagram a { display: block; cursor: zoom-in; }
.diagram img { width: 100%; margin: 0; }
dialog {
  width: min(96vw, 1240px);
  max-width: none;
  padding: 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  margin: auto;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
}
dialog::backdrop { background: rgb(4 15 31 / 65%); }
.controls { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 8px; }
.controls button { border-radius: 8px; padding: 6px 12px; background: var(--vp-c-bg-soft); font-size: 14px; }
.controls button:hover { color: var(--vp-c-brand-1); }
.canvas { max-height: calc(90dvh - 84px); overflow: auto; }
.canvas:not(.enlarged) img { max-height: inherit; object-fit: contain; }
.canvas.enlarged img { width: max(1100px, 150%); max-width: none; }
</style>
