<script setup lang="ts">
import { formatUiText } from '@/i18n/ui-localizer'
import { computed, ref, watch } from 'vue'
import LegalRegionCombobox from '@/components/trip/LegalRegionCombobox.vue'
import { useVotingStore } from '@/stores/voting.store'
import type { LegalRegion } from '@/types/geo'

/**
 * 방장이 투표를 시작하는 패널.
 * 질문은 "하루에 몇 곳 갈지" 하나뿐이다. 여행 일수(몇박며칠)는 여행방 데이터에서 오고,
 * 선정·후보·스티커 개수는 아래 정책으로 시스템이 제안한다.
 *
 * - 선정 = 일수 × 하루 개수 (최대 24)
 * - 후보 = 선정 × 2 (6~24). 고를 여지를 두면서 덱이 너무 길어지지 않게 한다.
 * - 스티커 = 후보 ÷ 4 올림 (3~8). 한 사람이 후보의 약 1/4에 표를 나눌 수 있게 한다.
 */
const props = withDefaults(
  defineProps<{
    tripTitle?: string
    tripRegions?: LegalRegion[]
    tripDestination?: string | null
    /** 여행 일수. 모르면 null이고 2일로 가정한다. */
    tripDays?: number | null
  }>(),
  { tripTitle: '', tripRegions: () => [], tripDestination: null, tripDays: null },
)

const emit = defineEmits<{ opened: [] }>()

const voting = useVotingStore()

const MIN_PER_DAY = 1
const MAX_PER_DAY = 6
const DEFAULT_PER_DAY = 3
const FALLBACK_DAYS = 2
const MAX_SELECTION = 24
const MIN_CANDIDATES = 6
const MAX_CANDIDATES = 24
const MIN_STICKERS = 3
const MAX_STICKERS = 8

const regions = ref<LegalRegion[]>([...props.tripRegions])
const regionQuery = ref('')
const perDay = ref(DEFAULT_PER_DAY)
const opening = ref(false)
const errorMessage = ref('')

// 여행 상세가 패널보다 늦게 도착하면 비어 있던 지역을 채운다. 방장이 이미 손댔으면 건드리지 않는다.
watch(
  () => props.tripRegions,
  (next) => {
    if (regions.value.length === 0 && next.length > 0) regions.value = [...next]
  },
)

const knowsDays = computed(() => typeof props.tripDays === 'number' && props.tripDays > 0)
const days = computed(() => (knowsDays.value ? (props.tripDays as number) : FALLBACK_DAYS))
const selectionCount = computed(() => Math.min(MAX_SELECTION, days.value * perDay.value))
const candidateCount = computed(() => Math.min(MAX_CANDIDATES, Math.max(MIN_CANDIDATES, selectionCount.value * 2)))
const stickerAllowance = computed(() =>
  Math.min(MAX_STICKERS, Math.max(MIN_STICKERS, Math.ceil(candidateCount.value / 4))),
)

const hasDestination = computed(() => Boolean(props.tripDestination && props.tripDestination.trim()))
const needsRegion = computed(() => regions.value.length === 0 && !hasDestination.value)
const canOpen = computed(() => !needsRegion.value && !opening.value)

function stepPerDay(delta: number) {
  perDay.value = Math.min(MAX_PER_DAY, Math.max(MIN_PER_DAY, perDay.value + delta))
}

function addRegion(region: LegalRegion | null) {
  if (!region) return
  if (!regions.value.some((item) => item.code === region.code)) regions.value.push(region)
  regionQuery.value = ''
}

function removeRegion(code: string) {
  regions.value = regions.value.filter((item) => item.code !== code)
}

function messageFor(code: string | undefined) {
  switch (code) {
    case 'VOTE_CANDIDATE_POOL_INSUFFICIENT':
      return '이 지역에서는 후보를 충분히 찾지 못했어요. 지역을 추가하거나 하루 방문 수를 줄여보세요.'
    case 'VOTE_SESSION_ALREADY_OPEN':
      return '이미 진행 중인 투표가 있어요.'
    case 'FORBIDDEN':
      return '투표는 방장만 시작할 수 있어요.'
    case 'VALIDATION_FAILED':
      return '지역 정보를 확인할 수 없어요. 지역을 다시 선택해 주세요.'
    default:
      return '투표를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.'
  }
}

async function open() {
  if (!canOpen.value) return
  opening.value = true
  errorMessage.value = ''
  try {
    await voting.openSession({
      stickerAllowance: stickerAllowance.value,
      selectionCount: selectionCount.value,
      candidateCount: candidateCount.value,
      legalRegionCodes: regions.value.map((region) => region.code),
    })
    emit('opened')
  } catch (error) {
    const code = (error as { response?: { data?: { code?: string } } })?.response?.data?.code
    errorMessage.value = messageFor(code)
  } finally {
    opening.value = false
  }
}
</script>

