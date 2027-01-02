<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import SwipeCollection from './SwipeCollection.vue'
import SwipeActions from './SwipeActions.vue'
import SwipeBurst from './SwipeBurst.vue'
import SwipeIcon from './SwipeIcon.vue'
import { placeApi } from '@/api/place.api'
import { useRouter } from 'vue-router'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import ExpandableText from '@/components/common/ExpandableText.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useSwipeFeed } from '@/composables/useSwipeFeed'
import SwipeIntroTour from '@/components/onboarding/SwipeIntroTour.vue'
import { useAuthStore } from '@/stores/auth.store'
import type { SwipeAction, SwipeFeedItem } from '@/types/swipe'
import type { AccessibilityFlag, ParkingType } from '@/types/place'

const router = useRouter()
const auth = useAuthStore()
const {
  currentItem,
  activeQueue,
  previousItem,
  prefetching,
  choices,
  reactionOf,
  cancelReaction,
  reviseChoice,
  lastParams,
  loading,
  submitting,
  error,
  finished: isFinished,
  load,
  ensureLoaded,
  persistReaction,
  advance,
  back,
} = useSwipeFeed()

const recent = computed(() => choices.value.slice().reverse())
const reactions = {
  LIKE: { kind: 'like', icon: 'favorite', label: '좋아요' },
  NOPE: { kind: 'nope', icon: 'close', label: '싫어요' },
  SUPER_LIKE: { kind: 'superlike', icon: 'star', label: '꼭 가고 싶어요' },
} as const
const reviewDialog = ref<HTMLDialogElement>()
const reviewing = ref<SwipeFeedItem | null>(null)
const reviewed = computed(() => recent.value.find(entry => entry.item === reviewing.value))
watch(reviewed, entry => {
  if (!entry && reviewDialog.value?.open) reviewDialog.value.close()
})
const revisionError = ref(false)
const notice = ref('')
async function openReview(item: SwipeFeedItem) {
  if (busy.value) return
  reviewing.value = item
  await nextTick()
  revisionError.value = false
  notice.value = ''
  reviewDialog.value?.showModal()
  if (reviewDialog.value) reviewDialog.value.scrollTop = 0
}
async function revise(action: SwipeAction) {
  const entry = reviewed.value
  if (!entry || busy.value || action === entry.action) return
  revisionError.value = false
  if (!await reviseChoice(entry.item, action)) {
    revisionError.value = true
    return
  }
  notice.value = entry.item.place.placeName + ' · 선택 변경 완료 (' + reactions[action].label + ')'
  reviewDialog.value?.close()
  reviewing.value = null
}
const albumPage = ref(1)
const pageCount = computed(() => Math.max(1, Math.ceil(recent.value.length / 4)))
const visibleChoices = computed(() => recent.value.slice((albumPage.value - 1)*4, albumPage.value*4))
watch(pageCount, count => { albumPage.value = Math.min(albumPage.value, count) })
function dismissReview(e: MouseEvent) {
  const dialog = reviewDialog.value
  if (!dialog || submitting.value || e.target !== dialog) return
  const {left,right,top,bottom} = dialog.getBoundingClientRect()
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close()
}

const unavailable = ref(new Set<string>())
function cover(item: SwipeFeedItem) {
  return [item.place.thumbnailUrl, ...(item.place.photos ?? [])].find(url => url && !unavailable.value.has(url)) ?? undefined
}
function imageFailed(event: Event) {
  const url = (event.target as HTMLImageElement).getAttribute('src')
  if (url) unavailable.value.add(url)
  if (activePhotoIdx.value >= galleryPhotos.value.length) activePhotoIdx.value = 0
}
/** 빠르게 넘겨도 사진이 늦게 뜨지 않도록 뒤에 나올 사진을 미리 받아 둔다. */
watch(() => activeQueue.value.slice(2, 5).map(cover).join('\n'), urls => {
  for (const url of urls.split('\n')) if (url) new Image().src = url
})

const currentPlace = computed(() => currentItem.value?.place ?? null)
const detailPanel = ref<HTMLElement>()
watch(currentPlace, () => { if (detailPanel.value) detailPanel.value.scrollTop = 0 })
const currentDescription = computed(() => (
  currentPlace.value?.description?.trim()
  || currentPlace.value?.summary?.trim()
  || ''
))
const displayedDescription = computed(() => (
  currentDescription.value || '상세 설명이 제공되지 않았습니다.'
))
const currentAccessibility = computed(() => currentPlace.value?.accessibility)

type AccessibilityState = 'supported' | 'unavailable' | 'unknown'

const accessibilityItems: ReadonlyArray<{
  flag: AccessibilityFlag
  icon: string
  label: string
}> = [
  { flag: 'WHEELCHAIR', icon: 'accessible', label: '휠체어' },
  { flag: 'DISABLED_TOILET', icon: 'accessible_forward', label: '장애인 화장실' },
  { flag: 'STROLLER', icon: 'stroller', label: '유모차' },
  { flag: 'PET', icon: 'pets', label: '반려동물' },
  { flag: 'ELDERLY', icon: 'elderly', label: '노약자 편의' },
]

