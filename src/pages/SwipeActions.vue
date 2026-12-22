<script setup lang="ts">
import SwipeIcon from './SwipeIcon.vue'

defineProps<{ disabled: boolean }>()
const emit = defineEmits<{ decide: [value: 'dislike' | 'like' | 'superlike'] }>()
</script>

<template>
  <div class="action-row">
    <div class="taste-actions">
      <button type="button" data-swipe-tour="nope" data-testid="swipe-nope" aria-label="다음에 (왼쪽 방향키)"
        :disabled="disabled" @click="emit('decide', 'dislike')">
        <SwipeIcon kind="nope" /><span class="action-label">다음에</span>
      </button>
      <button type="button" data-swipe-tour="superlike" data-testid="swipe-superlike" aria-label="꼭 가고 싶어요 (위 방향키)"
        :disabled="disabled" @click="emit('decide', 'superlike')">
        <SwipeIcon kind="superlike" /><span class="action-label">꼭 가고 싶어요</span>
      </button>
      <button type="button" data-swipe-tour="like" data-testid="swipe-like" aria-label="좋아요 (오른쪽 방향키)"
        :disabled="disabled" @click="emit('decide', 'like')">
        <SwipeIcon kind="like" /><span class="action-label">좋아요</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.action-row button { touch-action:manipulation }
.action-row button:active:not(:disabled) { transform:scale(.94) }
[data-pick=nope] [data-swipe-tour=nope] { --wash:#dce9f6}
[data-pick=superlike] [data-swipe-tour=superlike] { --wash:#fff0bb}
[data-pick=like] [data-swipe-tour=like] { --wash:#ffe0eb}
.action-row[data-pick] .taste-actions button:disabled { background:var(--wash,transparent); opacity:1 }
@media(prefers-reduced-motion:no-preference) {
  .pick-icon { transition:transform .18s }
  button:hover:not(:disabled) .pick-icon { transform:translateY(-2px) scale(1.09) }
  [data-pick=nope] [data-swipe-tour=nope] .pick-icon,
  [data-pick=superlike] [data-swipe-tour=superlike] .pick-icon,
  [data-pick=like] [data-swipe-tour=like] .pick-icon { animation:pop 300ms ease-out }
}
@keyframes pop {
  0% { transform:scale(.76) }
  44% { transform:scale(1.4) rotate(var(--turn,0deg)) }
  100% { transform:scale(1) }
}
.pick-icon { width:24px; height:24px; flex:none }
[data-pick=superlike] { --turn:24deg }
</style>
