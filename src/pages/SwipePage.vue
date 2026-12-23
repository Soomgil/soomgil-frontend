<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import SwipeCollection from './SwipeCollection.vue'
import SwipeActions from './SwipeActions.vue'
import SwipeBurst from './SwipeBurst.vue'
import { placeApi } from '@/api/place.api'
import { useRoute, useRouter } from 'vue-router'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useSwipeFeed } from '@/composables/useSwipeFeed'
import SwipeIntroTour from '@/components/onboarding/SwipeIntroTour.vue'
import { useAuthStore } from '@/stores/auth.store'
import { useOnboardingStore } from '@/stores/onboarding.store'
import type { SwipeFeedGateway } from '@/stores/swipe.store'
import type { OnboardingPreferenceAnswer, OnboardingReaction } from '@/types/onboarding'
import type { SwipeAction, SwipeFeedItem } from '@/types/swipe'
import type { AccessibilityFlag, ParkingType } from '@/types/place'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const onboarding = useOnboardingStore()
const onboardingMode = route.name === 'OnboardingPreferences'
const onboardingAnswers = ref<Record<string, OnboardingReaction>>({})
const onboardingSubmitting = ref(false)
const onboardingSubmitError = ref<string | null>(null)

function onboardingAnswerKey(provider: string, externalPlaceId: string) {
  return `${provider}:${externalPlaceId}`
}

function onboardingDraftKey() {
  if (!auth.user || !onboarding.survey) return ''
  return `soomgil:onboarding-preferences:${auth.user.id}:${onboarding.survey.surveyVersionId}`
}

function restoreOnboardingDraft() {
  const survey = onboarding.survey
  const key = onboardingDraftKey()
  if (!survey || !key) return
  const allowed = new Set(survey.places.map(place => onboardingAnswerKey(place.provider, place.externalPlaceId)))
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, OnboardingReaction>
    onboardingAnswers.value = Object.fromEntries(
      Object.entries(parsed).filter(([answerKey, reaction]) => (
        allowed.has(answerKey) && ['LIKE', 'NOPE', 'SUPER_LIKE'].includes(reaction)
      )),
    )
  } catch {
    onboardingAnswers.value = {}
  }
  onboarding.setAnsweredPlaceCount(Object.keys(onboardingAnswers.value).length)
}

function persistOnboardingDraft() {
  const key = onboardingDraftKey()
  if (key) localStorage.setItem(key, JSON.stringify(onboardingAnswers.value))
}

function onboardingRedirect() {
  return typeof route.query.redirect === 'string'
    && route.query.redirect.startsWith('/')
    && !route.query.redirect.startsWith('//')
    ? route.query.redirect
    : '/home'
}

function asSwipeFeedItem(place: NonNullable<typeof onboarding.survey>['places'][number]): SwipeFeedItem {
  return {
    place: {
      provider: place.provider,
      externalPlaceId: place.externalPlaceId,
      placeName: place.name,
      address: place.address,
      lat: null,
      lng: null,
      thumbnailUrl: place.thumbnailUrl,
      category: place.category,
      description: place.description ?? undefined,
      summary: place.description ?? undefined,
      tags: place.tags,
      photos: place.thumbnailUrl ? [place.thumbnailUrl] : [],
    },
    myReaction: null,
    likedByFollowees: [],
  }
}

async function completeOnboarding() {
  const survey = onboarding.survey
  if (!auth.user || !survey || onboardingSubmitting.value) return
  const responses: OnboardingPreferenceAnswer[] = survey.places.map(place => ({
    provider: place.provider,
    externalPlaceId: place.externalPlaceId,
    reaction: onboardingAnswers.value[onboardingAnswerKey(place.provider, place.externalPlaceId)],
  }))
  if (responses.some(response => !response.reaction)) return

  onboardingSubmitting.value = true
  onboardingSubmitError.value = null
  try {
    await onboarding.complete(auth.user.id, responses)
    localStorage.removeItem(onboardingDraftKey())
    await router.replace(onboardingRedirect())
  } catch {
    onboardingSubmitError.value = '취향을 저장하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.'
  } finally {
    onboardingSubmitting.value = false
  }
}

const onboardingGateway: SwipeFeedGateway = {
  async getFeed() {
    if (!auth.user) throw new Error('로그인이 필요합니다.')
    const survey = await onboarding.load(auth.user.id)
    if (!survey) throw new Error('취향 설문을 불러오지 못했습니다.')
    if (survey.completed) {
      await router.replace(onboardingRedirect())
      return { items: [], nextSeed: null }
    }
    restoreOnboardingDraft()
    const items = survey.places
      .filter(place => !onboardingAnswers.value[onboardingAnswerKey(place.provider, place.externalPlaceId)])
      .map(asSwipeFeedItem)
    if (items.length === 0) void completeOnboarding()
    return { items, nextSeed: null }
  },
  async react(provider, externalPlaceId, reaction) {
    onboardingAnswers.value = {
      ...onboardingAnswers.value,
      [onboardingAnswerKey(provider, externalPlaceId)]: reaction,
    }
    onboarding.setAnsweredPlaceCount(Object.keys(onboardingAnswers.value).length)
    persistOnboardingDraft()
    return {
      place: { provider, externalPlaceId },
      reaction,
      savedPlaceEligible: reaction !== 'NOPE',
      updatedAt: new Date().toISOString(),
    }
  },
}

const {
  currentItem,
  activeQueue,
  nextBatch,
  refreshing,
  prefetching,
  choices,
  selectItem,
  undoLast,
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
} = useSwipeFeed(onboardingMode ? onboardingGateway : undefined)

const board = !onboardingMode
const recent = computed(() => choices.value.slice().reverse())
const reactions = {
  NOPE: { icon: 'close', label: '다음에' },
  SUPER_LIKE: { icon: 'star', label: '꼭 가고 싶어요' },
  LIKE: { icon: 'favorite', label: '좋아요' },
}
const reviewDialog = ref<HTMLDialogElement>()
const reviewing = ref<SwipeFeedItem | null>(null)
const reviewed = computed(() => recent.value.find(entry => entry.item === reviewing.value))
const expanded = ref(false)
const boardGrid = ref<HTMLElement>()
watch([() => currentItem.value?.place.provider, () => currentItem.value?.place.externalPlaceId], () => {
  expanded.value = false
}, { flush: 'sync' })

if (board) {
  let opened = false
  watch(() => activeQueue.value[0], first => {
    if (!first || opened) return
    opened = true
    selectItem(first)
    expanded.value = true
  }, { immediate: true })
}

