import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  getTravelType: vi.fn(),
  route: { path: '/home', name: 'Home' as string | undefined },
  getNotifications: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  deleteNotification: vi.fn(),
  getTrips: vi.fn(),
  getMembers: vi.fn(),
  getCurrentSession: vi.fn(),
  getItinerary: vi.fn(),
  realtimeConnect: vi.fn(),
  realtimeDisconnect: vi.fn(),
  realtimeUnsubscribe: vi.fn(),
  realtimeHandler: null as null | ((event: { eventType?: string }) => void),
}))

vi.mock('@/api/http', () => ({ default: { get: mocks.getTravelType } }))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: () => ({
    user: { id: 'header-user', displayName: '테스트 사용자', email: 'demo@example.com', profileImageUrl: null },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))
vi.mock('@/api/notification.api', () => ({
  notificationApi: {
    getNotifications: mocks.getNotifications,
    markAsRead: mocks.markAsRead,
    markAllAsRead: mocks.markAllAsRead,
    deleteNotification: mocks.deleteNotification,
  },
}))
vi.mock('@/api/trip.api', () => ({ tripApi: { getTrips: mocks.getTrips, getMembers: mocks.getMembers } }))
vi.mock('@/api/voting.api', () => ({ votingApi: { getCurrentSession: mocks.getCurrentSession } }))
vi.mock('@/api/itinerary.api', () => ({ itineraryApi: { getItinerary: mocks.getItinerary } }))
vi.mock('@/realtime/stompTransport', () => ({
  resolveWebSocketUrl: () => 'ws://localhost/ws',
  StompTransport: class {
    connect = mocks.realtimeConnect
    disconnect = mocks.realtimeDisconnect
    subscribe(_destination: string, handler: (event: { eventType?: string }) => void) {
      mocks.realtimeHandler = handler
      return mocks.realtimeUnsubscribe
    }
  },
}))

import AppHeader from './AppHeader.vue'

const notification = {
  id: 'notification-1', actor: null, tripId: 'trip-1', type: 'TRIP_INVITE', title: '여행 초대', body: '서울 여행에 초대됐어요.',
  payload: { tripId: 'trip-1', inviteId: 'invite-1', inviteCode: 'invite-code', route: null },
  readAt: null, createdAt: '2026-06-22T00:00:00Z',
}

const trip = (overrides = {}) => ({
  id: 'trip-1', title: '부산 여행', status: 'ACTIVE', myRole: 'OWNER', createdAt: '2026-06-01T00:00:00Z',
  startDate: '2026-06-23', endDate: '2026-06-26', ...overrides,
})
const vote = (mine: 'NOT_STARTED' | 'SUBMITTED' | null) => ({
  hasSession: mine !== null, session: mine && { status: 'OPEN' }, myParticipation: mine && { status: mine },
})

function page(items: typeof notification[], pageNumber = 0, totalPages = 1) {
  return { items, page: { page: pageNumber, size: 20, totalElements: items.length, totalPages, sort: [] } }
}

