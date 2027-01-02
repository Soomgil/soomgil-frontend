import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MyTripsPage from './MyTripsPage.vue'
import TripDateRangeDialog from '@/components/trip/TripDateRangeDialog.vue'
import type { TripSummary } from '@/types/trip'

const geo = vi.hoisted(() => ({ searchLegalRegions: vi.fn() }))
const routing = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), query: {} as Record<string, string> }))
const itinerary = vi.hoisted(() => ({ createDay: vi.fn() }))
const tripApiMock = vi.hoisted(() => ({ createInvite: vi.fn(), getMembers: vi.fn().mockResolvedValue([]) }))
const users = vi.hoisted(() => ({ searchUsers: vi.fn() }))

const trip = {
  id: 'trip-1',
  title: '새 부산 여행',
  displayDestination: '부산광역시',
  status: 'ACTIVE' as const,
  myRole: 'OWNER' as const,
  itineraryVersion: 0,
  createdAt: '2026-06-20T00:00:00Z',
}

const store = vi.hoisted(() => ({
  trips: [] as TripSummary[],
  loading: false,
  error: null as string | null,
  creating: false,
  loadingMore: false,
  loadMoreError: null as string | null,
  hasMoreTrips: false,
  fetchTrips: vi.fn().mockResolvedValue(undefined),
  fetchNextPage: vi.fn().mockResolvedValue(undefined),
  createTrip: vi.fn(),
}))

vi.mock('@/stores/trip.store', () => ({ useTripStore: () => store }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: () => ({ user: { id: 'owner-1', displayName: '김숨길' } }),
}))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: routing.push, replace: routing.replace }),
  useRoute: () => ({ query: routing.query }),
}))
vi.mock('@/api/geo.api', () => ({ geoApi: geo }))
vi.mock('@/api/itinerary.api', () => ({ itineraryApi: itinerary }))
vi.mock('@/api/trip.api', () => ({ tripApi: tripApiMock }))
vi.mock('@/api/user.api', () => ({ userApi: users }))

