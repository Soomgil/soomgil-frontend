<script setup lang="ts">
import ProfileImage from '@/components/common/ProfileImage.vue'
import { formatUiText } from '@/i18n/ui-localizer'
import { useLocale } from '@/i18n'
const { tr } = useLocale()
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import StoryCover from '@/components/mypage/StoryCover.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import StoryDetailOverlay from '@/components/community/StoryDetailOverlay.vue'
import { placeApi } from '@/api/place.api'
import { searchApi } from '@/api/search.api'
import { useSwipeStore } from '@/stores/swipe.store'
import { swipeApi } from '@/api/swipe.api'
import { useToast } from '@/composables/useToast'
import { communityPostToStory } from '@/utils/community'
import type { UnifiedSearchResponse } from '@/types/search'
import type { CommunityPostSummary } from '@/types/community'
import type { AccessibilityFlag, ParkingType, Place } from '@/types/place'
import type { PlaceSearchSummary, UserSearchResult } from '@/types/search'
import type { SwipeAction } from '@/types/swipe'
import type { TripSummary } from '@/types/trip'

const route = useRoute()
const router = useRouter()
const swipeStore = useSwipeStore()
const toast = useToast()
let detailRequest = 0
const detailInfoLoaded = ref(false)
const infoPending = ref(false)
const fullStory = ref(false)
const longStory = computed(() => selectedPlaceDescription.value.length > 220 || selectedPlaceDescription.value.split('\n').length > 5)

async function togglePlaceInfo() {
  detailDescriptionExpanded.value = !detailDescriptionExpanded.value
  fullStory.value = false
  const place = selectedPlace.value
  const request = detailRequest
  if (!detailDescriptionExpanded.value || !place || detailInfoLoaded.value || infoPending.value) return
  infoPending.value = true
  placeDetailError.value = null
  try {
    const detail = await placeApi.getPlace(place.provider, place.externalPlaceId, true)
    if (request !== detailRequest) return
    selectedPlace.value = detail
    detailInfoLoaded.value = true
  } catch {
    if (request === detailRequest) placeDetailError.value = '이용 정보를 불러오지 못했습니다. 다시 펼쳐 시도해주세요.'
  } finally {
    if (request === detailRequest) infoPending.value = false
  }
}

const RECENT_KEY = 'soomgil:recent-searches'
const RECENT_LIMIT = 8

const searchInput = ref<string>(typeof route.query.q === 'string' ? route.query.q : '')
const activeTab = ref<string>(typeof route.query.tab === 'string' ? route.query.tab : '전체')
const result = ref<UnifiedSearchResponse | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const recentSearches = ref<string[]>(loadRecentSearches())
const selectedPlace = ref<Place | null>(null)
const detailPhotoIndex = ref(0)
const detailDialog = ref<HTMLDialogElement>()
const brokenImages = ref(new Set<string>())
function markBroken(url: string) {
  brokenImages.value.add(url)
  if (detailPhotoIndex.value >= selectedPlaceImages.value.length) detailPhotoIndex.value = 0
}
const regions = [
  { name:'제주', image:'jeju', caption:'오름과 바닷길' },
  { name:'부산', image:'busan', caption:'해변과 도시의 야경' },
  { name:'경주', image:'gyeongju', caption:'고즈넉한 문화유산' },
  { name:'전주', image:'jeonju', caption:'한옥과 골목 산책' },
]
const detailDescriptionExpanded = ref(false)
const placeDetailLoading = ref(false)
const placeDetailError = ref<string | null>(null)
const placeReactionSubmitting = ref(false)
const selectedPlaceReaction = ref<SwipeAction | null>(null)
const placeReactionMessage = ref<string | null>(null)
const selectedStoryId = ref<string | null>(null)

const tabs = [
  { key: '전체', icon: 'search' },
  { key: '장소', icon: 'place' },
  { key: '여행', icon: 'luggage' },
  { key: '여행기', icon: 'auto_stories' },
  { key: '사용자', icon: 'group' },
] as const

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string').slice(0, RECENT_LIMIT) : []
  } catch {
    return []
  }
}

