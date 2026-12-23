<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed, watch } from 'vue'

import { destinations, type dailyDestination } from './dailyDestination'
const { destination } = defineProps<{ destination: ReturnType<typeof dailyDestination> }>()
const emit = defineEmits<{ choose: [city: typeof destination] }>()
const scenes = computed(() => destination.scenes)
watch(() => destination.city, () => select(1))
const active = ref(1)
const paused = ref(false)
const hidden = ref(false)
let timer: ReturnType<typeof setTimeout>
let remaining = 8500
let started = 0
const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
function schedule() {
  clearTimeout(timer)
  if (started) remaining = Math.max(0, remaining - (performance.now() - started))
  started = 0
  if (paused.value || hidden.value) return
  started = performance.now()
  timer = setTimeout(() => select((active.value + 1) % scenes.value.length), remaining)
}
function select(index: number) {
  started = 0
  remaining = 8500
  active.value = index
  schedule()
}
function visibility() {
  hidden.value = document.hidden
  schedule()
}
function preference() {
  paused.value = Boolean(motion?.matches)
  schedule()
}
onMounted(() => {
  preference()
  document.addEventListener('visibilitychange', visibility)
  motion?.addEventListener('change', preference)
})
onUnmounted(() => {
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', visibility)
  motion?.removeEventListener('change', preference)
})
</script>

<template>
  <div class="film" :class="{ paused: paused || hidden }" aria-hidden="true">
    <div v-for="(scene,i) in scenes" :key="scene" class="cut" :class="{ current: active === i }">
      <div class="art" :style="{ backgroundImage: 'url(' + destination.art + ')', backgroundPosition: 'center ' + i * 50 + '%' }">
        <template v-if="destination.city === '부산' && i === 1"><i class="lamp"></i><i class="lamp second"></i></template>
        <template v-if="destination.city === '부산' && i === 2"><i class="spark"></i><i class="spark second"></i></template>
      </div>
    </div>
  </div>
  <div class="controls" role="group" aria-label="여행 지역 선택">
    <span><b>{{ destination.city }}</b> · {{ scenes[active] }}</span>
    <button v-for="region in destinations" :key="region.city" type="button" :aria-label="region.city"
      :title="region.city" :aria-pressed="destination.city === region.city" @click="emit('choose', region)"></button>
    <button type="button" :aria-label="paused ? '모션 재생' : '모션 정지'" @click="paused = !paused; schedule()">
      <span class="material-symbols-rounded">{{ paused ? 'play_arrow' : 'pause' }}</span>
    </button>
  </div>
</template>

<style scoped>
.film,.cut { position:absolute; inset:0; overflow:hidden }
.film { background:#d9f1ff; container-type:size }
.cut { opacity:0; transition:opacity 1.15s ease }
.current { opacity:1 }
.art { position:absolute; right:0; top:50%; translate:0 -50%; width:300cqh; aspect-ratio:3; background-size:100% 300%; transform-origin:70% center }
.art { scale:1.075 }
.current .art { animation:drift 8.5s ease-in-out both }

.film::after { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#d9f1ff max(18%,100% - 298cqh),#d9f1ffdc max(34%,100% - 232cqh),transparent max(55%,100% - 157cqh)) }
.art i { position:absolute; translate:-50% -50%; border-radius:50%; animation:glow 2s ease-in-out infinite alternate }
.lamp { left:51%; top:91.6%; width:3%; aspect-ratio:1; background:#ffed96; filter:blur(6px) }
.lamp.second { left:79.5%; top:95% }
.spark { left:42%; top:21%; width:12%; aspect-ratio:1; background:radial-gradient(white,#ffd57466 27%,transparent 65%) }
.spark.second { left:66%; top:11%; animation-delay:-1.4s }
.film.paused .art,.paused i { animation-play-state:paused }
.controls { position:absolute; right:4%; bottom:14px; display:flex; align-items:center; padding:2px 5px 2px 14px; border-radius:30px; color:white; background:#102e52a8; font-size:12px; z-index:1 }
.controls>span { margin-right:6px }
.controls button { width:26px; height:30px; display:grid; place-items:center; color:inherit }
.controls button[aria-pressed]::before { content:''; width:7px; height:7px; background:#ffffff90; border-radius:9px }
.controls button[aria-pressed=true]::before { width:20px; background:white }
.controls button span { font-size:19px }
@keyframes drift { from { scale:1 } to { scale:1.075 } }
@keyframes glow { from { opacity:.08 } to { opacity:.9 } }
@media(max-width:960px) {
  .art { right:-4%; width:108%; top:0; translate:none }
  .film::after { background:linear-gradient(90deg,#d9f1ff 10%,#d9f1ffdc 35%,transparent 61%),linear-gradient(transparent 26vw,#d9f1ff 36vw) }
}
@media(max-width:720px) {
  .art { top:0; translate:0; width:100%; right:0 }
  .film::after { background:linear-gradient(0deg,#d9f1ff calc(100% - 33.3vw),transparent calc(100% - 28vw)),linear-gradient(90deg,#d9f1ff,transparent 43%) }
  .controls { bottom:auto; top:8px; right:auto; left:5%; z-index:3 }
  .controls>span { font-size:0; margin-right:2px }
  .controls b { font-size:12px }
}
@media(prefers-reduced-motion:reduce) { .cut { transition:none } .film .art,.art i { animation:none; scale:1 } }
</style>
