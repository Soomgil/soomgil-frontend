<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { placeApi } from '@/api/place.api'
import { swipeApi } from '@/api/swipe.api'
import type { Place, PlaceRecommendation } from '@/types/place'

type DiscoveryMode = 'search' | 'basic' | 'saved'
type DiscoveryItem = { place: Place; recommendation?: PlaceRecommendation }

// 불러오지 못한 멤버 프로필 이미지는 사람 아이콘으로 대체한다(데모 환경에서 프로필 객체가 없을 때 깨짐 방지).
const brokenAvatarIds = ref(new Set<string>())
function markAvatarBroken(id: string) {
  if (brokenAvatarIds.value.has(id)) return
  brokenAvatarIds.value = new Set(brokenAvatarIds.value).add(id)
}
// 장소 썸네일도 못 불러오면 기본 아이콘으로 대체한다.
const brokenPlaceImageKeys = ref(new Set<string>())
function markPlaceImageBroken(key: string) {
  if (brokenPlaceImageKeys.value.has(key)) return
  brokenPlaceImageKeys.value = new Set(brokenPlaceImageKeys.value).add(key)
}

const props = withDefaults(defineProps<{
  visible?: boolean
  tripId: string
  bbox: string
  scheduledPlaceKeys?: string[]
}>(), {
  scheduledPlaceKeys: () => [],
})
const emit = defineEmits<{
  select: [place: Place, recommendation?: PlaceRecommendation]
  preview: [place: Place | null]
}>()

const mode = ref<DiscoveryMode>('basic')
const query = ref('')
const submittedQuery = ref('')
const previousTab = ref<'basic' | 'saved'>('basic')
const moreSaved = ref(false)
let savedPage = 0
const items = ref<DiscoveryItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const detailLoadingKey = ref<string | null>(null)
const loadedRecommendationBbox = ref('')
const hasPendingMapArea = ref(false)
let requestRevision = 0
let areaReloadTimer: ReturnType<typeof setTimeout> | null = null

const emptyMessage = computed(() => mode.value === 'search' ? '검색 결과가 없습니다.' : mode.value === 'saved' ? '아직 저장한 장소가 없어요.' : '추천 장소가 아직 없습니다.')
const showReloadPrompt = computed(() => mode.value === 'basic' && hasPendingMapArea.value && !!props.bbox.trim())
function placeKey(place: Place) {
  return `${place.provider}:${place.externalPlaceId}`
}

function isScheduled(place: Place) {
  return props.scheduledPlaceKeys.includes(placeKey(place))
}

function matchText(item: DiscoveryItem) {
  const count = item.recommendation?.matchedMemberCount ?? item.recommendation?.matchedMembers.length ?? 0
  if (count === 0) return item.recommendation?.recommendationReason || ''
  return `${count}명의 취향과 잘 맞아요`
}

function displayImageUrl(url?: string | null) {
  const trimmed = url?.trim()
  if (!trimmed) return ''
  if (trimmed.includes('cdn.soomgil.test')) return ''
  if (/^(https?:|data:|blob:|\/)/.test(trimmed)) return trimmed
  return `/${trimmed.replace(/^\.?\//, '')}`
}

function placeImage(place: Place) {
  return displayImageUrl(place.thumbnailUrl) || displayImageUrl(place.photos?.find(Boolean))
}

function bboxCenter(bbox: string) {
  const values = bbox.split(',').map(Number)
  if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) return {}
  return {
    centerLng: (values[0] + values[2]) / 2,
    centerLat: (values[1] + values[3]) / 2,
  }
}

async function loadSaved(page = 0) {
  const revision = ++requestRevision
  loading.value = true
  error.value = null
  try {
    const response = await swipeApi.listSaved(page, 30)
    if (revision !== requestRevision) return
    const saved = response.items.map(({ place }) => ({ place }))
    items.value = page ? [...items.value, ...saved] : saved
    savedPage = page
    moreSaved.value = page + 1 < response.page.totalPages
  } catch {
    if (revision === requestRevision) error.value = '저장한 장소를 불러오지 못했습니다.'
  } finally {
    if (revision === requestRevision) loading.value = false
  }
}

