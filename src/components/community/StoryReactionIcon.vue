<script setup lang="ts">
defineProps<{ kind: 'like' | 'comment' }>()
</script>

<template>
  <svg class="reaction-icon" :data-kind="kind" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path v-if="kind === 'like'" d="M12 21C10 19.5 2 14 2 8.4A5.6 5.6 0 0 1 12 5a5.6 5.6 0 0 1 10 3.4C22 14 14 19.5 12 21Z" />
    <g v-else>
      <path d="M12 2C6 2 1.5 5.9 1.5 11c0 3 1.5 5.4 4.2 7l-.9 3.3c-.2.7.4 1 1 .7l5-2.2 1.2.1c6 0 10.5-3.9 10.5-8.9S18 2 12 2Z" />
      <path d="M7 11h.1m4.9 0h.1m4.9 0h.1" stroke="white" stroke-width="2.4" stroke-linecap="round" />
    </g>
  </svg>
</template>

<style scoped>
.reaction-icon { width:1em; height:1em; flex:none; vertical-align:middle }
[data-kind="like"] { color:var(--heart-color,#ef4776) }
[data-kind="comment"] { color:#388aed }
</style>
