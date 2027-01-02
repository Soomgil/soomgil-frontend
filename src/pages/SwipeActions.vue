<script setup lang="ts">
import type { SwipeAction } from '@/types/swipe'
import SwipeIcon from './SwipeIcon.vue'

defineProps<{ locked: boolean; selected: SwipeAction | null }>()
const emit = defineEmits<{ decide: [action: SwipeAction] }>()

const choices = [
  { action: 'LIKE', kind: 'like', label: '좋아요' },
  { action: 'NOPE', kind: 'nope', label: '싫어요' },
  { action: 'SUPER_LIKE', kind: 'superlike', label: '꼭 가고 싶어요' },
] as const
</script>

<template>
  <div class="action-row" data-swipe-tour="actions">
    <button v-for="({ action, kind, label }, index) in choices" :key="kind" type="button" :data-kind="kind" :data-testid="'swipe-' + kind"
      :aria-pressed="selected === action" :aria-disabled="locked" :aria-keyshortcuts="String(index + 1)" @click="emit('decide', action)">
      <span class="pick-disc"><SwipeIcon :kind="kind" flat /></span><span class="action-label">{{ label }}</span>
    </button>
  </div>
</template>

<style scoped>
.action-row { display:grid; grid-template-columns:repeat(3,92px); justify-content:center; gap:8px; pointer-events:none }
button {
  display:grid; justify-items:center; gap:6px; padding:0; border:0; background:none; cursor:pointer; pointer-events:auto; touch-action:manipulation;
  color:white; font:650 13px/1.3 var(--album-body); letter-spacing:-.03em; white-space:nowrap; text-shadow:0 1px 4px #03193599;
}
button:focus-visible { outline:3px solid white; outline-offset:4px; border-radius:14px }
.pick-disc { display:grid; place-items:center; width:56px; height:56px; border-radius:50%; background:white; color:#3d4f61; box-shadow:0 2px 10px #071d3433 }
.pick-icon { width:26px; height:26px }
[data-kind=like] .pick-disc { color:var(--pick-heart) }
[data-kind=superlike] .pick-disc { color:#e09a00 }
[aria-pressed=true] .pick-disc { background:#3d4f61; color:white; box-shadow:0 0 0 3px white,0 2px 10px #071d3433 }
[data-kind=like][aria-pressed=true] .pick-disc { background:var(--pick-heart) }
[data-kind=superlike][aria-pressed=true] .pick-disc { background:var(--pick-star); color:#4b3000 }
@media(prefers-reduced-motion:no-preference) { .pick-disc { transition:transform .18s,background-color .18s,color .18s } }
@media(hover:hover) { button:hover .pick-disc { transform:scale(1.07) } }
@media(max-height:600px) { .pick-disc { width:46px; height:46px } }
</style>
