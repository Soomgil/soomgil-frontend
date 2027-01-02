<script setup lang="ts">
import { formatUiText } from '@/i18n/ui-localizer'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import OwnerVoteSetupPanel from '@/components/voting/OwnerVoteSetupPanel.vue'
import VotePostcards from './VotePostcards.vue'
import VoteCandidateDeck from '@/components/voting/VoteCandidateDeck.vue'
import VoteResultPanel from '@/components/voting/VoteResultPanel.vue'
import VoteStickerCart from '@/components/voting/VoteStickerCart.vue'
import { votingApi } from '@/api/voting.api'
import type { TripVoteSessionResult } from '@/types/voting'
import { tripApi } from '@/api/trip.api'
import { useVotingStore } from '@/stores/voting.store'
import { useAuthStore } from '@/stores/auth.store'
import { useOnboardingStore } from '@/stores/onboarding.store'
import { useToast } from '@/composables/useToast'
import type { LegalRegion } from '@/types/geo'

const voting = useVotingStore()
const auth = useAuthStore()
const toast = useToast()

/**
 * 여행 방 투표 흐름 전체(시작 설정 → 스티커 → 대기 → 결과).
 * 지도 위 모달에서 사용한다. 이동은 직접 하지 않고 `close`로 알린다.
 */
const props = withDefaults(defineProps<{
  tripId: string
  embedded?: boolean
  targetSessionId?: string | null
  tripDays?: number | null
  isOwner?: boolean
}>(), { embedded: false, tripDays: null, isOwner: false })
const emit = defineEmits<{
  /** 흐름을 닫는다. showResult가 true면 방금 끝난 투표 결과를 지도에서 보여 달라는 뜻이다. */
  close: [showResult: boolean]
  /** 선정된 장소 이름을 AI에게 넘겨 일정 배치를 맡긴다. */
  'ai-arrange': [names: string[]]
  /** 투표를 만들기 전에 지도에서 취향부터 알려 준다. */
  taste: []
}>()

const tripId = computed(() => props.tripId)
/** 후보는 투표를 시작할 때 정해지므로, 취향을 안 알려 준 방장에게 그 전에 한 번 묻는다. */
const askTasteFirst = ref(useOnboardingStore().survey?.completed === false)
const loadedTripDays = ref<number | null>(null)
const setupTripDays = computed(() => props.tripDays ?? loadedTripDays.value)
const apiOwner = ref(false)
const isOwner = computed(() => props.isOwner || apiOwner.value)
const tripTitle = ref('')
const tripRegions = ref<LegalRegion[]>([])
const tripDestination = ref<string | null>(null)
const historicalResult = ref<TripVoteSessionResult | null>(null)
const targetLoading = ref(Boolean(props.targetSessionId))
const targetError = ref(false)
const historical = computed(() => Boolean(props.targetSessionId && props.targetSessionId !== voting.session?.id))
const displayedResult = computed(() => historical.value ? historicalResult.value : voting.result)
async function loadTargetResult() {
  if (!props.targetSessionId) return
  targetLoading.value = true
  targetError.value = false
  try { historicalResult.value = await votingApi.getResult(tripId.value, props.targetSessionId) }
  catch { targetError.value = true }
  finally { targetLoading.value = false }
}
const closeConfirmOpen = ref(false)
const closeDialog = ref<HTMLDialogElement>()
watch(closeDialog, dialog => dialog?.showModal?.(), { flush: 'post' })
function dismissCloseDialog() {
  if (voting.closing) return
  closeDialog.value?.close?.()
  closeConfirmOpen.value = false
}
/** 마감 API가 결과를 반환한 직후 current-session 응답이 비어도 결과 화면을 유지한다. */
const completedInCurrentView = ref(false)
/** 제출 성공 뒤 세션 응답이 잠시 비어도 방장의 새 투표 화면으로 돌아가지 않게 한다. */
const submittedInCurrentView = ref(false)