function accessibilityState(flag: AccessibilityFlag): AccessibilityState {
  if (currentAccessibility.value?.flags.includes(flag)) return 'supported'
  if (currentAccessibility.value?.unavailableFlags.includes(flag)) return 'unavailable'
  return 'unknown'
}

function accessibilityStatusLabel(state: AccessibilityState) {
  if (state === 'supported') return '가능'
  if (state === 'unavailable') return '불가'
  return '-'
}

function parkingTypeLabel(type?: ParkingType) {
  return ({
    FREE: '무료',
    PAID: '유료',
    MIXED: '무료·유료',
    NONE: '주차 불가',
    UNKNOWN: '정보 없음',
  } satisfies Record<ParkingType, string>)[type ?? 'UNKNOWN']
}

/* ── 여행지의 여러 사진 ───────────────────────────────── */
const activePhotoIdx = ref(0)
const photoDirection = ref(1)
const galleryPhotos = computed(() => {
  const photos = [currentPlace.value?.thumbnailUrl, ...(currentPlace.value?.photos ?? [])]
  return [...new Set(photos.filter((photo): photo is string => Boolean(photo?.trim()) && !unavailable.value.has(photo!)))]
})
const canCyclePhoto = computed(() => galleryPhotos.value.length > 1)
function photoOf(item: SwipeFeedItem) {
  return item === currentItem.value ? galleryPhotos.value[activePhotoIdx.value] ?? galleryPhotos.value[0] : cover(item)
}
function scrollPhotos(dir: number) {
  if (busy.value || !canCyclePhoto.value) return
  const count = galleryPhotos.value.length
  photoDirection.value = dir
  activePhotoIdx.value = (activePhotoIdx.value + dir + count) % count
}

/* ── 고르고 넘기기 ────────────────────────────────────── */
const reel = ref<HTMLElement>()
const settling = ref(false)
/** 넘어가는 방향. 1은 다음, -1은 이전 여행지다. */
const step = ref<-1 | 0 | 1>(0)
const pick = ref<SwipeAction | null>(null)
const burst = ref<InstanceType<typeof SwipeBurst>>()
const busy = computed(() => submitting.value || loading.value || settling.value)
const slides = computed(() => [
  { item: previousItem.value, at: -1 },
  { item: currentItem.value, at: 0 },
  { item: activeQueue.value[1], at: 1 },
].filter((slide): slide is { item: SwipeFeedItem; at: number } => !!slide.item))
function keyOf(item: SwipeFeedItem) {
  return item.place.provider + ':' + item.place.externalPlaceId
}

let endSlide: (() => void) | undefined
onBeforeUnmount(() => endSlide?.())
/** 사진이 다 넘어갈 때까지 기다린다. 화면을 떠나면 바로 끝낸다. */
function slideFor(ms: number) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, reducedMotion ? 0 : ms)
    endSlide = () => { clearTimeout(timer); resolve() }
  })
}

let queued: -1 | 0 | 1 = 0
function settle() {
  step.value = 0
  pick.value = null
  settling.value = false
  const next = queued
  queued = 0
  if (next) void move(next)
}

/** 고르지 않고 넘긴다. 넘어가는 도중에 또 넘기면 끝난 뒤 이어서 한 번 더 넘긴다. */
async function move(direction: -1 | 1) {
  if (settling.value) { queued = direction; return }
  if (busy.value || !(direction > 0 ? currentItem.value : previousItem.value)) return
  settling.value = true
  step.value = direction
  error.value = null
  notice.value = ''
  await slideFor(320)
  if (direction > 0) advance()
  else back()
  settle()
}

/** 고르면 저장하고 다음으로 넘어간다. 이미 고른 것을 다시 누르면 선택을 취소한다. */
async function decide(action: SwipeAction) {
  const target = currentItem.value
  if (busy.value || !target) return
  notice.value = ''
  if (reactionOf(target) === action) { await cancelReaction(); return }
  settling.value = true
  step.value = 1
  pick.value = action
  const { kind } = reactions[action]
  const anchor = reel.value?.querySelector<HTMLElement>(`[data-testid="swipe-${kind}"] .pick-disc`)
  if (anchor) void burst.value?.play(kind, anchor)
  const slide = slideFor(460)
  if (await persistReaction(action)) {
    await slide
    advance(target)
  } else {
    queued = 0
    endSlide?.()
    burst.value?.clear()
  }
  settle()
}