function persistRecentSearch(query: string) {
  const trimmed = query.trim()
  if (!trimmed) return
  const next = [trimmed, ...recentSearches.value.filter((v) => v !== trimmed)].slice(0, RECENT_LIMIT)
  recentSearches.value = next
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // ignore quota errors
  }
}

function removeRecentSearch(query: string) {
  recentSearches.value = recentSearches.value.filter((v) => v !== query)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentSearches.value))
  } catch {
    // ignore
  }
}

function clearRecentSearches() {
  recentSearches.value = []
  try {
    localStorage.removeItem(RECENT_KEY)
  } catch {
    // ignore
  }
}

const searchHeading = computed(() => queryFromUrl().trim() ? tr('“' + queryFromUrl().trim() + '” 검색 결과', 'Results for “' + queryFromUrl().trim() + '”') : tr('다음 여행을 찾아보세요', 'Find your next journey'))

const hasQuery = computed(() => !!queryFromUrl().trim())

const visibleTrips = computed(() => (activeTab.value === '전체' || activeTab.value === '여행') ? result.value?.trips ?? [] : [])
const visiblePlaces = computed(() => (activeTab.value === '전체' || activeTab.value === '장소') ? result.value?.places ?? [] : [])
const visiblePosts = computed(() => (activeTab.value === '전체' || activeTab.value === '여행기') ? result.value?.posts ?? [] : [])
const visibleUsers = computed(() => (activeTab.value === '전체' || activeTab.value === '사용자') ? result.value?.users ?? [] : [])
const searchStories = computed(() => (result.value?.posts ?? []).map(communityPostToStory))

// Whether the currently selected tab has anything to show. Drives the per-tab
// empty state so selecting a category with no matches shows "결과 없음" instead
// of a blank body (which is what made the search bar/layout feel inconsistent).
const hasVisibleResults = computed(() =>
  visibleTrips.value.length > 0 ||
  visiblePlaces.value.length > 0 ||
  visiblePosts.value.length > 0 ||
  visibleUsers.value.length > 0,
)

const emptyDescription = computed(() => {
  const q = result.value?.query ?? searchInput.value.trim()
  if (!q) return '다른 키워드로 다시 검색해 보세요.'
  if (activeTab.value === '전체') {
    return tr(`"${q}" 와(과) 일치하는 결과가 없습니다. 다른 키워드로 다시 검색해 보세요.`, `No results for "${q}". Try another keyword.`)
  }
  return tr(`"${q}" 에 대한 ${activeTab.value} 결과가 없습니다. 다른 카테고리를 선택하거나 다른 키워드로 검색해 보세요.`, `No results for "${q}" in this category. Try another category or keyword.`)
})

function queryFromUrl(): string {
  return typeof route.query.q === 'string' ? route.query.q : ''
}

let searchRequest = 0
async function runSearch(q: string) {
  const request = ++searchRequest
  const trimmed = q.trim()
  if (!trimmed) {
    loading.value = false
    result.value = null
    error.value = null
    return
  }
  loading.value = true
  error.value = null
  try {
    const data = await searchApi.unified(trimmed, activeTab.value === '전체' ? 4 : 10)
    if (request === searchRequest) result.value = data
  } catch (e) {
    if (request !== searchRequest) return
    const status = typeof e === 'object' && e !== null && 'response' in e
      ? (e as { response?: { status?: number } }).response?.status
      : undefined
    error.value = status === 401
      ? '검색하려면 먼저 로그인해 주세요.'
      : '검색 결과를 불러오지 못했습니다.'
  } finally {
    if (request === searchRequest) loading.value = false
  }
}

function scrollTopToSearch() {
  window.scrollTo({ top: 0 })
}

function submitSearch() {
  const q = searchInput.value.trim()
  if (!q) return
  persistRecentSearch(q)
  if (q === queryFromUrl()) {
    searchInput.value = q
    void runSearch(q)
    return
  }
  router.replace({ path: '/search', query: { q, tab: activeTab.value } })
  scrollTopToSearch()
}

