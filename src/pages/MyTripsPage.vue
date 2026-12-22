<script setup lang="ts">
import { formatUiText } from '@/i18n/ui-localizer'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import LegalRegionCombobox from '@/components/trip/LegalRegionCombobox.vue'
import TripDateRangeDialog from '@/components/trip/TripDateRangeDialog.vue'
import TripSettingsModal from '@/components/trip/TripSettingsModal.vue'
import { useModal } from '@/composables/useModal'
import { useTripStore } from '@/stores/trip.store'
import { geoApi } from '@/api/geo.api'
import { itineraryApi } from '@/api/itinerary.api'
import { tripApi } from '@/api/trip.api'
import type { TripDetailMember, TripSummary } from '@/types/trip'
import type { LegalRegion } from '@/types/geo'

const router = useRouter()
const route = useRoute()
const tripStore = useTripStore()
const createModal = useModal()
type TripFilter = 'all' | 'upcoming' | 'past' | 'undecided'
const activeFilter = ref<TripFilter>('all')
const searchQuery = ref('')
const currentPage = ref(1)
const collectingTrips = ref(false)
let tripLoadSequence = 0
const newTitle = ref('')
const newDestination = ref('')
const selectedRegion = ref<LegalRegion | null>(null)
const newStartDate = ref('')
const newEndDate = ref('')
const periodExpanded = ref(false)
const periodButton = ref<HTMLButtonElement>()

function foldPeriod() {
  periodExpanded.value = false
  periodButton.value?.focus({ preventScroll: true })
}

function revealCalendar(el: Element) {
  const fields = el.closest('.trip-fields')
  const button = periodButton.value
  if (!fields || !button || !periodExpanded.value) return
  const bounds = fields.getBoundingClientRect()
  const offset = Math.min(button.getBoundingClientRect().top - bounds.top - 8,
    el.getBoundingClientRect().bottom - bounds.bottom + 12)
  if (offset > 0) fields.scrollTop += offset
}
const createError = ref('')
const activeSettingsTrip = ref<TripSummary | null>(null)
const defaultSettingsTab = ref<'tab-settings' | 'tab-members'>('tab-settings')
const failedCoverImages = ref<Set<string>>(new Set())
const membersByTrip = ref<Record<string, TripDetailMember[]>>({})
const failedMemberImages = ref(new Set<string>())
const pendingMembers = new Set<string>()

const requestedIntent = computed(() => typeof route.query.intent === 'string' ? route.query.intent : null)
const intentMessage = computed(() => requestedIntent.value === 'invite' || requestedIntent.value === 'share'
  ? '초대할 여행의 설정 버튼을 눌러 멤버 관리 탭에서 초대 링크를 만들거나 공유하세요.'
  : null)

const createDayCount = computed(() => {
  if (!newStartDate.value || !newEndDate.value) return 0
  const start = parseDateInput(newStartDate.value)
  const end = parseDateInput(newEndDate.value)
  if (!start || !end || end < start) return 0
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1
})