const candidates = computed(() => voting.session?.candidates ?? [])
function chosenPlaces() {
  const places = new Map(candidates.value.map(place => [place.id, place]))
  return [...voting.draftPlacements]
    .filter(item => item.stickerCount > 0)
    .sort((a, b) => b.stickerCount - a.stickerCount)
    .flatMap(item => places.get(item.candidateId) ?? [])
}
const submittedPlaces = ref<ReturnType<typeof chosenPlaces>>([])
const waitingPlaces = computed(() => submittedPlaces.value.length ? submittedPlaces.value : chosenPlaces())
const participantSummary = computed(() => voting.session?.participantSummary ?? null)

/**
 * 화면 모드.
 * - vote/waiting/observer: 진행 중 세션
 * - completed: 종료된 세션 결과
 * - taste: 세션 없음 + 취향을 안 알려 준 방장 → 먼저 알려 줄지 확인
 * - setup: 세션 없음 + 방장 → 투표 시작 패널
 * - idle: 세션 없음 + 멤버
 */
/** 완료된 세션이 있어도 방장이 새 투표 시작을 눌렀으면 setup 패널을 보여준다. */
const restartRequested = ref(false)

const mode = computed(() => {
  if (targetLoading.value) return 'loading'
  if (targetError.value) return 'error'
  if (historical.value && historicalResult.value) return 'completed'
  if (completedInCurrentView.value && voting.result) return 'completed'
  if (voting.loading && !voting.session) return 'loading'
  if (voting.error && !voting.session) return 'error'
  const session = voting.session
  if (submittedInCurrentView.value && (!session || session.status === 'OPEN')) return 'waiting'
  if (!session || (session.status === 'COMPLETED' && restartRequested.value)) {
    if (!isOwner.value) return 'idle'
    return askTasteFirst.value ? 'taste' : 'setup'
  }
  if (session.status === 'COMPLETED') return 'completed'
  if (!voting.myParticipation) return 'observer'
  return voting.isSubmitted ? 'waiting' : 'vote'
})

async function submit() {
  const submittedSessionId = voting.session?.id
  try {
    const chosen = chosenPlaces()
    await voting.submit()
    submittedPlaces.value = chosen
    submittedInCurrentView.value = true
    if (voting.session?.status === 'COMPLETED' || !voting.session) {
      const result = await voting.loadResult(submittedSessionId)
      completedInCurrentView.value = Boolean(result)
      if (result) voting.stopPolling()
    }
    toast.success('투표를 제출했어요.')
  } catch {
    toast.error('투표를 제출하지 못했습니다.')
  }
}

async function closeEarly() {
  try {
    const result = await voting.closeEarly(true)
    completedInCurrentView.value = Boolean(result)
    voting.stopPolling()
    closeConfirmOpen.value = false
    toast.success('투표를 마감했어요.')
  } catch {
    toast.error('투표를 종료하지 못했습니다.')
  }
}

/** 흐름을 닫는다. 페이지는 지도로 이동하고, 모달은 그대로 닫힌다. */
function goToMap(showResult = false) {
  emit('close', showResult)
}

/** 시작일·종료일로 여행 일수를 센다. 둘 중 하나라도 없으면 null. */
function countTripDays(startDate: string | null, endDate: string | null) {
  if (!startDate || !endDate) return null
  const start = new Date(startDate.slice(0, 10))
  const end = new Date(endDate.slice(0, 10))
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000)
  return Math.max(1, diff + 1)
}

/** 결과에서 선정된 장소 이름. AI 배치 프롬프트에 쓴다. */
const selectedResultNames = computed(() =>
  (displayedResult.value?.results ?? [])
    .filter((item) => item.selected && item.name)
    .map((item) => item.name as string),
)

function arrangeWithAi() {
  emit('ai-arrange', selectedResultNames.value)
}

async function handleSessionOpened() {
  submittedPlaces.value = []
  completedInCurrentView.value = false
  submittedInCurrentView.value = false
  restartRequested.value = false
  toast.success('투표를 시작하고 멤버들에게 알림을 보냈어요.')
  await voting.load(tripId.value)
  voting.startPolling()
}

/**
 * 페이지에 머무는 동안 세션이 OPEN → COMPLETED로 넘어가면
 * 모달을 닫지 않고 결과를 불러와 즉시 결과 화면으로 전환한다.
 */
