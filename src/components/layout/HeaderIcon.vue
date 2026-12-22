<script setup lang="ts">
import { useId } from 'vue'
defineProps<{ name: 'calendar' | 'bell' }>()
const id = useId()
</script>

<template>
  <svg viewBox="0 0 48 48" aria-hidden="true" :class="name">
    <defs>
      <linearGradient :id="id" x2=".2" y2="1">
        <stop stop-color="#9fe5ff"/><stop offset=".65" stop-color="#499aff"/><stop offset="1" stop-color="#306dd5"/>
      </linearGradient>
      <radialGradient :id="id+'gold'" cx=".37" cy=".24" r=".76">
        <stop stop-color="#fff4a8"/><stop offset=".56" stop-color="#ffcf42"/><stop offset="1" stop-color="#f39514"/>
      </radialGradient>
    </defs>
    <g v-if="name === 'calendar'" transform="rotate(-5 24 24)">
      <rect x="4" y="8" width="40" height="36" rx="9" :fill="'url(#'+id+')'"/>
      <rect x="6" y="18" width="36" height="23" rx="6" fill="#c9e6ff"/>
      <rect x="6" y="16" width="36" height="22" rx="6" fill="#fff"/>
      <path d="M15 6v6M33 6v6" stroke="#215fb7" stroke-linecap="round" stroke-width="6"/>
      <path d="M14 5v5M32 5v5" stroke="#9ee1ff" stroke-linecap="round" stroke-width="2"/>
      <path d="m17 27 5 5 10-11" fill="none" stroke="#4098ff" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>
    </g>
    <g v-else>
      <circle cx="24" cy="8" r="5" fill="#e58a16"/>
      <circle cx="24" cy="37" r="7" fill="#ee8c15"/>
      <path d="M5 34c0-4 5-5 5-13a14 14 0 0 1 28 0c0 8 5 9 5 13q0 4-5 4H10q-5 0-5-4" :fill="'url(#'+id+'gold)'"/>
      <path d="M15 20q1-6 6-7M10 33h28" stroke="#fff5b8" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
  </svg>
</template>

<style scoped>
svg { width:30px; height:30px; filter:drop-shadow(0 2px 2px #174d8c29) }
.bell { transform-origin:50% 15% }
@media(prefers-reduced-motion:no-preference) {
  .bell { animation:ring .55s ease-out }
  button:hover .bell { animation:wave .55s ease-out }
  .calendar { transition:transform .22s }
  button:is(:hover,[aria-expanded=true]) .calendar { transform:translateY(-2px) rotate(7deg) }
}
@keyframes ring { 22%,60% { transform:rotate(14deg) } 40%,80% { transform:rotate(-10deg) } }
@keyframes wave { 30% { transform:rotate(-12deg) } 65% { transform:rotate(8deg) } }
</style>
