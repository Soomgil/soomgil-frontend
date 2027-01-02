<script setup lang="ts">
const paths = {
  explore: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
  reset: 'M3 5v6h6M3.5 11a8.5 8.5 0 1 1 2 7',
  invite: 'M3 5h18v14H3zM3 6l9 7 9-7',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  plan: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16',
  result: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM15 5v3m0 3v2m0 3v3',
  share: 'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21.5 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21.5 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM7.7 10.6l8.1-4.2M7.7 13.4l8.1 4.2',
  match: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2.5 20v-1.5a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5V20M16 5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 3.5 4.8V20',
  link: 'M10 13a4.5 4.5 0 0 0 6.5 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.6 1.6M14 11a4.5 4.5 0 0 0-6.5 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6',
  close: 'M6 6l12 12M18 6 6 18',
}
defineProps<{name:keyof typeof paths}>()
</script>
<template>
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>