async function toggleTile(item: SwipeFeedItem, event: MouseEvent) {
  if (isSettling.value || interactionDisabled.value || isDragging.value) return
  const button = event.currentTarget as HTMLButtonElement
  const cells = Array.from(boardGrid.value?.querySelectorAll<HTMLElement>('.board-cell') ?? [])
  const before = cells.map(cell => cell.getBoundingClientRect())
  const opening = !expanded.value || item !== currentItem.value
  selectItem(item)
  expanded.value = opening
  await nextTick()
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // Measure the settled grid, including when a second tile interrupts the first animation.
  cells.forEach(cell => cell.getAnimations?.().forEach(animation => animation.cancel()))
  const after = cells.map(cell => cell.getBoundingClientRect())
  if (!reduced) cells.forEach((cell, index) => {
    const start = before[index]!
    const end = after[index]!
    if (!end.width || !end.height) return
    const x = start.left - end.left
    const y = start.top - end.top
    if (!x && !y && start.width === end.width && start.height === end.height) return
    // Animate the frame so object-fit keeps the photo's original proportions.
    cell.animate?.([
      { transform: `translate(${x}px, ${y}px)`, width: `${start.width}px`, height: `${start.height}px` },
      { transform: 'none', width: `${end.width}px`, height: `${end.height}px` },
    ], { duration: opening ? 660 : 480, easing: 'cubic-bezier(.37,0,.2,1)' })
  })
  const cell = button.parentElement
  if (!cell || !opening) return
  const rect = after[cells.indexOf(cell)]
  if (!rect?.height) return
  const inset = (document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0) + 12
  const overflow = rect.bottom - window.innerHeight + 16
  const delta = overflow > 0 ? overflow : Math.min(0, rect.top - inset)
  if (delta) window.scrollBy({ top: delta, behavior: reduced ? 'instant' : 'smooth' })
}
watch(reviewed, entry => {
  if (!entry && reviewDialog.value?.open) reviewDialog.value.close()
})
const historyStrip = ref<HTMLElement>()
const revisionError = ref(false)
const notice = ref('')
async function openReview(item: SwipeFeedItem) {
  if (interactionDisabled.value || isSettling.value) return
  reviewing.value = item
  await nextTick()
  revisionError.value = false
  notice.value = ''
  reviewDialog.value?.showModal()
  if (reviewDialog.value) reviewDialog.value.scrollTop = 0
}
async function revise(action: SwipeAction) {
  const entry = reviewed.value
  if (!entry || interactionDisabled.value || action === entry.action) return
  revisionError.value = false
  if (!await reviseChoice(entry.item, action)) {
    revisionError.value = true
    return
  }
  notice.value = entry.item.place.placeName + ' · 선택 변경 완료 (' + reactions[action].label + ')'
  reviewDialog.value?.close()
  reviewing.value = null
}
watch(() => recent.value[0], () => {
  if (historyStrip.value) historyStrip.value.scrollLeft = 0
}, { flush: 'post' })
function scrollRecent(direction: number) {
  const strip = historyStrip.value
  if (strip) strip.scrollBy({ left: direction * strip.clientWidth * .85 })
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
const answeredCount = computed(() => Object.keys(onboardingAnswers.value).length)
const requiredPlaceCount = computed(() => onboarding.survey?.requiredPlaceCount ?? 10)
const interactionDisabled = computed(() => refreshing.value || submitting.value || onboardingSubmitting.value || loading.value)
const displayError = computed(() => onboardingSubmitError.value ?? error.value)

const batchMessage = ref('')
async function refreshBoard() {
  batchMessage.value = ''
  const count = await nextBatch()
  if (error.value) return
  if (count) expanded.value = true
  if (!count) batchMessage.value = '지금은 새로 보여드릴 여행지가 없어요.'
  else if (count < 10) batchMessage.value = `새로운 여행지 ${count}곳을 불러왔어요.`
}
watch(choices, () => { batchMessage.value = '' })

async function retry() {
  if (onboardingSubmitError.value) await completeOnboarding()
  else await load()
}

const currentPlace = computed(() => currentItem.value?.place ?? null)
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

/* ── Swipe State ──────────────────────────────────────── */
const decision = ref('')
const isDragging = ref(false)
const overlayOpacity = ref(0)
const cardTransform = ref('')
const swipeClass = ref('')
const isSettling = ref(false)
const pick = ref<'like' | 'nope' | 'superlike'>()
const burst = ref<InstanceType<typeof SwipeBurst>>()
const cardEntering = ref(false)
let exitTimer: ReturnType<typeof setTimeout> | undefined
let enterTimer: ReturnType<typeof setTimeout> | undefined
let pendingAdvance: SwipeFeedItem | null = null
let disposed = false
onBeforeUnmount(() => {
  disposed = true
  if (pendingAdvance) advance(pendingAdvance)
  clearTimeout(exitTimer)
  clearTimeout(enterTimer)
})
const activePhotoIdx = ref(0)
const galleryPhotos = computed(() => {
  const photos = [currentPlace.value?.thumbnailUrl, ...(currentPlace.value?.photos ?? [])]
  return [...new Set(photos.filter((photo): photo is string => Boolean(photo?.trim()) && !unavailable.value.has(photo!)))]
})
const activePhoto = computed(() => {
  return galleryPhotos.value[activePhotoIdx.value] ?? galleryPhotos.value[0] ?? null
})

function resetCard() {
  pick.value = undefined
  decision.value = ''
  isDragging.value = false
  overlayOpacity.value = 0
  cardTransform.value = ''
  swipeClass.value = ''
}

async function decide(type: 'like' | 'dislike' | 'superlike') {
  if (interactionDisabled.value || isSettling.value || !currentPlace.value) return
  isSettling.value = true
  const action: SwipeAction = type === 'superlike' ? 'SUPER_LIKE' : type === 'like' ? 'LIKE' : 'NOPE'
  const target = currentItem.value
  if (!target) { isSettling.value = false; return }
  notice.value = ''
  const started = Date.now()
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (board) {
    pick.value = type === 'dislike' ? 'nope' : type
    const anchor = boardGrid.value?.querySelector<HTMLElement>(`.action-row [data-swipe-tour="${pick.value}"]`)
    if (anchor) void burst.value?.play(pick.value, anchor)
    cardTransform.value = ''
    overlayOpacity.value = 0
  }
  const saved = await persistReaction(action)
  if (!saved) {
    burst.value?.clear()
    resetCard()
    isSettling.value = false
    return
  }
  if (disposed) { advance(target); return }
  pendingAdvance = target
  if (!board) {
    decision.value = type === 'superlike' ? 'SUPER' : type === 'like' ? 'LIKE' : 'NOPE'
    swipeClass.value = `swiped-${type}`
  }
  const delay = board ? Math.max(0, (reducedMotion ? 0 : 240) - (Date.now() - started)) : (reducedMotion ? 80 : 620)
  exitTimer = setTimeout(() => {
    const cells = board && !reducedMotion
      ? Array.from(boardGrid.value?.querySelectorAll<HTMLElement>('.board-cell') ?? [])
      : []
    const before = cells.map(cell => cell.getBoundingClientRect())
    advance(target)
    if (cells.length) void nextTick(() => {
      const after = cells.map(cell => cell.getBoundingClientRect())
      cells.forEach((cell, i) => {
        if (!cell.isConnected) return
        const x = before[i]!.left - after[i]!.left
        const y = before[i]!.top - after[i]!.top
        if (x || y) cell.animate?.([
          { transform: `translate(${x}px, ${y}px)` }, { transform: 'none' },
        ], { duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' })
      })
    })
    pendingAdvance = null
    activePhotoIdx.value = 0
    resetCard()
    isSettling.value = false
    if (!board) {
      cardEntering.value = true
      enterTimer = setTimeout(() => { cardEntering.value = false }, reducedMotion ? 0 : 360)
    }
    if (onboardingMode && answeredCount.value === requiredPlaceCount.value) void completeOnboarding()
  }, delay)
}

const photoStrip = ref<HTMLElement | null>(null)
async function selectPhoto(idx: number) {
  if (isSettling.value || interactionDisabled.value || !galleryPhotos.value.length) return
  activePhotoIdx.value = (idx + galleryPhotos.value.length) % galleryPhotos.value.length
  await nextTick()
  const thumb = photoStrip.value?.children[activePhotoIdx.value] as HTMLElement | undefined
  thumb?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
}

function scrollPhotos(dir: number) {
  void selectPhoto(activePhotoIdx.value + dir)
}

/* ── Drag Handling ────────────────────────────────────── */
let startX = 0
let startY = 0
let dragging = false

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || isFinished.value || interactionDisabled.value || isSettling.value) return
  cardEntering.value = false
  clearTimeout(enterTimer)
  dragging = true
  startX = e.clientX
  startY = e.clientY
  isDragging.value = true
  ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragging) return
  const dx = e.clientX - startX
  const dy = e.clientY - startY

  cardTransform.value = `translate(${dx}px, ${dy}px) rotate(${dx / 16}deg)`

  const newDecision =
    Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50
      ? dx > 0 ? 'LIKE' : 'NOPE'
      : dy < -60 ? 'SUPER' : ''

  decision.value = newDecision

  const maxDrag = 90
  let dragDist = 0
  if (newDecision === 'LIKE' || newDecision === 'NOPE') dragDist = Math.abs(dx)
  else if (newDecision === 'SUPER') dragDist = Math.abs(dy)
  overlayOpacity.value = newDecision ? Math.min(dragDist / maxDrag, 1) : 0
}

function onPointerUp(e: PointerEvent) {
  if (!dragging) return
  dragging = false
  isDragging.value = false
  const dx = e.clientX - startX
  const dy = e.clientY - startY

  if (expanded.value && Math.hypot(dx, dy) < 6) {
    resetCard()
    boardGrid.value?.querySelector<HTMLButtonElement>('.expanded-cell .place-tile')?.click()
    return
  }
  if (dx > 90) void decide('like')
  else if (dx < -90) void decide('dislike')
  else if (dy < -90) void decide('superlike')
  else resetCard()
}

