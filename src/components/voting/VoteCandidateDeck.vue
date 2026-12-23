<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useVotingStore } from '@/stores/voting.store'
import type { TripVoteCandidate } from '@/types/voting'

/**
 * 투표 후보를 큰 사진 카드로 한 장씩 넘겨 보는 덱.
 * 좌우 버튼·키보드 화살표·드래그(스와이프)로 이동하고, 현재 카드에 스티커를 붙인다.
 */
const props = defineProps<{
  candidates: TripVoteCandidate[]
}>()

const voting = useVotingStore()

const index = ref(0)
const direction = ref<'next' | 'prev' | 'jump'>('next')
const brokenImages = ref(new Set<string>())

const current = computed(() => props.candidates[index.value] ?? null)
const currentCount = computed(() =>
  current.value ? voting.stickerCountFor(current.value.id) : 0,
)

function go(step: number) {
  const total = props.candidates.length
  if (total === 0) return
  direction.value = step > 0 ? 'next' : 'prev'
  index.value = (index.value + step + total) % total
}

function jump(target: number) {
  if (target === index.value) return
  direction.value = 'jump'
  index.value = target
}

/* ── 드래그 스와이프 ── */
const dragX = ref(0)
let dragging = false
let startX = 0
const thumbs = ref<HTMLElement | null>(null)
watch(index, () => {
  const strip = thumbs.value
  const active = strip?.children[index.value]
  if (!strip || !active) return
  const bounds = strip.getBoundingClientRect()
  const item = active.getBoundingClientRect()
  if (item.left < bounds.left + 3) strip.scrollLeft += item.left - bounds.left - 3
  else if (item.right > bounds.right - 3) strip.scrollLeft += item.right - bounds.right + 3
}, { flush: 'post' })
const thumbsDragging = ref(false)
let thumbsPointerId: number | null = null
let thumbsStartX = 0
let thumbsScrollLeft = 0
let thumbsMoved = false

function onPointerDown(event: PointerEvent) {
  dragging = true
  startX = event.clientX
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!dragging) return
  dragX.value = Math.max(-120, Math.min(120, event.clientX - startX))
}

function onPointerUp() {
  if (!dragging) return
  dragging = false
  if (dragX.value <= -60) go(1)
  else if (dragX.value >= 60) go(-1)
  dragX.value = 0
}

function onThumbsPointerDown(event: PointerEvent) {
  const container = event.currentTarget as HTMLElement
  thumbsPointerId = event.pointerId
  thumbsStartX = event.clientX
  thumbsScrollLeft = container.scrollLeft
  thumbsMoved = false
  // Keep the click on the thumbnail even when the pointer leaves the strip.
  const target = (event.target as Element).closest('button') ?? container
  target.setPointerCapture?.(event.pointerId)
}

function onThumbsPointerMove(event: PointerEvent) {
  if (thumbsPointerId !== event.pointerId) return
  const container = event.currentTarget as HTMLElement
  const distance = event.clientX - thumbsStartX
  if (Math.abs(distance) > 4) {
    thumbsMoved = true
    thumbsDragging.value = true
  }
  if (thumbsMoved) container.scrollLeft = thumbsScrollLeft - distance
}

function onThumbsPointerUp(event: PointerEvent) {
  if (thumbsPointerId !== event.pointerId) return
  thumbsPointerId = null
  thumbsDragging.value = false
}

function selectThumb(target: number, event: MouseEvent) {
  if (thumbsMoved && event.detail !== 0) {
    thumbsMoved = false
    return
  }
  jump(target)
}

function imageUrl(candidate: TripVoteCandidate | null) {
  if (!candidate?.thumbnailUrl || brokenImages.value.has(candidate.id)) return null
  return candidate.thumbnailUrl
}
</script>

