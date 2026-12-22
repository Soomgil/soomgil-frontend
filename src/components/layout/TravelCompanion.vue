<script setup lang="ts">
import type { TravelCode } from '@/composables/useTravelType'
import HeaderIcon from './HeaderIcon.vue'
defineProps<{ code?: TravelCode; purpose?: 'calendar' | 'bell' }>()
</script>

<template>
  <span class="companion" :class="purpose || 'portrait'" :data-companion="code || 'DEFAULT'" aria-hidden="true">
    <HeaderIcon v-if="!code && purpose" :name="purpose" />
    <svg v-else-if="!code" viewBox="0 0 80 80">
      <path fill="#2486ec" d="M9 35 72 9 51 70 33 48Z"/>
      <path fill="#7bc6ff" d="M9 35 72 9 31 42Z"/>
      <path fill="#1556ac" d="M31 42 72 9 39 49 31 63Z"/>
      <path fill="#e8f7ff" d="M39 49 72 9 51 70Z"/>
    </svg>
  </span>
</template>

<style scoped>
.companion { display:grid; place-items:center; width:100%; aspect-ratio:1; background-size:200% 200%; pointer-events:none }
.companion:not([data-companion=DEFAULT]) { background-image:url('@/assets/backgrounds/header-bell.webp') }
.calendar:not([data-companion=DEFAULT]) { background-image:url('@/assets/backgrounds/header-calendar.webp') }
.portrait { border-radius:50%; background-color:#e6f5ff; background-size:264%; background-position:9% 4% }
.portrait[data-companion=SNAP] { background-position:91% 4% }
.portrait[data-companion=TREK] { background-position:9% 85% }
.portrait[data-companion=BITE] { background-position:91% 85% }
[data-companion=SNAP] { background-position:100% 0 }
[data-companion=TREK] { background-position:0 100% }
[data-companion=BITE] { background-position:100% 100% }
svg { display:block; width:86%; height:auto; filter:drop-shadow(0 2px 2px #196fc42b) }
@media(prefers-reduced-motion:no-preference) {
  .companion { animation:peek .42s cubic-bezier(.22,1.4,.42,1); transform-origin:bottom }
  @keyframes peek { from { opacity:0; transform:translateY(25%) rotate(-7deg) } }
}
</style>