async function loadRecommendations() {
  const bbox = props.bbox.trim()
  if (!bbox) {
    requestRevision++
    loading.value = false
    items.value = []
    error.value = null
    return
  }
  const revision = ++requestRevision
  loading.value = true
  error.value = null
  try {
    const response = await swipeApi.getRecommendations(props.tripId, {
      bbox,
      ...bboxCenter(bbox),
      tab: 'BASIC',
      page: 0,
      size: 20,
    })
    if (revision !== requestRevision) return
    items.value = response.items.map((recommendation) => ({
      place: recommendation.place,
      recommendation,
    }))
    loadedRecommendationBbox.value = bbox
    hasPendingMapArea.value = false
  } catch {
    if (revision !== requestRevision) return
    items.value = []
    error.value = '추천 장소를 불러오지 못했습니다.'
  } finally {
    if (revision === requestRevision) loading.value = false
  }
}

async function submitSearch() {
  if (!query.value.trim()) return
  submittedQuery.value = query.value.trim()
  mode.value = 'search'
  items.value = []
  if (areaReloadTimer) clearTimeout(areaReloadTimer)
  const revision = ++requestRevision
  loading.value = true
  error.value = null
  try {
    const response = await placeApi.search({
      q: submittedQuery.value,
      bbox: props.bbox.trim() || undefined,
      page: 0,
      size: 20,
    })
    if (revision !== requestRevision) return
    items.value = response.items.map((place) => ({ place }))
  } catch {
    if (revision !== requestRevision) return
    items.value = []
    error.value = '장소 검색에 실패했습니다.'
  } finally {
    if (revision === requestRevision) loading.value = false
  }
}

async function changeMode(nextMode: 'basic' | 'saved') {
  query.value = ''
  if (mode.value === nextMode) return
  if (areaReloadTimer) clearTimeout(areaReloadTimer)
  previousTab.value = nextMode
  mode.value = nextMode
  items.value = []
  if (nextMode === 'basic') await loadRecommendations()
  else await loadSaved()
}

watch(query, (value) => {
  if (!value.trim() && mode.value === 'search') void changeMode(previousTab.value)
})
watch(() => props.visible, (visible) => {
  if (visible && mode.value === 'saved') void loadSaved()
})

async function retry() {
  if (mode.value === 'search') await submitSearch()
  else if (mode.value === 'saved') await loadSaved()
  else await loadRecommendations()
}

async function selectPlace(item: DiscoveryItem) {
  const key = placeKey(item.place)
  if (detailLoadingKey.value) return
  detailLoadingKey.value = key
  error.value = null
  try {
    const detail = await placeApi.getPlace(item.place.provider, item.place.externalPlaceId)
    emit('select', detail, item.recommendation)
  } catch {
    error.value = '장소 상세 정보를 불러오지 못했습니다.'
  } finally {
    detailLoadingKey.value = null
  }
}

onMounted(() => {
  void loadRecommendations()
})

watch(() => props.bbox, (bbox, previous) => {
  const nextBbox = bbox.trim()
  if (!nextBbox || nextBbox === previous?.trim() || mode.value !== 'basic') return
  hasPendingMapArea.value = nextBbox !== loadedRecommendationBbox.value
  if (!hasPendingMapArea.value) return
  if (areaReloadTimer) clearTimeout(areaReloadTimer)
  // 지도를 멈추자마자 바로 부르지 않고 몇 초 기다렸다가 이 지역 추천을 다시 불러온다(호출 과다 방지).
  areaReloadTimer = setTimeout(() => {
    areaReloadTimer = null
    if (mode.value === 'basic') void loadRecommendations()
  }, 1500)
})

onUnmounted(() => {
  if (areaReloadTimer) clearTimeout(areaReloadTimer)
})
</script>