/* ── 사진 밀기: 위아래는 다음·이전 여행지, 옆은 같은 여행지의 다른 사진 ── */
const shift = ref(0)
const dragging = ref(false)
let touch: { x: number; y: number; time: number; axis: '' | 'x' | 'y' } | undefined
let suppressPhotoClick = false
function onPointerDown(e: PointerEvent) {
  if (touch || e.isPrimary === false || e.button !== 0 || (e.target as Element).closest('button, a')) return
  suppressPhotoClick = false
  touch = { x: e.clientX, y: e.clientY, time: e.timeStamp, axis: '' }
  reel.value?.setPointerCapture?.(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!touch || e.isPrimary === false) return
  const dx = e.clientX - touch.x
  const dy = e.clientY - touch.y
  if (!touch.axis) {
    if (Math.hypot(dx, dy) < 8) return
    touch.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    suppressPhotoClick = true
  }
  if (touch.axis === 'x' || busy.value) return
  dragging.value = true
  shift.value = (dy < 0 ? currentItem.value : previousItem.value) ? dy : dy * .15
}
function onPointerUp(e: PointerEvent) {
  if (!touch || e.isPrimary === false) return
  const { x, y, time, axis } = touch
  const dx = e.clientX - x
  const dy = e.clientY - y
  const flicked = Math.abs(dy) > 36 && e.timeStamp - time < 250
  onPointerCancel()
  if (axis === 'x' && Math.abs(dx) > 44) scrollPhotos(dx < 0 ? 1 : -1)
  else if (axis === 'y' && (flicked || Math.abs(dy) >= Math.max(52, (reel.value?.clientHeight ?? 0) * .16))) void move(dy < 0 ? 1 : -1)
}
function onPointerCancel() {
  touch = undefined
  dragging.value = false
  shift.value = 0
}
function cyclePhoto(event: MouseEvent | KeyboardEvent) {
  if ((event.detail && suppressPhotoClick) || (event.target as Element).closest('button, a')) return
  scrollPhotos(1)
}

/* 휠은 한 번 굴려도 신호가 여러 번 오므로, 멈추거나 방향을 바꿀 때까지를 한 번으로 본다. */
let wheelTotal = 0
let wheelUsed = false
let wheelTimer: ReturnType<typeof setTimeout> | undefined
function endWheel() { wheelTotal = 0; wheelUsed = false }
onBeforeUnmount(() => clearTimeout(wheelTimer))
function onWheel(e: WheelEvent) {
  if (e.ctrlKey) return
  e.preventDefault()
  clearTimeout(wheelTimer)
  wheelTimer = setTimeout(endWheel, 180)
  if (e.deltaY * wheelTotal < 0) endWheel()
  wheelTotal += e.deltaY
  if (wheelUsed || Math.abs(wheelTotal) < 60) return
  wheelUsed = true
  void move(wheelTotal > 0 ? 1 : -1)
}

watch(() => [currentPlace.value?.provider, currentPlace.value?.externalPlaceId].join(':'), () => {
  activePhotoIdx.value = 0
  const item=currentItem.value
  if(!item) return
  void placeApi.getPlace(item.place.provider,item.place.externalPlaceId).then(detail=>{
    if (currentItem.value === item && detail?.externalPlaceId === item.place.externalPlaceId) {
      item.place = { ...item.place, ...detail, photos: detail.photos?.length ? detail.photos : item.place.photos }
    }
  }).catch(()=>{ /* 목록의 기존 정보는 유지하고 다음 상세 요청에서 재시도한다. */ })
}, { immediate: true })

/* ── 사진 옆의 정보 칸. 좁은 화면에서는 아래에서 올라온다 ── */
const view = ref<'detail' | 'album'>('detail')
const shownView = computed(() => currentPlace.value ? view.value : 'album')
const sheet = ref(false)
let sheetOpener: HTMLElement | undefined
const wide = window.matchMedia?.('(min-width:1000px)')
function openSheet(name: 'detail' | 'album', e: Event) {
  sheetOpener = e.currentTarget as HTMLElement
  view.value = name
  sheet.value = true
  void nextTick(() => document.querySelector<HTMLElement>('.side.open .side-close')?.focus())
}
function closeSheet() {
  if (!sheet.value) return
  sheet.value = false
  void nextTick(() => sheetOpener?.focus())
}
function onResize() { if (wide?.matches) sheet.value = false }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))

/* ── 사용법 안내 ──────────────────────────────────────── */
const introTour = ref<InstanceType<typeof SwipeIntroTour> | null>(null)
async function openTutorial() {
  sheet.value = false
  await nextTick()
  introTour.value?.start()
}

/* ── 키보드 ───────────────────────────────────────────
 * 위아래는 이전·다음 여행지, 좌우는 다른 사진, 1·2·3은 아래 버튼 순서다. 입력창 포커스/조합키일 땐 무시한다.
 * 투어가 켜져 있으면 투어가 방향키(capture 단계)를 먼저 소비하므로 여기선 건너뛴다(defaultPrevented). */