function parseDateInput(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

function formatDateInput(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function applyCreateDateRange(start: string, end: string) {
  newStartDate.value = start
  newEndDate.value = end
  createError.value = ''
  foldPeriod()
}

async function openCreateModalFromRoute() {
  const title = typeof route.query.title === 'string' ? route.query.title.trim().slice(0, 160) : ''
  const destination = typeof route.query.destination === 'string' ? route.query.destination.trim() : ''
  newTitle.value = title
  newDestination.value = destination
  createModal.open()
  if (!destination) return

  try {
    const result = await geoApi.searchLegalRegions({ q: destination, isActive: true, page: 0, size: 20 })
    selectedRegion.value = result.items.find((region) => region.fullName === destination || region.name === destination)
      ?? result.items.find((region) => region.level === 'SIDO')
      ?? result.items[0]
      ?? null
    if (selectedRegion.value) newDestination.value = selectedRegion.value.fullName
  } catch {
    // 지역명은 유지하고 사용자가 콤보박스에서 다시 선택할 수 있게 한다.
  }
}

const filters: { label: string; value: TripFilter }[] = [
  { label: '전체', value: 'all' },
  { label: '진행 중', value: 'upcoming' },
  { label: '지난 여행', value: 'past' },
  { label: '미정', value: 'undecided' },
]

function isAutoArchived(trip: TripSummary): boolean {
  if (trip.status !== 'ACTIVE') return false
  if (!trip.endDate) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const end = new Date(trip.endDate)
  end.setHours(0, 0, 0, 0)
  return end < today
}

function effectiveStatus(trip: TripSummary): TripSummary['status'] {
  return isAutoArchived(trip) ? 'ARCHIVED' : trip.status
}

const filteredTrips = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()

  return tripStore.trips.filter((trip) => {
    const status = effectiveStatus(trip)
    const matchesStatus =
      activeFilter.value === 'all' ||
      (activeFilter.value === 'upcoming' && status === 'ACTIVE' && Boolean(trip.startDate && trip.endDate)) ||
      (activeFilter.value === 'undecided' && status === 'ACTIVE' && (!trip.startDate || !trip.endDate)) ||
      (activeFilter.value === 'past' && status === 'ARCHIVED')
    const matchesQuery =
      !query ||
      trip.title.toLowerCase().includes(query) ||
      trip.displayDestination?.toLowerCase().includes(query)

    return matchesStatus && matchesQuery
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredTrips.value.length / 9)))
const paginatedTrips = computed(() => filteredTrips.value.slice((currentPage.value - 1) * 9, currentPage.value * 9))
const pageNumbers = computed(() => {
  const start = Math.max(1, Math.min(currentPage.value - 2, totalPages.value - 4))
  return Array.from({ length: Math.min(5, totalPages.value) }, (_, index) => start + index)
})
watch(searchQuery, () => { currentPage.value = 1 })
watch(totalPages, count => { currentPage.value = Math.min(currentPage.value, count) })
watch(() => paginatedTrips.value.map(trip => trip.id), async (ids) => {
  const queue = ids.filter(id => !(id in membersByTrip.value) && !pendingMembers.has(id))
  queue.forEach(id => pendingMembers.add(id))
  // 목록의 멤버 조회는 최대 4개씩 실행한다.
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      const id = queue.shift()!
      try { membersByTrip.value[id] = (await tripApi.getMembers(id)).filter(member => member.status === 'ACTIVE') }
      catch { /* 조회 실패를 동행자 0명으로 표시하지 않는다. */ }
      finally { pendingMembers.delete(id) }
    }
  }))
}, { immediate: true })

const emptyMessage = computed(() => {
  if (searchQuery.value.trim()) return '검색 조건에 맞는 여행이 없습니다.'
  if (activeFilter.value === 'upcoming') return '진행 중인 여행이 없습니다.'
  if (activeFilter.value === 'past') return '지난 여행이 없습니다.'
  if (activeFilter.value === 'undecided') return '일정이 미정인 여행이 없습니다.'
  return '아직 만든 여행이 없습니다.'
})

function statusLabel(trip: TripSummary) {
  const status = effectiveStatus(trip)
  if (status === 'ARCHIVED') return '지난 여행'
  if (!trip.startDate || !trip.endDate) return '미정'
  if (status === 'DELETED') return '삭제됨'
  if (!trip.startDate || !trip.endDate) return '미정'
  return '진행 중'
}

function goTripDetail(tripId: string) {
  router.push({ name: 'Route', params: { tripId } })
}

/** 방장 전용. 투표 화면은 세션 유무에 따라 시작 설정·진행·결과를 스스로 보여준다. */
function goTripVote(tripId: string) {
  router.push({ name: 'Route', params: { tripId }, query: { vote: '1' } })
}

