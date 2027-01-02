<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

/** 긴 글을 몇 줄만 보여 주고, 실제로 잘렸을 때만 더보기 버튼을 둔다. 글이 바뀌면 key를 바꿔 새로 그린다. */
defineProps<{ text: string }>()

const id = useId()
const root = ref<HTMLElement>()
const body = ref<HTMLElement>()
const long = ref(false)
const open = ref(false)

function measure() {
  if (body.value && !open.value) long.value = body.value.scrollHeight > body.value.clientHeight + 1
}

let observer: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver === 'undefined' || !body.value) return
  // 숨어 있던 창이 열리거나 화면 폭이 바뀌면 다시 잰다.
  observer = new ResizeObserver(measure)
  observer.observe(body.value)
})
onBeforeUnmount(() => observer?.disconnect())

async function toggle() {
  open.value = !open.value
  if (open.value) return
  await nextTick()
  root.value?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <div ref="root" class="expandable-text">
    <p :id="id" ref="body" :class="{ clamped: !open }">{{ text }}</p>
    <button v-if="long" type="button" :aria-expanded="open" :aria-controls="id" @click="toggle">
      {{ open ? '접기' : '더보기' }}
      <span class="material-symbols-rounded" aria-hidden="true">{{ open ? 'expand_less' : 'expand_more' }}</span>
    </button>
  </div>
</template>

<style scoped>
p { margin:0; white-space:pre-line; overflow-wrap:anywhere }
.clamped { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:5; overflow:hidden }
button { display:inline-flex; align-items:center; gap:2px; min-height:44px; margin-bottom:-10px; padding:0; border:0; background:none; color:#24506f; font:650 14px/1 var(--album-body, inherit); letter-spacing:-.03em; cursor:pointer }
button span { font-size:20px }
</style>