const keys: Record<string, () => unknown> = {
  ArrowDown: () => move(1),
  ArrowUp: () => move(-1),
  ArrowRight: () => scrollPhotos(1),
  ArrowLeft: () => scrollPhotos(-1),
  1: () => decide('LIKE'),
  2: () => decide('NOPE'),
  3: () => decide('SUPER_LIKE'),
}
function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') { onPointerCancel(); closeSheet(); return }
  const run = keys[e.key]
  if (!run || sheet.value || dragging.value || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
  // 정보 칸을 보고 있을 때는 그 안을 스크롤하게 둔다.
  if (e.key.startsWith('Arrow') && target?.closest?.('.side')) return
  e.preventDefault()
  run()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

onMounted(async () => {
  await ensureLoaded()
  if (lastParams.value.legalRegionCode) await load({ limit: 10, excludeRecent: true })
})
</script>

<template>
  <div class="swipe-discovery boarding">
    <SwipeBurst ref="burst" />
    <main>
      <section class="side album-side" :class="{ shown: shownView === 'album', open: sheet && view === 'album' }" aria-label="나의 수집 앨범">
        <button type="button" class="side-close" aria-label="닫기" @click="closeSheet"><span class="material-symbols-rounded" aria-hidden="true">close</span></button>
        <SwipeCollection :recent="recent">
          <template #help>
            <button v-if="currentPlace" type="button" class="collection-help" data-testid="swipe-help"
              aria-label="사용법 보기" @click="openTutorial">
              <span class="material-symbols-rounded" aria-hidden="true">info</span>
            </button>
          </template>
        </SwipeCollection>
        <div class="recent-choices">
          <div class="recent-head">
            <h2>나의 수집 앨범</h2>
            <div v-if="pageCount > 1" class="recent-nav">
              <button type="button" aria-label="이전 선택 보기" :disabled="albumPage === 1" @click="albumPage--">‹</button>
              <span aria-live="polite">{{ albumPage }} / {{ pageCount }}</span>
              <button type="button" aria-label="다음 선택 보기" :disabled="albumPage === pageCount" @click="albumPage++">›</button>
            </div>
            <span role="status">{{ notice || (recent.length ? '사진을 눌러 선택을 바꿀 수 있어요.' : '여행지를 고르면 여기에 모여요.') }}</span>
          </div>
          <div v-if="!recent.length" class="album-empty" aria-hidden="true">
            <span class="material-symbols-rounded">add_photo_alternate</span>
          </div>
          <div class="recent-strip">
            <button v-for="{item, action} in visibleChoices" :key="keyOf(item)"
              class="recent-choice" type="button" aria-haspopup="dialog" :disabled="busy" @click="openReview(item)">
              <img v-if="cover(item)" :src="cover(item)" alt="" loading="lazy" @error="imageFailed" />
              <span v-else class="material-symbols-rounded missing" aria-hidden="true">landscape</span>
              <span class="recent-copy">
                <strong>{{ item.place.placeName }}</strong>
                <span :data-reaction="action"><span class="material-symbols-rounded" aria-hidden="true">{{ reactions[action].icon }}</span>{{ reactions[action].label }}</span>
              </span>
            </button>
          </div>
        </div>
      </section>

      <section ref="reel" class="reel" aria-label="여행지 넘겨 보기" :inert="sheet" @wheel="onWheel" @click="cyclePhoto"
        @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp"
        @pointercancel="onPointerCancel" @lostpointercapture="onPointerCancel">
        <article v-for="{ item, at } in slides" :key="keyOf(item)" class="reel-slide"
          :class="[at ? 'aside' : 'now', { dragging }]"
          :style="{ '--at': at - step, '--shift': shift + 'px', '--hold': pick && pick !== 'NOPE' ? '140ms' : '0ms' }"
          :inert="at !== 0" :data-swipe-tour="at ? undefined : 'card'">
          <div class="reel-photo" :role="!at && canCyclePhoto ? 'button' : undefined" :tabindex="!at && canCyclePhoto ? 0 : undefined"
            :aria-label="!at && canCyclePhoto ? `${item.place.placeName} 사진 ${activePhotoIdx + 1} / ${galleryPhotos.length}, 다음 사진 보기` : undefined"
            @keydown.enter.prevent="cyclePhoto" @keydown.space.prevent="cyclePhoto">
            <Transition :name="photoDirection > 0 ? 'photo-next' : 'photo-prev'">
              <img v-if="photoOf(item)" :key="photoOf(item)" :src="photoOf(item)" :alt="item.place.placeName"
                :data-place-image="at ? undefined : ''" draggable="false" @error="imageFailed" />
            </Transition>
            <span v-if="!photoOf(item)" class="photo-empty material-symbols-rounded" aria-hidden="true">landscape</span>
          </div>
          <div v-if="!at && canCyclePhoto" class="photo-bars" aria-hidden="true">
            <i v-for="n in galleryPhotos.length" :key="n" :class="{ active: n === activePhotoIdx + 1 }"></i>
          </div>
          <div class="caption">
            <h2>{{ item.place.placeName }}</h2>
            <p v-if="item.place.address" class="caption-address"><span class="material-symbols-rounded" aria-hidden="true">location_on</span><span>{{ item.place.address }}</span></p>
            <button type="button" class="more" @click="openSheet('detail', $event)">자세히 보기</button>
          </div>
        </article>
        <button type="button" class="sr-only step-button" :disabled="!previousItem" @click="move(-1)">이전 여행지</button>
        <button type="button" class="sr-only step-button" :disabled="!currentItem" @click="move(1)">다음 여행지</button>
        <template v-if="currentItem">
          <SwipeActions :locked="busy" :selected="pick ?? reactionOf(currentItem)" @decide="decide" />
          <p v-if="error && !reviewing" role="alert" class="reel-error">{{ error }}</p>
        </template>
        <LoadingState v-else-if="loading || prefetching" />
        <ErrorState v-else-if="error" :message="error" @retry="load()" />
        <div v-else-if="isFinished" class="reel-end">
          <h2>취향 수집 완료!</h2>
          <p>추천 여행지를 모두 둘러봤어요. 이제 여행 계획을 세워보세요.</p>
          <a class="btn primary" href="#" @click.prevent="router.push('/my-trips')">내 여행 보기</a>
        </div>
        <EmptyState
          v-else
          icon="explore"
          title="추천할 장소가 아직 없어요"
          description="여행방에 장소를 추가하거나 잠시 후 다시 시도해주세요."
          action-label="다시 불러오기"
          @action="load()"
        />
        <button type="button" class="open-album" :class="{ plain: !currentPlace }" aria-label="나의 수집 앨범" title="나의 수집 앨범" @click="openSheet('album', $event)">
          <span class="material-symbols-rounded" aria-hidden="true">photo_library</span>
        </button>
      </section>

      <div v-if="currentPlace" class="side-tabs" role="tablist" aria-label="정보">
        <button type="button" role="tab" :aria-selected="view === 'detail'" @click="view = 'detail'">여행지 정보</button>
        <button type="button" role="tab" :aria-selected="view === 'album'" data-testid="album-tab" @click="view = 'album'">나의 수집 앨범<span v-if="recent.length">{{ recent.length }}</span></button>
      </div>

      <aside v-if="currentPlace" ref="detailPanel" class="side place-detail-panel" :class="{ shown: shownView === 'detail', open: sheet && view === 'detail' }" aria-label="여행지 정보">
        <button type="button" class="side-close" aria-label="닫기" @click="closeSheet"><span class="material-symbols-rounded" aria-hidden="true">close</span></button>
        <div class="place-overview">
          <div class="place-summary">
            <h2>{{ currentPlace.placeName }}</h2>
            <p v-if="currentPlace.address" class="address"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ currentPlace.address }}</p>
            <div v-if="currentPlace.tags?.length" class="place-tags">
              <span v-for="tag in currentPlace.tags" :key="tag">#{{ tag.replace(/^#/, '') }}</span>
            </div>
          </div>
          <section class="place-description-card" aria-label="장소 상세 설명">
            <h3>장소 이야기</h3>
            <ExpandableText :key="keyOf(currentItem!)" class="place-description-text" :text="displayedDescription" />
          </section>
        </div>
        <div v-if="currentPlace.travelStories?.length" class="related-stories">
          <p class="detail-section-title">이 장소가 포함된 여행기</p>
          <div class="detail-review-list">
            <div v-for="story in (currentPlace.travelStories ?? [])" :key="story.id" class="detail-review-card">
              <img v-if="story.image" :src="story.image" :alt="story.title" class="detail-review-thumb" />
              <div class="detail-review-info">
                <p data-no-translate class="detail-review-title">{{ story.title }}</p>
                <p class="detail-review-meta">{{ story.author }} · {{ story.date }}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="detail-info-card">
          <h3>이용 안내</h3>
          <div class="detail-info-row" data-guide="opening-hours">
            <span class="detail-info-label"><span class="material-symbols-rounded">schedule</span>이용시간</span>
            <strong class="detail-info-value">{{ currentAccessibility?.openingHours || '-' }}</strong>
          </div>
          <div class="detail-info-row" data-guide="closed-days">
            <span class="detail-info-label"><span class="material-symbols-rounded">event_busy</span>쉬는날</span>
            <strong class="detail-info-value">{{ currentAccessibility?.closedDays || '-' }}</strong>
          </div>
          <div class="detail-info-row" data-guide="parking">
            <span class="detail-info-label"><span class="material-symbols-rounded">local_parking</span>주차시설</span>
            <strong
              class="detail-info-value"
              :class="{ 'is-unavailable': currentAccessibility?.parkingType === 'NONE' }"
            >{{ currentAccessibility?.parkingType === 'UNKNOWN' || !currentAccessibility ? '-' : parkingTypeLabel(currentAccessibility.parkingType) }}</strong>
          </div>
          <div class="detail-accessibility-row" aria-label="편의시설 지원 상태">
            <h3>편의시설</h3>
            <span
              v-for="item in accessibilityItems"
              :key="item.flag"
              class="accessibility-status"
              :class="`is-${accessibilityState(item.flag)}`"
              :data-accessibility="item.flag"
            >
              <span class="material-symbols-rounded" aria-hidden="true">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
              <strong>{{ accessibilityStatusLabel(accessibilityState(item.flag)) }}</strong>
            </span>
          </div>
        </div>
      </aside>
      <div v-if="sheet" class="side-backdrop" @click="closeSheet"></div>
      <dialog ref="reviewDialog" class="review-dialog" aria-labelledby="review-title"
        @click="dismissReview" @close="reviewing = null" @cancel="submitting && $event.preventDefault()">
        <template v-if="reviewed">
          <div class="review-head">
            <strong>선택 다시 보기</strong>
            <button type="button" aria-label="닫기" :disabled="submitting" @click="reviewDialog?.close()">×</button>
          </div>
          <img v-if="cover(reviewed.item)" :src="cover(reviewed.item)" :alt="reviewed.item.place.placeName" @error="imageFailed" />
          <h2 id="review-title">{{ reviewed.item.place.placeName }}</h2>
          <p>{{ reviewed.item.place.address }}</p>
          <ExpandableText v-if="reviewed.item.place.description || reviewed.item.place.summary" :key="keyOf(reviewed.item)" class="review-story" :text="(reviewed.item.place.description || reviewed.item.place.summary)!" />
          <div class="edit-area">
            <p v-if="revisionError" role="alert">저장하지 못했어요. 다시 선택해 주세요.</p>
            <p v-else>다른 반응을 누르면 바로 변경돼요.</p>
            <div class="edit-actions">
              <button v-for="(reaction, action) in reactions" :key="action" type="button" :data-edit="action" :data-kind="reaction.kind"
                :aria-pressed="reviewed.action === action" :disabled="submitting || reviewed.action === action" @click="revise(action)">
                <span class="pick-disc"><SwipeIcon :kind="reaction.kind" flat /></span><span class="action-label">{{ reaction.label }}</span>
              </button>
            </div>
          </div>
        </template>
      </dialog>
    </main>

    <SwipeIntroTour
      ref="introTour"
      :user-id="auth.user?.id ?? null"
      :ready="!!currentPlace && !isFinished && !loading"
    />
  </div>
