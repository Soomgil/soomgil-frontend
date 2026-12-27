<script setup lang="ts">
defineProps<{ name: 'calendar' | 'bell' }>()
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" :class="name">
    <g v-if="name === 'calendar'">
      <rect x="2.75" y="4.5" width="18.5" height="16.75" rx="3.5" fill="white" />
      <path d="M3 9h18M7.5 2.5v4m9-4v4" />
      <path d="m8.5 14.8 2.3 2.2 4.8-4.7" stroke="var(--inbox-ink,currentColor)" stroke-width="2.2" />
    </g>
    <g v-else>
      <path d="M12 2v2m-6.5 6.5a6.5 6.5 0 0 1 13 0c0 3 .7 3.8 1.6 5.1a1.35 1.35 0 0 1-1.1 2.1H5a1.35 1.35 0 0 1-1.1-2.1c.9-1.3 1.6-2.1 1.6-5.1Z" fill="var(--inbox-soft,#e5f1ff)" />
      <path d="M9.8 20.3a3 3 0 0 0 4.4 0" stroke="var(--inbox-ink,currentColor)" stroke-width="2.1" />
    </g>
  </svg>
</template>

<style scoped>
svg { display:block; width:24px; height:24px }
@media (prefers-reduced-motion:no-preference) {
  .bell { animation:ring .35s ease-out; transform-origin:50% 18% }
  @keyframes ring { 30% { transform:rotate(9deg) } 65% { transform:rotate(-6deg) } }
}
</style>
