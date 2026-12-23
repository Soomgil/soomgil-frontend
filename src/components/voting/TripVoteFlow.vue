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
}>()

const tripId = computed(() => props.tripId)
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
    return isOwner.value ? 'setup' : 'idle'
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
          <button type="button" class="vote-return" :disabled="opening" @click="restartRequested = false; completedInCurrentView = Boolean(voting.result)">
            <span class="material-symbols-rounded" aria-hidden="true">arrow_back</span>
            이전 결과 보기
          </button>
        </template>
      </OwnerVoteSetupPanel>

      <!-- 세션 없음 + 멤버 -->
      <div v-else-if="mode === 'idle'" class="trip-vote__panel trip-vote__idle" data-testid="vote-idle">
        <header class="trip-vote__state-header">
          <p class="trip-vote__state-eyebrow">VOTE STATUS</p>
          <h2>진행 중인 투표가 없어요</h2>
          <p class="trip-vote__state-lead">방장이 투표를 시작하면 여기서 스티커를 붙일 수 있어요.</p>
        </header>
        <button type="button" class="trip-vote__cta" @click="goToMap()">{{ embedded ? '닫기' : '지도로 가기' }}</button>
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
            class="trip-vote__ghost trip-vote__restart"
            data-testid="vote-restart"
            @click="completedInCurrentView = false; restartRequested = true"
          >
            <span class="material-symbols-rounded" aria-hidden="true">restart_alt</span>
            새 투표 설정
          </button>
          </template>
        </VoteResultPanel>
        <div class="trip-vote__result-actions">
          <button type="button" class="trip-vote__cta" data-testid="vote-result-map" @click="goToMap(true)">
            <span class="material-symbols-rounded" aria-hidden="true">map</span>
            지도에서 보기
          </button>
          <!-- 뽑힌 장소는 일차 미정에 들어가 있다. 바로 AI에게 날짜별 배치를 맡기도록 유도한다. -->
          <button
            v-if="selectedResultNames.length > 0"
            type="button"
            class="trip-vote__cta trip-vote__cta--ai"
            data-testid="vote-ai-arrange"
            @click="arrangeWithAi"
          >
            <span class="material-symbols-rounded" aria-hidden="true">auto_awesome</span>
            AI에 일정 배치 요청
          </button>
        </div>
      </div>

      <!-- 진행 중 + 참여자 아님 -->
      <section v-else-if="mode === 'observer'" class="trip-vote__observer-card" data-testid="vote-observer">
        <header class="trip-vote__state-header">
          <p class="trip-vote__state-eyebrow">VOTE IN PROGRESS</p>
          <h2>투표가 진행 중이에요</h2>
          <p class="trip-vote__state-lead trip-vote__observer-copy">이번 투표는 <strong>시작 시점의 여행 메이트</strong>들이 참여하고 있어요. 모두 제출하면 선정된 장소가 일정에 자동으로 반영됩니다.</p>
        </header>

        <div class="trip-vote__observer-progress">
          <div class="trip-vote__observer-progress-head">
            <span>멤버 제출 현황</span>
            <strong>{{ participantSummary?.submitted ?? 0 }} / {{ participantSummary?.total ?? 0 }}명</strong>
          </div>
          <div class="trip-vote__waiting-progress" role="progressbar" aria-label="투표 제출 진행률" :aria-valuenow="participantSummary?.submitted ?? 0" aria-valuemin="0" :aria-valuemax="participantSummary?.total ?? 0">
            <div class="trip-vote__waiting-bar" :style="{ width: `${participantSummary && participantSummary.total > 0 ? (participantSummary.submitted / participantSummary.total) * 100 : 0}%` }" />
          </div>
          <p><span class="material-symbols-rounded" aria-hidden="true">notifications_active</span>결과가 확정되면 여행방에서 바로 확인할 수 있어요.</p>
        </div>

        <button type="button" class="trip-vote__cta trip-vote__observer-cta" @click="goToMap()">
          <span class="material-symbols-rounded" aria-hidden="true">map</span>
          {{ embedded ? '지도로 돌아가기' : '지도로 가기' }}
        </button>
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
            class="trip-vote__finish"
            data-testid="vote-close-open"
            @click="closeConfirmOpen = true"
          >
            <span class="material-symbols-rounded" aria-hidden="true">timer_off</span>
            투표 마감
          </button>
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
        <header class="trip-vote__modal-header">
          <span class="material-symbols-rounded" aria-hidden="true">timer_off</span>
          <h2 id="vote-close-title">투표를 마감할까요?</h2>
        </header>
        <div class="trip-vote__modal-body">
          <div v-if="voting.hasUnvotedParticipants" class="trip-vote__modal-warning" data-testid="vote-close-warning">
            <span class="material-symbols-rounded" aria-hidden="true">info</span>
            <p>{{ formatUiText("아직 제출하지 않은 멤버가 {0}명 있어요.", "{0} members have not submitted yet.", [(participantSummary?.total ?? 0) - (participantSummary?.submitted ?? 0)]) }}</p>
          </div>
          <p v-else-if="participantSummary?.total" class="trip-vote__modal-ready">모든 멤버가 투표를 제출했어요.</p>
          <p id="vote-close-impact">지금까지 제출된 표로 여행지를 정해 일정에 추가해요. 마감 후에는 더 이상 투표할 수 없어요.</p>
          <div class="trip-vote__modal-actions">
            <button type="button" autofocus :disabled="voting.closing" data-testid="vote-close-cancel" @click="dismissCloseDialog">
              투표 계속하기
            </button>
            <button type="button" class="confirm" data-testid="vote-close-confirm" :disabled="voting.closing" @click="closeEarly">
              {{ voting.closing ? '마감 중…' : '지금 마감하기' }}
            </button>
          </div>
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
.trip-vote__panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: var(--soft-shadow);
  margin: 0 auto;
  max-width: 620px;
  padding: 28px 32px 32px;
  text-align: center;
  width: 100%;
}