<template>
  <section class="discovery-panel" aria-label="장소 검색 및 추천">
    <form class="planner-place-search" role="search" @submit.prevent="submitSearch">
      <input v-model="query" type="search" placeholder="장소명 또는 지역 검색" aria-label="장소 검색어" />
      <button type="submit" aria-label="검색" :disabled="!query.trim()">
        <span class="material-symbols-rounded" aria-hidden="true">search</span>
      </button>
    </form>
    <div class="discovery-tabs" role="group" aria-label="장소 보기 방식">
      <button type="button" data-mode="basic" :aria-pressed="mode === 'basic'" @click="changeMode('basic')">
        <span class="material-symbols-rounded" aria-hidden="true">auto_awesome</span>추천
      </button>
      <button type="button" data-mode="saved" :aria-pressed="mode === 'saved'" @click="changeMode('saved')">
        <span class="material-symbols-rounded" aria-hidden="true">star</span>저장한 장소
      </button>
    </div>
    <div v-if="mode === 'search'" class="search-summary">
      <span>{{ submittedQuery }} 검색 결과</span>
      <button type="button" @click="changeMode(previousTab)">목록으로 돌아가기</button>
    </div>

    <button
      v-if="showReloadPrompt"
      type="button"
      class="discovery-reload"
      data-action="reload-area"
      :disabled="loading"
      @click="loadRecommendations"
    >
      <span class="material-symbols-rounded" aria-hidden="true">refresh</span>
      현재 지도 영역 추천 다시 불러오기
    </button>

    <div v-if="loading && !items.length" class="discovery-state" aria-live="polite">
      <span class="discovery-spinner" aria-hidden="true"></span>
      <span>불러오는 중</span>
    </div>

    <div v-else-if="error" class="discovery-state discovery-state--error" role="alert">
      <span>{{ error }}</span>
      <button type="button" data-action="retry" @click="retry">다시 시도</button>
    </div>

    <p v-else-if="items.length === 0" class="discovery-state">{{ emptyMessage }}</p>

    <ul v-else class="discovery-results" :key="mode">
      <li
        v-for="item in items"
        :key="placeKey(item.place)"
        class="discovery-result"
        tabindex="0"
        :aria-label="item.place.placeName + ' 상세 보기'"
        @keydown.enter.prevent="selectPlace(item)"
        @keydown.space.prevent="selectPlace(item)"
        :aria-busy="detailLoadingKey === placeKey(item.place)"
        @click="selectPlace(item)"
        @mouseenter="emit('preview', item.place)"
        @mouseleave="emit('preview', null)"
        @focusin="emit('preview', item.place)"
        @focusout="emit('preview', null)"
      >
        <div class="discovery-thumb">
          <img v-if="placeImage(item.place) && !brokenPlaceImageKeys.has(placeKey(item.place))" :src="placeImage(item.place)" :alt="item.place.placeName" @error="markPlaceImageBroken(placeKey(item.place))" />
          <span v-else class="material-symbols-rounded" aria-hidden="true">landscape</span>
        </div>
        <div class="discovery-copy">
          <strong>{{ item.place.placeName }}</strong>
          <p>{{ item.place.address || '주소 정보 없음' }}</p>
          <div v-if="item.recommendation || isScheduled(item.place)" class="discovery-meta">
            <div
              v-if="item.recommendation?.matchPercentage != null"
              class="discovery-match-pill"
              :title="`${item.recommendation.matchPercentage}% 일치`"
            >
              <span class="material-symbols-rounded discovery-match-icon full-heart">favorite</span>
              <strong class="discovery-match-value">{{ item.recommendation.matchPercentage }}%</strong>
              <span class="discovery-match-label">일치</span>
            </div>
            <span v-if="isScheduled(item.place)" class="discovery-scheduled" title="이미 일정에 추가됨" aria-label="이미 일정에 추가됨">
              <span class="material-symbols-rounded" aria-hidden="true">check_circle</span>
              추가됨
            </span>
          </div>
          <div v-if="item.recommendation?.matchedMembers?.length" class="discovery-match-row">
            <div class="discovery-members">
              <span v-for="member in item.recommendation.matchedMembers.slice(0, 3)" :key="member.id">
                <img v-if="member.profileImageUrl && !brokenAvatarIds.has(member.id)" draggable="false" :src="member.profileImageUrl" alt="멤버 프로필" @error="markAvatarBroken(member.id)" />
                <span v-else class="material-symbols-rounded" style="font-size: 16px;">person</span>
              </span>
            </div>
            <p class="discovery-reason">{{ matchText(item) }}</p>
          </div>
          <p v-else-if="item.recommendation?.recommendationReason" class="discovery-reason discovery-reason--standalone">
            {{ item.recommendation.recommendationReason }}
          </p>
        </div>
      </li>
      <li v-if="mode === 'saved' && moreSaved">
        <button class="saved-more" type="button" :disabled="loading" @click="loadSaved(savedPage + 1)">저장한 장소 더보기</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.discovery-panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; height: 100%; min-height: 0; }