describe('AppHeader 알림 API 연동', () => {
  afterEach(() => { vi.useRealTimers() })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-22T16:00:00Z'))
    vi.clearAllMocks()
    mocks.route.path = '/home'
    mocks.route.name = 'Home'
    mocks.realtimeHandler = null
    mocks.getNotifications.mockImplementation(async (params) => params?.unreadOnly ? { ...page([]), page: { ...page([]).page, totalElements: 32 } } : page([]))
    mocks.getTrips.mockResolvedValue({ items: [trip()] })
    mocks.getMembers.mockResolvedValue([{ status: 'ACTIVE' }, { status: 'ACTIVE' }])
    mocks.getCurrentSession.mockResolvedValue(vote(null))
    mocks.getItinerary.mockResolvedValue({
      days: [{ id: 'day-1', groupType: 'DAY', date: '2026-06-23', items: [{ id: 'item-1', placeName: '부산역', address: '부산 동구' }] }],
    })
  })

  it('일정과 알림은 장식용 아이콘을 사용하고 프로필은 접근 가능한 이름을 제공한다', () => {
    const wrapper = mount(AppHeader)
    expect(wrapper.findAll('.inbox-trigger svg[aria-hidden="true"]')).toHaveLength(2)
    expect(wrapper.get('#header-profile-btn').attributes('aria-label')).toBe('내 프로필')
    wrapper.unmount()
  })

  it.each(['DEFAULT','REST','SNAP','TREK','BITE'])('검사 결과 %s를 기본 프로필에만 반영한다', async code => {
    mocks.getTravelType.mockResolvedValueOnce({ data: { code: code === 'DEFAULT' ? null : code } })
    const wrapper = mount(AppHeader)
    try {
      await flushPromises()
      for (const name of ['briefing', 'notif']) {
        await wrapper.get('#header-' + name + '-btn').trigger('click')
        expect(wrapper.find('.inbox-heading svg.' + (name === 'briefing' ? 'calendar' : 'bell')).exists()).toBe(true)
      }
      expect(wrapper.get('#header-profile-btn [data-companion]').attributes('data-companion')).toBe(code)
      await wrapper.get('#header-profile-btn').trigger('click')
      expect(wrapper.find('a[href="/mypage"]').exists()).toBe(true)
      expect(wrapper.find('a[href="/mypage?edit=photo"]').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('서비스 헤더에서 취향 수집 화면으로 이동한다', async () => {
    const wrapper = mount(AppHeader)
    const swipeLink = wrapper.findAll('nav a').find((link) => link.text() === '취향 수집')

    expect(swipeLink).toBeDefined()
    await swipeLink!.trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/swipe')
  })

  it('서비스 URL의 초기 라우트가 미확정이어도 랜딩 헤더를 노출하지 않는다', () => {
    const previousUrl = window.location.href
    try {
      window.history.replaceState({}, '', '/my-trips')
      mocks.route.path = '/'
      mocks.route.name = undefined

      const wrapper = mount(AppHeader)

      expect(wrapper.classes()).not.toContain('landing-header')
      expect(wrapper.findAll('nav a[data-nav-key]')).toHaveLength(4)
      wrapper.unmount()
    } finally {
      window.history.replaceState({}, '', previousUrl)
    }
  })

  it('선택 메뉴의 접근성 상태와 장식용 이동 알약을 제공한다', () => {
    const wrapper = mount(AppHeader)
    expect(wrapper.get('nav a[aria-current="page"]').attributes('data-nav-key')).toBe('home')
    expect(wrapper.get('.nav-indicator').attributes('aria-hidden')).toBe('true')
    expect(wrapper.findAll('nav a[data-nav-key]')).toHaveLength(4)
    wrapper.unmount()
  })

  it('빈 알림 page를 명시적으로 표시한다', async () => {
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-notif-btn').trigger('click')
    await flushPromises()

    expect(mocks.getNotifications).toHaveBeenCalledWith({ page: 0, size: 20 })
    expect(wrapper.text()).toContain('새 알림이 없습니다.')
  })

  it('다음 page를 요청하고 기존 알림 목록에 추가한다', async () => {
    mocks.getNotifications.mockImplementation(async (params) => params?.unreadOnly
      ? page([notification]) : params?.page === 1
      ? page([{ ...notification, id: 'notification-2', title: '일정 변경' }], 1, 2) : page([notification], 0, 2))
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-notif-btn').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="load-more-notifications"]').trigger('click')
    await flushPromises()

    expect(mocks.getNotifications).toHaveBeenCalledWith({ page: 1, size: 20 })
    expect(wrapper.text()).toContain('여행 초대')
    expect(wrapper.text()).toContain('일정 변경')
  })

  it('읽음 처리 실패를 안내하고 읽지 않은 상태를 유지한다', async () => {
    mocks.getNotifications.mockResolvedValue(page([notification]))
    mocks.markAsRead.mockRejectedValue(new Error('offline'))
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-notif-btn').trigger('click')
    await flushPromises()
    await wrapper.get('article button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('알림을 읽음 처리하지 못했습니다.')
    expect(mocks.push).not.toHaveBeenCalled()
    expect(wrapper.get('#header-notif-btn').text()).toContain('1')
  })

  async function openSchedule() {
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-briefing-btn').trigger('click')
    await flushPromises()
    return { wrapper, panel: wrapper.get('#header-briefing-panel'), dot: wrapper.find('#header-briefing-btn .inbox-dot') }
  }

  it('여행 중에는 오늘 일정을 보여주고 할 일 표시는 하지 않는다', async () => {
    const { wrapper, panel, dot } = await openSchedule()
    expect(mocks.getItinerary).toHaveBeenCalledWith('trip-1')
    expect(panel.text()).toContain('부산역')
    expect(panel.text()).toContain('부산 동구')
    expect(panel.text()).toContain('오늘은 1곳에 가요')
    expect(panel.get('.inbox-footer button').text()).toBe('오늘 일정 보기')
    expect(dot.exists()).toBe(false)
    wrapper.unmount()
  })

  it('투표하지 않았으면 점으로 알리고 버튼을 투표로 연결한다', async () => {
    mocks.getTrips.mockResolvedValue({ items: [trip({ startDate: '2026-07-05', endDate: '2026-07-06' })] })
    mocks.getCurrentSession.mockResolvedValue(vote('NOT_STARTED'))
    const { wrapper, panel, dot } = await openSchedule()
    expect(dot.exists()).toBe(true)
    expect(wrapper.get('#header-briefing-btn').attributes('aria-label')).toBe('여행 일정, 할 일 있음')
    expect(panel.text()).toContain('D-12')
    expect(panel.text()).toContain('아직 투표하지 않았어요')
    await panel.get('.inbox-footer button').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/trips/trip-1/vote')
    expect(wrapper.find('#header-briefing-panel').exists()).toBe(false)
    wrapper.unmount()
  })

  it('친구들의 투표를 기다리는 동안에는 할 일 표시를 하지 않는다', async () => {
    mocks.getTrips.mockResolvedValue({ items: [trip({ startDate: '2026-07-05' })] })
    mocks.getCurrentSession.mockResolvedValue(vote('SUBMITTED'))
    const { wrapper, panel, dot } = await openSchedule()
    expect(panel.text()).toContain('친구들이 투표하고 있어요')
    expect(dot.exists()).toBe(false)
    wrapper.unmount()
  })

  it('예정된 여행이 없으면 여행 만들기로 연결한다', async () => {
    mocks.getTrips.mockResolvedValue({ items: [trip({ startDate: '2026-01-01', endDate: '2026-01-02' })] })
    const { wrapper, panel, dot } = await openSchedule()
    expect(panel.text()).toContain('예정된 여행이 없어요')
    expect(dot.exists()).toBe(false)
    expect(mocks.getItinerary).not.toHaveBeenCalled()
    await panel.get('.inbox-footer button').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/my-trips?create=1')
    wrapper.unmount()
  })

  it('여행 목록을 못 불러오면 여행이 없다고 하지 않고 다시 시도하게 한다', async () => {
    mocks.getTrips.mockRejectedValue(new Error('offline'))
    const { wrapper, panel } = await openSchedule()
    expect(panel.text()).not.toContain('예정된 여행이 없어요')
    mocks.getTrips.mockResolvedValue({ items: [trip()] })
    await panel.get('.inbox-footer button').trigger('click')
    await flushPromises()
    expect(wrapper.get('#header-briefing-panel').text()).toContain('부산 여행')
    wrapper.unmount()
  })

  it('세부 정보를 못 불러와도 여행방으로 들어갈 수 있다', async () => {
    mocks.getItinerary.mockRejectedValue(new Error('offline'))
    mocks.getCurrentSession.mockRejectedValue(new Error('offline'))
    const { wrapper, panel, dot } = await openSchedule()
    expect(dot.exists()).toBe(false)
    await panel.get('.inbox-footer button').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/trips/trip-1/route')
    wrapper.unmount()
  })

  it('장소가 있는 가장 가까운 날의 일정을 보여준다', async () => {
    mocks.getTrips.mockResolvedValue({ items: [trip({ startDate: '2026-06-24' })] })
    mocks.getItinerary.mockResolvedValue({ days: [
      { id: 'day-1', groupType: 'DAY', date: '2026-06-24', dayNumber: 1, sortOrder: 1, items: [] },
      { id: 'day-2', groupType: 'DAY', date: '2026-06-25', dayNumber: 2, sortOrder: 2, items: [{ id: 'item-1', placeName: '감천문화마을', address: null, sortOrder: 1 }] },
    ] })
    const { wrapper, panel } = await openSchedule()
    expect(panel.get('.briefing-day').text()).toContain('2일차')
    expect(panel.get('.briefing-timeline').text()).toContain('감천문화마을')
    wrapper.unmount()
  })

  it('다시 열 때는 이미 불러온 일정을 지우지 않고 새로 고친다', async () => {
    const { wrapper } = await openSchedule()
    await wrapper.get('#header-briefing-btn').trigger('click')
    mocks.getTrips.mockReturnValue(new Promise(() => {}))
    await wrapper.get('#header-briefing-btn').trigger('click')
    expect(wrapper.get('#header-briefing-panel').text()).toContain('부산역')
    wrapper.unmount()
  })

  it('패널을 열기 전 전체 미읽음 개수를 표시한다', async () => {
    const wrapper = mount(AppHeader)
    await flushPromises()
    expect(wrapper.get('#header-notif-btn').attributes('aria-label')).toContain('32')
    wrapper.unmount()
  })

  it('한국 날짜의 오늘 일정을 우선하고 과거 첫날을 표시하지 않는다', async () => {
    mocks.getItinerary.mockResolvedValue({ days: [
      { id: 'old', groupType: 'DAY', date: '2026-06-22', items: [{ id: 'old-item', placeName: '어제 장소' }] },
      { id: 'today', groupType: 'DAY', date: '2026-06-23', dayNumber: 2, items: [{ id: 'today-item', placeName: '오늘 장소', sortOrder: 1 }] },
    ] })
    const wrapper = mount(AppHeader)
    await wrapper.get('#header-briefing-btn').trigger('click')
    await flushPromises()
    expect(wrapper.get('#header-briefing-panel').text()).toContain('오늘 장소')
    expect(wrapper.get('#header-briefing-panel').text()).not.toContain('어제 장소')
    expect(wrapper.get('#header-briefing-panel').text()).toContain('부산 여행')
    wrapper.unmount()
  })

  it('읽음 성공 후 초대 수락 화면으로 이동한다', async () => {
    mocks.getNotifications.mockResolvedValue(page([notification]))
    mocks.markAsRead.mockResolvedValue({ ...notification, readAt: new Date().toISOString() })
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-notif-btn').trigger('click')
    await flushPromises()
    await wrapper.get('.notification-open').trigger('click')
    await flushPromises()
    expect(mocks.push).toHaveBeenCalledWith('/trip-invites/invite-code')
    wrapper.unmount()
  })

  it('삭제 실패 시 기존 알림과 다시 시도할 수 있는 목록을 유지한다', async () => {
    mocks.getNotifications.mockResolvedValue(page([notification]))
    mocks.deleteNotification.mockRejectedValue(new Error('offline'))
    const wrapper = mount(AppHeader)
    await flushPromises()
    await wrapper.get('#header-notif-btn').trigger('click')
    await flushPromises()
    await wrapper.get('.notification-dismiss').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.notification-item')).toHaveLength(1)
    expect(wrapper.text()).toContain('알림을 삭제하지 못했습니다.')
    wrapper.unmount()
  })

})