</template>

<style scoped>
.swipe-discovery { --pick-star:#ffce29; --pick-heart:#e1406a; color:var(--album-ink); background:#fff; letter-spacing:-.035em }
.swipe-discovery button { cursor:pointer }
.swipe-discovery button:disabled { cursor:default }
main {
  --reel-height:clamp(540px,100svh - 124px,840px);
  box-sizing:border-box; display:grid; grid-template:auto minmax(0,1fr) / calc(var(--reel-height)*9/16) minmax(340px,480px); justify-content:center; gap:16px clamp(28px,3.4vw,48px);
  width:var(--page-width); max-width:none; height:calc(var(--reel-height) + var(--page-space)); margin:auto; padding:var(--page-space) 0 0;
}

/* 넘겨 보는 사진 */
.reel { position:relative; grid-row:1 / 3; overflow:hidden; cursor:grab; touch-action:none; user-select:none; -webkit-user-select:none; isolation:isolate; border-radius:24px; background:#e8eef2; container-type:size }
.reel:active { cursor:grabbing }
.reel-slide { position:absolute; inset:0; overflow:hidden; transform:translateY(calc(var(--at)*100% + var(--shift))) }
.reel-photo { position:absolute; inset:0; background:#31485c }
.reel-photo:focus-visible { outline:3px solid white; outline-offset:-6px }
.reel-photo img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; pointer-events:none }
.photo-empty { position:absolute; inset:0; display:grid; place-items:center; font-size:64px; color:#c6dbe6 }
.reel-slide::after { content:''; position:absolute; inset:auto 0 0; height:min(56%,360px); background:linear-gradient(transparent,#06182bd9 80%); pointer-events:none }
.photo-bars { position:absolute; z-index:1; inset:10px 16px auto; display:flex; gap:5px }
.photo-bars i { flex:1; height:3px; border-radius:3px; background:#ffffff70; box-shadow:0 0 3px #0003 }
.photo-bars i.active { background:white }
.caption { position:absolute; z-index:1; inset:auto 24px 126px; color:white; text-shadow:0 1px 5px #04152680 }
.caption h2 { margin:0; font:700 clamp(23px,7cqw,31px)/1.3 var(--album-body); letter-spacing:-.045em; text-wrap:balance; word-break:keep-all; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden }
.caption-address { display:flex; gap:4px; margin:5px 0 0; font-size:14px; line-height:20px }
.caption-address .material-symbols-rounded { flex:none; font-size:18px; line-height:20px }
.caption-address span:last-child { min-width:0; word-break:keep-all; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden }
.caption .more { display:none; min-height:44px; margin-bottom:-12px; padding:0; border:0; background:none; color:white; font:650 14px/1 var(--album-body); text-decoration:underline; text-underline-offset:4px; text-shadow:inherit }
.action-row { position:absolute; z-index:2; inset:auto 0 22px }
.step-button:focus-visible { z-index:3; top:14px; left:14px; width:auto; height:44px; padding:0 16px; clip:auto; margin:0; border-radius:12px; background:white; color:var(--album-ink) }
.open-album { display:none; position:absolute; z-index:2; top:24px; right:14px; place-items:center; width:44px; height:44px; padding:0; border:0; border-radius:50%; background:#0f2335a6; color:white }
.open-album span { font-size:22px }
.open-album.plain { background:white; color:var(--album-ink) }
.reel-error { position:absolute; z-index:3; inset:78px 16px auto; margin:0; padding:12px 14px; border-radius:12px; background:white; color:#a62c46; font-size:14px; text-align:center }
.reel-end { height:100%; display:grid; place-content:center; justify-items:center; gap:10px; padding:24px; text-align:center }
.reel-end h2 { margin:0; font:var(--album-section-title) }
.reel-end p { margin:0 0 10px; color:#466071; word-break:keep-all }

/* 사진 옆 정보 */
.side-tabs { grid-column:2; display:grid; grid-template-columns:1fr 1fr; border-bottom:1px solid #dfe7eb }
.side-tabs button { min-height:46px; margin-bottom:-1px; padding:0; border:0; border-bottom:2px solid transparent; background:none; color:#5a7182; font:650 15px/1 var(--album-body); letter-spacing:-.03em }
.side-tabs span { margin-left:5px }
.side-tabs [aria-selected=true] { border-color:var(--album-ink); color:var(--album-ink) }
.side { grid-column:2; grid-row:2; min-width:0; min-height:0; overflow:auto; scrollbar-width:thin; overscroll-behavior:contain }
.side-close { display:none }
.collection-help { display:grid; place-items:center; width:40px; height:40px; padding:0; border:0; border-radius:50%; color:inherit; background:transparent }
.collection-help:hover { background:#ffffff90 }
.recent-head { display:flex; align-items:center; flex-wrap:wrap; gap:4px 10px; margin:22px 0 10px }
.recent-head h2 { flex:1; margin:0; white-space:nowrap }
.recent-head>span { width:100%; font-size:14px; color:#4d6678 }
.recent-nav { display:flex; align-items:center; gap:4px; font-size:13px; font-variant-numeric:tabular-nums; white-space:nowrap }
.recent-nav button { width:36px; height:36px; padding:0; border:0; border-radius:50%; background:#eff4f7; color:inherit; font:22px/1 Arial }
.recent-nav button:disabled { opacity:.38 }
.album-empty { display:grid; place-items:center; width:46%; height:140px; margin:14px 8px; border:1px dashed #bac9cc; border-radius:8px; background:#fafbf9; color:#74898f; transform:rotate(-3deg) }
.album-empty span { font-size:32px }
.recent-strip { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; padding:8px }
.recent-strip:empty { display:none }
.recent-choice { position:relative; aspect-ratio:1; min-width:0; padding:5px 5px 0; border:0; border-radius:2px; background:white; color:inherit; text-align:left; box-shadow:0 2px 7px #11283226; rotate:-2deg }
.recent-choice:nth-child(even) { rotate:2deg }
.recent-choice:hover { rotate:0deg }
.recent-choice img,.missing { display:block; width:100%; height:calc(100% - 28px); object-fit:cover; border-radius:1px }
.missing { display:grid; place-items:center; background:#dcecfb; color:#6384a8 }
.recent-copy strong { display:block; padding:4px 1px; font-size:13px; line-height:20px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.recent-copy [data-reaction] { position:absolute; right:10px; top:10px; display:grid; padding:5px; border-radius:50%; background:white; font-size:0; color:#4a647e }
.recent-copy [data-reaction] span { font-size:17px; font-variation-settings:'FILL' 1 }
[data-reaction=SUPER_LIKE] span { color:#e09a00 }
[data-reaction=LIKE] span { color:var(--pick-heart) }

.place-detail-panel { box-sizing:border-box; padding:22px; background:white; word-break:keep-all; overflow-wrap:anywhere }
.place-summary h2 { margin:0; font-size:22px; font-weight:800; line-height:1.35; letter-spacing:-.045em }
.address,.detail-info-row,.detail-info-label,.accessibility-status,.detail-review-card,.review-head { display:flex; align-items:center }
.address { gap:5px; margin:7px 0 0; color:#506981; font-size:14px }
.address span,.detail-info-label span { font-size:18px; color:var(--header-accent) }
.place-tags { display:flex; flex-wrap:wrap; gap:6px; margin-top:14px }
.place-tags span { padding:5px 11px; border-radius:18px; background:#eef3ea; color:#345744; font-size:13px; font-weight:600 }
.place-description-card,.detail-info-card,.related-stories { margin-top:20px; padding:20px 0 0; border-top:1px solid #e3eaee }
.place-detail-panel h3,.detail-section-title { margin:0; font-size:16px; font-weight:800; letter-spacing:-.035em }
.place-description-text { margin:8px 0 0; font-size:15px; line-height:1.8; color:#39536b }
.detail-info-row { align-items:flex-start; gap:15px; margin-top:13px; font-size:14px; line-height:22px }
.detail-info-label { flex:none; gap:7px; color:#536d88 }
.detail-info-value { flex:1; line-height:inherit; text-align:right; white-space:pre-line; font-weight:600 }
.detail-accessibility-row { display:grid; gap:11px; margin-top:20px; padding-top:20px; border-top:1px solid #e3eaee }
.accessibility-status { gap:7px; font-size:14px; color:#39536b }
.accessibility-status .material-symbols-rounded { font-size:18px }
.accessibility-status strong { margin-left:auto; padding:3px 8px; border-radius:7px; background:#e8eff3; color:#53687d; font-size:13px }
.accessibility-status.is-supported strong { color:#086550; background:#dbf4ef }
.accessibility-status.is-unavailable strong { color:#a53b53; background:#ffebef }
.detail-review-list { display:grid; gap:12px; margin-top:14px }
.detail-review-card { gap:12px }
.detail-review-thumb { width:74px; height:62px; border-radius:10px; object-fit:cover }
.detail-review-title { margin:0; font-weight:700 }
.detail-review-meta { margin:5px 0 0; color:#60778b; font-size:13px }

/* 고른 여행지 다시 보기 */
.review-dialog { width:min(92vw,530px); max-height:90dvh; margin:auto; padding:0 20px; border:0; border-radius:24px; background:white; color:inherit; overscroll-behavior:contain; overflow:auto }
.review-dialog::backdrop { background:#1b334766 }
.review-head { position:sticky; top:0; z-index:1; justify-content:space-between; padding:10px 0; background:white }
.review-head button { width:44px; height:44px; border:0; border-radius:50%; background:#eff4f7; color:inherit; font-size:23px }
.review-dialog img { width:100%; height:clamp(140px,32dvh,300px); border-radius:16px; object-fit:cover }
.review-dialog h2 { margin:16px 0 5px; font-size:22px; font-weight:800; overflow-wrap:anywhere }
.review-dialog p { margin:0; color:#546b84; font-size:14px; line-height:1.7 }
.review-dialog .review-story { margin:12px 0; color:#546b84; font-size:14px; line-height:1.7 }
.edit-area { position:sticky; bottom:0; margin-top:14px; padding:12px 0 18px; background:white; border-top:1px solid #e3eaee }
.edit-area [role=alert] { color:#af3553 }
.edit-actions { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; margin-top:10px }
.edit-actions button { display:grid; justify-items:center; gap:6px; padding:8px 0; border:0; border-radius:14px; background:none; color:#405c77; font:650 13px/1.3 var(--album-body); letter-spacing:-.03em }
.edit-actions .pick-disc { display:grid; place-items:center; width:48px; height:48px; border-radius:50%; background:#edf3f6 }
.edit-actions .pick-icon { width:23px; height:23px }
.edit-actions [data-kind=like] .pick-disc { color:var(--pick-heart) }
.edit-actions [data-kind=superlike] .pick-disc { color:#e09a00 }
.edit-actions [aria-pressed=true] { color:var(--album-ink); background:#eef3ea }
:global(body:has(.review-dialog[open])) { overflow:hidden }

@media(min-width:1000px) { .side:not(.shown) { display:none } }
@media(max-width:999px) {
  :global(.app-layout[data-page=Swipe]) { display:flex; flex-direction:column; height:100svh; min-height:0 }
  :global(.app-layout[data-page=Swipe] > .service-footer) { display:none }
  .swipe-discovery { flex:1; min-height:0 }
  main { display:block; width:100%; height:100%; padding:0 }
  .reel { width:100%; height:100%; border-radius:0 }
  .caption .more { display:block }
  .open-album { display:grid }
  .side-tabs { display:none }
  .action-row { bottom:calc(20px + env(safe-area-inset-bottom)) }
  .side {
    position:fixed; z-index:1101; inset:auto 0 0; box-sizing:border-box; max-width:640px; max-height:82svh; margin:auto;
    padding:20px 18px calc(24px + env(safe-area-inset-bottom)); border-radius:22px 22px 0 0 !important; background:white; visibility:hidden; translate:0 102%;
  }
  .side.open { visibility:visible; translate:none }
  .side-close { position:sticky; z-index:3; top:0; flex:none; display:grid; place-items:center; width:44px; height:44px; margin:0 0 -44px auto; padding:0; border:0; border-radius:50%; background:white; color:inherit; box-shadow:0 1px 6px #14304a26 }
  .side-backdrop { position:fixed; z-index:1100; inset:0; background:#0c1d2c80 }
  .place-detail-panel .place-summary h2 { padding-right:52px }
  .recent-strip { grid-template-columns:repeat(auto-fill,minmax(130px,1fr)) }
}
@media(max-height:600px) { .caption { bottom:104px } .caption h2,.caption-address span:last-child { -webkit-line-clamp:1 } }
@media(max-width:999px) and (max-height:480px) {
  .caption { right:calc(50% + 150px); bottom:16px }
  .action-row { bottom:10px }
}
@media(prefers-reduced-motion:no-preference) {
  .reel-slide:not(.dragging) { transition:transform .32s cubic-bezier(.3,.7,.2,1) var(--hold,0ms) }
  .photo-next-enter-active,.photo-next-leave-active,.photo-prev-enter-active,.photo-prev-leave-active { transition:translate .3s cubic-bezier(.22,.68,.31,1),opacity .3s }
  .photo-next-enter-from,.photo-prev-leave-to { translate:18% 0; opacity:0 }
  .photo-prev-enter-from,.photo-next-leave-to { translate:-18% 0; opacity:0 }
  .side { transition:translate .28s cubic-bezier(.22,.7,.25,1),visibility .28s }
}
</style>