.discovery-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-bottom: 1px solid var(--line); flex-shrink: 0; }
.discovery-tabs button { min-width: 0; height: 42px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--muted); font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; }
.discovery-tabs button[aria-pressed="true"] { color: var(--violet); border-bottom-color: var(--violet); }
.discovery-tabs .material-symbols-rounded { font-size: 17px; }
.planner-place-search { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; height: 46px; padding: 0 5px 0 15px; border: 1px solid #cbdff3; border-radius: 15px; background: #fff; flex-shrink: 0; }
.planner-place-search input { min-width: 0; border: 0; outline: 0; font-size: 13px; }
.planner-place-search button, .discovery-state button { border: 0; border-radius: 6px; padding: 7px 10px; background: var(--violet); color: #fff; font-size: 12px; font-weight: 800; cursor: pointer; }
.discovery-reload { flex-shrink: 0; min-height: 38px; border: 1px solid rgba(225,29,72,.28); border-radius: 8px; background: rgba(225,29,72,.08); color: #be123c; font-size: 12px; font-weight: 850; display: inline-flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
.discovery-reload:disabled { cursor: wait; opacity: .65; }
.discovery-reload .material-symbols-rounded { font-size: 16px; }
.discovery-state { flex: 1; min-height: 150px; display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--muted); font-size: 13px; text-align: center; }
.discovery-state--error { flex-direction: column; color: var(--rose); }
.discovery-spinner { width: 20px; height: 20px; border: 2px solid var(--line); border-top-color: var(--violet); border-radius: 50%; animation: discovery-spin .8s linear infinite; }
.discovery-results { width: 100%; margin: 0; padding: 0 0 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; flex: 1; overflow-y: auto; overflow-x: hidden; list-style: none; scrollbar-width: none; -ms-overflow-style: none; min-height: 0; }
.discovery-results::-webkit-scrollbar { display: none; }
.discovery-result { display: grid; grid-template-columns: 30% minmax(0, 1fr); gap: 12px; flex: none; padding: 10px; border: 1px solid #dce8f5; border-radius: 17px; background: #fff; cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease; }
.discovery-result:hover { border-color: rgba(124, 58, 237, .4); box-shadow: 0 10px 24px rgb(15 23 42 / 10%); }
.discovery-thumb { position: relative; width: 100%; height: 100%; min-height: 82px; border-radius: 12px; overflow: hidden; background: #eef2f7; color: var(--muted); align-self: stretch; flex-shrink: 0; }
.discovery-thumb img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.discovery-copy { min-width: 0; display: flex; flex-direction: column; justify-content: center; }
.discovery-copy strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); font-size: 15px; font-weight: 700; margin-bottom: 2px; }
.discovery-copy p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12px; }
.discovery-match-row { align-items: center; display: flex; gap: 8px; justify-content: space-between; margin-top: 6px; min-width: 0; }
.discovery-copy .discovery-reason { color: #486c94; flex: 1; font-weight: 800; font-size: 11px; margin: 0; min-width: 0; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.discovery-meta { display: flex; justify-content: flex-start; align-items: center; gap: 5px; flex-wrap: wrap; margin-top: 7px; color: var(--muted); font-size: 11px; font-weight: 700; }
.discovery-match-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 20px;
  color: #ab365b;
  background: #fff0f4;
  line-height: 1;
}
.discovery-match-pill .discovery-match-icon { display: inline-flex; align-items: center; justify-content: center; font-size: 13px; line-height: 1; color: #ef4444; font-variation-settings: 'FILL' 1, 'wght' 700, 'GRAD' 0, 'opsz' 20; }
.discovery-match-pill .discovery-match-value { display: inline-flex; align-items: center; font-size: inherit; font-weight: inherit; line-height: 1; letter-spacing: 0; color: inherit; }
.discovery-match-pill .discovery-match-label { display: inline-flex; align-items: center; font-size: inherit; font-weight: inherit; line-height: 1; opacity: 0.92; color: inherit; }
.discovery-scheduled { display: inline-flex; align-items: center; gap: 3px; min-height: 19px; padding: 3px 7px 3px 5px; border: 1px solid rgba(5, 150, 105, 0.18); border-radius: 999px; background: rgba(5, 150, 105, 0.08); color: #059669; font-size: 10px; font-weight: 850; line-height: 1; white-space: nowrap; flex-shrink: 0; }
.discovery-scheduled .material-symbols-rounded { font-size: 13px; font-variation-settings: 'FILL' 1, 'wght' 700, 'GRAD' 0, 'opsz' 20; }
.discovery-members { display: flex; flex: 0 0 auto; }
.discovery-members > span { width: 22px; height: 22px; margin-left: -6px; border: 2px solid #fff; border-radius: 50%; display: grid; place-items: center; overflow: hidden; background: var(--violet); color: #fff; font-size: 11px; font-weight: 800; }
.discovery-members > span img { width: 100%; height: 100%; object-fit: cover; }
.discovery-members > span:first-child { margin-left: 0; }
.discovery-members img { width: 100%; height: 100%; object-fit: cover; }
@keyframes discovery-spin { to { transform: rotate(360deg); } }

.discovery-tabs button { font-size: 14px; color: #546e89; }
.discovery-tabs button[aria-pressed="true"] { color: #1564cc; border-color: currentColor; }
.discovery-tabs [data-mode="saved"] span { color: #eba20c; font-variation-settings: 'FILL' 1; }
.planner-place-search:focus-within { border-color: #2580eb; box-shadow: 0 0 0 3px #2580eb14; }
.planner-place-search input { width: 100%; color: #173450; background: transparent; font-size: 14px; }
.planner-place-search button { display: grid; place-items: center; background: #2269dc; border-radius: 11px; width: 36px; height: 36px; padding: 0; }
.planner-place-search button:disabled { color: #44709d; background: #eef6ff; cursor: default; }
.discovery-result:is(:hover,:focus-visible) { border-color: #7fb6ef; background: #f8fbff; box-shadow: none; outline: none; }
.discovery-copy > strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-height: 1.35;
  margin-bottom: 4px;
  white-space: normal;
  overflow-wrap: anywhere;
  letter-spacing: -.025em;
  color: #173450;
}
.discovery-thumb { display: grid; place-items: center; }
.discovery-copy > p { color: #607690; }
.discovery-meta:empty { display: none; }
.discovery-state { color: #536f8e; text-align: center; }
.search-summary { display: flex; justify-content: space-between; align-items: center; color: #173450; font-size: 14px; font-weight: 700; }
.search-summary span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.search-summary button { flex: none; }
.search-summary button, .saved-more { color: #1564cc; background: #eef6ff; padding: 8px 12px; border-radius: 12px; border: none; cursor: pointer; font-size: 12px; }
.saved-more { width: 100%; min-height: 40px; }
</style>