<template>
  <div
    class="vote-deck"
    data-testid="vote-deck"
    tabindex="0"
    @keydown.left.prevent="go(-1)"
    @keydown.right.prevent="go(1)"
  >
    <div
      class="vote-deck__stage"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <Transition :css="direction !== 'jump'" :name="direction === 'next' ? 'deck-next' : 'deck-prev'">
        <article
          v-if="current"
          :key="current.id"
          class="vote-deck__slide"
          data-testid="deck-slide"
          :style="{ transform: dragX ? `translateX(${dragX}px)` : undefined }"
        >
          <img
            v-if="imageUrl(current)"
            :src="imageUrl(current)!"
            :alt="current.name ?? '후보 관광지'"
            class="vote-deck__photo"
            draggable="false"
            @error="brokenImages.add(current.id)"
          />
          <div v-else class="vote-deck__photo vote-deck__photo--empty">
            <span class="material-symbols-rounded" aria-hidden="true">landscape</span>
          </div>

          <div class="vote-deck__scrim" aria-hidden="true"></div>

          <span class="vote-deck__counter" data-testid="deck-index">
            {{ index + 1 }} / {{ candidates.length }}
          </span>

          <div class="vote-deck__caption">
            <span v-if="current.category" class="vote-deck__category">{{ current.category }}</span>
            <h3 class="vote-deck__name" data-testid="candidate-name">{{ current.name ?? '이름 미상' }}</h3>
            <p v-if="current.address" class="vote-deck__address">{{ current.address }}</p>
          </div>
        </article>
      </Transition>

      <button
        type="button"
        class="vote-deck__nav vote-deck__nav--prev"
        data-testid="deck-prev"
        aria-label="이전 후보"
        @pointerdown.stop
        @click="go(-1)"
      >
        <span class="material-symbols-rounded" aria-hidden="true">chevron_left</span>
      </button>
      <button
        type="button"
        class="vote-deck__nav vote-deck__nav--next"
        data-testid="deck-next"
        aria-label="다음 후보"
        @pointerdown.stop
        @click="go(1)"
      >
        <span class="material-symbols-rounded" aria-hidden="true">chevron_right</span>
      </button>
    </div>

    <div v-if="current" class="vote-deck__controls" role="group" :aria-label="(current.name ?? '현재 후보') + ' 스티커'">
      <span class="vote-deck__label"><span class="material-symbols-rounded" aria-hidden="true">favorite</span>이곳에 붙인 스티커</span>
      <div class="vote-deck__stepper">
        <button type="button" data-testid="candidate-withdraw" aria-label="스티커 1개 회수" title="스티커 1개 회수"
          :disabled="voting.submitting || currentCount === 0" @click="voting.withdrawSticker(current.id)">
          <span class="material-symbols-rounded" aria-hidden="true">remove</span>
        </button>
        <span class="vote-deck__count" role="status">
          <strong data-testid="candidate-sticker-count">{{ currentCount }}</strong>개
        </span>
        <button type="button" class="vote-deck__add" data-testid="candidate-place" aria-label="스티커 1개 붙이기" title="스티커 1개 붙이기"
          :disabled="voting.submitting || voting.remainingStickerCount === 0" @click="voting.placeSticker(current.id)">
          <span class="material-symbols-rounded" aria-hidden="true">add</span>
        </button>
      </div>
    </div>

    <div
      ref="thumbs"
      class="vote-deck__thumbs"
      :class="{ 'is-dragging': thumbsDragging }"
      role="tablist"
      aria-label="후보 목록"
      @pointerdown="onThumbsPointerDown"
      @pointermove="onThumbsPointerMove"
      @pointerup="onThumbsPointerUp"
      @pointercancel="onThumbsPointerUp"
    >
      <button
        v-for="(candidate, thumbIndex) in candidates"
        :key="candidate.id"
        type="button"
        class="vote-deck__thumb"
        :class="{ 'vote-deck__thumb--active': thumbIndex === index }"
        data-testid="deck-thumb"
        role="tab"
        :aria-selected="thumbIndex === index"
        :aria-label="candidate.name ?? `후보 ${thumbIndex + 1}`"
        @click="selectThumb(thumbIndex, $event)"
      >
        <img
          v-if="imageUrl(candidate)"
          :src="imageUrl(candidate)!"
          :alt="candidate.name ?? '후보 썸네일'"
          draggable="false"
          @error="brokenImages.add(candidate.id)"
        />
        <span v-else class="material-symbols-rounded" aria-hidden="true">landscape</span>
        <span
          v-if="voting.stickerCountFor(candidate.id) > 0"
          class="vote-deck__thumb-badge"
        >
          {{ voting.stickerCountFor(candidate.id) }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.vote-deck {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  outline: none;
}

.vote-deck:focus-visible .vote-deck__stage {
  box-shadow: 0 0 0 4px rgba(0, 102, 255, 0.18), var(--shadow);
}

.vote-deck__stage {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 24px;
  overflow: hidden;
  background: var(--surface-2);
  box-shadow: var(--shadow);
  touch-action: pan-y;
  user-select: none;
}

.vote-deck__slide {
  position: absolute;
  inset: 0;
  transition: transform 0.15s ease;
}

.vote-deck__photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.vote-deck__photo--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(160deg, #dcebff 0%, #eef6ff 60%, #ffffff 100%);
  color: rgba(0, 102, 255, 0.4);
}

.vote-deck__photo--empty .material-symbols-rounded {
  font-size: 72px;
}

.vote-deck__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 18, 38, 0.18) 0%, transparent 32%, transparent 52%, rgba(8, 18, 38, 0.72) 100%);
  pointer-events: none;
}

.vote-deck__counter {
  position: absolute;
  top: 16px;
  left: 16px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(10, 22, 44, 0.44);
  backdrop-filter: blur(6px);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
}