function getTripStatus(trip: TripSummary): string {
  const status = effectiveStatus(trip)
  if (status === 'ARCHIVED') return '지난 여행'
  if (status === 'DELETED') return '삭제됨'
  if (!trip.startDate || !trip.endDate) return '미정'
  return '진행 중'
}

function getDestinationLabel(trip: TripSummary): string {
  return trip.displayDestination?.trim() || '목적지 미정'
}

function hasUsableCover(trip: TripSummary) {
  return Boolean(trip.coverImageUrl) && !failedCoverImages.value.has(trip.id)
}

function handleCoverError(tripId: string) {
  failedCoverImages.value = new Set([...failedCoverImages.value, tripId])
}

function getStatusCls(trip: TripSummary): string {
  const status = effectiveStatus(trip)
  if (status === 'ARCHIVED') return 'is-past'
  if (status === 'ACTIVE') return 'is-active'
  return ''
}

function formatTripDate(value: string | null | undefined): string {
  if (!value) return '미정'
  return value.replace(/-/g, '.')
}

function formatTripPeriod(trip: TripSummary): string {
  if (!trip.startDate && !trip.endDate) return '여행 기간 미정'
  if (trip.startDate && trip.endDate) return `${formatTripDate(trip.startDate)} - ${formatTripDate(trip.endDate)}`
  return formatTripDate(trip.startDate ?? trip.endDate)
}

async function loadTrips() {
  const sequence = ++tripLoadSequence
  currentPage.value = 1
  collectingTrips.value = true
  const status = undefined

  try {
    await tripStore.fetchTrips({ page: 0, size: 20, status, sort: ['createdAt,desc'] })
    // 서버 검색이 없는 목록 API이므로 모든 페이지를 모아 검색한 뒤 9개씩 표시한다.
    while (sequence === tripLoadSequence && tripStore.hasMoreTrips && tripStore.page) {
      const previousPage = tripStore.page.page
      await tripStore.fetchNextPage()
      if (tripStore.loadMoreError || tripStore.page.page === previousPage) break
    }
  } catch { /* store의 오류 상태로 재시도를 제공한다. */ }
  finally { if (sequence === tripLoadSequence) collectingTrips.value = false }
}

function openTripSettings(trip: TripSummary) {
  activeSettingsTrip.value = trip
  defaultSettingsTab.value = 'tab-settings'
}

function closeTripSettings() {
  activeSettingsTrip.value = null
}

async function createInitialItinerary(tripId: string, baseVersion: number) {
  const start = parseDateInput(newStartDate.value)
  if (!start) throw new Error('INVALID_START_DATE')

  let version = baseVersion
  for (let index = 0; index < createDayCount.value; index += 1) {
    const response = await itineraryApi.createDay(tripId, {
      baseVersion: version,
      groupType: 'DAY',
      dayNumber: index + 1,
      date: formatDateInput(addDays(start, index)),
      sortOrder: index + 1,
    })
    version = response.itineraryVersion
  }

  await itineraryApi.createDay(tripId, {
    baseVersion: version,
    groupType: 'UNSCHEDULED',
    sortOrder: createDayCount.value + 1,
  })
}

