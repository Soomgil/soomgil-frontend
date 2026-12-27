<script setup lang="ts">
import SwipeIcon from './SwipeIcon.vue'

defineProps<{ disabled: boolean }>()
const emit = defineEmits<{ decide: [value: 'dislike' | 'like' | 'superlike'] }>()
</script>

<template>
  <div class="action-row">
    <div class="taste-actions">
      <button type="button" data-kind="nope" data-swipe-tour="nope" data-testid="swipe-nope" aria-label="다음에 (왼쪽 방향키)"
        :disabled="disabled" @click="emit('decide', 'dislike')">
        <span class="pick-disc"><SwipeIcon kind="nope" flat /></span><span class="action-label">다음에</span>
      </button>
      <button type="button" data-kind="superlike" data-swipe-tour="superlike" data-testid="swipe-superlike" aria-label="꼭 가고 싶어요 (위 방향키)"
        :disabled="disabled" @click="emit('decide', 'superlike')">
        <span class="pick-disc"><SwipeIcon kind="superlike" flat /></span><span class="action-label">꼭 가고 싶어요</span>
      </button>
      <button type="button" data-kind="like" data-swipe-tour="like" data-testid="swipe-like" aria-label="좋아요 (오른쪽 방향키)"
        :disabled="disabled" @click="emit('decide', 'like')">
        <span class="pick-disc"><SwipeIcon kind="like" flat /></span><span class="action-label">좋아요</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.action-row button { touch-action:manipulation }
.action-row[data-pick] button:disabled { opacity:.45 }
.action-row[data-pick=nope] button[data-swipe-tour=nope]:disabled,
.action-row[data-pick=superlike] button[data-swipe-tour=superlike]:disabled,
.action-row[data-pick=like] button[data-swipe-tour=like]:disabled { opacity:1 }
@media(prefers-reduced-motion:no-preference) {
  [data-pick=nope] [data-swipe-tour=nope] .pick-icon,
  [data-pick=superlike] [data-swipe-tour=superlike] .pick-icon,
  [data-pick=like] [data-swipe-tour=like] .pick-icon { animation:pop 300ms ease-out }
}
@keyframes pop {
  0% { transform:scale(.76) }
  44% { transform:scale(1.3) rotate(var(--turn,0deg)) }
  100% { transform:scale(1) }
}
[data-pick=superlike] { --turn:24deg }
</style>