.trip-vote__panel h2 {
  color: var(--ink);
  font-size: 22px;
  font-weight: 900;
  margin: 12px 0 8px;
}

.trip-vote__panel p {
  color: var(--muted);
  font-size: 15px;
  line-height: 1.7;
  margin: 0 0 20px;
}

.trip-vote__idle-icon {
  background: linear-gradient(135deg, var(--violet), var(--blue));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  font-size: 44px;
}

.trip-vote__waiting-progress {
  background:#e8f1f8; border-radius:999px; height:12px; margin:12px 0 0; overflow:hidden;
}
.trip-vote__waiting-bar {
  background:linear-gradient(90deg,var(--violet),var(--blue));
  border-radius:999px; height:100%; transition:width .4s ease;
}
.trip-vote__waiting-card {
  width:100%; max-width:460px; margin:0 auto; background:white; color:#163456;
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
.trip-vote__waiting-body { display:grid; gap:18px; padding:26px clamp(20px,5vw,36px) 28px; }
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
.trip-vote__finish {
  justify-self:center; display:inline-flex; align-items:center; gap:5px; height:38px; padding:0 12px;
  border:1px solid #d2e1ef; border-radius:12px; background:white; color:#375572;
  font:inherit; font-size:13px; font-weight:700; cursor:pointer;
}
.trip-vote__finish span { font-size:17px; }
.trip-vote__finish:hover { background:#f0f6fc; }
.trip-vote__finish:focus-visible { outline:3px solid #78b6ff; outline-offset:2px; }
.trip-vote__state-header { display:grid; gap:5px; margin:0 0 20px; padding:2px 2px 4px; text-align:left; }
.trip-vote__state-eyebrow { color:#5d89aa; font-family:Inter,'Pretendard Variable',Pretendard,sans-serif; font-size:10px; font-weight:800; letter-spacing:.14em; line-height:1.4; margin:0; text-transform:uppercase; }
.trip-vote__state-header h2 { color:#35465a; font-family:'Noto Serif KR',Batang,serif; font-size:23px; font-weight:600; letter-spacing:-.02em; line-height:1.4; margin:0; }
.trip-vote__state-lead { color:#647c92; font-size:12px; line-height:1.65; margin:0; }

.trip-vote__observer-card {
  margin: 0 auto;
  max-width: 680px;
  padding: 14px 36px 26px;
  text-align: center;
  width: 100%;
}

.trip-vote__observer-icon {
  align-items: center;
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-radius: 22px;
  color: var(--blue);
  display: flex;
  height: 78px;
  justify-content: center;
  margin: 0 auto 18px;
  width: 78px;
}

.trip-vote__observer-icon .material-symbols-rounded { font-size: 39px; }
.trip-vote__observer-copy { max-width: 550px; word-break: keep-all; }
.trip-vote__observer-copy strong { color: #3f607a; font-weight: 850; }
.trip-vote__observer-progress { background: var(--surface-2); border: 1px solid var(--line); border-radius: 20px; padding: 19px 21px 16px; text-align: left; }
.trip-vote__observer-progress-head { align-items: center; color: #5d758a; display: flex; font-size: 14px; font-weight: 800; justify-content: space-between; }
.trip-vote__observer-progress-head strong { color: #347db8; font-size: 19px; }
.trip-vote__observer-progress > p { align-items: center; color: #6b8194; display: flex; font-size: 13px; gap: 7px; margin: 12px 0 0; }
.trip-vote__observer-progress > p .material-symbols-rounded { color: #5798ca; font-size: 18px; }
.trip-vote__observer-cta { gap: 8px; margin-top: 24px; min-height: 50px; padding-inline: 24px; }
.trip-vote__observer-cta .material-symbols-rounded { font-size: 19px; }

@media (max-width: 600px) {
  .trip-vote__observer-card { padding: 12px 4px 14px; }
  .trip-vote__observer-copy { font-size: 15px; line-height: 1.75; }
  .trip-vote__observer-copy br { display: none; }
  .trip-vote__observer-progress { padding: 17px 16px 14px; }
  .trip-vote__observer-progress > p { align-items: flex-start; }
  .trip-vote__observer-cta { width: 100%; }
}

.trip-vote__cta {
  align-items: center;
  background: linear-gradient(135deg, var(--violet), var(--blue));
  border: none;
  border-radius: 999px;
  box-shadow: 0 12px 26px rgba(0, 102, 255, 0.28);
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
  border-radius: 999px;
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

.trip-vote__result-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}

.trip-vote__modal {
  position:fixed; inset:0; margin:auto; padding:0; box-sizing:border-box;
  width:min(420px,calc(100vw - 32px)); max-height:90dvh; overflow:auto;
  background:white; color:#153454; border:0; border-radius:22px;
  box-shadow:0 18px 60px #0c2e5438; text-align:left; word-break:keep-all;
}
.trip-vote__modal::backdrop { background:#132e504d; backdrop-filter:blur(4px); }
.trip-vote__modal-header {
  display:flex; align-items:center; gap:10px; background:linear-gradient(110deg,#f3faff,#def1ff); padding:20px 24px;
}
.trip-vote__modal-header span { font-size:24px; color:#2269d6; }
.trip-vote__modal-header h2 { font:inherit; margin:0; font-size:21px; font-weight:850; letter-spacing:-.04em; }
.trip-vote__modal-body { padding:20px 24px 24px; font-size:14px; line-height:1.65; color:#49617a; }
.trip-vote__modal-body p { margin:0; }
.trip-vote__modal-warning,.trip-vote__modal-ready {
  display:flex; align-items:center; gap:7px; font-weight:750; color:#196455;
}
.trip-vote__modal-warning { color:#97520a; }
.trip-vote__modal-warning span { font-size:18px; }
.trip-vote__modal-body > * + #vote-close-impact { margin-top:8px; }
.trip-vote__modal-actions { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:22px; }
.trip-vote__modal-actions button {
  border-radius:13px; min-height:44px; padding:6px; background:#fff; color:#345370;
  border:1px solid #cdddeb; font:inherit; font-weight:750; cursor:pointer;
}
.trip-vote__modal-actions .confirm { background:#216ade; border-color:transparent; color:white; }
.trip-vote__modal-actions button:hover:not(:disabled) { background:#edf5ff; }
.trip-vote__modal-actions .confirm:hover:not(:disabled) { background:#1556ba; }
.trip-vote__modal-actions button:focus-visible { outline:3px solid #82baff; outline-offset:2px; }
.trip-vote__modal-actions button:disabled { opacity:.6; cursor:wait; }
@media(max-width:640px) {
  .trip-vote__panel { padding:34px 20px; }
  .trip-vote__modal-body { padding:16px; }
  .trip-vote__modal-header { padding:18px 16px; }
}

/* 모달 안에서는 페이지 여백을 줄이고 히어로를 촘촘하게 쓴다. */
.trip-vote--embedded {
  padding: 8px 4px 4px;
}

.trip-vote--embedded .trip-vote__back {
  margin-bottom: 8px;
}

.trip-vote__cta--ai {
  background: linear-gradient(135deg, #7c3aed, #2563eb);
}

/* Shared white and sky palette for every stage of the vote dialog. */
.trip-vote--embedded { --ink:#35465a; --muted:#647c92; --surface:#fff; --surface-2:#eaf4ff; --line:#dfeaf5; --violet:#328be0; --blue:#328be0; }
.trip-vote--embedded .trip-vote__back { align-self:flex-end; min-height:36px; padding:6px 10px; border-radius:10px; margin:0 0 8px; background:#f1f8ff; }
.trip-vote--embedded .trip-vote__hero { padding:2px 2px 4px; margin-bottom:20px; border:0; border-radius:0; background:transparent; box-shadow:none; }
.trip-vote--embedded :deep(.page-hero__title) { font-family:'Noto Serif KR',Batang,serif; font-size:23px; font-weight:600; letter-spacing:-.02em; line-height:1.4; }
.trip-vote--embedded :deep(.page-hero__gradient) { background:none; -webkit-text-fill-color:#35465a; color:#35465a; }
.trip-vote--embedded :deep(.page-hero__lead) { font-size:12px; line-height:1.65; }
.trip-vote--embedded .trip-vote__layout { gap:20px; grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr); }
.trip-vote--embedded .trip-vote__result-actions { position:static; padding:16px 0 0; border-top:1px solid #dfeaf5; gap:10px; }
.trip-vote--embedded .trip-vote__cta { background:#328be0; border-radius:12px; box-shadow:none; font-size:14px; }
.trip-vote--embedded .trip-vote__cta--ai { background:#eaf4ff; color:#287cbd; border:1px solid #c6dff4; }
.trip-vote--embedded :deep(.vote-cart) { border-radius:16px; box-shadow:none; }
@media(min-width:761px) {
 .trip-vote--embedded.trip-vote--voting { height:auto; min-height:0; overflow:hidden; }
 .trip-vote--embedded .trip-vote__layout { align-items:stretch; flex:0 0 auto; min-height:0; }
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-deck),
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-cart) { min-height:0; }
 .trip-vote--embedded .trip-vote__layout > :deep(.vote-cart) { height:100%; overflow:hidden; }
 .trip-vote--embedded :deep(.vote-cart__list) { flex:1; min-height:0; max-height:none; }
 .trip-vote--embedded :deep(.vote-cart__empty) { display:grid; flex:1; place-items:center; }
 .trip-vote--embedded :deep(.vote-deck__stage) { flex:0 1 auto; min-height:240px; max-height:min(42vh, 380px); aspect-ratio:16 / 9; }
}
@media(max-width:760px) {
 .trip-vote--embedded .trip-vote__layout { grid-template-columns:minmax(0,1fr); }
}

.trip-vote.trip-vote--embedded.page-with-hero { padding:24px 4px 4px !important; }
.trip-vote__restart { display:flex; margin:14px 0 0 auto; padding:6px 8px; min-height:36px; border:0; background:transparent; font-size:12px; }
@media(max-width:520px) {
 .trip-vote--embedded .trip-vote__result-actions { display:grid; grid-template-columns:1fr; padding:10px 0; gap:6px; }
 .trip-vote--embedded .trip-vote__result-actions .trip-vote__cta { min-height:42px; padding:10px 12px; }
 .trip-vote--embedded .trip-vote__result-actions .trip-vote__cta--ai { min-height:34px; background:transparent; border:0; padding:6px; font-size:12px; }
}

.trip-vote.trip-vote--embedded.page-with-hero:has(.vote-setup, .vote-result, .vote-deck, .trip-vote__waiting-card) {
  --gutter: clamp(16px, 4vw, 26px);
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
  padding: 22px 54px 20px var(--gutter);
  background: radial-gradient(circle at 90% 130%, #bfebff, transparent 48%), linear-gradient(115deg,#f3f9ff,#e1efff);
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
  font-size: clamp(19px,4vw,24px);
  letter-spacing: -.04em;
  font-weight: 850;
  color: #102f52;
}
.trip-vote .vote-guide,
.trip-vote--embedded :deep(.vote-result__header span) { font-size: 13px; color: #4b657f; }
.trip-vote--embedded .trip-vote__result-actions .trip-vote__cta:not(.trip-vote__cta--ai) {
  width: 100%;
  min-height: 46px;
  border: none;
  border-radius: 14px;
  background: #216ade;
  font-size: 14px;
  box-shadow: none;
}
.trip-vote--embedded .trip-vote__result-actions .trip-vote__cta:not(.trip-vote__cta--ai):hover { background: #1556ba; }
.trip-vote--embedded :deep(.vote-result__list),
.trip-vote--embedded :deep(.vote-result__empty) { margin-inline: var(--gutter); }
.trip-vote--embedded :deep(.vote-result__row) { border-radius: 16px; border-color: #dce8f4; }
.trip-vote--embedded :deep(.vote-result__name) { overflow-wrap: anywhere; }
.trip-vote--embedded .trip-vote__restart { align-self: center; margin: 0; color: #456380; }
.trip-vote--embedded .trip-vote__result-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(174px,100%),1fr));
  padding: 14px var(--gutter) 18px;
  background: white;
  position: sticky;
  bottom: 0;
  z-index: 1;
}
@media (max-height: 520px) {
  .trip-vote--embedded .trip-vote__result-actions { position: static; }
}

.trip-vote .trip-vote__restart {
  display:inline-flex; align-items:center; justify-content:center; gap:5px;
  min-height:40px; padding:0 10px; margin:0; color:#425e79; border:0;
  background:transparent; border-radius:12px; font:inherit; font-size:13px;
  font-weight:700; cursor:pointer; white-space:nowrap;
}
.trip-vote .trip-vote__restart:hover { background:#eef4fa; color:#143f6f; }
.trip-vote .vote-return {
  display:inline-flex; align-items:center; justify-content:center; gap:6px;
  min-height:48px; padding:0 10px; box-sizing:border-box;
  border:1px solid #ceddeb; border-radius:14px; background:#fff; color:#365472;
  font:inherit; font-size:15px; font-weight:700; cursor:pointer;
}
.trip-vote .vote-return:hover:not(:disabled) { background:#f1f7ff; border-color:#a7c8ed; }
.trip-vote .vote-return:disabled { opacity:.5; cursor:wait; }
.trip-vote--embedded .trip-vote__result-actions .trip-vote__cta {
  min-height:46px; width:100%; padding:0 10px; border-radius:14px;
  gap:6px; font-size:14px; white-space:nowrap; box-sizing:border-box;
}
.trip-vote .trip-vote__result-actions .trip-vote__cta--ai {
  color:#1a59b6; background:#edf5ff; border:1px solid #c8dfff; box-shadow:none;
}
.trip-vote .trip-vote__result-actions .trip-vote__cta--ai:hover { background:#deedff; }
.trip-vote :is(.vote-return,.trip-vote__restart,.trip-vote__result-actions) .material-symbols-rounded { font-size:18px; }
.trip-vote :is(.vote-return,.trip-vote__restart,.trip-vote__result-actions button):focus-visible { outline:3px solid #75b7ff; outline-offset:2px; }

.trip-vote .trip-vote__hero {
  grid-template-columns:minmax(0,1fr) auto;
  align-items:center;
  gap:14px;
  padding-block:18px;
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
  .trip-vote--embedded.trip-vote--voting .trip-vote__layout { grid-template-columns:minmax(0,1fr); gap:12px; padding:12px 14px; }
  .trip-vote .trip-vote__hero { grid-template-columns:1fr; gap:8px; padding:14px 16px; }
  .trip-vote .vote-heading { padding-right:40px; }
  .trip-vote__hero .trip-vote__hero-actions { justify-content:space-between; }
  .trip-vote--embedded :deep(.vote-deck__stage) { width:100%; aspect-ratio: 16/10; max-height:32dvh; min-height:185px; }
}
</style>