watch(
  () => voting.session?.status,
  (status) => {
    if (historical.value) return
    if (status === 'OPEN') {
      return
    }
    if (status === 'COMPLETED') {
      void voting.loadResult()
    }
  },
)

onMounted(async () => {
  // 부모가 이미 확인한 방장 여부와 라우터 가드가 채운 투표 상태를 즉시 사용한다.
  // 새로고침 등 캐시가 없는 경우에만 각 API를 병렬로 보완 조회한다.
  const restoreUser = auth.isAuthenticated && !auth.user
    ? auth.fetchUser().catch(() => null)
    : Promise.resolve(auth.user)
  const loadVoting = voting.tripId === tripId.value
    ? Promise.resolve()
    : voting.load(tripId.value)
  const [, trip] = await Promise.all([
    loadVoting,
    tripApi.getTrip(tripId.value).catch(() => null),
    restoreUser,
  ])
  if (trip) {
    apiOwner.value = trip.ownerUserId != null && trip.ownerUserId === auth.user?.id
    tripTitle.value = trip.title ?? ''
    tripRegions.value = trip.regions ?? []
    tripDestination.value = trip.displayDestination ?? null
    loadedTripDays.value = countTripDays(trip.startDate ?? null, trip.endDate ?? null)
  }
  targetLoading.value = false
  if (historical.value) {
    await loadTargetResult()
    return
  }
  if (voting.session?.status === 'OPEN') {
    voting.startPolling()
  } else if (voting.session?.status === 'COMPLETED') {
    void voting.loadResult()
  }
})

onUnmounted(() => {
  voting.stopPolling()
})
</script>

