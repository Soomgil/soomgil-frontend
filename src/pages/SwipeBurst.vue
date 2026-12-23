<script setup lang="ts">
import { gsap } from 'gsap'
import { nextTick, onBeforeUnmount, ref } from 'vue'
import SwipeIcon from './SwipeIcon.vue'

type Kind = 'nope' | 'like' | 'superlike'
const kind = ref<Kind>()
const layer = ref<HTMLElement>()
let timeline: gsap.core.Timeline | undefined

function clear() {
  timeline?.kill()
  timeline = undefined
  kind.value = undefined
}
onBeforeUnmount(clear)

async function play(value: Kind, anchor: HTMLElement) {
  clear()
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const box = anchor.getBoundingClientRect()
  kind.value = value
  await nextTick()
  const root = layer.value
  if (!root || kind.value !== value) return
  const breeze = value === 'nope'
  const star = value === 'superlike'
  const x = Math.max(52, Math.min(window.innerWidth - 52, box.left + box.width / 2))
  gsap.set(root, { left: x, top: box.top + box.height / 2 })
  const tl = gsap.timeline({ onComplete: clear })
  timeline = tl
  const main = root.querySelector('.main')
  if (breeze) {
    tl.fromTo(main, { x:-32, y:-12, scale:.4, opacity:0 },
      { x:12, y:-56, scale:1, opacity:1, duration:.22, ease:'power2.out' })
      .to(main, { x:72, y:-78, scale:.7, opacity:0, duration:.28 }, .22)
    tl.fromTo(root.querySelectorAll('.gust'), { strokeDashoffset:1 },
      { strokeDashoffset:-1, duration:.46, stagger:.045, ease:'power1.inOut' }, 0)
  } else {
    tl.fromTo(main, { y:0, scale:.32, rotation:star ? -48 : -14 },
      { y:star ? -93 : -74, scale:1, rotation:star ? 12 : 8, duration:.29, ease:'back.out(1.65)' })
      .to(main, { y:'-=20', rotation:-6, scale:.6, opacity:0, duration:.26, ease:'power2.in' }, .32)
  }
  root.querySelectorAll('.bit').forEach((bit, i, bits) => {
    const angle = i * Math.PI * 2 / bits.length
    const radius = (star ? 82 : 63) * (i % 2 ? .68 : 1)
    const dx = breeze ? 22 * i - 45 : Math.cos(angle) * radius
    const dy = breeze ? -48 - 16 * (i % 3) : Math.sin(angle) * radius * .76 - (star ? 96 : 83)
    const start = .065 + (i % 3) * .025
    tl.fromTo(bit, { x:0, y:-30, scale:0, rotation:-25 },
      { x:dx, y:dy, scale:i % 2 ? .65 : 1, rotation:20, duration:.28, ease:'power2.out' }, start)
      .to(bit, { x:dx + (breeze ? 35 : dx * .18), y:dy - 22, scale:0, opacity:0, duration:.32, ease:'power1.in' }, start + .28)
  })
}
defineExpose({ play, clear })
</script>

<template>
  <Teleport to="body">
    <div v-if="kind" ref="layer" class="pick-burst" :data-kind="kind" aria-hidden="true">
      <svg v-if="kind === 'nope'" class="wind" viewBox="0 0 160 80">
        <path v-for="i in 3" :key="i" class="gust" pathLength="1" stroke-dasharray="1 1"
          :transform="'translate(' + i * 6 + ' ' + i * 12 + ')'" d="M5 33Q45 35 73 20T134 9"/>
      </svg>
      <svg v-if="kind === 'nope'" class="main" viewBox="0 0 64 64">
        <path fill="#abdfff" stroke="white" stroke-width="3" d="M10 49C-1 45 1 29 13 27C15 7 46 6 48 24C65 24 67 49 51 49Z"/>
        <path fill="white" d="M11 42C4 38 8 30 17 30C18 14 43 12 45 28C57 26 63 41 51 42Z"/>
      </svg>
      <SwipeIcon v-else class="main" :kind="kind" />
      <span v-for="i in (kind === 'nope' ? 5 : kind === 'like' ? 9 : 13)" :key="i" class="bit">
        <SwipeIcon v-if="kind === 'like' && i % 2" kind="like" />
        <svg v-else viewBox="0 0 24 24">
          <path d="M12 0Q13 11 24 12Q13 13 12 24Q11 13 0 12Q11 11 12 0" fill="currentColor" stroke="white"/>
        </svg>
      </span>
    </div>
  </Teleport>
</template>

<style scoped>
.pick-burst { position:fixed; pointer-events:none; z-index:1000; width:0; height:0; color:#ffdf57 }
[data-kind=like] { color:#ffb5d0 }
[data-kind=nope] { color:#b0eaff }
.main,.bit,.wind { position:absolute; filter:drop-shadow(0 3px 5px #14305235) }
.main { width:55px; left:-27px; top:-27px }
.bit { width:18px; left:-9px; top:-9px }
.wind { width:160px; left:-94px; top:-104px; fill:none; stroke:#e2f8ff; stroke-linecap:round; stroke-width:3 }
</style>