function retryAcrossTabs() {
  if (activeTab.value !== '전체') return selectTab('전체')
  searchField.value?.focus()
  searchField.value?.select()
}

const searchField = ref<HTMLInputElement | null>(null)
function selectTab(tab: string) {
  activeTab.value = tab
  router.replace({ path:'/search', query:{q:queryFromUrl() || undefined, tab} })
  scrollTopToSearch()
}

function clearSearch() {
  searchInput.value = ''
  router.replace({path:'/search'})
}

function runRecentSearch(query: string) {
  searchInput.value = query
  submitSearch()
}

function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  try {
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value))
  } catch {
    return ''
  }
}

function gotoTrip(trip: TripSummary) {
  router.push({ path: `/trips/${trip.id}/route` })
}

async function openPlaceDetail(place: PlaceSearchSummary) {
  const request = ++detailRequest
  infoPending.value = false
  detailInfoLoaded.value=false
  detailPhotoIndex.value = 0
  detailDescriptionExpanded.value = false
  placeDetailLoading.value = true
  placeDetailError.value = null
  placeReactionSubmitting.value = false
  selectedPlaceReaction.value = null
  placeReactionMessage.value = null
  selectedPlace.value = {
    provider: place.provider,
    externalPlaceId: place.externalPlaceId,
    placeName: place.name,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    thumbnailUrl: place.thumbnailUrl,
    category: place.category,
    sourceStatus: place.sourceStatus,
  }
  void nextTick(() => detailDialog.value?.showModal?.())
  try {
    const [detail, reaction] = await Promise.all([
      placeApi.getPlace(place.provider, place.externalPlaceId, false),
      swipeApi.getReaction(place.provider, place.externalPlaceId),
    ])
    if (request !== detailRequest) return
    selectedPlace.value = detail
    selectedPlaceReaction.value = reaction
  } catch (err) {
    if (request !== detailRequest) return
    console.error('Failed to load place detail:', err)
    placeDetailError.value = '장소 상세 정보를 불러오지 못했습니다.'
  } finally {
    if (request === detailRequest) placeDetailLoading.value = false
  }
}

function closePlaceDetail() {
  detailDialog.value?.close?.()
  detailRequest++
  selectedPlace.value = null
  placeDetailError.value = null
  placeDetailLoading.value = false
  placeReactionSubmitting.value = false
  selectedPlaceReaction.value = null
  placeReactionMessage.value = null
}

async function reactToSelectedPlace(reaction: SwipeAction) {
  const place = selectedPlace.value
  if (!place || placeReactionSubmitting.value) return
  const request = detailRequest
  const previous = selectedPlaceReaction.value
  selectedPlaceReaction.value = reaction
  placeReactionSubmitting.value = true
  placeReactionMessage.value = null
  try {
    const result = await swipeApi.react(place.provider, place.externalPlaceId, reaction)
    swipeStore.applyExternalReaction(place.provider, place.externalPlaceId, result.reaction)
    if (request !== detailRequest) return
    selectedPlaceReaction.value = result.reaction
    placeReactionMessage.value = null
    if (reaction === 'SUPER_LIKE') toast.success('내 취향에 반영됐어요')
  } catch (err) {
    if (request !== detailRequest) return
    selectedPlaceReaction.value = previous
    console.error('Failed to react to place:', err)
    placeReactionMessage.value = '반응을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  } finally {
    if (request === detailRequest) placeReactionSubmitting.value = false
  }
}

function gotoPost(post: CommunityPostSummary) {
  selectedStoryId.value = post.id
}

function gotoUser(user: UserSearchResult) {
  router.push({ path: `/mypage/${user.id}` })
}

const selectedPlaceImages = computed(() => {
  if (!selectedPlace.value) return []
  return [selectedPlace.value.thumbnailUrl, ...(selectedPlace.value.photos ?? [])]
    .filter((url): url is string => Boolean(url))
    .filter((url, index, arr) => arr.indexOf(url) === index && !brokenImages.value.has(url))
})