<template>
    <section class="section page-with-hero trip-vote" :class="{ 'trip-vote--embedded': embedded, 'trip-vote--voting': mode === 'vote' }">
      <button v-if="!embedded" type="button" class="trip-vote__back" data-testid="vote-back" @click="goToMap()">
        <span class="material-symbols-rounded" aria-hidden="true">{{ embedded ? 'close' : 'arrow_back' }}</span>
        {{ embedded ? '닫기' : '지도로 가기' }}
      </button>

      <LoadingState v-if="mode === 'loading'" data-testid="vote-loading" />

      <ErrorState
        v-else-if="mode === 'error'"
        data-testid="vote-error"
        message="투표 정보를 불러오지 못했습니다."
        @retry="historical ? loadTargetResult() : voting.load(tripId)"
      />

      <div v-else-if="mode === 'taste'" class="trip-vote__panel trip-vote__idle" data-testid="vote-taste">
        <header class="dialog-head"><h2 class="dialog-title">투표 전에 내 취향을 고를까요?</h2></header>
        <div class="dialog-actions">
          <button type="button" class="dialog-button" data-testid="vote-taste-skip" @click="askTasteFirst = false">바로 투표</button>
          <button type="button" class="dialog-button is-primary" data-testid="vote-taste-first" @click="emit('taste')">취향 고르기</button>
        </div>
      </div>

      <!-- 세션 없음 + 방장: 투표 시작 -->
      <OwnerVoteSetupPanel
        v-else-if="mode === 'setup'"
        :trip-title="tripTitle"
        :trip-regions="tripRegions"
        :trip-destination="tripDestination"
        :trip-days="setupTripDays"
        @opened="handleSessionOpened"
      >
        <template v-if="restartRequested" #back="{ opening }">
          <button type="button" class="vote-return dialog-button" :disabled="opening" @click="restartRequested = false; completedInCurrentView = Boolean(voting.result)">이전 결과 보기</button>
        </template>
      </OwnerVoteSetupPanel>

      <!-- 세션 없음 + 멤버 -->
      <div v-else-if="mode === 'idle'" class="trip-vote__panel trip-vote__idle" data-testid="vote-idle">
        <header class="dialog-head"><h2 class="dialog-title">진행 중인 투표가 없어요</h2></header>
        <div class="dialog-actions"><button type="button" class="dialog-button is-primary" @click="goToMap()">{{ embedded ? '닫기' : '지도로 가기' }}</button></div>
      </div>

      <!-- 종료된 세션: 결과 -->
      <div v-else-if="mode === 'completed'" class="trip-vote__narrow">
        <VoteResultPanel
          :session="historical ? null : voting.session"
          :result="displayedResult"
          data-testid="vote-result"
        >
          <template v-if="isOwner && !historical" #actions>
          <button
            type="button"
            class="dialog-text-button trip-vote__restart"
            data-testid="vote-restart"
            @click="completedInCurrentView = false; restartRequested = true"
          >
            새 투표 설정
          </button>
          </template>
        </VoteResultPanel>
        <div class="trip-vote__result-actions dialog-actions">
          <button type="button" class="dialog-button" :class="{ 'is-primary': !selectedResultNames.length }" data-testid="vote-result-map" @click="goToMap(true)">지도에서 보기</button>
          <!-- 뽑힌 장소는 일차 미정에 들어가 있다. 바로 AI에게 날짜별 배치를 맡기도록 유도한다. -->
          <button v-if="selectedResultNames.length > 0" type="button" class="dialog-button is-primary" data-testid="vote-ai-arrange" @click="arrangeWithAi">AI로 일정 배치</button>
        </div>
      </div>

      <!-- 진행 중 + 참여자 아님 -->
      <section v-else-if="mode === 'observer'" class="trip-vote__observer-card" data-testid="vote-observer">
        <header class="dialog-head"><h2 class="dialog-title">투표가 진행 중이에요</h2></header>

        <div class="trip-vote__observer-progress">
          <div class="trip-vote__observer-progress-head">
            <span>멤버 제출 현황</span>
            <strong>{{ participantSummary?.submitted ?? 0 }} / {{ participantSummary?.total ?? 0 }}명</strong>
          </div>
          <div class="trip-vote__waiting-progress" role="progressbar" aria-label="투표 제출 진행률" :aria-valuenow="participantSummary?.submitted ?? 0" aria-valuemin="0" :aria-valuemax="participantSummary?.total ?? 0">
            <div class="trip-vote__waiting-bar" :style="{ width: `${participantSummary && participantSummary.total > 0 ? (participantSummary.submitted / participantSummary.total) * 100 : 0}%` }" />
          </div>
        </div>

        <div class="dialog-actions"><button type="button" class="trip-vote__observer-cta dialog-button is-primary" @click="goToMap()">{{ embedded ? '지도로 돌아가기' : '지도로 가기' }}</button></div>
      </section>

      <!-- 제출 완료: 다른 멤버의 제출을 기다리는 진행 현황 -->
      <section v-else-if="mode === 'waiting'" class="trip-vote__waiting-card" data-testid="vote-waiting">
        <header class="trip-vote__waiting-header">
          <VotePostcards :places="waitingPlaces" />
          <h2>내 투표를 제출했어요!</h2>
          <p>모두 투표하면 여기서 결과를 볼 수 있어요.</p>
        </header>
        <div class="trip-vote__waiting-body" role="status">
          <div v-if="participantSummary && participantSummary.total > 0" class="trip-vote__waiting-overview">
            <p><span>멤버 투표 현황</span>{{ participantSummary.total }}명 중 <strong>{{ participantSummary.submitted }}명</strong> 제출</p>
            <progress aria-label="투표 제출 진행률" :value="participantSummary.submitted" :max="participantSummary.total" />
          </div>
          <p v-else>제출 현황을 확인하고 있어요.</p>
          <button
            v-if="isOwner && !historical && voting.session?.status === 'OPEN'"
            type="button"
            class="dialog-button"
            data-testid="vote-close-open"
            @click="closeConfirmOpen = true"
          >투표 마감</button>
        </div>
      </section>

      <!-- 투표 진행 중: 후보 선택 -->
      <template v-else>
        <header class="trip-vote__hero">
          <div>
            <h1 class="vote-heading">어디로 갈까요?</h1>
            <p class="vote-guide">마음에 드는 곳에 스티커를 붙여요. 한 곳에 여러 개도 가능해요.</p>
          </div>
          <div class="trip-vote__hero-actions">
            <p class="trip-vote__progress" data-testid="vote-progress">
              <span class="material-symbols-rounded" aria-hidden="true">group</span>{{ formatUiText("{0}/{1}명 제출", "{0}/{1} submitted", [participantSummary?.submitted ?? 0, participantSummary?.total ?? 0]) }}</p>
            <!-- 마감은 방장의 진행 관리 동작이라 개인 제출 버튼과 분리해 진행 현황 옆에 둔다. -->
            <button
              v-if="isOwner && !historical && voting.session?.status === 'OPEN'"
              type="button"
              class="trip-vote__ghost trip-vote__close"
              data-testid="vote-close-open"
              @click="closeConfirmOpen = true"
            >
              <span class="material-symbols-rounded" aria-hidden="true">timer_off</span>
              투표 마감
            </button>
          </div>
        </header>

        <!-- 투표: 큰 사진 덱 + 스티커 장바구니 -->
        <div class="trip-vote__layout">
          <VoteCandidateDeck :candidates="candidates" />
          <VoteStickerCart :candidates="candidates" @submit="submit" />
        </div>
      </template>

      <!-- 조기 종료 확인 -->
      <dialog
        v-if="closeConfirmOpen && voting.session?.status === 'OPEN'"
        ref="closeDialog"
        class="trip-vote__modal"
        data-testid="vote-close-modal"
        role="dialog"
        aria-labelledby="vote-close-title"
        aria-describedby="vote-close-impact"
        @cancel.prevent="dismissCloseDialog"
        @keydown.esc.stop
      >
        <header class="dialog-head"><h2 id="vote-close-title" class="dialog-title">투표를 마감할까요?</h2></header>
        <div class="trip-vote__modal-body">
          <div v-if="voting.hasUnvotedParticipants" class="trip-vote__modal-warning" data-testid="vote-close-warning">
            <span class="material-symbols-rounded" aria-hidden="true">info</span>
            <p>{{ formatUiText("아직 제출하지 않은 멤버가 {0}명 있어요.", "{0} members have not submitted yet.", [(participantSummary?.total ?? 0) - (participantSummary?.submitted ?? 0)]) }}</p>
          </div>
          <p v-else-if="participantSummary?.total" class="trip-vote__modal-ready">모든 멤버가 투표를 제출했어요.</p>
          <p id="vote-close-impact">마감 후에는 더 이상 투표할 수 없어요.</p>
        </div>
        <div class="dialog-actions">
          <button type="button" class="dialog-button" autofocus :disabled="voting.closing" data-testid="vote-close-cancel" @click="dismissCloseDialog">계속하기</button>
          <button type="button" class="dialog-button is-primary" data-testid="vote-close-confirm" :disabled="voting.closing" @click="closeEarly">{{ voting.closing ? '마감 중…' : '마감하기' }}</button>
        </div>
      </dialog>
    </section>