function onPointerCancel() {
  if (isSettling.value) return
  dragging = false
  isDragging.value = false
  resetCard()
}

watch(() => [currentPlace.value?.provider, currentPlace.value?.externalPlaceId].join(':'), () => {
  activePhotoIdx.value = 0
  const item=currentItem.value
  if(!item) return
  void placeApi.getPlace(item.place.provider,item.place.externalPlaceId).then(detail=>{
    if(currentItem.value===item && detail) item.place={...item.place,...detail}
  }).catch(()=>{ /* 목록의 기존 정보는 유지하고 다음 상세 요청에서 재시도한다. */ })
}, { immediate: true })

/* ── 사용법 안내(인터랙션 가이드) ──────────────────────
 * 다른 페이지(RoutePage의 MapSectionTour)와 같은 스포트라이트 투어 방식.
 * 실제 카드/방향 화살표를 하나씩 비추며 설명한다. '사용법 보기' 버튼으로 다시 열 수 있다. */
const introTour = ref<InstanceType<typeof SwipeIntroTour> | null>(null)
async function openTutorial() {
  if (board) expanded.value = true
  await nextTick()
  introTour.value?.start()
}

/* ── 키보드 방향키로 선택 ──────────────────────────────
 * → 좋아요, ← 다음에, ↑ 꼭 가고 싶어요. 입력창 포커스/조합키일 땐 무시한다.
 * 투어가 켜져 있으면 투어가 방향키(capture 단계)를 먼저 소비하므로 여기선 건너뛴다(defaultPrevented). */
function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented) return
  if (e.key === 'Escape' && expanded.value && !isDragging.value && !isSettling.value && !reviewDialog.value?.open) {
    boardGrid.value?.querySelector<HTMLButtonElement>('.expanded-cell .place-tile')?.click()
    return
  }
  if (board && !expanded.value) return
  if (isDragging.value || e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
  if (!currentPlace.value || isFinished.value || loading.value || document.querySelector('dialog[open]')) return
  if (e.key === 'ArrowRight') { e.preventDefault(); void decide('like') }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); void decide('dislike') }
  else if (e.key === 'ArrowUp') { e.preventDefault(); void decide('superlike') }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

onMounted(async () => {
  await ensureLoaded()
  if (!onboardingMode && lastParams.value.legalRegionCode) await load({ limit: 10, excludeRecent: true })
})
</script>