const selectedPlaceDescription = computed(() => {
  const place = selectedPlace.value
  return place?.description?.trim() || place?.summary?.trim() || '아직 등록된 상세 소개가 없습니다.'
})

function parkingTypeLabel(type: ParkingType | null | undefined) {
  const labels: Record<ParkingType, string> = {
    FREE: '무료 주차',
    PAID: '유료 주차',
    MIXED: '부분 유료',
    NONE: '주차 없음',
    UNKNOWN: '정보 없음',
  }
  return labels[type ?? 'UNKNOWN']
}

const accessibilityItems: Array<{ flag: AccessibilityFlag; label: string; icon: string }> = [
  { flag: 'WHEELCHAIR', label: '휠체어', icon: 'accessible' },
  { flag: 'PET', label: '반려동물', icon: 'pets' },
  { flag: 'STROLLER', label: '유아차', icon: 'child_friendly' },
  { flag: 'DISABLED_TOILET', label: '장애인 화장실', icon: 'wc' },
  { flag: 'ELDERLY', label: '어르신', icon: 'elderly' },
]

function accessibilityClass(flag: AccessibilityFlag) {
  const accessibility = selectedPlace.value?.accessibility
  if (!accessibility) return 'unknown'
  if (accessibility.flags.includes(flag)) return 'available'
  if (accessibility.unavailableFlags.includes(flag)) return 'unavailable'
  return 'unknown'
}

function refreshCurrentSearch() {
  const q = searchInput.value.trim()
  if (q) void runSearch(q)
}

watch([queryFromUrl, () => route.query.tab], ([q, tab]) => {
  activeTab.value = tabs.find(item => item.key === tab)?.key ?? '전체'
  searchInput.value = q
  void runSearch(q)
}, { immediate:true })
</script>