</template>

<style scoped>
.trip-vote__hero-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.trip-vote__close {
  white-space: nowrap;
}

.trip-vote {
  display: flex;
  flex-direction: column;
  max-width: 1200px;
}

.trip-vote__back {
  align-items: center;
  align-self: flex-start;
  background: none;
  border: none;
  color: var(--muted);
  cursor: pointer;
  display: flex;
  font-size: 14px;
  font-weight: 700;
  gap: 4px;
  margin-bottom: 18px;
  padding: 4px 0;
  transition: color 0.15s ease;
}

.trip-vote__back:hover {
  color: var(--ink);
}

.trip-vote__back .material-symbols-rounded {
  font-size: 18px;
}

.trip-vote__hero {
  margin-bottom: 30px;
}

.trip-vote__progress {
  align-items: center;
  background: rgba(0, 102, 255, 0.08);
  border-radius: 999px;
  color: var(--violet);
  display: inline-flex;
  font-size: 14px;
  font-weight: 800;
  gap: 6px;
  margin: 0;
  padding: 10px 18px;
}

.trip-vote__progress .material-symbols-rounded {
  font-size: 18px;
}

/* 덱 + 장바구니 2컬럼 */
.trip-vote__layout {
  align-items: start;
  display: grid;
  gap: 28px;
  grid-template-columns: minmax(0, 1fr) 360px;
}

