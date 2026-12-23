<script setup lang="ts">
const paths = {
  ai: 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22',
  chat: 'M7 3H17Q21 3 21 7V14Q21 18 17 18H11L5 22V18Q3 17 3 14V7Q3 3 7 3ZM8 10.5h.1M12 10.5h.1M16 10.5h.1',
  memo: 'M7 3H17Q21 3 21 7V14L14 21H7Q3 21 3 17V7Q3 3 7 3ZM14 21V16Q14 14 16 14H21M8 8H16M8 12H11',
  todo: 'M9 5H6Q4 5 4 8V18Q4 21 7 21H17Q20 21 20 18V8Q20 5 17 5H15M9 3H15V7H9ZM8 14L11 17L16 11',
  schedule: 'M6 5H18Q21 5 21 8V18Q21 21 18 21H6Q3 21 3 18V8Q3 5 6 5ZM8 3V7M16 3V7M3 10H21M8 15H11',
  places: 'M19 10C19 15 12 22 12 22S5 15 5 10A7 7 0 1 1 19 10ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10Z',
  editing: 'M12 4H6Q3 4 3 7V18Q3 21 6 21H17Q20 21 20 18V13M10 15L11 11L19 3L22 6L14 14ZM17 5L20 8',
  organize: 'M4 6H14M4 12H11M4 18H9M15 10L18 7L21 10M18 7V20M12 17L15 20L18 17',
  prepare: 'M4 6L6 8L9 4M12 6H21M4 13L6 15L9 11M12 13H21M5 20H7M12 20H21',
  route: 'M8 6A3 3 0 1 1 2 6A3 3 0 1 1 8 6ZM8 6H17A3 3 0 0 1 17 12H7A3 3 0 0 0 7 18H15M21 18A3 3 0 1 1 15 18A3 3 0 1 1 21 18Z',
  send: 'M21 3L14 21L10 14L3 10ZM10 14L21 3',
  add: 'M5 12H19M12 5V19',
  delete: 'M3 6H21M9 6V3H15V6M6 6L7 19Q7 21 9 21H15Q17 21 17 19L18 6M10 10V17M14 10V17',
  pin: 'M8 3H16L15 10L19 14V15H5V14L9 10ZM12 15V22',
  insert: 'M20 5V12Q20 15 17 15H4M9 10L4 15L9 20',
}
defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg class="workspace-icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path :d="paths[name]" />
  </svg>
</template>

<style scoped>
.workspace-icon { flex:none; width:19px; height:19px; vertical-align:middle }
</style>