<template>
  <AppShell immersive paper>
    <div class="search-page">
      <section class="search-head" :class="hasQuery ? 'results-head' : 'discover-head'" aria-label="여행지 검색">
        <div class="search-width">
          <div class="search-intro" :class="{ 'album-cover album-search': !hasQuery }">
            <div :class="{ 'album-cover album-search': hasQuery }">
              <div>
                <a v-if="!hasQuery" href="/home" @click.prevent="router.push('/home')"><span class="material-symbols-rounded" aria-hidden="true">arrow_back</span>홈으로</a>
                <h1>{{ searchHeading }}</h1>
                <p v-if="hasQuery">{{ tr('탭을 선택해 원하는 결과만 모아 보세요.', 'Choose a tab to narrow your results.') }}</p>
              </div>
            </div>
            <div class="explorer">
              <form class="finder" role="search" aria-label="통합 검색" @submit.prevent="submitSearch">
                <div class="finder-field">
                  <span class="material-symbols-rounded finder-icon" aria-hidden="true">search</span>
                  <input ref="searchField" v-model="searchInput" class="finder-input" type="search" placeholder="여행지, 내 여행, 여행기, 사용자 검색"
                    aria-label="검색어 입력" autocomplete="off" enterkeyhint="search" maxlength="200" />
                  <button v-if="searchInput" type="button" class="finder-clear" aria-label="검색어 지우기" @click="clearSearch">
                    <span class="material-symbols-rounded" aria-hidden="true">close</span>
                  </button>
                  <button type="submit" class="finder-submit" aria-label="검색"><span class="material-symbols-rounded" aria-hidden="true">search</span>검색</button>
                </div>
              </form>
              <div v-if="!hasQuery" class="keywords">
                <button v-for="word in ['바다','숲길','한옥','야경','카페']" :key="word" @click="runRecentSearch(word)">#{{ word }}</button>
              </div>
            </div>
          </div>
          <div class="filters">
            <div class="search-tabs" role="group" aria-label="검색 결과 필터">
              <button v-for="tab in tabs" :key="tab.key" type="button" class="search-tab"
                :class="{ active: activeTab === tab.key }" :aria-pressed="activeTab === tab.key"
                :aria-label="tab.key + ' 결과 보기'" @click="selectTab(tab.key)"><span class="material-symbols-rounded" aria-hidden="true">{{ tab.icon }}</span>{{ tab.key === '여행' ? '내 여행' : tab.key }}</button>
            </div>
          </div>
        </div>
      </section>
      <div class="search-content search-width">
        <section class="search-body">
          <LoadingState v-if="loading" />
          <ErrorState
            v-else-if="error"
            :message="error"
            @retry="runSearch(searchInput)"
          />
          <div v-else-if="!hasQuery" class="search-empty-panel">
            <div v-if="recentSearches.length > 0" class="search-recent">
              <div class="search-recent-head">
                <h3>최근 검색어</h3>
                <button type="button" class="search-recent-clear" @click="clearRecentSearches">전체 삭제</button>
              </div>
              <ul class="search-recent-list">
                <li v-for="item in recentSearches" :key="item">
                  <button type="button" class="search-recent-item" @click="runRecentSearch(item)">
                    <span class="material-symbols-rounded">history</span>
                    <span>{{ item }}</span>
                  </button>
                  <button type="button" class="search-recent-remove" :aria-label="`${item} 삭제`" @click="removeRecentSearch(item)">
                    <span class="material-symbols-rounded">close</span>
                  </button>
                </li>
              </ul>
            </div>
            <section class="search-section">
              <h2>어디로 떠나볼까요?</h2>
              <div class="search-grid">
                <button class="region" v-for="region in regions" :key="region.name" @click="runRecentSearch(region.name)">
                  <img :src="'/images/랜딩페이지/'+region.image+'.png'" alt="">
                  <span><strong>{{ region.name }}</strong>{{ region.caption }}</span>
                </button>
              </div>
            </section>
          </div>
          <EmptyState
            v-else-if="result && !hasVisibleResults"
            icon="search_off"
            title="검색 결과가 없어요"
            :description="emptyDescription"
            :action-label="activeTab === '전체' ? tr('다른 검색어 입력', 'Try another search') : tr('전체에서 다시 찾기', 'Search all')"
            @action="retryAcrossTabs"
          />
          <template v-else-if="result">
            <!-- Places -->
            <section v-if="visiblePlaces.length > 0" class="search-section" aria-label="장소 결과">
              <header class="search-section-head">
                <h2>
                  <span class="material-symbols-rounded search-section-icon">place</span>
                  장소
                  <span class="search-section-count">{{ visiblePlaces.length }}</span>
                </h2>
                <button type="button" class="search-more-btn" v-if="activeTab === '전체'" @click="selectTab('장소')">
                  더 보기
                  <span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
                </button>
              </header>
              <div class="search-grid">
                <button
                  v-for="place in visiblePlaces"
                  :key="`${place.provider}-${place.externalPlaceId}`"
                  type="button"
                  class="search-card search-card--place"
                  @click="openPlaceDetail(place)"
                >
                  <div class="search-card-thumb">
                    <img loading="lazy" v-if="place.thumbnailUrl && !brokenImages.has(place.thumbnailUrl)" @error="markBroken(place.thumbnailUrl)" :src="place.thumbnailUrl" :alt="place.name" />
                    <span v-else class="material-symbols-rounded">image</span>
                  </div>
                  <div class="search-card-body">
                    <span class="search-card-eyebrow">{{ place.category || '추천 장소' }}</span>
                    <h3 data-no-translate class="search-card-title">{{ place.name }}</h3>
                    <p data-no-translate v-if="place.address" class="search-card-meta">{{ place.address }}</p>
                  </div>
                </button>
              </div>
            </section>

            <!-- Trips -->
            <section v-if="visibleTrips.length > 0" class="search-section" aria-label="여행 결과">
              <header class="search-section-head">
                <h2>
                  <span class="material-symbols-rounded search-section-icon">luggage</span>
                  내 여행
                  <span class="search-section-count">{{ visibleTrips.length }}</span>
                </h2>
                <button type="button" class="search-more-btn" v-if="activeTab === '전체'" @click="selectTab('여행')">
                  더 보기
                  <span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
                </button>
              </header>
              <div class="search-grid">
                <button
                  v-for="trip in visibleTrips"
                  :key="trip.id"
                  type="button"
                  class="search-card search-card--trip"
                  @click="gotoTrip(trip)"
                >
                  <div class="search-card-thumb" :class="{ 'search-card-thumb--icon': !trip.coverImageUrl }">
                    <img loading="lazy" v-if="trip.coverImageUrl && !brokenImages.has(trip.coverImageUrl)" @error="markBroken(trip.coverImageUrl)" :src="trip.coverImageUrl" :alt="trip.title" />
                    <span v-else class="material-symbols-rounded">luggage</span>
                  </div>
                  <div class="search-card-body">
                    <span class="search-card-eyebrow">{{ trip.status === 'ARCHIVED' ? '완료된 여행' : '진행 중인 여행' }}</span>
                    <h3 data-no-translate class="search-card-title">{{ trip.title }}</h3>
                    <p class="search-card-meta">
                      <span v-if="trip.displayDestination">{{ trip.displayDestination }}</span>
                      <span v-if="trip.displayDestination && trip.createdAt">·</span>
                      <span v-if="trip.createdAt">{{ formatDate(trip.createdAt) }}</span>
                    </p>
                  </div>
                </button>
              </div>
            </section>

            <!-- Posts -->
            <section v-if="visiblePosts.length > 0" class="search-section" aria-label="여행기 결과">
              <header class="search-section-head">
                <h2>
                  <span class="material-symbols-rounded search-section-icon">auto_stories</span>
                  여행기
                  <span class="search-section-count">{{ visiblePosts.length }}</span>
                </h2>
                <button type="button" class="search-more-btn" v-if="activeTab === '전체'" @click="selectTab('여행기')">
                  더 보기
                  <span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
                </button>
              </header>
              <div class="search-grid">
                <button
                  v-for="post in visiblePosts"
                  :key="post.id"
                  type="button"
                  class="search-card search-card--post"
                  @click="gotoPost(post)"
                >
                  <div class="search-card-thumb">
                    <StoryCover :story="communityPostToStory(post)" />
                  </div>
                  <div class="search-card-body">
                    <span class="search-card-eyebrow">{{ formatUiText("좋아요 {0} · 댓글 {1}", "{0} likes · {1} comments", [post.likeCount, post.commentCount]) }}</span>
                    <h3 data-no-translate class="search-card-title">{{ post.title }}</h3>
                    <p data-no-translate v-if="post.summary" class="search-card-meta">{{ post.summary }}</p>
                    <p v-if="post.publishedBy" class="search-card-author">
                      <span class="avatar" :style="{ width: '20px', height: '20px', fontSize: '9px' }">{{ post.publishedBy.displayName.charAt(0) }}</span>
                      {{ post.publishedBy.displayName }}
                    </p>
                  </div>
                </button>
              </div>
            </section>

            <!-- Users -->
            <section v-if="visibleUsers.length > 0" class="search-section" aria-label="사용자 결과">
              <header class="search-section-head">
                <h2>
                  <span class="material-symbols-rounded search-section-icon">group</span>
                  사용자
                  <span class="search-section-count">{{ visibleUsers.length }}</span>
                </h2>
                <button type="button" class="search-more-btn" v-if="activeTab === '전체'" @click="selectTab('사용자')">
                  더 보기
                  <span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
                </button>
              </header>
              <div class="search-grid search-grid--users">
                <button
                  v-for="user in visibleUsers"
                  :key="user.id"
                  type="button"
                  class="search-card search-card--user"
                  @click="gotoUser(user)"
                >
                  <div class="search-card-thumb search-card-thumb--avatar">
                    <ProfileImage :src="user.profileImageUrl" :name="user.displayName" />
                  </div>
                  <div class="search-card-body">
                    <h3 data-no-translate class="search-card-title">{{ user.displayName }}</h3>
                    <p class="search-card-meta">{{ formatUiText("팔로워 {0}명", "{0} followers", [user.followerCount]) }}</p>
                  </div>
                </button>
              </div>
            </section>
          </template>
        </section>
      </div>
    </div>

    <Teleport to="body">
      <dialog ref="detailDialog"
        v-if="selectedPlace"
        class="place-detail-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="`${selectedPlace.placeName} 상세 정보`"
        @cancel.prevent="closePlaceDetail" @click.self="closePlaceDetail"
      >
        <article class="place-detail-dialog" :class="{ 'is-expanded': detailDescriptionExpanded }">
          <button class="place-detail-close" type="button" aria-label="닫기" @click="closePlaceDetail">
            <span class="material-symbols-rounded">close</span>
          </button>

          <div class="place-detail-media">
            <span v-if="selectedPlaceImages[detailPhotoIndex]" class="photo-back" aria-hidden="true"><img :src="selectedPlaceImages[detailPhotoIndex]" alt="" /></span>
            <img
              v-if="selectedPlaceImages[detailPhotoIndex]"
              :src="selectedPlaceImages[detailPhotoIndex]"
              :key="selectedPlaceImages[detailPhotoIndex]" @error="markBroken(($event.target as HTMLImageElement).getAttribute('src')!)"
              :alt="selectedPlace.placeName"
            />
            <div v-else class="place-detail-media-placeholder">
              <span class="material-symbols-rounded">landscape</span>
            </div>
            <section
              v-if="selectedPlaceImages.length > 1"
              class="place-detail-section"
              aria-label="장소 사진"
            >

              <div class="place-detail-gallery">
                <span class="photo-count">{{ detailPhotoIndex + 1 }} / {{ selectedPlaceImages.length }}</span>
                <button v-for="(image, idx) in selectedPlaceImages" :key="image" type="button" class="place-detail-thumbnail" :aria-label="`${idx + 1}번째 사진 보기`" :aria-pressed="detailPhotoIndex === idx" @click="detailPhotoIndex = idx">
                  <img :src="image" :alt="`${selectedPlace.placeName} 사진 ${idx + 1}`" loading="lazy" />
                </button>
              </div>
            </section>

          </div>

          <div class="place-detail-content">
            <div class="place-detail-heading">
              <span v-if="selectedPlace.category" class="category">{{ selectedPlace.category }}</span>
              <h2 class="place-detail-name" data-no-translate>{{ selectedPlace.placeName }}</h2>
              <p v-if="selectedPlace.address" class="place-detail-address" data-no-translate>
                <span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ selectedPlace.address }}
              </p>
              <div class="place-detail-media-reactions" aria-label="장소 취향 반응">
                <button
                  type="button"
                  class="place-detail-reaction-btn place-detail-reaction-btn--super"
                  :class="{ active: selectedPlaceReaction === 'SUPER_LIKE' }"
                  :aria-pressed="selectedPlaceReaction === 'SUPER_LIKE'"
                  :disabled="placeReactionSubmitting || placeDetailLoading"
                  aria-label="가고 싶어요"
                  title="가고 싶어요"
                  @click="reactToSelectedPlace('SUPER_LIKE')"
                >
                  <span class="material-symbols-rounded" aria-hidden="true">star</span><span>가고 싶어요</span>
                </button>
                <button
                  type="button"
                  class="place-detail-reaction-btn place-detail-reaction-btn--like"
                  :class="{ active: selectedPlaceReaction === 'LIKE' }"
                  :aria-pressed="selectedPlaceReaction === 'LIKE'"
                  :disabled="placeReactionSubmitting || placeDetailLoading"
                  aria-label="좋아요"
                  title="좋아요"
                  @click="reactToSelectedPlace('LIKE')"
                >
                  <span class="material-symbols-rounded" aria-hidden="true">favorite</span><span>좋아요</span>
                </button>
                <button
                  type="button"
                  class="place-detail-reaction-btn place-detail-reaction-btn--nope"
                  :class="{ active: selectedPlaceReaction === 'NOPE' }"
                  :aria-pressed="selectedPlaceReaction === 'NOPE'"
                  :disabled="placeReactionSubmitting || placeDetailLoading"
                  aria-label="싫어요"
                  title="싫어요"
                  @click="reactToSelectedPlace('NOPE')"
                >
                  <span class="material-symbols-rounded" aria-hidden="true">close</span><span>싫어요</span>
                </button>

              </div>
            </div>
            <p v-if="placeReactionMessage" class="place-reaction-feedback" role="status">{{ placeReactionMessage }}</p>
            <button :disabled="placeDetailLoading" class="place-detail-summary-toggle" type="button"
              :aria-expanded="detailDescriptionExpanded" aria-controls="place-detail-expanded" @click="togglePlaceInfo">
              <span class="place-detail-toggle-label">
                {{ detailDescriptionExpanded ? '장소 정보 접기' : '장소 정보 더 보기' }}
                <span class="material-symbols-rounded" aria-hidden="true">expand_more</span>
              </span>
            </button>
            <div id="place-detail-expanded" class="place-detail-expanded">
              <p v-if="detailDescriptionExpanded || selectedPlace.description || selectedPlace.summary"
                id="place-detail-description"
                :class="detailDescriptionExpanded ? ['place-detail-description', { shortened: longStory && !fullStory }] : 'place-preview'">{{ selectedPlaceDescription }}</p>
              <div v-if="detailDescriptionExpanded" class="place-extra">
                <button v-if="longStory" class="read-story" aria-controls="place-detail-description" :aria-expanded="fullStory" @click="fullStory = !fullStory">{{ fullStory ? '소개 접기' : '소개 전문 읽기' }}</button>
                <div v-if="selectedPlace.tags?.length" class="place-detail-tags">
                  <span v-for="tag in selectedPlace.tags" :key="tag">#{{ tag }}</span>
                </div>
                <h3 class="info-title">이용 정보</h3>
                <div v-if="infoPending" class="place-detail-state" role="status">
                  <span class="material-symbols-rounded">progress_activity</span>
                  상세 정보를 불러오는 중입니다.
                </div>
                <div v-else-if="placeDetailError" class="place-detail-state place-detail-state--error" role="alert">
                  <span class="material-symbols-rounded">error</span>
                  {{ placeDetailError }}
                </div>

                <template v-else>
                  <section class="place-detail-info-grid" aria-label="이용 정보">
                    <div class="place-detail-info-card">
                      <span class="material-symbols-rounded">schedule</span>
                      <small>운영 시간</small>
                      <strong>{{ selectedPlace.accessibility?.openingHours || '-' }}</strong>
                    </div>
                    <div class="place-detail-info-card">
                      <span class="material-symbols-rounded">event_busy</span>
                      <small>휴무일</small>
                      <strong>{{ selectedPlace.accessibility?.closedDays || '-' }}</strong>
                    </div>
                    <div class="place-detail-info-card">
                      <span class="material-symbols-rounded">local_parking</span>
                      <small>주차</small>
                      <strong>{{ parkingTypeLabel(selectedPlace.accessibility?.parkingType) }}</strong>
                    </div>
                    <div class="place-detail-info-card">
                      <span class="material-symbols-rounded">call</span>
                      <small>문의</small>
                      <strong>{{ selectedPlace.contact || '-' }}</strong>
                    </div>
                  </section>

                  <section class="place-detail-section">
                    <h3>접근성</h3>
                    <div class="place-detail-accessibility">
                      <span
                        v-for="item in accessibilityItems"
                        :key="item.flag"
                        class="place-detail-accessibility-pill"
                        :class="accessibilityClass(item.flag)"
                      >
                        <span class="material-symbols-rounded">{{ item.icon }}</span>
                        {{ item.label }} · {{ accessibilityClass(item.flag) === 'available' ? '가능' : accessibilityClass(item.flag) === 'unavailable' ? '불가' : '미확인' }}
                      </span>
                    </div>
                  </section>
                </template>
              </div>
            </div>
          </div>
        </article>
      </dialog>
    </Teleport>

    <StoryDetailOverlay
      v-if="selectedStoryId"
      :stories="searchStories"
      :initial-story-id="selectedStoryId"
      @close="selectedStoryId = null"
      @changed="refreshCurrentSearch"
    />
  </AppShell>
</template>

<style scoped src="@/styles/search-discovery.css"></style>
