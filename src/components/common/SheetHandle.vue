<script setup lang="ts">
/** 모바일 하단 패널의 손잡이. 누르면 넓히거나 줄이고, 끌면 손가락을 따라 높이가 바뀐다. */
const props = defineProps<{ expanded: boolean; label: string }>()
const emit = defineEmits<{ 'update:expanded': [value: boolean]; close: [] }>()

const DRAG_THRESHOLD = 40
let startY = 0
let startHeight = 0
let moved = 0
let dragging = false
let suppressClick = false

function sheetOf(event: Event) {
  return (event.currentTarget as HTMLElement).parentElement
}
function start(event: PointerEvent) {
  const sheet = sheetOf(event)
  if (!sheet || event.button > 0) return
  dragging = true
  suppressClick = false
  moved = 0
  startY = event.clientY
  startHeight = sheet.getBoundingClientRect().height
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
}
function move(event: PointerEvent) {
  const sheet = sheetOf(event)
  if (!dragging || !sheet) return
  moved = startY - event.clientY
  if (Math.abs(moved) < 4) return
  suppressClick = true
  sheet.style.transition = 'none'
  sheet.style.height = `${Math.max(0, startHeight + moved)}px`
}
function finish(event: PointerEvent, cancelled = false) {
  if (!dragging) return
  dragging = false
  const sheet = sheetOf(event)
  if (sheet) {
    sheet.style.transition = ''
    sheet.style.height = ''
  }
  if (cancelled) return
  if (moved > DRAG_THRESHOLD) emit('update:expanded', true)
  else if (moved < -DRAG_THRESHOLD) {
    if (props.expanded) emit('update:expanded', false)
    else emit('close')
  }
}
function toggle() {
  // 끌고 난 뒤 브라우저가 이어서 보내는 click은 무시한다.
  if (suppressClick) {
    suppressClick = false
    return
  }
  emit('update:expanded', !props.expanded)
}
</script>

<template>
  <button
    type="button"
    class="sidebar-sheet-handle"
    :aria-label="`${label} ${expanded ? '줄이기' : '넓히기'}`"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="finish($event)"
    @pointercancel="finish($event, true)"
    @click="toggle"
  ></button>
</template>

<style scoped>
.sidebar-sheet-handle { display: none; }
@media (max-width: 767px) {
  .sidebar-sheet-handle {
    position: absolute;
    top: 0;
    left: 50%;
    z-index: 5;
    display: block;
    width: 128px;
    height: 26px;
    padding: 0;
    border: 0;
    background: transparent;
    transform: translateX(-50%);
    cursor: grab;
    touch-action: none;
  }
  .sidebar-sheet-handle::before {
    content: '';
    position: absolute;
    top: 10px;
    left: 50%;
    width: 44px;
    height: 4px;
    border-radius: 999px;
    background: rgb(100 116 139 / 40%);
    transform: translateX(-50%);
  }
  .sidebar-sheet-handle:focus-visible { outline: 2px solid var(--action-blue); outline-offset: -3px; border-radius: 12px; }
}
</style>