<template>
  <div class="app-shell swipe-discovery" :class="{ boarding: board }">

    <main>
      <SwipeCollection v-if="board" :recent="recent" />
      <SwipeBurst v-if="board" ref="burst" />
      <section class="section">
        <div class="taste-top">
          <div class="taste-heading">
            <div v-if="!board" class="friend" :class="{ cheering: swipeClass }" aria-hidden="true"></div>
            <div>
              <h1>{{ onboardingMode ? '첫 여행 취향 찾기' : '어디로 떠나고 싶나요?' }}</h1>
              <p v-if="!board">좋아요는 오른쪽, 다음에는 왼쪽, 꼭 가고 싶다면 위로 밀어보세요.</p>
            </div>
          </div>
          <button v-if="board && choices.length" type="button" class="undo-pick" :disabled="interactionDisabled || isSettling || isDragging" @click="notice = ''; undoLast()">
            <span class="material-symbols-rounded" aria-hidden="true">undo</span>되돌리기
          </button>
          <button v-if="board && currentPlace" type="button" class="next-batch"
            :disabled="interactionDisabled || prefetching || isSettling || isDragging"
            :aria-busy="refreshing" @click="refreshBoard">
            <span class="material-symbols-rounded" aria-hidden="true">refresh</span>{{ refreshing ? '불러오는 중' : '다음 10장' }}
          </button>
          <button v-if="currentPlace" type="button" class="swipe-help-btn" data-testid="swipe-help" @click="openTutorial">
            <span class="material-symbols-rounded" aria-hidden="true">help</span>사용법 보기
          </button>
        </div>
        <div v-if="onboardingMode" class="taste-toolbar">
          <span v-if="onboardingMode">취향 수집 {{ answeredCount }} / {{ requiredPlaceCount }}</span>
          <button v-if="choices.length" type="button" class="undo-pick" :disabled="interactionDisabled || isSettling || isDragging" @click="notice = ''; undoLast()">
            <span class="material-symbols-rounded" aria-hidden="true">undo</span>되돌리기
          </button>
        </div>
        <p v-if="batchMessage" class="batch-message" role="status">{{ batchMessage }}</p>
        <p v-if="error && currentPlace && !reviewing" role="alert" class="reaction-error">{{ error }}</p>
        <div class="swipe-workspace-card">
          <div class="swipe-layout">
            <div class="swipe-main-column">
              <div
                class="swipe-stage"
                :data-decision="decision"
                :class="{ 'is-dragging': isDragging, [swipeClass]: swipeClass }"
                :style="{ '--overlay-opacity': overlayOpacity }"
              >
                <LoadingState v-if="loading || onboardingSubmitting" />
                <ErrorState v-else-if="displayError && (!currentPlace || onboardingSubmitError)" :message="displayError" @retry="retry" />
                <!-- Finished state -->
                <div v-else-if="isFinished" class="panel" style="text-align: center; padding: 40px">
                  <h2 style="color: var(--violet)">취향 수집 완료!</h2>
                  <p class="lead">{{ onboardingMode ? '첫 추천을 위한 취향 지도를 만들었어요.' : '추천 여행지를 모두 둘러봤어요. 이제 여행 계획을 세워보세요.' }}</p>
                  <a v-if="!onboardingMode" class="btn primary" href="#" @click.prevent="router.push('/my-trips')" style="margin-top: 20px">내 여행 보기</a>
                </div>

                <EmptyState
                  v-else-if="!currentPlace"
                  icon="explore"
                  title="추천할 장소가 아직 없어요"
                  description="여행방에 장소를 추가하거나 잠시 후 다시 시도해주세요."
                  action-label="다시 불러오기"
                  @action="load()"
                />

                <template v-else>
                  <div ref="boardGrid" :class="{ 'place-board': board }" aria-label="여행지 선택">
                    <div v-for="(item,index) in (board ? activeQueue : currentItem ? [currentItem] : [])"
                      :key="item.place.provider + ':' + item.place.externalPlaceId"
                      :class="{ 'board-cell': board, 'expanded-cell': board && expanded && item === currentItem }"
                      :style="{ '--column': Math.max(1, Math.min(index % 5, 3)), '--wide': Math.floor(index / 5) + 1, '--medium': Math.floor(index / 3) + 1, '--small': Math.floor(index / 2) + 1 }">
                      <button v-if="board" class="place-tile" type="button"
                        :aria-expanded="expanded && item === currentItem" :disabled="interactionDisabled || isSettling"
                        :aria-label="item.place.placeName + (expanded && item === currentItem ? ' 접기' : ' 펼치기')"
                        @click="toggleTile(item, $event)">
                        <span v-if="expanded && item === currentItem" class="material-symbols-rounded" aria-hidden="true">close_fullscreen</span>
                        <template v-else>
                          <img v-if="cover(item)" :src="cover(item)" alt="" @error="imageFailed" />
                          <span v-else class="material-symbols-rounded tile-empty" aria-hidden="true">landscape</span>
                          <span class="tile-title"><small>{{ item.place.address?.split(' ').slice(0,2).join(' ') }}</small>{{ item.place.placeName }}</span>
                        </template>
                      </button>
                      <article
                        v-if="currentPlace && (!board || (expanded && item === currentItem))"
                        :key="`${currentPlace.provider}:${currentPlace.externalPlaceId}`"
                        class="swipe-card"
                        data-swipe-tour="card"
                        :data-decision="decision"
                        :class="[swipeClass, { 'is-dragging': isDragging, 'is-entering': cardEntering }]"
                        :style="{ transform: cardTransform || undefined, '--release-transform': cardTransform || 'none', '--overlay-opacity': overlayOpacity }"
                        @pointerdown="onPointerDown"
                        @pointermove="onPointerMove"
                        @pointerup="onPointerUp"
                        @pointercancel="onPointerCancel"
                      >
                        <img
                          v-if="activePhoto"
                          :alt="currentPlace.placeName"
                          :src="activePhoto" :key="activePhoto"
                          @error="imageFailed"
                          data-place-image
                          draggable="false"
                        />
                        <div v-else class="swipe-place-placeholder" aria-hidden="true">
                          <span class="material-symbols-rounded">landscape</span>
                          <strong>{{ currentPlace.placeName }}</strong>
                        </div>
                        <div v-if="activePhoto" class="photo-caption">
                          <small>TRAVEL PICK　 /　 {{ String((onboardingMode ? answeredCount : choices.length) + 1).padStart(2,'0') }}</small>
                          <strong>{{ currentPlace.placeName }}</strong>
                          <span>{{ currentPlace.address }}</span>
                        </div>
                      </article>
                      <div v-if="board && expanded && item === currentItem && galleryPhotos.length > 1" class="board-photos">
                        <button type="button" aria-label="이전 사진" @click="scrollPhotos(-1)">
                          <span class="material-symbols-rounded" aria-hidden="true">chevron_left</span>
                        </button>
                        <span aria-live="polite">{{ activePhotoIdx + 1 }} / {{ galleryPhotos.length }}</span>
                        <button type="button" aria-label="다음 사진" @click="scrollPhotos(1)">
                          <span class="material-symbols-rounded" aria-hidden="true">chevron_right</span>
                        </button>
                      </div>
                      <SwipeActions v-if="board && expanded && item === currentItem" :data-pick="pick" :disabled="interactionDisabled || isSettling || isDragging" @decide="decide" />
                    </div>
                  </div>
                  <SwipeActions v-if="!board" :disabled="interactionDisabled || isSettling || isDragging" @decide="decide" />

                  <div v-if="swipeClass" class="swipe-success" :class="swipeClass" role="status">
                    <span class="material-symbols-rounded swipe-success-icon" aria-hidden="true">{{ decision === 'SUPER' ? 'star' : decision === 'LIKE' ? 'favorite' : 'air' }}</span>
                    <span>{{ decision === 'SUPER' ? '꼭 가고 싶은 곳으로 담았어요' : decision === 'LIKE' ? '좋아하는 취향으로 담았어요' : '다음 풍경을 만나볼까요' }}</span>
                    <span v-if="decision === 'NOPE'" class="swipe-breeze" aria-hidden="true">
                      <svg viewBox="0 0 240 140"><path d="M218 42 C164 12 149 79 77 46 S20 48 14 42" /><path d="M232 70 C175 43 135 113 57 77 S20 82 6 74" /><path d="M200 101 C157 81 134 126 54 111" /></svg>
                      <i v-for="n in 6" :key="n" :style="{ '--drift-y': `${(n - 3.5) * 22}px`, '--delay': `${n % 3 * 35}ms` }"></i>
                    </span>
                    <span v-if="decision !== 'NOPE'" class="swipe-celebration" aria-hidden="true">
                      <i class="celebration-ring"></i><i class="celebration-ring ring-echo"></i>
                      <span v-for="n in 12" :key="n" class="celebration-particle" :style="{ '--angle': `${n * 30}deg`, '--distance': `${n % 2 ? 104 : 76}px`, '--delay': `${n % 3 * 25}ms` }"><i>{{ decision === 'SUPER' ? (n % 2 ? '✦' : '✧') : (n % 3 ? '♥' : '✦') }}</i></span>
                    </span>
                  </div>

                </template>

              </div>

              <!-- Photo Strip -->
              <section v-if="!board && currentPlace && galleryPhotos.length > 0" class="photo-strip-section" aria-label="관광지 추가 사진">
                <div class="photo-strip-wrap">
                  <button class="photo-nav prev" type="button" aria-label="이전 사진" :disabled="galleryPhotos.length < 2 || isSettling || interactionDisabled" @click="scrollPhotos(-1)">
                    <span class="material-symbols-rounded">chevron_left</span>
                  </button>
                  <div ref="photoStrip" class="photo-strip" data-place-photos>
                    <button
                      v-for="(photo, idx) in galleryPhotos"
                      :key="photo"
                      class="photo-thumb"
                      :class="{ active: activePhotoIdx === idx }"
                      type="button"
                      :aria-label="`${idx + 1}번째 사진 보기`"
                      :aria-pressed="activePhotoIdx === idx"
                      :disabled="isSettling || interactionDisabled"
                      @click="selectPhoto(idx)"
                    >
                      <img :src="photo" :alt="`${currentPlace.placeName} 사진 ${idx + 1}`" />
                    </button>
                  </div>
                  <button class="photo-nav next" type="button" aria-label="다음 사진" :disabled="galleryPhotos.length < 2 || isSettling || interactionDisabled" @click="scrollPhotos(1)">
                    <span class="material-symbols-rounded">chevron_right</span>
                  </button>
                </div>
              </section>
            </div>

            <section v-if="!onboardingMode && recent.length" class="recent-choices" aria-label="최근에 고른 여행지">
              <div class="recent-head">
                <h2>최근에 고른 여행지</h2>
                <span role="status">{{ notice || '카드를 눌러 선택을 바꿀 수 있어요.' }}</span>
                <div v-if="recent.length > 3" class="recent-nav">
                  <button type="button" aria-label="이전 선택 보기" @click="scrollRecent(-1)">‹</button>
                  <button type="button" aria-label="다음 선택 보기" @click="scrollRecent(1)">›</button>
                </div>
              </div>
              <div ref="historyStrip" class="recent-strip">
                <button v-for="{item, action} in recent" :key="item.place.provider + ':' + item.place.externalPlaceId"
                  class="recent-choice" type="button" aria-haspopup="dialog" :disabled="interactionDisabled || isSettling" @click="openReview(item)">
                  <img v-if="cover(item)" :src="cover(item)" alt="" loading="lazy" @error="imageFailed" />
                  <span v-else class="material-symbols-rounded missing" aria-hidden="true">landscape</span>
                  <span class="recent-copy">
                    <strong>{{ item.place.placeName }}</strong>
                    <span :data-reaction="action"><span class="material-symbols-rounded" aria-hidden="true">{{ reactions[action].icon }}</span>{{ reactions[action].label }}</span>
                  </span>
                </button>
              </div>
            </section>
            <dialog ref="reviewDialog" class="review-dialog" aria-labelledby="review-title"
              @close="reviewing = null" @cancel="submitting && $event.preventDefault()">
              <template v-if="reviewed">
                <div class="review-head">
                  <strong>선택 다시 보기</strong>
                  <button type="button" aria-label="닫기" :disabled="submitting" @click="reviewDialog?.close()">×</button>
                </div>
                <img v-if="cover(reviewed.item)" :src="cover(reviewed.item)" :alt="reviewed.item.place.placeName" @error="imageFailed" />
                <h2 id="review-title">{{ reviewed.item.place.placeName }}</h2>
                <p>{{ reviewed.item.place.address }}</p>
                <p v-if="reviewed.item.place.description || reviewed.item.place.summary" class="review-story">{{ reviewed.item.place.description || reviewed.item.place.summary }}</p>
                <div class="edit-area">
                  <p v-if="revisionError" role="alert">저장하지 못했어요. 다시 선택해 주세요.</p>
                  <p v-else>다른 반응을 누르면 바로 변경돼요.</p>
                  <div class="taste-actions">
                    <button v-for="(reaction, action) in reactions" :key="action" type="button" :data-edit="action"
                      :aria-pressed="reviewed.action === action" :disabled="submitting || reviewed.action === action" @click="revise(action)">
                      <span class="material-symbols-rounded" aria-hidden="true">{{ reaction.icon }}</span>{{ reaction.label }}
                    </button>
                  </div>
                </div>
              </template>
            </dialog>
            <!-- Detail Panel -->
            <aside v-if="currentPlace" class="panel place-detail-panel">
              <div class="place-overview">
                <div class="swipe-body">
                  <h2>{{ currentPlace.placeName }}</h2>
                  <p v-if="currentPlace.address" class="address"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ currentPlace.address }}</p>
                  <div v-if="currentPlace.tags?.length" class="place-tags">
                    <span v-for="tag in currentPlace.tags" :key="tag">#{{ tag.replace(/^#/, '') }}</span>
                  </div>
                </div>
                <section class="place-description-card" aria-label="장소 상세 설명">
                  <h3>장소 이야기</h3>
                  <p class="place-description-text">{{ displayedDescription }}</p>
                </section>
              </div>
              <div v-if="currentPlace.travelStories?.length" class="related-stories">
                <p class="detail-section-title">이 장소가 포함된 여행기</p>
                <div class="detail-review-list">
                  <div v-for="story in (currentPlace.travelStories ?? [])" :key="story.id" class="detail-review-card">
                    <img :src="story.image" :alt="story.title" class="detail-review-thumb" />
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
          </div>
        </div>
      </section>
    </main>

    <SwipeIntroTour
      ref="introTour"
      :user-id="auth.user?.id ?? null"
      :ready="!!currentPlace && (!board || expanded) && !isFinished && !loading"
    />
  </div>