async function handleCreateTrip() {
  const title = newTitle.value.trim()
  if (!title) {
    createError.value = '여행 이름을 입력해 주세요.'
    return
  }

  // 지역이 없으면 추천도 투표도 동작하지 않으므로 검색 결과에서 고른 지역을 필수로 받는다.
  if (!selectedRegion.value) {
    createError.value = '지역을 검색해서 선택해 주세요. 여행 지역이 있어야 추천과 투표가 동작합니다.'
    return
  }

  if (!newStartDate.value || !newEndDate.value) {
    createError.value = '여행 시작일과 종료일을 선택해 주세요.'
    return
  }

  if (createDayCount.value === 0) {
    createError.value = '종료 날짜는 시작 날짜 이후로 선택해 주세요.'
    return
  }

  createError.value = ''
  try {
    const created = await tripStore.createTrip({
      title,
      displayDestination: newDestination.value.trim() || undefined,
      legalRegionCodes: [selectedRegion.value.code],
      startDate: newStartDate.value,
      endDate: newEndDate.value,
    })

    await createInitialItinerary(created.id, created.itineraryVersion)
    if (activeFilter.value === 'past' || activeFilter.value === 'undecided') activeFilter.value = 'upcoming'
    resetForm()
    createModal.close()
    if (requestedIntent.value === 'route' || requestedIntent.value === 'ai') {
      await router.replace({ name: 'Route', params: { tripId: created.id }, ...(requestedIntent.value === 'ai' ? { query: { panel: 'ai' } } : {}) })
    } else {
      await router.push({ name: 'Route', params: { tripId: created.id } })
    }
  } catch {
    createError.value = '여행의 초기 설정을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
}

function resetForm() {
  newTitle.value = ''
  newDestination.value = ''
  selectedRegion.value = null
  newStartDate.value = ''
  newEndDate.value = ''
  periodExpanded.value = false
  createError.value = ''
}

function closeCreateModal() {
  resetForm()
  createModal.close()
}

onMounted(() => {
  void loadTrips()
  if (route.query.create === '1') void openCreateModalFromRoute()
})
watch(activeFilter, loadTrips)
</script>

<template>
  <div class="app-shell travel-paper">

    <main>
      <section class="journey-cover" aria-labelledby="journey-title">
        <img src="@/assets/backgrounds/trips-scene.webp" alt="" fetchpriority="high" />
        <div class="journey-intro">
          <h1 id="journey-title">내 여행</h1>
          <p>가고 싶은 곳을 모으고, 함께 떠날 일정을 짜보세요.</p>
        </div>
      </section>
      <section class="my-trips-dashboard">
        <p v-if="intentMessage" class="trip-intent-guide" role="status"><span class="material-symbols-rounded">info</span>{{ intentMessage }}</p>

        <div class="trip-dashboard-layout">
          <div class="trip-dashboard-main">
            <section class="trip-list-section">
              <div class="trip-list-head">
                <div>
                  <h2>여행 목록</h2>
                </div>
                <div class="trip-toolbar">
                  <div class="trip-tabs" aria-label="여행 필터">
                    <button
                      v-for="filter in filters"
                      :key="filter.value"
                      :class="{ active: activeFilter === filter.value }"
                      type="button"
                      :aria-pressed="activeFilter === filter.value"
                      @click="activeFilter = filter.value"
                    >
                      {{ filter.label }}
                    </button>
                  </div>
                  <div class="trip-search-actions">
                    <button class="btn primary trip-create-button" type="button" @click="createModal.open"><span class="material-symbols-rounded" aria-hidden="true">add</span>새 여행 만들기</button>
                    <label class="trip-query">
                      <span class="material-symbols-rounded" aria-hidden="true">search</span>
                      <input id="trip-search-input" v-model="searchQuery" aria-label="여행 검색" type="search" placeholder="여행명 또는 목적지 검색" />
                    </label>
                  </div>
                </div>
              </div>

              <LoadingState v-if="tripStore.loading || collectingTrips" />
              <ErrorState
                v-else-if="tripStore.error"
                :message="tripStore.error"
                @retry="loadTrips"
              />
              <EmptyState
                v-else-if="filteredTrips.length === 0"
                icon="luggage"
                :message="emptyMessage"
              />
              <div v-else class="trip-view-panel active">
                <div class="my-trips-timeline-wrapper">
                  <div class="my-trips-timeline">
                    <article
                      v-for="trip in paginatedTrips"
                      :key="trip.id"
                      class="timeline-card"
                      :class="[getStatusCls(trip), { 'has-actions': true }]"
                      tabindex="0"
                      role="button"
                      @click="goTripDetail(trip.id)"
                      @keydown.enter.self="goTripDetail(trip.id)"
                      @keydown.space.self.prevent="goTripDetail(trip.id)"
                    >
                      <div class="timeline-card-header">
                        <div class="timeline-card-badges">
                          <span class="timeline-card-status-badge" :class="getTripStatus(trip) === '미정' ? 'is-undated' : getStatusCls(trip)">{{ getTripStatus(trip) }}</span>
                          <span class="timeline-card-role">{{ trip.myRole === 'OWNER' ? '방장' : '멤버' }}</span>
                        </div>
                      </div>
                      <div class="timeline-card-body">
                        <div
                          class="timeline-card-avatar-wrapper"
                          :class="{ 'timeline-card-avatar-wrapper--placeholder': !hasUsableCover(trip) }"
                        >
                          <img
                            v-if="hasUsableCover(trip)"
                            :src="trip.coverImageUrl!"
                            alt=""
                            @error="handleCoverError(trip.id)"
                          >
                          <div v-else class="trip-ticket" aria-hidden="true">
                            <span class="material-symbols-rounded">{{ trip.startDate ? 'flight_takeoff' : 'explore' }}</span>
                            <strong>{{ getDestinationLabel(trip) }}</strong>
                          </div>
                        </div>
                        <div class="timeline-card-info">
                          <h3 data-no-translate class="timeline-card-title">{{ trip.title }}</h3>
                          <p class="timeline-card-destination"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ getDestinationLabel(trip) }}</p>
                          <p class="timeline-card-date">
                            <span class="material-symbols-rounded">calendar_month</span>
                            <span>{{ formatTripPeriod(trip) }}</span>
                          </p>
                        </div>
                      </div>
                      <div class="timeline-card-actions">
                        <div class="trip-members" :aria-label="membersByTrip[trip.id] ? `동행자 ${membersByTrip[trip.id]!.length}명` : '동행자 정보를 불러오지 못했거나 불러오는 중'">
                          <span v-for="member in (membersByTrip[trip.id] || []).slice(0, 3)" :key="member.id" class="trip-member-avatar" :title="member.user.displayName">
                            <img v-if="member.user.profileImageUrl && !failedMemberImages.has(member.id)" :src="member.user.profileImageUrl" :alt="member.user.displayName" @error="failedMemberImages.add(member.id)">
                            <span v-else class="material-symbols-rounded" role="img" :aria-label="member.user.displayName">person</span>
                          </span>
                          <span v-if="(membersByTrip[trip.id]?.length || 0) > 3" class="trip-member-overflow">+{{ membersByTrip[trip.id]!.length - 3 }}</span>
                          <span v-if="!membersByTrip[trip.id]" class="material-symbols-rounded" aria-hidden="true">group</span>
                        </div>
                        <button
                          v-if="trip.myRole === 'OWNER'"
                          class="timeline-card-vote"
                          type="button"
                          @click.stop="goTripVote(trip.id)"
                        >
                          <span class="material-symbols-rounded" aria-hidden="true">how_to_vote</span>
                          <span>투표</span>
                        </button>
                        <button class="trip-options" type="button" :aria-label="`${trip.title} 옵션`" title="여행 설정 · 멤버 관리" @click.stop="openTripSettings(trip)"><span class="material-symbols-rounded" aria-hidden="true">settings</span></button>
                      </div>
                    </article>
                  </div>
                </div>
              </div>

              <p v-if="tripStore.loadMoreError" role="alert">일부 여행을 불러오지 못했습니다. <button type="button" @click="loadTrips">다시 시도</button></p>
              <nav v-if="totalPages > 1 && !tripStore.loading && !collectingTrips" class="trip-pagination" aria-label="여행 목록 페이지">
                <button type="button" :disabled="currentPage === 1" @click="currentPage--">이전</button>
                <button v-for="page in pageNumbers" :key="page" type="button" :aria-current="page === currentPage ? 'page' : undefined" :aria-label="`${page}페이지`" @click="currentPage = page">{{ page }}</button>
                <button type="button" :disabled="currentPage === totalPages" @click="currentPage++">다음</button>
              </nav>
            </section>
          </div>
        </div>
      </section>
    </main>

    <div
      class="modal-overlay trip-create-modal"
      :class="{ show: createModal.isOpen.value }"
      :aria-hidden="!createModal.isOpen.value"
    >
      <div class="modal-card trip-create-card" role="dialog" aria-modal="true" aria-labelledby="trip-create-title">
        <div class="modal-header">
          <div>
            <span class="material-symbols-rounded trip-stamp" aria-hidden="true">luggage</span>
            <h3 id="trip-create-title">새 여행 만들기</h3>
            <p class="trip-create-intro">여행을 만들면 지도에서 바로 일정을 짤 수 있어요.</p>
          </div>
          <button class="icon-btn" type="button" aria-label="닫기" @click="closeCreateModal">
            <span class="material-symbols-rounded">close</span>
          </button>
        </div>
        <form class="trip-create-form" @submit.prevent="handleCreateTrip">
          <div class="trip-fields">
            <label class="form-label">
              <span class="form-label-text">여행 이름</span>
              <input v-model="newTitle" class="field" type="text" name="title" placeholder="예: 친구들과 부산 바다 여행" maxlength="160" required>
            </label>
            <div class="form-label">
              <label class="form-label-text" for="trip-create-destination">여행 지역</label>
              <LegalRegionCombobox
                id="trip-create-destination"
                v-model="newDestination"
                name="displayDestination"
                placeholder="예: 부산광역시, 제주시"
                @select="selectedRegion = $event"
              />
              <p class="trip-create-hint">검색 결과에서 지역을 선택하면 주변 여행지를 추천해 드려요.</p>
            </div>

            <div class="form-label">
              <span class="form-label-text">여행 기간</span>
              <button ref="periodButton" type="button" class="trip-period-card" data-testid="trip-create-period-card"
                :aria-expanded="periodExpanded" aria-controls="trip-period-calendar"
                @click="periodExpanded = !periodExpanded" @keydown.esc.stop="foldPeriod">
                <span class="material-symbols-rounded" aria-hidden="true">calendar_month</span>
                <span class="period-card-copy">
                  <strong>{{ newStartDate ? `${newStartDate} → ${newEndDate || newStartDate}` : '출발일과 도착일을 선택하세요' }}</strong>
                  <small v-if="createDayCount">{{ formatUiText('총 {0}일 여행', '{0}-day trip', [createDayCount]) }}</small>
                </span>
                <span class="material-symbols-rounded" aria-hidden="true">expand_more</span>
              </button>
              <Transition name="calendar-fold" @after-enter="revealCalendar">
                <div v-if="periodExpanded" id="trip-period-calendar" class="period-calendar">
                  <TripDateRangeDialog inline :start="newStartDate" :end="newEndDate"
                    @apply="applyCreateDateRange" @close="foldPeriod" />
                </div>
              </Transition>
            </div>
            <p v-if="createError" class="trip-create-error" aria-live="polite">{{ createError }}</p>
          </div>
          <div class="trip-create-actions">
            <button class="btn ghost" type="button" @click="closeCreateModal">취소</button>
            <button class="btn primary" type="submit" :disabled="tripStore.creating || !selectedRegion">
              {{ tripStore.creating ? '여행 준비 중...' : '여행 만들기' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 여행 설정/접근 모달 통합 -->
    <TripSettingsModal
      :open="!!activeSettingsTrip"
      :trip="activeSettingsTrip"
      :default-tab="defaultSettingsTab"
      @close="closeTripSettings"
      @saved="loadTrips"
      @deleted="loadTrips"
    />
  </div>
</template>

<style scoped src="../styles/travel-page-actions.css"></style>
<style scoped src="../styles/my-trips.css"></style>