.trip-vote__layout > aside {
  position: sticky;
  top: 92px;
}

@media (max-width: 1023px) {
  .trip-vote__layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .trip-vote__layout > aside {
    position: static;
  }
}

.trip-vote__narrow {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0 auto;
  max-width: 680px;
  width: 100%;
}

/* 안내 패널(대기/관전/세션 없음) */
.trip-vote__panel { width:100%; max-width:440px; margin:0 auto; }




.trip-vote__waiting-progress {
  background:#e8f1f8; border-radius:999px; height:12px; margin:12px 0 0; overflow:hidden;
}
.trip-vote__waiting-bar {
  background:linear-gradient(90deg,var(--violet),var(--blue));
  border-radius:999px; height:100%; transition:width .4s ease;
}
.trip-vote__waiting-card {
  width:100%; margin:0; background:white; color:#163456;
}
.trip-vote__waiting-header {
  text-align:center;
  padding:32px 16px 0;
  background:radial-gradient(ellipse at 50% 30%,#fff9,transparent 65%),linear-gradient(#d6efff,#f3faff 60%,white);
}
.trip-vote__waiting-header h2 {
  margin:16px 0 6px; color:#112e50; font-size:clamp(21px,4vw,25px);
  font-weight:850; letter-spacing:-.04em; line-height:1.35;
}
.trip-vote__waiting-header p { margin:0; font-size:14px; color:#536d87; word-break:keep-all; }
.trip-vote__waiting-body { display:grid; gap:18px; padding:20px var(--dialog-space) var(--dialog-space); }
.trip-vote__waiting-body p { margin:0; text-align:center; font-size:13px; color:#526b86; }
.trip-vote__waiting-overview p { display:flex; align-items:baseline; gap:4px; }
.trip-vote__waiting-overview span { margin-right:auto; font-weight:750; color:#244365; }
.trip-vote__waiting-overview strong { color:#1763cc; }
.trip-vote__waiting-overview progress {
  display:block; appearance:none; width:100%; height:8px; border:0; border-radius:8px;
  background:#e6f0fa; margin-top:10px; overflow:hidden; accent-color:#216ade;
}
.trip-vote__waiting-overview progress::-webkit-progress-bar { background:#e6f0fa; }
.trip-vote__waiting-overview progress::-webkit-progress-value { background:linear-gradient(90deg,#57beff,#2474ed); border-radius:8px; }
@media(prefers-reduced-motion:no-preference) {
  .trip-vote__waiting-overview progress { animation:vote-reveal .6s ease-out; }
  .trip-vote__waiting-overview progress::-webkit-progress-value { transition:width .38s ease; }
}
@keyframes vote-reveal { from { clip-path:inset(0 100% 0 0) } to { clip-path:inset(0) } }

.trip-vote__observer-card { width:100%; }


.trip-vote__observer-progress { background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--dialog-control-radius); margin: 4px var(--dialog-space) 0; padding: 16px; text-align: left; }
.trip-vote__observer-progress-head { align-items: center; color: #5d758a; display: flex; font-size: 14px; font-weight: 800; justify-content: space-between; }
.trip-vote__observer-progress-head strong { color: #347db8; font-size: 19px; }

.trip-vote__cta {
  align-items: center;
  background: var(--action-blue);
  border: none;
  border-radius: 14px;
  box-shadow: none;
  color: #fff;
  cursor: pointer;
  display: inline-flex;
  font-size: 15px;
  font-weight: 800;
  gap: 6px;
  justify-content: center;
  padding: 13px 26px;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.trip-vote__cta:hover {
  box-shadow: 0 16px 32px rgba(0, 102, 255, 0.34);
  transform: translateY(-2px);
}

.trip-vote__ghost {
  align-items: center;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  color: var(--muted);
  cursor: pointer;
  display: inline-flex;
  font-size: 14px;
  font-weight: 700;
  gap: 6px;
  justify-content: center;
  padding: 11px 22px;
  transition: background 0.15s ease, color 0.15s ease;
}

.trip-vote__ghost:hover {
  background: var(--surface-2);
  color: var(--ink);
}


.trip-vote__modal {
  position:fixed; inset:0; margin:auto; padding:0; box-sizing:border-box;
  width:min(420px,calc(100vw - 32px)); max-height:90dvh; overflow:auto;
  background:white; color:#153454; border:0; border-radius:var(--dialog-radius);
  box-shadow:0 18px 60px #0c2e5438; text-align:left; word-break:keep-all;
}
.trip-vote__modal::backdrop { background:#132e504d; backdrop-filter:blur(4px); }
.trip-vote__modal-body { padding:4px var(--dialog-space) 0; font-size:14px; line-height:1.65; color:#49617a; }
.trip-vote__modal-body p { margin:0; }
.trip-vote__modal-warning,.trip-vote__modal-ready {
  display:flex; align-items:center; gap:7px; font-weight:750; color:#196455;
}
.trip-vote__modal-warning { color:#97520a; }
.trip-vote__modal-warning span { font-size:18px; }
.trip-vote__modal-body > * + #vote-close-impact { margin-top:8px; }
/* 모달 안에서는 페이지 여백을 줄이고 히어로를 촘촘하게 쓴다. */
.trip-vote--embedded {
  padding: 8px 4px 4px;
}

.trip-vote--embedded .trip-vote__back {
  margin-bottom: 8px;
}


/* Shared white and sky palette for every stage of the vote dialog. */
.trip-vote--embedded { --ink:#35465a; --muted:#647c92; --surface:#fff; --surface-2:#eaf4ff; --line:#dfeaf5; --violet:#328be0; --blue:#328be0; }
.trip-vote--embedded .trip-vote__back { align-self:flex-end; min-height:36px; padding:6px 10px; border-radius:10px; margin:0 0 8px; background:#f1f8ff; }
.trip-vote--embedded .trip-vote__hero { padding:2px 2px 4px; margin-bottom:20px; border:0; border-radius:0; background:transparent; box-shadow:none; }
.trip-vote--embedded :deep(.page-hero__title) { font-family:inherit; font-size:23px; font-weight:750; letter-spacing:-.02em; line-height:1.4; }
.trip-vote--embedded :deep(.page-hero__gradient) { background:none; -webkit-text-fill-color:#35465a; color:#35465a; }
.trip-vote--embedded :deep(.page-hero__lead) { font-size:12px; line-height:1.65; }
.trip-vote--embedded .trip-vote__layout { gap:20px; grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr); }
.trip-vote--embedded .trip-vote__cta { background:var(--action-blue); border-radius:12px; box-shadow:none; font-size:14px; }
.trip-vote--embedded :deep(.vote-cart) { border-radius:16px; box-shadow:none; }
@media(min-width:761px) {
 .trip-vote--embedded.trip-vote--voting { height:auto; min-height:0; overflow:hidden; }
 .trip-vote--embedded .trip-vote__layout { align-items:stretch; flex:0 0 auto; min-height:0; }
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-deck),
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-cart) { min-height:0; }
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-cart) { height:100%; overflow:hidden; }
 .trip-vote--embedded :deep(.vote-cart__list) { flex:1; min-height:0; max-height:min(36vh, 320px); }
 .trip-vote--embedded :deep(.vote-cart__empty) { display:grid; flex:1; place-items:center; }
 .trip-vote--embedded :deep(.vote-deck__stage) { flex:0 1 auto; min-height:240px; max-height:min(42vh, 380px); aspect-ratio:16 / 9; }
}
@media(max-width:760px) {
 .trip-vote--embedded .trip-vote__layout { grid-template-columns:minmax(0,1fr); }
}

.trip-vote.trip-vote--embedded.page-with-hero { padding:24px 4px 4px !important; }
.trip-vote.trip-vote--embedded.page-with-hero:has(.vote-setup, .vote-result, .vote-deck, .trip-vote__waiting-card, .trip-vote__idle, .trip-vote__observer-card) {
  --gutter: var(--dialog-space);
  padding: 0 !important;
  min-height: 0;
  height: auto;
  background: white;
}
.trip-vote--embedded :deep(.vote-result) {
  padding: 0;
  gap: 16px;
}
.trip-vote .trip-vote__hero,
.trip-vote--embedded :deep(.vote-result__header) {
  display: grid;
  gap: 5px;
  padding: 20px 64px 16px var(--gutter);
  background: white;
  text-align: left;
  word-break: keep-all;
}
.trip-vote--embedded :deep(.vote-result__header p) {
  font-weight: 800;
  font-size: 12px;
  letter-spacing: 0;
  color: #1965bf;
}
.trip-vote .vote-heading,
.trip-vote--embedded :deep(.vote-result__header h2) {
  font-family: inherit;
  font-size: 20px;
  letter-spacing: -.02em;
  font-weight: 800;
  color: #182f45;
}
.trip-vote .vote-guide,
.trip-vote--embedded :deep(.vote-result__header span) { font-size: 13px; color: #4b657f; }
.trip-vote--embedded :deep(.vote-result__list),
.trip-vote--embedded :deep(.vote-result__empty) { margin-inline: var(--gutter); }
.trip-vote--embedded :deep(.vote-result__row) { border-radius: 16px; border-color: #dce8f4; }
.trip-vote--embedded :deep(.vote-result__name) { overflow-wrap: anywhere; }
.trip-vote--embedded .trip-vote__result-actions {
  background: white;
  position: sticky;
  bottom: 0;
  z-index: 1;
}
@media (max-height: 520px) {
  .trip-vote--embedded .trip-vote__result-actions { position: static; }
}


.trip-vote .trip-vote__hero {
  grid-template-columns:minmax(0,1fr) auto;
  align-items:center;
  gap:14px;
  margin:0;
}
.trip-vote .vote-heading { margin:0 0 4px; line-height:1.28; }
.trip-vote .vote-guide { margin:0; line-height:1.55; }
.trip-vote__hero .trip-vote__progress,
.trip-vote__hero .trip-vote__close {
  display:inline-flex; align-items:center; gap:5px; padding:0 10px;
  min-height:36px; margin:0; background:#ffffffcf; color:#225789;
  font:inherit; font-size:12px; font-weight:700; border-radius:11px; white-space:nowrap;
}
.trip-vote__hero .trip-vote__close { border:1px solid #c1daee; color:#3b546d; }
.trip-vote__hero .trip-vote__close:hover { color:#a93838; background:#fff4f4; }
.trip-vote__hero .material-symbols-rounded { font-size:17px; }
.trip-vote--embedded.trip-vote--voting .trip-vote__layout {
  display:grid; gap:18px; padding:18px var(--gutter) 22px;
  grid-template-columns:minmax(0,1fr) minmax(284px,36%);
  margin:0; width:100%; box-sizing:border-box;
}
@media(min-width:761px) {
  .trip-vote--embedded .trip-vote__layout > :deep(.vote-cart) { height:auto; contain:size; }
  .trip-vote--embedded.trip-vote--voting :deep(.vote-deck__stage) {
    height:clamp(238px,38dvh,360px); width:100%; aspect-ratio:auto; min-height:0;
  }
}
@media(max-width:760px) {
  .trip-vote--embedded.trip-vote--voting .trip-vote__layout { grid-template-columns:minmax(0,1fr); gap:16px; padding:0 var(--gutter) var(--gutter); }
  .trip-vote .trip-vote__hero { grid-template-columns:1fr; gap:12px; padding:20px var(--gutter) 16px; }
  .trip-vote .trip-vote__hero > div:first-child { padding-right:44px; }
  .trip-vote__hero .trip-vote__progress { padding-left:0; }
  .trip-vote__hero .trip-vote__hero-actions { justify-content:space-between; }
  .trip-vote--embedded :deep(.vote-deck__stage) { width:100%; aspect-ratio: 16/10; max-height:32dvh; min-height:185px; }
}
</style>