</template>

<style scoped>
.swipe-card { display: grid; grid-template-rows: minmax(0, 1fr) auto; overflow: hidden; }
.swipe-card > img { min-height: 0; object-fit: cover; }
.swipe-place-placeholder {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 10px;
  background: #e8eef5;
  color: #526078;
}
.swipe-place-placeholder .material-symbols-rounded { font-size: 52px; }
.swipe-place-placeholder strong { font-size: 16px; }
/* Match My Trips: paper background, serif headings and white album cards. */
.swipe-discovery { --ink:#35465a; --muted:#647c92; --violet:#328be0; --blue:#328be0; --line:#dfeaf5; --surface:#fff; --surface-2:#eaf4ff; background:#fff; min-height:100svh; }
.swipe-discovery main { background:transparent; padding:0; overflow:visible }
.swipe-discovery .section { max-width:1200px; margin:0 auto; padding:48px 32px; }
.swipe-discovery .page-hero__gradient { background:none; -webkit-text-fill-color:#35465a; color:#35465a; }
.swipe-workspace-card { background:transparent; border:0; border-radius:0; padding:0; box-shadow:none; overflow:visible; }
.swipe-layout { grid-template-columns:minmax(0,1fr) 280px; gap:40px; align-items:start; }
.swipe-main-column { min-width:0; min-height:0; grid-template-rows:auto auto; gap:12px; }
.swipe-stage { min-height:0; padding:80px 64px 20px; }
.swipe-discovery .swipe-card { width:100%; aspect-ratio:auto; grid-template-rows:420px; border:1px solid #eaf4ff; border-radius:16px; background:#fff; box-shadow:none; }
.swipe-card:not(.is-dragging):not(.swiped-like):not(.swiped-dislike):not(.swiped-superlike) { transform:none; }
.swipe-card img[data-place-image] { position:relative; inset:auto; grid-row:1; width:100%; height:100%; object-fit:cover; }
.swipe-place-placeholder { position:relative; grid-row:1; background:#eaf4ff; }
.photo-strip-section { padding:0 16px; }
.photo-strip { grid-auto-columns:90px; }
.photo-thumb { height:64px; border-radius:8px; box-shadow:none; }
.photo-nav { background:transparent; box-shadow:none; }
.photo-nav:hover { background:#eaf4ff; }
.swipe-help-btn { display:inline-flex; align-items:center; gap:6px; margin-top:14px; padding:8px 14px; border:1px solid #cfe4f6; border-radius:999px; background:#fff; color:#427ead; font:inherit; font-size:13px; font-weight:700; cursor:pointer; transition:background-color .16s ease, border-color .16s ease, transform .16s ease; }
.swipe-help-btn:hover { background:#eaf4ff; border-color:#9cc9ef; transform:translateY(-1px); }
.swipe-help-btn:focus-visible { outline:3px solid #a9d2ff; outline-offset:2px; }
.swipe-help-btn .material-symbols-rounded { font-size:18px; }

@media(max-width:900px) {
 .swipe-layout { grid-template-columns:minmax(0,1fr); gap:28px; }

}
@media(max-width:640px) {
 .swipe-discovery .section { padding:28px 20px; }
 .swipe-discovery .swipe-card { grid-template-rows:280px; }
 .swipe-card img[data-place-image] { max-height:280px; }

 .swipe-stage { padding:74px 32px 16px; }

}





/* 엽서를 넘기는 짧은 동작. 저장 성공 후에만 반응을 표시한다. */
.swipe-discovery .swipe-stage::before,.swipe-discovery .swipe-stage::after,
.swipe-discovery .swipe-card::before,.swipe-discovery .swipe-card::after { content:none !important; }
.swipe-discovery .swipe-card { will-change:transform,opacity; }
.swipe-discovery .swipe-card.swiped-like { animation:postcard-right 400ms cubic-bezier(.3,.05,.65,1) both; }
.swipe-discovery .swipe-card.swiped-dislike { animation:postcard-left 400ms cubic-bezier(.3,.05,.65,1) both; }
.swipe-discovery .swipe-card.swiped-superlike { animation:postcard-up 400ms cubic-bezier(.3,.05,.65,1) both; }
.swipe-discovery .swipe-card.is-entering { animation:postcard-enter 360ms cubic-bezier(.16,1,.3,1) both; }
.swipe-success { position:absolute; z-index:5; top:50%; left:50%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:10px; width:max-content; max-width:90%; color:#427ead; font-size:12px; pointer-events:none; animation:swipe-confirm 620ms ease-out both; }
.swipe-success-icon { display:grid; place-items:center; width:68px; height:68px; border-radius:50%; background:linear-gradient(135deg,#f7fcff,#d5ecff); box-shadow:0 0 35px #86c9ff66, inset 0 0 0 1px #ffffff; animation:success-pop 620ms cubic-bezier(.2,.8,.2,1) both; font-size:34px; font-variation-settings:'FILL' 1; }
.swipe-success.swiped-dislike { color:#647c92; }
.swipe-celebration { position:absolute; top:34px; left:50%; width:0; height:0; }
.celebration-ring { position:absolute; width:70px; height:70px; left:-35px; top:-35px; border:2px solid #7cc4f4; border-radius:50%; animation:celebration-ring 600ms ease-out both; }
.celebration-ring.ring-echo { animation-delay:70ms; border:1px solid #b8ddfa; }
.celebration-particle { position:absolute; left:0; top:0; transform:rotate(var(--angle)); }
.celebration-particle i { display:block; position:absolute; font-style:normal; font-size:18px; color:#68b2e7; text-shadow:0 0 12px #a7d8ff; animation:celebration-flight 570ms cubic-bezier(.12,.65,.3,1) both; animation-delay:var(--delay); }
.celebration-particle:nth-child(3n) i { color:#abcff5; font-size:12px; }
.swiped-superlike .celebration-particle i { color:var(--pick-star); font-size:24px; }
.swiped-superlike .celebration-particle:nth-child(3n) i { color:var(--pick-star); font-size:16px; }
.swipe-success.swiped-like { color:#b34e73; }
.swiped-like .swipe-success-icon { color:var(--pick-heart); background:linear-gradient(135deg,#fff7fa,#ffdce7); box-shadow:0 0 38px #f393b066,inset 0 0 0 1px #fff; }
.swiped-like .celebration-ring { border-color:#f4a1bb; }
.swiped-like .celebration-ring.ring-echo { border-color:#ffd0de; }
.swiped-like .celebration-particle i { color:#ed7799; text-shadow:0 0 12px #ffc5d7; }
.swiped-like .celebration-particle:nth-child(3n) i { color:#ffa98f; }
.swipe-success.swiped-superlike { color:#a47726; }
.swiped-superlike .swipe-success-icon { color:var(--pick-star); background:linear-gradient(135deg,#fffdf1,#ffe9ad); box-shadow:0 0 40px #f7d27680,inset 0 0 0 1px #fff; }
.swiped-superlike .celebration-ring { border-color:#efcb77; }
.swiped-superlike .celebration-ring.ring-echo { border-color:#a7d8f7; }
.swiped-superlike .celebration-particle i { color:#efba4d; text-shadow:0 0 12px #ffe1a1; }
.swiped-superlike .celebration-particle:nth-child(3n) i { color:#79bdec; text-shadow:0 0 12px #c2e8ff; }
.swiped-dislike .swipe-success-icon { color:#72aab7; background:linear-gradient(135deg,#f7ffff,#deeff3); box-shadow:0 0 30px #a7d2dd55,inset 0 0 0 1px #fff; animation:breeze-icon 620ms ease-out both; }
.swipe-breeze { position:absolute; width:240px; height:140px; left:50%; top:34px; transform:translate(-50%,-50%); }
.swipe-breeze svg { width:100%; height:100%; overflow:visible; }
.swipe-breeze path { fill:none; stroke:#91c4d1; stroke-width:2; stroke-linecap:round; stroke-dasharray:95 190; animation:breeze-trail 620ms ease-out both; }
.swipe-breeze path:nth-child(2) { stroke:#b1dbe2; animation-delay:35ms; }
.swipe-breeze path:nth-child(3) { stroke-width:1.5; animation-delay:65ms; }
.swipe-breeze > i { position:absolute; top:50%; left:50%; width:6px; height:6px; border-radius:50%; background:#a8d4dd; animation:breeze-dot 550ms ease-out both; animation-delay:var(--delay); }
@keyframes breeze-trail { 0% { opacity:0; stroke-dashoffset:95; transform:translateX(20px); } 35% { opacity:.8; } 100% { opacity:0; stroke-dashoffset:-190; transform:translateX(-24px); } }
@keyframes breeze-dot { 0% { opacity:0; transform:translate(25px,0) scale(.4); } 30% { opacity:.9; } 100% { opacity:0; transform:translate(-95px,var(--drift-y)) scale(.3); } }
@keyframes breeze-icon { 0% { opacity:0; transform:translateX(22px) rotate(8deg) scale(.65); } 45% { opacity:1; transform:translateX(0) rotate(-5deg) scale(1.08); } 100% { opacity:0; transform:translateX(-22px) rotate(-9deg) scale(.95); } }
@keyframes celebration-flight { 0% { opacity:0; transform:translateX(12px) rotate(calc(-1 * var(--angle))) scale(.2); } 25% { opacity:1; } 70% { opacity:.9; } 100% { opacity:0; transform:translateX(var(--distance)) rotate(calc(35deg - var(--angle))) scale(.55); } }
@keyframes celebration-ring { from { opacity:.8; transform:scale(.45); } to { opacity:0; transform:scale(3.4); } }
@keyframes success-pop { 0% { transform:scale(.4) rotate(-18deg); } 42% { transform:scale(1.18) rotate(8deg); } 65% { transform:scale(.96) rotate(-3deg); } 100% { transform:scale(1); } }
@keyframes postcard-right { from { transform:var(--release-transform); opacity:1; } to { transform:translateX(110%) rotate(8deg); opacity:0; } }
@keyframes postcard-left { from { transform:var(--release-transform); opacity:1; } to { transform:translateX(-110%) rotate(-8deg); opacity:0; } }
@keyframes postcard-up { from { transform:var(--release-transform); opacity:1; } to { transform:translateY(-110%) rotate(-3deg); opacity:0; } }
@keyframes postcard-enter { from { opacity:0; transform:scale(.94) translateY(18px); } to { opacity:1; transform:none; } }
@keyframes swipe-confirm { 0% { opacity:0; scale:.92; } 40%,85% { opacity:1; scale:1; } 100% { opacity:0; scale:1; } }
@keyframes swipe-spark { from { opacity:0; transform:translateY(6px) scale(.6); } 45% { opacity:1; } to { opacity:0; transform:translateY(-10px) scale(1); } }
@media(prefers-reduced-motion:reduce) {
 .swipe-discovery .swipe-card.swiped-like,.swipe-discovery .swipe-card.swiped-dislike,.swipe-discovery .swipe-card.swiped-superlike { animation:none; transform:none !important; transition:opacity 80ms; opacity:0; }
 .swipe-discovery .swipe-card.is-entering { animation:none; }
 .swipe-success { animation:none; }
 .swipe-breeze, .swipe-celebration { display:none; }
 .swipe-success .swipe-success-icon { animation:none; }

}
.app-shell.swipe-discovery { color:#132e4a; letter-spacing:-.035em }
.swipe-discovery .section { width:min(1160px,92%); padding:28px 0 50px; display:block }
.taste-top,.taste-heading,.taste-toolbar,.undo-pick,.action-row,:deep(.taste-actions) { display:flex; align-items:center }
.taste-top,.taste-toolbar,.action-row { justify-content:space-between; gap:10px }
.taste-heading { gap:16px }
.friend { flex:none; width:84px; aspect-ratio:1; background:url('@/assets/backgrounds/travel-friends.webp') 0 0/206% 206%; mix-blend-mode:multiply }
.taste-heading h1 { margin:0; color:#112e50; font-size:clamp(22px,2.5vw,31px); font-weight:800; line-height:1.3; letter-spacing:-.055em }
.taste-heading p { font-size:14px; margin-top:6px; color:#496580 }
.taste-top .swipe-help-btn { margin:0; flex:none }
.taste-toolbar { margin:16px 0 }

.undo-pick { gap:6px; border-radius:24px; padding:9px 17px; font-size:14px; color:#405c77; font-weight:700 }
.taste-toolbar .material-symbols-rounded { font-size:19px }

.undo-pick { color:#165d9a; padding-right:4px }
.swipe-discovery .swipe-layout { display:flex; flex-direction:column; align-items:stretch; gap:18px }
.swipe-discovery .swipe-main-column { display:block; height:auto }
.swipe-discovery .swipe-stage { display:block; place-items:stretch; padding:0; border-radius:26px; background:#e4f1ff }
.swipe-discovery .swipe-card { display:block; height:clamp(390px,55svh,590px); border:0; border-radius:26px; width:100%; max-width:none; margin:0; background:#daeafa }
.swipe-card img[data-place-image] { max-height:none; pointer-events:none }
.swipe-place-placeholder { height:100%; padding-bottom:80px }
.photo-caption { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:flex-end; padding:4%; color:white; background:linear-gradient(0deg,#061936de,transparent 58%); pointer-events:none }
.photo-caption small { font:700 12px Arial; letter-spacing:2px }
.photo-caption strong { font-size:clamp(25px,3vw,40px); margin:8px 0; font-weight:800; letter-spacing:-.05em; line-height:1.25; text-wrap:balance; overflow-wrap:anywhere }
.photo-caption span { font-size:15px }
.photo-caption>* { max-width:min(54%, calc(100% - 360px)) }
.action-row { position:absolute; right:4%; bottom:clamp(24px,4vw,46px); z-index:4 }
:deep(.taste-actions) {
  width:clamp(344px,30vw,390px); box-sizing:border-box; display:grid; grid-template-columns:1fr 1.4fr 1fr;
  padding:5px; background:rgba(249,252,255,.91); border:1px solid #ffffffa6; border-radius:22px;
  backdrop-filter:blur(18px) saturate(140%); box-shadow:0 2px 8px #071d3410;
}
:deep(.taste-actions button) {
  position:relative; display:flex; justify-content:center; align-items:center; gap:7px;
  min-width:0; height:46px; border-radius:16px; color:#193653; font-size:14px; font-weight:700;
  letter-spacing:-.035em; white-space:nowrap;
}
:deep(.taste-actions button + button::before) {
  content:''; position:absolute; width:1px; height:20px; left:0; top:50%;
  transform:translateY(-50%); background:#30496726;
}
:deep(.taste-actions .material-symbols-rounded) { font-variation-settings:'FILL' 1 }
:deep(.taste-actions .material-symbols-rounded) { font-size:21px; color:#52667c }
:deep(.taste-actions button:nth-child(2) .material-symbols-rounded) ,[data-reaction=SUPER_LIKE] span { color:var(--pick-star); -webkit-text-stroke:1px #b87b00 }
:deep(.taste-actions button:last-child .material-symbols-rounded) ,[data-reaction=LIKE] span { color:var(--pick-heart) }

@media(hover:hover) {
  :deep(.taste-actions button:hover:not(:disabled)) { background:#fff }
}
:deep(.taste-actions button:active:not(:disabled)) { background:#dbeeff }
:deep(.taste-actions button:disabled) { opacity:.65 }
:deep(.taste-actions button:focus-visible) ,.place-tile:focus-visible { outline:3px solid #fdb732; outline-offset:2px }
.swipe-discovery .photo-strip-section { margin:12px auto 0; max-width:760px }
.photo-strip-section:has(.photo-thumb:only-child) { display:none }
.board-cell { min-width:0; min-height:0; align-self:stretch; justify-self:stretch; transform-origin:top left; position:relative }
.board-cell .place-tile { width:100% }
.board-cell.expanded-cell { grid-column:var(--column) / span 3; grid-row:var(--wide) / span 2; z-index:2; border-radius:24px; overflow:hidden }
.expanded-cell .place-tile { position:absolute; right:16px; top:16px; width:42px; height:42px; display:grid; place-items:center; padding:0; border-radius:50%; background:#10273e99; backdrop-filter:blur(10px); z-index:5; outline:none }
.expanded-cell .place-tile:focus-visible { outline:3px solid #ffce29 }
.expanded-cell .place-tile::before { display:none }
.place-board { overflow-anchor:none; grid-auto-rows:clamp(165px,14vw,200px); grid-auto-flow:row dense; width:100%; display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:14px }
.place-tile { position:relative; isolation:isolate; border-radius:19px; overflow:hidden; display:flex; align-items:flex-end; height:100%; padding:16px; text-align:left; background:#537898; color:white }
.place-tile img,.tile-empty { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:-2 }
.tile-empty { display:grid; place-items:center; font-size:44px; color:#c6e7fa }
.place-tile::before { content:''; position:absolute; inset:0; background:linear-gradient(transparent 23%,#041f3adc); z-index:-1 }
.tile-title { font-size:17px; font-weight:750; line-height:1.4; overflow:hidden; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow-wrap:anywhere }
.tile-title small { display:block; font-size:12px; margin-bottom:4px; font-weight:500 }



.reaction-error { color:#a62c46; background:white; padding:12px; border-radius:14px; margin:10px 0 }
@media(max-width:950px) {
  .board-cell.expanded-cell { grid-column:1 / -1; grid-row:var(--medium) / span 2 }
  .place-board { grid-template-columns:repeat(3,minmax(0,1fr)) }
}
@media(max-width:760px) {
  .swipe-discovery .section { padding-top:16px; width:91% }
  .taste-heading { gap:7px }
  .taste-heading h1 { font-size:clamp(16px,4.8vw,23px) }
  .taste-heading p { display:none }
  .friend { width:46px }
  .taste-top .swipe-help-btn { font-size:11px; padding:8px; gap:2px }
  .taste-top .swipe-help-btn span { font-size:15px }
  .taste-toolbar { margin:12px 0 }
  .undo-pick { font-size:12px; padding:7px 10px; gap:4px }
  .swipe-discovery .swipe-card { height:clamp(300px,53svh,520px) }
  .photo-caption { padding:20px 18px 98px; background:linear-gradient(0deg,#051831f5,transparent 75%) }
  .photo-caption>* { max-width:100% }
  .photo-caption strong { font-size:24px; margin:4px 0; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden }
  .photo-caption span { font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  .action-row { bottom:16px; left:4%; right:4% }
  :deep(.taste-actions) { width:100%; padding:3px; border-radius:20px }
  :deep(.taste-actions button) { flex-direction:column; gap:3px; height:54px; font-size:12px; line-height:1.25; border-radius:16px }
  :deep(.taste-actions button + button::before) { height:26px }
  :deep(.taste-actions .material-symbols-rounded) { font-size:22px }
  .board-cell.expanded-cell { grid-row:var(--small) / span 2 }
  .place-board { grid-auto-rows:clamp(142px,39vw,175px); grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px }
  .place-tile { padding:12px; border-radius:15px }
  .tile-title { font-size:15px }



}
@media(prefers-reduced-motion:no-preference) {
  :deep(.taste-actions button) { transition:background-color .18s }
  :deep(.taste-actions .material-symbols-rounded) ,.place-tile img { transition:transform .22s }
  :deep(.taste-actions button:hover:not(:disabled) .material-symbols-rounded) { transform:scale(1.12) }
  .place-tile:hover img { transform:scale(1.04) }
  .friend.cheering { animation:cheer .56s ease }
  .recent-choice { animation:postcard-enter .3s ease both }
  @keyframes cheer { 35% { transform:translateY(-7px) rotate(-7deg) } 65% { transform:rotate(5deg) } }
}

.swipe-discovery { --pick-star:#ffce29; --pick-heart:#e1406a }
.recent-choices,.swipe-discovery .place-detail-panel {
  width:100%; min-width:0; background:white; border:1px solid #dceaf7; border-radius:22px;
  padding:24px; color:#132e4a; box-shadow:0 4px 20px #163d6805;
}
.recent-head,.recent-nav,.recent-strip,.recent-choice,[data-reaction],.review-head,.address,.place-tags,.detail-info-row,.detail-info-label,.accessibility-status,.detail-review-card {
  display:flex; align-items:center;
}
.recent-head { gap:12px; flex-wrap:wrap; margin-bottom:15px }
.recent-head h2 { font-size:18px; font-weight:800 }
.recent-head>span { font-size:13px; color:#557088 }
.recent-nav { margin-left:auto; gap:6px }
.recent-nav button { font:22px Arial; width:32px; height:32px; color:#345673; background:#f1f7ff; border-radius:50% }
.recent-strip { gap:10px; overflow-x:auto; overscroll-behavior-inline:contain; scrollbar-width:thin; scroll-snap-type:x proximity }
.recent-choice { gap:11px; width:214px; padding:7px 11px 7px 7px; background:#f4f8fc; flex:none; border-radius:16px; text-align:left; scroll-snap-align:start }
.recent-choice:hover { background:#e6f2ff }
.recent-choice:focus-visible { outline:2px solid #1576e7; outline-offset:-2px }
.recent-choice img,.missing { flex:none; width:60px; height:60px; object-fit:cover; border-radius:11px }
.missing { display:grid; place-items:center; background:#dcecfb; color:#6384a8 }
.recent-copy { min-width:0 }
.recent-copy strong { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:14px }
[data-reaction] { gap:4px; color:#4a647e; font-size:12px; margin-top:5px }
[data-reaction] span { font-size:18px; font-variation-settings:'FILL' 1 }
.review-dialog { width:min(92vw,530px); max-height:90dvh; margin:auto; border:0; padding:0 20px; background:white; color:#132e4a; border-radius:24px; overscroll-behavior:contain; overflow:auto }
.review-dialog::backdrop { backdrop-filter:blur(7px); background:#25465f66 }
.review-head { justify-content:space-between; padding:10px 0; background:white; position:sticky; top:0; z-index:1 }
.review-head button { border-radius:50%; background:#eef6fe; width:38px; height:38px; font-size:23px }
.review-dialog img { width:100%; height:clamp(140px,32dvh,300px); border-radius:16px; object-fit:cover }
.review-dialog h2 { font-size:23px; font-weight:800; margin:16px 0 5px; overflow-wrap:anywhere }
.review-dialog p { color:#546b84; font-size:14px; line-height:1.7 }
.review-story { margin:12px 0; white-space:pre-line; overflow-wrap:anywhere }
.edit-area { background:white; position:sticky; bottom:0; padding:12px 0 18px; margin-top:14px; border-top:1px solid #e2edf8 }
.edit-area p { font-size:13px; margin-bottom:8px }
.edit-area [role=alert] { color:#af3553 }
.review-dialog :deep(.taste-actions) { width:100%; background:#edf5fc; box-shadow:none }
.review-dialog [aria-pressed=true] { background:white; box-shadow:0 2px 8px #2545691a; outline:2px solid #3989ed; opacity:1 }
.swipe-discovery .place-detail-panel { display:grid; grid-template-columns:minmax(0,1.5fr) minmax(345px,1fr); align-items:start; gap:26px; max-height:none; overflow:visible; text-align:left }
.place-overview { min-width:0; padding:6px; overflow-wrap:anywhere }
.place-detail-panel .swipe-body { position:static; max-height:none; background:none; padding:0; color:inherit; display:block; overflow:visible }
.swipe-body h2 { font-size:25px; font-weight:800; line-height:1.35; letter-spacing:-.045em }
.address { gap:5px; margin:7px 0 0; color:#506981; font-size:14px }
.address span,.detail-info-label span { font-size:18px; color:#1671cf }
.place-tags { flex-wrap:wrap; gap:6px; margin-top:14px }
.place-tags span { background:#eaf5ff; color:#1963a9; font-size:13px; border-radius:18px; padding:5px 11px; font-weight:600 }
.place-description-card { border-top:1px solid #e3edf6; margin-top:22px; padding-top:20px }
.place-detail-panel h3,.detail-section-title { margin:0; font-size:17px; font-weight:800; letter-spacing:-.035em }
.place-description-text { font-size:15px; line-height:1.85; color:#39536b; margin-top:10px; white-space:pre-line; word-break:keep-all; overflow-wrap:anywhere }
.detail-info-card { background:#f5f9fe; padding:22px; border-radius:18px; grid-area:1/2 }
.detail-info-row { align-items:baseline; gap:15px; margin-top:15px; font-size:14px }
.detail-info-label { flex:none; gap:7px; color:#536d88 }
.detail-info-value { flex:1; line-height:1.65; text-align:right; overflow-wrap:anywhere; white-space:pre-line; font-weight:600 }
.detail-accessibility-row { border-top:1px solid #dae6f3; margin-top:20px; padding-top:18px; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px }
.detail-accessibility-row h3 { grid-column:1/-1; margin-bottom:4px }
.accessibility-status { gap:5px; font-size:13px; color:#39536b }
.accessibility-status .material-symbols-rounded { font-size:18px }
.accessibility-status strong { font-size:12px; margin-left:auto; padding:3px 6px; color:#53687d; border-radius:7px; background:#e8eff7 }
.is-supported strong { color:#086550; background:#dbf4ef }
.is-unavailable strong { color:#a53b53; background:#ffebef }
.related-stories { grid-column:1/-1; border-top:1px solid #e1ecf7; padding-top:20px }
.detail-review-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr)); gap:12px; margin-top:14px }
.detail-review-card { gap:12px; overflow-wrap:anywhere }
.detail-review-thumb { width:74px; height:62px; border-radius:10px; object-fit:cover }
.detail-review-title { font-weight:700 }
.detail-review-meta { color:#60778b; font-size:13px; margin-top:5px }
@media(max-width:850px) {
  .swipe-discovery .place-detail-panel { grid-template-columns:1fr; gap:20px; padding:17px }
  .detail-info-card { grid-area:2/1; padding:16px }
  .place-overview { padding:0 }
  .swipe-body h2 { font-size:22px }
  .recent-choices { padding:17px }
  .recent-head { flex-direction:column; align-items:start; gap:4px }
  .recent-nav { display:none }
  .recent-choice { width:185px }
  .recent-choice img,.missing { width:50px; height:50px }
}
@media(max-width:420px) {
  .detail-accessibility-row { grid-template-columns:1fr }
  .review-dialog { padding-inline:14px }
}
@media(prefers-reduced-motion:no-preference) {
  .recent-strip { scroll-behavior:smooth }
  .review-dialog[open] { animation:postcard-enter .24s ease-out }
}
:global(body:has(.review-dialog[open])) { overflow:hidden }
.swipe-discovery .expanded-cell .swipe-card { height:100%; aspect-ratio:auto; border-radius:inherit }
.expanded-cell { container-type:inline-size; --action-width:clamp(300px,52%,360px); --edge:4% }
.expanded-cell .photo-caption { padding:20px calc(var(--action-width) + var(--edge) + 14px) 24px var(--edge); background:linear-gradient(0deg,#031935ed,transparent 78%) }
.expanded-cell .photo-caption>* { max-width:100% }
.expanded-cell .photo-caption strong { font-size:clamp(20px,2vw,28px); line-height:1.2; margin:5px 0; white-space:nowrap; text-overflow:ellipsis; overflow:hidden }
.expanded-cell .photo-caption span { font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.expanded-cell .action-row { inset:auto var(--edge) 24px auto; width:var(--action-width) }
.expanded-cell :deep(.taste-actions) { width:100%; padding:4px; border-radius:19px }
.expanded-cell :deep(.taste-actions button) { height:46px; flex-direction:row; font-size:13px; gap:4px }
.expanded-cell :deep(.taste-actions .material-symbols-rounded) { font-size:20px }
@container (max-width:590px) {
  .expanded-cell .action-row { width:146px; bottom:18px }
  .expanded-cell .photo-caption { padding-right:calc(146px + var(--edge) + 10px); padding-bottom:18px }
  .expanded-cell .photo-caption small { font-size:10px; letter-spacing:1px }
  .expanded-cell .photo-caption strong { font-size:18px; white-space:normal; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; word-break:keep-all }
  .expanded-cell .photo-caption span { font-size:12px }
  .expanded-cell :deep(.taste-actions) { grid-template-columns:repeat(3,1fr); padding:3px }
  .expanded-cell :deep(.taste-actions button) { height:44px }
  .expanded-cell :deep(.taste-actions .action-label) { display:none }
  .expanded-cell :deep(.taste-actions .material-symbols-rounded) { font-size:23px }
}
@media(prefers-reduced-motion:no-preference) {
  .expanded-cell .action-row,.expanded-cell .photo-caption,.expanded-cell .place-tile { animation:show-controls .28s .31s both }
  @keyframes show-controls { from { opacity:0; translate:0 5px } to { opacity:1; translate:0 0 } }
}
.taste-top { margin-bottom:20px }
.taste-top .undo-pick { margin-left:auto; height:32px; padding:0 8px; white-space:nowrap }
@media(max-width:600px) {
  .taste-top .undo-pick { font-size:0; gap:0; padding:0; width:26px }
  .taste-top .undo-pick span { font-size:21px }
}
@media(prefers-reduced-motion:no-preference) {
  .expanded-cell:has(.action-row[data-pick]) img[data-place-image] { animation:pick-photo .32s ease-out }
  @keyframes pick-photo { 45% { transform:scale(1.018) } }
}
.board-photos { position:absolute; inset:0; z-index:3; pointer-events:none }
.board-photos button { position:absolute; top:42%; transform:translateY(-50%); display:grid; place-items:center; width:42px; height:42px; border-radius:50%; background:#10273e99; color:white; backdrop-filter:blur(8px); pointer-events:auto }
.board-photos button:first-child { left:12px }
.board-photos button:last-child { right:12px }
.board-photos button:hover { background:#10273ed9 }
.board-photos>span { position:absolute; left:16px; top:16px; padding:6px 12px; border-radius:20px; font-size:13px; font-weight:700; font-variant-numeric:tabular-nums; color:white; background:#10273e99 }
@media(prefers-reduced-motion:no-preference) {
  .board-photos { animation:show-controls .28s .31s both }
  .expanded-cell img[data-place-image] { animation:fade-photo .25s ease }
  @keyframes fade-photo { from { opacity:.65 } }
}

.taste-top .taste-heading { margin-right:auto }
.taste-top .next-batch {
  display:inline-flex; align-items:center; gap:5px; flex:none; min-height:38px; padding:0 14px;
  border-radius:24px; border:1px solid #c6e0ff; background:#eef6ff; color:#165fbc;
  font:inherit; font-size:13px; font-weight:750; cursor:pointer;
}
.next-batch span { font-size:18px }
.next-batch:hover:enabled { background:#deedff }
.next-batch:disabled { opacity:.65; cursor:default }
.batch-message { color:#466581; margin:0 0 12px; font-size:14px }
@media(prefers-reduced-motion:no-preference) {
  .next-batch[aria-busy=true] span { animation:batch-spin .85s linear infinite }
}
@keyframes batch-spin { to { transform:rotate(360deg) } }
@media(max-width:620px) {
  .taste-top:has(.next-batch) { flex-wrap:wrap; gap:6px }
  .taste-top .next-batch { padding:0 9px; min-height:34px; font-size:12px }
  .taste-top:has(.next-batch) .swipe-help-btn { font-size:0; gap:0 }
}
@media(max-width:420px) {
  .taste-top:has(.next-batch) .taste-heading { flex-basis:100%; margin-bottom:4px }
  .taste-top:has(.next-batch) .undo-pick { margin-left:0 }
  .taste-top:has(.next-batch) .swipe-help-btn { margin-left:auto; font-size:12px; gap:4px }
}
</style>
