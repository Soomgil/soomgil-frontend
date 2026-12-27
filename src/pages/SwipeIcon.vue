<script setup lang="ts">
import { useId } from 'vue'

const id = useId()
defineProps<{ kind: 'like' | 'superlike' | 'nope'; flat?: boolean }>()
const paths = {
  like: 'M32 56C28 56 5 39 5 23C5 7 24 3 32 16C41 3 59 7 59 23C59 39 36 56 32 56Z',
  superlike: 'M26 10Q32 -1 38 10L44 21L55 23Q66 25 58 34L49 43L51 54Q52 64 42 59L32 53L22 59Q12 64 13 54L15 43L6 34Q-2 25 9 23L20 21Z',
  nope: 'M12 21C5 12 16 4 23 11L32 21L42 11C50 4 60 14 53 22L43 32L53 42C60 50 50 60 42 53L32 43L22 53C14 60 4 50 11 42L21 32Z',
}
const colors = {
  like: ['#ffb6ca','#ff5886','#dc205a','#aa1240'],
  superlike: ['#fff8ab','#ffda32','#ffa415','#d6800a'],
  nope: ['#e2f6ff','#8ab7dd','#5283ac','#39688e'],
}
</script>

<template>
  <svg v-if="flat" class="pick-icon" viewBox="0 0 64 64" aria-hidden="true">
    <path v-if="kind === 'nope'" d="M15 15L49 49M49 15L15 49" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
    <path v-else :d="paths[kind]" fill="currentColor" />
  </svg>
  <svg v-else class="pick-icon" viewBox="-2 -2 68 70" aria-hidden="true">
    <defs>
      <radialGradient :id="id" cx=".36" cy=".21" r=".82">
        <stop :stop-color="colors[kind][0]" />
        <stop offset=".58" :stop-color="colors[kind][1]" />
        <stop offset="1" :stop-color="colors[kind][2]" />
      </radialGradient>
    </defs>
    <path :d="paths[kind]" transform="translate(0 3)" :fill="colors[kind][3]" stroke="white" stroke-width="5" />
    <path :d="paths[kind]" :fill="'url(#' + id + ')'" :stroke="colors[kind][2]" stroke-width="1.4" />
    <path :d="kind === 'superlike' ? 'M28 17L31 11' : kind === 'like' ? 'M12 23Q13 16 20 15' : 'M15 18Q14 14 18 14'"
      fill="none" stroke="white" stroke-opacity=".86" stroke-linecap="round" stroke-width="4" />
  </svg>
</template>