<template>
  <div class="vote-setup" data-testid="vote-setup">
    <header class="vote-setup__header">
      <span class="material-symbols-rounded vote-setup__icon" aria-hidden="true">how_to_vote</span>
      <div>
        <h1 class="vote-setup__title">새 투표를 시작할까요?</h1>
        <p>시작하면 여행 멤버에게 알림을 보내요.</p>
      </div>
    </header>

    <div class="vote-setup__panel">
      <div :inert="opening" class="vote-setup__row vote-setup__row--regions">
        <div class="vote-setup__row-copy">
          <label for="vote-region-search">투표할 지역</label>
          <span>이번 투표에만 적용돼요.</span>
          <LegalRegionCombobox
            id="vote-region-search"
            v-model="regionQuery"
            name="voteRegion"
            :placeholder="regions.length ? '지역 더 추가하기': '시·군·구 검색'"
            @select="addRegion($event)"
          />

          <p v-if="regions.length === 0 && hasDestination" class="vote-setup__destination">{{ formatUiText("{0}에서 후보를 찾아요.", "Find candidates in {0}.", [tripDestination]) }}</p>
          <ul v-if="regions.length > 0" class="vote-setup__chips" aria-label="선택한 지역">
            <li v-for="region in regions" :key="region.code" class="vote-setup__chip" data-testid="setup-region-chip">
              <span>{{ region.name }}</span>
              <button
                type="button"
                class="vote-setup__chip-remove"
                :aria-label="`${region.name} 제외`"
                data-testid="setup-region-remove"
                @click="removeRegion(region.code)"
              >
                <span class="material-symbols-rounded" aria-hidden="true">close</span>
              </button>
            </li>
          </ul>
          <p v-if="needsRegion" class="vote-setup__hint vote-setup__hint--warn" data-testid="setup-region-hint">
            <span class="material-symbols-rounded" aria-hidden="true">error</span>
            후보를 찾으려면 지역을 하나 이상 선택해 주세요.
          </p>
        </div>
      </div>

      <div :inert="opening" class="vote-setup__row vote-setup__row--question">
        <div class="vote-setup__row-copy">
          <strong id="vote-per-day">하루 방문 수</strong>
          <span v-if="knowsDays" data-testid="setup-days-note">
            {{ formatUiText("{0}일 동안 총 {1}곳을 선정해요.", "Select {1} places across {0} days.", [days, selectionCount]) }}</span>
          <span v-else data-testid="setup-days-note">{{ formatUiText("여행 날짜가 없어 {0}일 기준으로 총 {1}곳을 선정해요.", "No dates set, so {1} places will be selected based on {0} days.", [days, selectionCount]) }}</span>
        </div>
        <div class="vote-setup__stepper" role="group" aria-labelledby="vote-per-day" data-testid="setup-per-day-stepper">
          <button type="button" aria-label="하루 개수 줄이기" :disabled="perDay <= MIN_PER_DAY" data-testid="setup-per-day-minus" @click="stepPerDay(-1)">
            <span class="material-symbols-rounded">remove</span>
          </button>
          <span class="vote-setup__quantity"><strong data-testid="setup-per-day-count">{{ perDay }}</strong>곳</span>
          <button type="button" aria-label="하루 개수 늘리기" :disabled="perDay >= MAX_PER_DAY" data-testid="setup-per-day-plus" @click="stepPerDay(1)">
            <span class="material-symbols-rounded">add</span>
          </button>
        </div>
      </div>

      <p v-if="errorMessage" role="alert" class="vote-setup__error" data-testid="setup-error">
        <span class="material-symbols-rounded" aria-hidden="true">error</span>
        {{ errorMessage }}
      </p>

      <div class="vote-setup__footer">
        <slot name="back" :opening="opening" />
        <button
          type="button"
          class="vote-setup__cta"
          data-testid="setup-open"
          :aria-busy="opening"
          :disabled="!canOpen"
          @click="open"
        >
          {{ opening ? '후보 준비 중…' : '투표 시작하기' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vote-setup {
  --gutter: clamp(16px,4vw,26px);
  width:100%;
  box-sizing:border-box;
  max-width:560px;
  margin:0 auto;
  background:white;
  color:#153454;
  font-size:14px;
  line-height:1.5;
  word-break:keep-all;
  overflow-wrap:anywhere;
}
.vote-setup__header {
  display:flex;
  align-items:center;
  gap:14px;
  background:linear-gradient(108deg,#f2f9ff,#d9efff);
  padding:24px 56px 24px var(--gutter);
}
.vote-setup__icon {
  display:grid;
  place-items:center;
  flex:none;
  width:48px;
  height:48px;
  border-radius:16px;
  color:#216ade;
  background:white;
  font-size:26px;
  font-variation-settings:'FILL' 1;
  box-shadow:0 4px 14px #195a9812;
}
.vote-setup__title { margin:0; font:inherit; font-weight:850; font-size:clamp(19px,4vw,23px); letter-spacing:-.04em; }
.vote-setup p { margin:0; }
.vote-setup__header p,.vote-setup__row-copy > span { font-size:13px; color:#587189; }
.vote-setup__panel { padding:22px var(--gutter); display:grid; gap:18px; grid-template-columns:minmax(0,1fr); }
.vote-setup__row-copy { min-width:0; }
.vote-setup__row-copy > :is(label,strong) { font-weight:800; font-size:16px; margin-right:6px; letter-spacing:-.03em; }
.vote-setup__row-copy :deep(.legal-region-combobox) { margin-top:10px; }
.vote-setup__row-copy :deep(.legal-region-input-wrap .field) {
  box-sizing:border-box; height:46px; padding:0 42px 0 14px; font:inherit;
  color:#173954; background:white; border:1px solid #cdddea; border-radius:13px; box-shadow:none;
}
.vote-setup__row-copy :deep(.legal-region-input-wrap .field:focus) { border-color:#4389e9; outline:3px solid #2075e514; }
.vote-setup__row-copy :deep(.legal-region-options) { border-radius:12px; border-color:#d9e6f4; max-height:min(30dvh,190px); }
.vote-setup__chips { list-style:none; display:flex; flex-wrap:wrap; gap:7px; margin:10px 0 0; padding:0; }
.vote-setup__chip {
  display:inline-flex; align-items:center; max-width:100%; box-sizing:border-box;
  background:#edf5ff; color:#195cb6; border-radius:11px; padding-left:11px; font-size:13px; font-weight:700;
}
.vote-setup button {
  display:inline-flex; justify-content:center; align-items:center; gap:6px; cursor:pointer;
  border:0; font:inherit; background:transparent; color:inherit; padding:0; border-radius:10px;
}
.vote-setup button:focus-visible { outline:3px solid #78b6ff; outline-offset:2px; }
.vote-setup button:disabled { color:#96a9bf; cursor:not-allowed; }
.vote-setup button:hover:not(:disabled) { background:#deedff; }
.vote-setup .vote-setup__chip-remove { width:34px; height:34px; flex:none; }
.vote-setup__chip-remove span { font-size:16px; }
.vote-setup .vote-setup__destination { margin-top:8px; color:#205fa9; font-size:13px; }
.vote-setup__row--question { display:flex; align-items:center; justify-content:space-between; gap:10px; border-top:1px solid #e8eff6; padding-top:18px; }
.vote-setup__row--question .vote-setup__row-copy > span { display:block; margin-top:3px; }
.vote-setup__stepper { display:flex; align-items:center; flex:none; padding:4px; border:1px solid #dae6f1; border-radius:15px; }
.vote-setup__stepper button { width:38px; height:38px; color:#1863c8; background:#eff6ff; }
.vote-setup__stepper button span { font-size:20px; }
.vote-setup__quantity { min-width:56px; text-align:center; font-weight:700; }
.vote-setup__quantity strong { font-size:17px; margin-right:2px; }
.vote-setup__footer { display:grid; grid-template-columns:minmax(0,1fr); gap:10px; }
.vote-setup__footer:has(> :nth-child(2)) { grid-template-columns:2fr 3fr; }
.vote-setup__footer .vote-setup__cta { flex:1; min-height:48px; font-size:15px; font-weight:800; background:#216ade; color:white; border-radius:14px; }
.vote-setup__footer .vote-setup__cta:hover:not(:disabled) { background:#1556ba; }
.vote-setup__footer .vote-setup__cta:disabled { background:#e5edf6; color:#506681; }
.vote-setup__cta span { font-size:19px; }
.vote-setup__hint,.vote-setup__error { display:flex; align-items:center; gap:6px; font-size:13px; color:#b33146; }
.vote-setup .vote-setup__hint { margin-top:8px; }
.vote-setup__hint span,.vote-setup__error span { font-size:17px; }
@media(max-width:440px) {
  .vote-setup__icon { display:none; }
  .vote-setup__header { padding-block:18px; }
  .vote-setup__panel { gap:14px; padding-block:16px; }
  .vote-setup__row--question { flex-wrap:wrap; padding-top:14px; }
  .vote-setup__stepper { flex:1; justify-content:space-between; }
  .vote-setup__footer:has(> :nth-child(2)) { grid-template-columns:1fr 1fr; gap:8px; }
}
</style>
