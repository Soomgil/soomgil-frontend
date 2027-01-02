<script setup lang="ts">
defineProps<{ layout: 'trips' | 'stories' }>()
</script>
<template>
  <div class="loading-cards" :class="layout" role="status" aria-label="목록 불러오는 중">
    <span v-for="n in layout === 'trips' ? 3 : 4" :key="n" aria-hidden="true" />
  </div>
</template>
<style scoped>
.loading-cards { display:grid; gap:var(--grid-space,16px); margin-block:var(--page-space,24px); grid-template-columns:repeat(3,minmax(0,1fr)) }
.loading-cards.stories { grid-template-columns:repeat(4,minmax(0,1fr)) }
.stories::before { content:''; grid-column:1/-1; height:clamp(180px,23vw,310px) }
.loading-cards span,.stories::before { background:#edf1f3; border-radius:16px; animation:appear .24s .12s backwards }
.loading-cards span { height:180px }
@keyframes appear { from { opacity:0 } to { opacity:1 } }
@media(max-width:850px) {
  .loading-cards { grid-template-columns:1fr }
  .loading-cards.stories { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
@media(prefers-reduced-motion:reduce) { .loading-cards span,.stories::before { animation:none } }
</style>
