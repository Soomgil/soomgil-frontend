<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

import { destinations, type dailyDestination } from './dailyDestination'
const { destination, disableZoom, landing } = defineProps<{ landing?: boolean; disableZoom?: boolean; destination: ReturnType<typeof dailyDestination> }>()
const emit = defineEmits<{ choose: [city: typeof destination] }>()
const paused = ref(false)
const hidden = ref(false)
const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
function visibility() {
  hidden.value = document.hidden
}
function preference() {
  paused.value = Boolean(motion?.matches)
}
onMounted(() => {
  preference()
  document.addEventListener('visibilitychange', visibility)
  motion?.addEventListener('change', preference)
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', visibility)
  motion?.removeEventListener('change', preference)
})
</script>

<template>
  <div class="film" :class="{ paused: paused || hidden }" aria-hidden="true">
    <Transition name="scene">
      <img :key="destination.city" class="art" :class="{ still: disableZoom }" :src="landing ? destination.landingArt : destination.art" alt="" fetchpriority="high" />
    </Transition>
  </div>
  <div class="controls" role="group" aria-label="여행 지역 선택">
    <span><b>{{ destination.city }}</b></span>
    <button v-for="region in destinations" :key="region.city" type="button" :aria-label="region.city"
      :title="region.city" :aria-pressed="destination.city === region.city" @click="emit('choose', region)"></button>
    <button v-if="!disableZoom" type="button" :aria-label="paused ? '모션 재생' : '모션 정지'" @click="paused = !paused">
      <span class="material-symbols-rounded">{{ paused ? 'play_arrow' : 'pause' }}</span>
    </button>
  </div>
</template>

<style scoped>
.film { position:absolute; inset:0; overflow:hidden; background:#d9f1ff; container-type:size }
.art { position:absolute; right:0; top:0; height:100%; width:min(100%,320cqh); object-fit:cover; object-position:80% center; transform-origin:75% center; }
.art:not(.still) { animation:drift 8.5s ease-in-out infinite alternate }
.art.still { width:100%; object-fit:scale-down; object-position:right center }
.scene-enter-active,.scene-leave-active { transition:opacity .7s ease }
.scene-enter-from,.scene-leave-to { opacity:0 }
.film.paused .art { animation-play-state:paused }
.film::after { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#d9f1ff max(10%,100% - 300cqh),#d9f1ffdf max(31%,100% - 220cqh),transparent max(43%,100% - 179cqh)) }
.controls { position:absolute; right:4%; bottom:14px; display:flex; align-items:center; padding:2px 5px 2px 14px; border-radius:30px; color:white; background:#102e52a8; font-size:12px; z-index:1 }
.controls>span { margin-right:6px }
.controls button { width:26px; height:30px; display:grid; place-items:center; color:inherit }
.controls button[aria-pressed]::before { content:''; width:7px; height:7px; background:#ffffff90; border-radius:9px }
.controls button[aria-pressed=true]::before { width:20px; background:white }
.controls button span { font-size:19px }
@keyframes drift { from { scale:1 } to { scale:1.035 } }
@media(max-width:880px) {
  .art { height:33vw; width:100% }
  .film::after { background:linear-gradient(transparent 29vw,#d9f1ff 33vw) }
  .controls { bottom:auto; top:8px; right:auto; left:5%; z-index:3 }
  .controls>span { font-size:0; margin-right:2px }
  .controls b { font-size:12px }
}
@media(prefers-reduced-motion:reduce) { .scene-enter-active,.scene-leave-active { transition:none } .film .art { animation:none; scale:1 } }
</style>