.vote-deck__caption {
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 18px;
  color: #fff;
}

.vote-deck__category {
  display: inline-block;
  margin-bottom: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
  font-size: 12px;
  font-weight: 700;
}

.vote-deck__name {
  margin: 0 0 4px;
  font-size: clamp(20px, 2.4vw, 28px);
  font-weight: 900;
  line-height: 1.25;
  word-break: keep-all;
  text-shadow: 0 2px 12px rgba(8, 18, 38, 0.45);
}

.vote-deck__address {
  margin: 0;
  color: rgba(255, 255, 255, 0.85);
  font-size: 14px;
  line-height: 1.5;
}

.vote-deck__nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--ink);
  box-shadow: var(--soft-shadow);
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease;
}

.vote-deck__nav:hover {
  background: #fff;
  transform: translateY(-50%) scale(1.06);
}

.vote-deck__nav--prev {
  left: 14px;
}

.vote-deck__nav--next {
  right: 14px;
}

.vote-deck__thumbs {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 4px;
  cursor: grab;
  touch-action: pan-y;
  user-select: none;
  scrollbar-width: none;
}

.vote-deck__thumbs::-webkit-scrollbar { display:none; }

.vote-deck__thumbs.is-dragging {
  cursor: grabbing;
}

.vote-deck__thumb {
  position: relative;
  flex: 0 0 auto;
  width: 64px;
  height: 64px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 14px;
  overflow: hidden;
  background: var(--surface-2);
  color: rgba(0, 102, 255, 0.4);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.vote-deck__thumb:hover {
  transform: translateY(-2px);
}

.vote-deck__thumb--active {
  border-color: var(--violet);
}

.vote-deck__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.vote-deck__thumb-badge {
  position: absolute;
  right: 4px;
  bottom: 4px;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--violet), var(--blue));
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 슬라이드 전환 */
.deck-next-enter-active,
.deck-next-leave-active,
.deck-prev-enter-active,
.deck-prev-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.deck-next-enter-from {
  transform: translateX(48px);
  opacity: 0;
}

.deck-next-leave-to {
  transform: translateX(-48px);
  opacity: 0;
}

.deck-prev-enter-from {
  transform: translateX(-48px);
  opacity: 0;
}

.deck-prev-leave-to {
  transform: translateX(48px);
  opacity: 0;
}

@media (max-width: 640px) {
  .vote-deck__stage {
    aspect-ratio: 4 / 3;
    border-radius: 20px;
  }

  .vote-deck__nav {
    width: 38px;
    height: 38px;
  }
}

.vote-deck { gap:10px; }
.vote-deck__stage { border-radius:18px; box-shadow:none; }
.vote-deck__name,.vote-deck__address { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.vote-deck__name { font-size:clamp(19px,2.1vw,24px); }
.vote-deck__controls,.vote-deck__label,.vote-deck__stepper {
  display:flex; align-items:center; gap:6px;
}
.vote-deck__controls { justify-content:space-between; flex-wrap:wrap; padding:0 2px; }
.vote-deck__label { font-size:14px; font-weight:750; color:#254360; }
.vote-deck__label .material-symbols-rounded { color:#df3868; font-size:18px; font-variation-settings:'FILL' 1; }
.vote-deck__stepper { padding:3px; border-radius:13px; background:#f4f8fd; gap:2px; }
.vote-deck__stepper button {
  display:grid; place-items:center; width:34px; height:34px; padding:0;
  border-radius:10px; border:0; color:#355775; background:#e1ebf6; cursor:pointer;
}
.vote-deck__stepper .material-symbols-rounded { font-size:19px; }
.vote-deck__stepper button:hover:not(:disabled) { background:#cfe1f6; }
.vote-deck__stepper .vote-deck__add { color:white; background:#d62c62; }
.vote-deck__stepper .vote-deck__add:hover:not(:disabled) { background:#bd1e50; }
.vote-deck__stepper button:disabled { color:#99acbf; background:transparent; cursor:not-allowed; }
.vote-deck__count { min-width:42px; text-align:center; color:#24405b; font-size:13px; font-variant-numeric:tabular-nums; }
.vote-deck__count strong { font-size:15px; }
@media(pointer:coarse) { .vote-deck__stepper button { width:40px; height:40px; } }
@media(prefers-reduced-motion:no-preference) {
  .vote-deck__stepper button { transition:transform .12s,background .15s; }
  .vote-deck__stepper button:active:not(:disabled) { transform:scale(.94); }
}
.vote-deck__thumb { width:56px; height:50px; border-radius:11px; }
.vote-deck__thumbs { gap:7px; padding:3px; }
.vote-deck button:focus-visible { outline:3px solid #6db5ff; outline-offset:1px; }
@media(prefers-reduced-motion:reduce) {
  .vote-deck * { transition:none; }
}
</style>