describe('MyTripsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routing.query = {}
    store.trips = []
    store.loading = false
    store.error = null
    store.loadingMore = false
    store.loadMoreError = null
    store.hasMoreTrips = false
    store.createTrip.mockResolvedValue(trip)
    itinerary.createDay.mockImplementation((_tripId: string, request: { baseVersion: number }) => Promise.resolve({
      itineraryVersion: request.baseVersion + 1,
    }))
    tripApiMock.createInvite.mockResolvedValue({})
    users.searchUsers.mockResolvedValue({
      items: [],
      page: { page: 0, size: 8, totalElements: 0, totalPages: 0, sort: [] },
    })
    geo.searchLegalRegions.mockResolvedValue({
      items: [],
      page: { page: 0, size: 10, totalElements: 0, totalPages: 0, sort: [] },
    })
  })

  afterEach(() => vi.useRealTimers())

  it('동행자는 3명과 초과 인원으로 표시하고 옵션에서 설정을 연다', async () => {
    store.trips = [trip]
    tripApiMock.getMembers.mockResolvedValueOnce(Array.from({ length: 5 }, (_, i) => ({ id: String(i), status: 'ACTIVE', user: { id: String(i), displayName: `동행${i}`, profileImageUrl: `https://example.com/${i}.png` } })))
    const wrapper = mount(MyTripsPage, { global: { stubs: { AppHeader: true, TripSettingsModal: true } } })
    await flushPromises()
    expect(wrapper.findAll('.trip-member-avatar')).toHaveLength(3)
    expect(wrapper.get('.trip-member-overflow').text()).toBe('+2')
    await wrapper.get('button[aria-label="새 부산 여행 옵션"]').trigger('click')
    expect(routing.push).not.toHaveBeenCalled()
    expect(wrapper.findComponent({ name: 'TripSettingsModal' }).exists()).toBe(true)
  })

  it('지난 여행 필터에서 여행 생성 후 진행 중 필터로 전환한다', async () => {
    const wrapper = mount(MyTripsPage, {
      global: {
        stubs: {
          AppHeader: true,
          TripAccessModal: true,
          TripSettingsModal: true,
        },
      },
    })
    await flushPromises()

    const archivedFilter = wrapper.findAll('button').find((button) => button.text() === '지난 여행')
    expect(archivedFilter).toBeDefined()
    await archivedFilter!.trigger('click')
    await wrapper.get('button.btn.primary').trigger('click')
    await wrapper.get('input[name="title"]').setValue('새 부산 여행')
    vi.useFakeTimers()
    geo.searchLegalRegions.mockResolvedValue({
      items: [{
        code: '2600000000', name: '부산광역시', fullName: '부산광역시',
        level: 'SIDO', parentCode: null, isActive: true,
      }],
      page: { page: 0, size: 10, totalElements: 1, totalPages: 1, sort: [] },
    })
    await wrapper.get('input[name="displayDestination"]').setValue('부산광역시')
    await vi.advanceTimersByTimeAsync(300)
    await wrapper.get('[role="option"]').trigger('click')
    vi.useRealTimers()
    await wrapper.get('[data-testid="trip-create-period-card"]').trigger('click')
    wrapper.findComponent(TripDateRangeDialog).vm.$emit('apply', '2026-10-01', '2026-10-03')
    await wrapper.vm.$nextTick()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const activeFilter = wrapper.findAll('button').find((button) => button.text() === '예정·진행 중')
    expect(store.createTrip).toHaveBeenCalledWith({
      title: '새 부산 여행',
      displayDestination: '부산광역시',
      legalRegionCodes: ['2600000000'],
      startDate: '2026-10-01',
      endDate: '2026-10-03',
    })
    expect(activeFilter?.attributes('aria-pressed')).toBe('true')
  })

  it('생성 창 안에서 기간을 펼치고 두 날짜를 고르면 적용한다', async () => {
    const wrapper = mount(MyTripsPage, { global: { stubs: { TripSettingsModal: true } } })
    await wrapper.get('.trip-create-button').trigger('click')
    const card = wrapper.get('.trip-period-card')
    await card.trigger('click')
    expect(card.attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('[role="dialog"]')).toHaveLength(1)
    const days = wrapper.findAll('.trip-fields [data-date]:not(.outside)')
    await days[2]!.trigger('click')
    expect(card.attributes('aria-expanded')).toBe('true')
    await days[4]!.trigger('click')
    expect(card.attributes('aria-expanded')).toBe('false')
    expect(card.text()).toContain('총 3일 여행')
    const period = card.text()
    await card.trigger('click')
    await wrapper.get('.trip-fields [data-date]').trigger('click')
    await card.trigger('click')
    expect(card.text()).toBe(period)
    wrapper.unmount()
  })

  it('새 여행 버튼을 누르면 생성 모달을 표시한다', async () => {
    const wrapper = mount(MyTripsPage, {
      global: {
        stubs: {
          AppHeader: true,
          TripAccessModal: true,
          TripSettingsModal: true,
        },
      },
    })

    await wrapper.get('button.btn.primary').trigger('click')

    expect(wrapper.get('.trip-create-modal').classes()).toContain('show')
    expect(wrapper.get('.trip-create-modal').attributes('aria-hidden')).toBe('false')
  })

  it('홈 수상작에서 전달한 여행 이름과 지역을 선택된 상태로 채운다', async () => {
    routing.query = { create: '1', title: '제주의 아침', destination: '제주' }
    geo.searchLegalRegions.mockResolvedValue({
      items: [{
        code: '5000000000', name: '제주특별자치도', fullName: '제주특별자치도',
        level: 'SIDO', parentCode: null, isActive: true,
      }],
      page: { page: 0, size: 20, totalElements: 1, totalPages: 1, sort: [] },
    })

    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripSettingsModal: true } },
    })
    await flushPromises()

    expect(wrapper.get('.trip-create-modal').classes()).toContain('show')
    expect((wrapper.get('input[name="title"]').element as HTMLInputElement).value).toBe('제주의 아침')
    expect((wrapper.get('input[name="displayDestination"]').element as HTMLInputElement).value).toBe('제주특별자치도')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('선택한 법정동 코드를 여행 생성 요청에 포함한다', async () => {
    vi.useFakeTimers()
    geo.searchLegalRegions.mockResolvedValue({
      items: [{
        code: '2600000000', name: '부산광역시', fullName: '부산광역시',
        level: 'SIDO', parentCode: null, isActive: true,
      }],
      page: { page: 0, size: 10, totalElements: 1, totalPages: 1, sort: [] },
    })
    const wrapper = mount(MyTripsPage, {
      global: {
        stubs: {
          AppHeader: true,
          TripAccessModal: true,
          TripSettingsModal: true,
        },
      },
    })
    await wrapper.get('button.btn.primary').trigger('click')
    await wrapper.get('input[name="title"]').setValue('부산 여행')
    await wrapper.get('input[name="displayDestination"]').setValue('부산')
    await vi.advanceTimersByTimeAsync(300)
    await wrapper.get('[role="option"]').trigger('click')
    await wrapper.get('[data-testid="trip-create-period-card"]').trigger('click')
    wrapper.findComponent(TripDateRangeDialog).vm.$emit('apply', '2026-10-01', '2026-10-03')
    await wrapper.vm.$nextTick()
    await wrapper.get('form').trigger('submit')
    await Promise.resolve()

    expect(store.createTrip).toHaveBeenCalledWith({
      title: '부산 여행',
      displayDestination: '부산광역시',
      legalRegionCodes: ['2600000000'],
      startDate: '2026-10-01',
      endDate: '2026-10-03',
    })
    wrapper.unmount()
  })

  it('여행 기간을 정하고 여행을 만든 뒤 새 여행 지도로 이동한다', async () => {
    vi.useFakeTimers()
    geo.searchLegalRegions.mockResolvedValue({
      items: [{
        code: '2600000000', name: '부산광역시', fullName: '부산광역시',
        level: 'SIDO', parentCode: null, isActive: true,
      }],
      page: { page: 0, size: 10, totalElements: 1, totalPages: 1, sort: [] },
    })
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await wrapper.get('button.btn.primary').trigger('click')
    await wrapper.get('input[name="title"]').setValue('부산 팀 여행')
    await wrapper.get('input[name="displayDestination"]').setValue('부산')
    await vi.advanceTimersByTimeAsync(300)
    await wrapper.get('[role="option"]').trigger('click')
    vi.useRealTimers()
    await wrapper.get('[data-testid="trip-create-period-card"]').trigger('click')
    wrapper.findComponent(TripDateRangeDialog).vm.$emit('apply', '2026-10-01', '2026-10-03')
    await wrapper.vm.$nextTick()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(itinerary.createDay).toHaveBeenNthCalledWith(1, 'trip-1', {
      baseVersion: 0,
      groupType: 'DAY',
      dayNumber: 1,
      date: '2026-10-01',
      sortOrder: 1,
    })
    expect(itinerary.createDay).toHaveBeenNthCalledWith(3, 'trip-1', expect.objectContaining({
      baseVersion: 2,
      groupType: 'DAY',
      dayNumber: 3,
      date: '2026-10-03',
    }))
    expect(itinerary.createDay).toHaveBeenNthCalledWith(4, 'trip-1', {
      baseVersion: 3,
      groupType: 'UNSCHEDULED',
      sortOrder: 4,
    })
    expect(tripApiMock.createInvite).not.toHaveBeenCalled()
    expect(routing.push).toHaveBeenCalledWith({ name: 'Route', params: { tripId: 'trip-1' } })
  })

  it('첫 진입에서 실제 여행 목록의 첫 페이지를 요청한다', async () => {
    mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()

    expect(store.fetchTrips).toHaveBeenCalledWith({
      page: 0,
      size: 100,
      status: undefined,
      sort: ['createdAt,desc'],
    })
  })

  it('목록 실패를 표시하고 다시 시도한다', async () => {
    store.error = '여행 목록을 불러오지 못했습니다.'
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()
    store.fetchTrips.mockClear()

    expect(wrapper.text()).toContain('여행 목록을 불러오지 못했습니다.')
    const retryButton = wrapper.findAll('button').find((button) => button.text() === '다시 시도')
    await retryButton!.trigger('click')
    expect(store.fetchTrips).toHaveBeenCalledWith({
      page: 0,
      size: 100,
      status: undefined,
      sort: ['createdAt,desc'],
    })
  })

  it('목록을 불러오는 동안 로딩 상태를 표시한다', () => {
    store.loading = true
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })

    expect(wrapper.find('.loading-cards[role=status]').exists()).toBe(true)
  })

  it('카드 본문은 지도로 이동하고 투표와 설정 클릭은 전파하지 않는다', async () => {
    store.trips = [trip]
    const wrapper = mount(MyTripsPage, { global: { stubs: { AppHeader: true, TripSettingsModal: true } } })
    await flushPromises()
    expect(wrapper.find('.timeline-card-open').exists()).toBe(false)
    await wrapper.get('.timeline-card-info').trigger('click')
    expect(routing.push).toHaveBeenLastCalledWith({ name: 'Route', params: { tripId: trip.id } })
    routing.push.mockClear()
    await wrapper.get('.timeline-card-vote').trigger('click')
    expect(routing.push).toHaveBeenCalledTimes(1)
    expect(routing.push).toHaveBeenLastCalledWith({ name: 'Route', params: { tripId: trip.id }, query: { vote: '1' } })
    routing.push.mockClear()
    await wrapper.get('.trip-options').trigger('click')
    expect(routing.push).not.toHaveBeenCalled()
  })

  it('지난 여행과 날짜 미정 여행을 분리한다', async () => {
    store.trips = [{ ...trip, id: 'past', title: '지난 일정', startDate: '2020-01-01', endDate: '2020-01-02' }, { ...trip, id: 'unknown', title: '미정 일정' }]
    const wrapper = mount(MyTripsPage, { global: { stubs: { AppHeader: true, TripSettingsModal: true } } })
    await flushPromises()
    await wrapper.findAll('.trip-tabs button').find(b => b.text() === '미정')!.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.timeline-card')).toHaveLength(1)
    expect(wrapper.get('.timeline-card-title').text()).toBe('미정 일정')
    await wrapper.findAll('.trip-tabs button').find(b => b.text() === '지난 여행')!.trigger('click')
    await flushPromises()
    expect(wrapper.get('.timeline-card-title').text()).toBe('지난 일정')
  })

  it('9개씩 페이지를 나누고 검색 시 첫 페이지로 돌아간다', async () => {
    store.trips = Array.from({ length: 12 }, (_, index) => ({ ...trip, id: String(index), title: `여행 ${index}` }))
    const wrapper = mount(MyTripsPage, { global: { stubs: { AppHeader: true, TripSettingsModal: true } } })
    await flushPromises()
    expect(wrapper.findAll('.timeline-card')).toHaveLength(9)
    await wrapper.get('button[aria-label="2페이지"]').trigger('click')
    expect(wrapper.findAll('.timeline-card')).toHaveLength(3)
    await wrapper.get('#trip-search-input').setValue('여행 0')
    expect(wrapper.findAll('.timeline-card')).toHaveLength(1)
    expect(wrapper.find('.trip-pagination').exists()).toBe(false)
    await wrapper.get('#trip-search-input').setValue('')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('1')
  })

  it('필터에 맞는 빈 상태 문구를 표시한다', async () => {
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    const archivedFilter = wrapper.findAll('button').find((button) => button.text() === '지난 여행')
    await archivedFilter!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('지난 여행이 없습니다.')
  })

  it('보관된 여행 필터에서도 깔끔한 여행 카드를 유지한다', async () => {
    store.trips = [{
      ...trip,
      id: 'archived-1',
      title: '지난 부산 여행',
      status: 'ARCHIVED',
      startDate: '2026-07-10',
      endDate: '2026-07-12',
    }]
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()
    const archivedFilter = wrapper.findAll('button').find((button) => button.text() === '지난 여행')!
    await archivedFilter.trigger('click')
    await flushPromises()

    expect(wrapper.find('.timeline-card').exists()).toBe(true)
    expect(wrapper.find('[data-testid="trip-ticket"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('지난 부산 여행')
    expect(wrapper.text()).toContain('2026.07.10 - 2026.07.12')
  })

  it('보딩패스와 캐러셀 없이 여행 카드 목록만 표시한다', async () => {
    store.trips = [trip, { ...trip, id: 'trip-2', title: '두 번째 여행' }]
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()

    expect(wrapper.find('.next-trip-panel').exists()).toBe(false)
    expect(wrapper.find('[data-testid="trip-ticket"]').exists()).toBe(false)
    expect(wrapper.find('.next-trip-nav').exists()).toBe(false)
    expect(wrapper.findAll('.timeline-card')).toHaveLength(2)
  })

  it('여행 커버를 불러오지 못하면 카드 아이콘으로 대체한다', async () => {
    store.trips = [{ ...trip, coverImageUrl: 'https://images.invalid/trip.jpg' }]
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()

    await wrapper.get('.timeline-card-avatar-wrapper img').trigger('error')

    expect(wrapper.find('.timeline-card-avatar-wrapper img').exists()).toBe(false)
    const cover = wrapper.get('.timeline-card-avatar-wrapper--placeholder')
    expect(cover.get('.material-symbols-rounded').text()).toBe('explore')
    expect(cover.get('strong').text()).toBe('부산광역시')
  })

  it('방장 카드에는 투표 버튼이 있고 누르면 투표 화면으로 이동한다', async () => {
    store.trips = [trip]
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()

    const card = wrapper.get('.timeline-card')
    const voteButton = card.findAll('button').find((button) => button.text().includes('투표'))
    expect(voteButton, '방장 카드에 투표 버튼이 없다').toBeTruthy()

    await voteButton!.trigger('click')

    expect(routing.push).toHaveBeenCalledWith({ name: 'Route', params: { tripId: 'trip-1' }, query: { vote: '1' } })
  })

  it('멤버 카드에는 투표 버튼을 보여주지 않는다', async () => {
    store.trips = [{ ...trip, id: 'trip-member', myRole: 'MEMBER' }]
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await flushPromises()

    const card = wrapper.get('.timeline-card')
    expect(card.findAll('button').some((button) => button.text().includes('투표'))).toBe(false)
  })
  it('지역을 고르지 않으면 여행을 만들 수 없다', async () => {
    const wrapper = mount(MyTripsPage, {
      global: { stubs: { AppHeader: true, TripAccessModal: true, TripSettingsModal: true } },
    })
    await wrapper.get('button.btn.primary').trigger('click')
    await wrapper.get('input[name="title"]').setValue('지역 없는 여행')
    await wrapper.get('input[name="displayDestination"]').setValue('어딘가')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(store.createTrip).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('지역을 검색해서 선택해 주세요')
  })
})
