import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MapboxItineraryMap from '@/components/map/MapboxItineraryMap.vue'
import MapTasteControl from '@/components/map/MapTasteControl.vue'
import PlaceDiscoveryPanel from '@/components/place/PlaceDiscoveryPanel.vue'
import TripDateRangeDialog from '@/components/trip/TripDateRangeDialog.vue'
import { clearCollaborationSessionIds, registerCollaborationSessionId } from '@/realtime/collaborationSession'
import RoutePage from './RoutePage.vue'

const holder = vi.hoisted(() => ({ state: null as any, tripStore: null as any, viewportState: null as any, votingStore: null as any }))
const routing = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), query: {} as Record<string, string> }))
const geo = vi.hoisted(() => ({ simplifyCoordinates: vi.fn() }))
const realtime = vi.hoisted(() => ({ instances: [] as any[] }))
const connectedApis = vi.hoisted(() => ({
  ai: {
    getSession: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
  },
  chat: {
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
  },
  planning: {
    getNote: vi.fn(),
    saveNote: vi.fn(),
    deleteNote: vi.fn(),
    getChecklists: vi.fn(),
    saveChecklist: vi.fn(),
    addChecklistItem: vi.fn(),
    updateMyItemStatus: vi.fn(),
    deleteChecklistItem: vi.fn(),
  },
	collaboration: {
		undo: vi.fn(),
		redo: vi.fn(),
	},
	trip: {
		getInvites: vi.fn(),
		createInvite: vi.fn(),
		updateTrip: vi.fn(),
	},
  place: {
    getPlace: vi.fn(),
    getAccessibilityBatch: vi.fn(),
  },
  swipe: {
    getTripPreferencePlaces: vi.fn(),
    getRecommendations: vi.fn(),
    listSaved: vi.fn(),
    getReaction: vi.fn(),
    react: vi.fn(),
    removeReaction: vi.fn(),
    savePlace: vi.fn(),
    unsavePlace: vi.fn(),
  },
  media: {
    uploadFile: vi.fn(),
    getContentObjectUrl: vi.fn(),
  },
}))

vi.mock('@/api/ai.api', () => ({ aiApi: connectedApis.ai }))
vi.mock('@/api/chat.api', () => ({ chatApi: connectedApis.chat }))
vi.mock('@/api/planning.api', () => ({ planningApi: connectedApis.planning }))
vi.mock('@/api/collaboration.api', () => ({ collaborationApi: connectedApis.collaboration }))
vi.mock('@/api/trip.api', () => ({ tripApi: connectedApis.trip }))
vi.mock('@/api/place.api', () => ({ placeApi: connectedApis.place }))
vi.mock('@/api/swipe.api', () => ({ swipeApi: connectedApis.swipe }))
vi.mock('@/api/media.api', () => ({ mediaApi: connectedApis.media }))
vi.mock('@/auth/accessToken', () => ({
  getStoredAccessToken: () => localStorage.getItem('accessToken'),
  ensureStoredAccessToken: async () => localStorage.getItem('accessToken'),
  isUsableAccessToken: (token: string | null | undefined) => Boolean(token),
}))

vi.mock('@/components/onboarding/TripTasteCard.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/place/PlaceDiscoveryPanel.vue', () => ({
  default: {
    name: 'PlaceDiscoveryPanel',
    props: ['tripId', 'bbox'],
    emits: ['select'],
    template: '<div data-testid="place-discovery" />',
  },
}))

vi.mock('@/realtime/stompTransport', () => ({
  resolveWebSocketUrl: () => 'ws://localhost/ws',
  StompTransport: class FakeStompTransport {
    connected = false
    sessionId: string | null = 'session-1'
    published: Array<{ destination: string; payload: unknown }> = []
    subscriptions = new Map<string, (payload: unknown) => void>()
    subscriptionLists = new Map<string, Array<(payload: unknown) => void>>()

		private options: any

    constructor(options: any) {
		this.options = options
      realtime.instances.push(this)
    }

		connect() {
			this.connected = true
			this.sessionId = 'session-1'
			this.options.onConnected?.(false)
		}
		async disconnect() {
			this.connected = false
			this.sessionId = null
			this.options.onDisconnected?.()
		}
    publish(destination: string, payload: unknown) {
      if (!this.connected) return false
      this.published.push({ destination, payload })
      return true
    }
    subscribe(destination: string, handler: (payload: unknown) => void) {
      const handlers = this.subscriptionLists.get(destination) ?? []
      handlers.push(handler)
      this.subscriptionLists.set(destination, handlers)
      this.subscriptions.set(destination, (payload: unknown) => {
        this.subscriptionLists.get(destination)?.forEach((current) => current(payload))
      })
      return () => {
        const next = (this.subscriptionLists.get(destination) ?? []).filter((current) => current !== handler)
        if (next.length > 0) {
          this.subscriptionLists.set(destination, next)
        } else {
          this.subscriptionLists.delete(destination)
          this.subscriptions.delete(destination)
        }
      }
    }
  },
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { tripId: 'trip-1' }, query: routing.query }),
  useRouter: () => ({ push: routing.push, replace: routing.replace }),
}))

vi.mock('@/composables/useItinerary', async () => {
  const { computed, ref } = await import('vue')
  const days = ref<any[]>([])
  holder.state = {
    days,
    routes: ref([]),
    mapDrawings: ref([]),
    itineraryVersion: ref(3),
    loading: ref(false),
    mutating: ref(false),
    error: ref(null),
    fetchItinerary: vi.fn(),
    createDay: vi.fn(),
    updateDay: vi.fn(),
    ensureUnscheduledDay: vi.fn(),
    deleteDay: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    reorder: vi.fn(),
		mapMatchRoute: vi.fn(),
		deleteRoute: vi.fn(),
		createDrawing: vi.fn(),
		updateDrawing: vi.fn(),
		deleteDrawing: vi.fn(),
		deleteDrawings: vi.fn(),
    unscheduledDay: computed(() => days.value.find((day) => day.groupType === 'UNSCHEDULED') ?? null),
  }
  return { useItinerary: () => holder.state }
})

vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/composables/useTravelType', () => ({ useTravelType: () => ({ code: 'BITE' }) }))
vi.mock('@/stores/trip.store', () => ({
  useTripStore: () => holder.tripStore,
}))
vi.mock('@/stores/voting.store', () => ({
  useVotingStore: () => holder.votingStore,
}))

vi.mock('@/api/geo.api', () => ({ geoApi: geo }))

vi.mock('@/composables/useMapViewport', async () => {
  const { computed, ref } = await import('vue')
  holder.viewportState = {
    viewport: ref(null),
    summary: ref(null),
    center: computed(() => null),
    loading: ref(false),
    error: ref(null),
    updateViewport: vi.fn(),
    retry: vi.fn(),
  }
  return { useMapViewport: () => holder.viewportState }
})

describe('RoutePage itinerary integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routing.query = {}
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
    localStorage.clear()
		localStorage.setItem('accessToken', 'e30.eyJ1c2VySWQiOiJ1c2VyLTEifQ.')
    clearCollaborationSessionIds()
    registerCollaborationSessionId('session-1')
    realtime.instances.length = 0
    connectedApis.ai.getSession.mockResolvedValue({
      id: 'ai-session-1', tripId: 'trip-1', status: 'ACTIVE', summaryUpdatedAt: null, createdAt: null,
    })
    connectedApis.ai.getMessages.mockResolvedValue({
      items: [], page: { offset: 0, limit: 50, nextOffset: null, hasMore: false, sort: [] },
    })
    connectedApis.chat.getMessages.mockResolvedValue({
      items: [], page: { offset: 0, limit: 50, nextOffset: null, hasMore: false, sort: [] },
    })
    connectedApis.planning.getNote.mockRejectedValue({ response: { status: 404 } })
    connectedApis.planning.getChecklists.mockResolvedValue([])
		connectedApis.collaboration.undo.mockResolvedValue({
			tripId: 'trip-1', itineraryVersion: 4, commandEventId: 2,
			undoAvailable: false, redoAvailable: true,
		})
		connectedApis.collaboration.redo.mockResolvedValue({
			tripId: 'trip-1', itineraryVersion: 5, commandEventId: 3,
			undoAvailable: true, redoAvailable: false,
		})
		connectedApis.place.getAccessibilityBatch.mockResolvedValue({})
    connectedApis.swipe.getRecommendations.mockResolvedValue({
      items: [],
      page: { page: 0, size: 30, totalElements: 0, totalPages: 0, sort: [] },
    })
    connectedApis.swipe.listSaved.mockResolvedValue({
      items: [],
      page: { page: 0, size: 100, totalElements: 0, totalPages: 0, sort: [] },
    })
    connectedApis.swipe.getReaction.mockResolvedValue(null)
    connectedApis.swipe.react.mockResolvedValue({ reaction: 'SUPER_LIKE', savedPlaceEligible: true })
    connectedApis.swipe.removeReaction.mockResolvedValue(undefined)
    connectedApis.swipe.savePlace.mockResolvedValue({
      id: 'saved-1',
      place: {
        provider: 'KTO',
        externalPlaceId: 'nearby-1',
        placeName: '주변 명소',
        address: '대전광역시 중구',
        lat: 36.355,
        lng: 127.385,
        thumbnailUrl: 'https://cdn.example.com/nearby.jpg',
      },
      createdAt: '2026-06-24T00:00:00Z',
    })
    connectedApis.swipe.unsavePlace.mockResolvedValue(undefined)
    connectedApis.media.uploadFile.mockResolvedValue({ id: 'media-1' })
    connectedApis.media.getContentObjectUrl.mockResolvedValue('blob:stored-image')
		connectedApis.trip.getInvites.mockResolvedValue([])
		connectedApis.trip.createInvite.mockResolvedValue({
			id: 'invite-1', tripId: 'trip-1', inviteCode: 'CODE', inviteUrl: 'https://soomgil.test/invite/CODE',
			inviteeUserId: null, status: 'PENDING', expiresAt: null, createdAt: '2026-06-20',
		})
		connectedApis.trip.updateTrip.mockResolvedValue({})
		holder.state.createDay.mockResolvedValue({})
		holder.state.updateDay.mockResolvedValue({})
		holder.state.updateItem.mockResolvedValue({})
		holder.state.deleteDay.mockResolvedValue({})
		holder.state.ensureUnscheduledDay.mockResolvedValue({
      id: 'unscheduled',
      tripId: 'trip-1',
      groupType: 'UNSCHEDULED',
      dayNumber: null,
      date: null,
      title: null,
      sortOrder: 1,
      items: [],
    })
		holder.state.createDrawing.mockResolvedValue({ id: 'drawing-1' })
    holder.votingStore = reactive({
      session: null,
      nextScreen: 'MAP',
      myParticipation: null,
      isSubmitted: false,
      load: vi.fn(),
    })
    holder.tripStore = reactive({
      currentTrip: null,
      fetchTrip: vi.fn(async () => {
        holder.tripStore.currentTrip = {
          id: 'trip-1', title: '대전 여행', displayDestination: '대전광역시',
          status: 'ACTIVE', myRole: 'OWNER', itineraryVersion: 3, createdAt: '2026-06-20',
          ownerUserId: 'user-1', regions: [], retrippedFromPostId: null,
          members: [{
            id: 'member-1', tripId: 'trip-1', role: 'OWNER', accessRole: 'OWNER', status: 'ACTIVE',
            joinedAt: '2026-06-20', user: { id: 'user-1', displayName: '김지훈', profileImageUrl: null },
          }, {
            id: 'member-2', tripId: 'trip-1', role: 'MEMBER', accessRole: 'MEMBER', status: 'ACTIVE',
            joinedAt: '2026-06-21', user: { id: 'user-2', displayName: '동행자', profileImageUrl: null },
          }],
        }
      }),
      updateTrip: vi.fn(async (_tripId: string, data: Record<string, unknown>) => {
        holder.tripStore.currentTrip = {
          ...holder.tripStore.currentTrip,
          ...data,
        }
        return holder.tripStore.currentTrip
      }),
      deleteTrip: vi.fn(),
    })
    holder.state.days.value = []
    holder.state.routes.value = []
    holder.state.mapDrawings.value = []
    holder.state.error.value = null
    holder.viewportState.loading.value = false
    holder.viewportState.viewport.value = null
    holder.viewportState.error.value = null
    geo.simplifyCoordinates.mockResolvedValue({
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      originalCount: 2,
      simplifiedCount: 2,
      maxPoints: 100,
    })
    holder.state.fetchItinerary.mockImplementation(async () => {
      holder.state.days.value = [
        {
          id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
          date: '2026-07-01', title: null, sortOrder: 0,
          items: [
            {
              id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
              itemType: 'CUSTOM_PLACE', place: null, placeName: '자유 시간',
              address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
              sourceStatus: 'AVAILABLE',
            },
          ],
        },
        {
          id: 'unscheduled', tripId: 'trip-1', groupType: 'UNSCHEDULED', dayNumber: null,
          date: null, title: null, sortOrder: 1, items: [],
        },
      ]
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('내 여행으로 돌아갈 때 전체 새로고침 없이 라우터로 이동한다', async () => {
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    await wrapper.get('.trip-sidebar-back').trigger('click')

    expect(routing.push).toHaveBeenCalledWith('/my-trips')
  })

  it('지도 화면 진입 시 AI·메모·체크리스트를 백엔드에서 불러온다', async () => {
    mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(connectedApis.ai.getSession).toHaveBeenCalledWith('trip-1')
    expect(connectedApis.ai.getMessages).toHaveBeenCalledWith('trip-1')
    expect(connectedApis.planning.getNote).toHaveBeenCalledWith('trip-1', {
      scopeType: 'TRIP', itineraryDayId: null,
    })
    expect(connectedApis.planning.getChecklists).toHaveBeenCalledWith('trip-1')
  })

  it('AI history가 비어 있으면 주요 기능 온보딩을 표시한다', async () => {
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('여행 계획, 무엇부터 도와드릴까요?')
  })

  it('AI history를 불러오는 동안 말풍선 자리를 보여주고 끝나면 치운다', async () => {
    let finish!: (value: unknown) => void
    connectedApis.ai.getMessages.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    expect(wrapper.get('.ai-history-loading').text()).toContain('이전 대화를 불러오고 있어요.')
    expect(wrapper.find('.ai-welcome').exists()).toBe(false)

    finish({ items: [], page: { offset: 0, limit: 50, nextOffset: null, hasMore: false, sort: [] } })
    await flushPromises()
    expect(wrapper.find('.ai-history-loading').exists()).toBe(false)
    expect(wrapper.find('.ai-welcome').exists()).toBe(true)
  })

  it('AI history 조회 실패 후 다시 시도하여 응답을 복구한다', async () => {
    connectedApis.ai.getMessages
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        items: [{ id: 'ai-1', role: 'ASSISTANT', requester: null, content: '복구된 답변', toolCallId: null, createdAt: '2026-06-22T00:00:00Z' }],
        page: { offset: 0, limit: 50, nextOffset: null, hasMore: false, sort: [] },
      })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('일부 대화 내역을 불러오지 못했습니다.')
    const retry = wrapper.findAll('#ai-chat-panel button').find((button) => button.text().trim() === '다시 시도')
    await retry!.trigger('click')
    await flushPromises()

    expect(connectedApis.ai.getMessages).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('복구된 답변')
    expect(wrapper.get('.ai-assistant-avatar img').attributes('src')).toContain('ai-profile.png')
  })

  it('AI 전송 실패 시 입력 내용을 복원해 재시도할 수 있게 한다', async () => {
    connectedApis.ai.sendMessage.mockRejectedValue({ response: { data: { code: 'AI_PROVIDER_UNAVAILABLE' } } })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await vi.waitFor(() => expect(connectedApis.ai.getMessages).toHaveBeenCalled())

    const input = wrapper.get('#ai-chat-input')
    await input.setValue('일정을 요약해줘')
    await wrapper.get('#ai-chat-send-btn').trigger('click')
    await flushPromises()

    expect(connectedApis.ai.sendMessage).toHaveBeenCalledWith('trip-1', expect.objectContaining({ content: '일정을 요약해줘' }))
    expect((input.element as HTMLInputElement).value).toBe('일정을 요약해줘')
    expect(wrapper.text()).toContain('AI 모델 연결 설정이 필요합니다.')
  })

  it('AI 메시지를 보내면 사용자 메시지와 대기 표시를 즉시 보여주고 답변으로 교체한다', async () => {
    let resolveResponse!: (value: any) => void
    connectedApis.ai.sendMessage.mockReturnValue(new Promise((resolve) => {
      resolveResponse = resolve
    }))
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await vi.waitFor(() => expect(connectedApis.ai.getMessages).toHaveBeenCalled())

    await wrapper.get('#ai-chat-input').setValue('일정을 요약해줘')
    await wrapper.get('#ai-chat-send-btn').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('일정을 요약해줘')
    expect(wrapper.findAll('.ai-message-bubble').some((bubble) => bubble.text() === '...')).toBe(true)

    resolveResponse({
      message: {
        id: 'assistant-1',
        role: 'ASSISTANT',
        requester: null,
        content: '요약 답변입니다.',
        toolCallId: null,
        createdAt: '2026-06-22T00:00:01Z',
      },
      toolCalls: [],
      itineraryVersion: 3,
      undoAvailable: false,
      redoAvailable: false,
    })
    await flushPromises()

    expect(wrapper.text()).toContain('요약 답변입니다.')
    expect(wrapper.findAll('.ai-message-bubble').some((bubble) => bubble.text() === '...')).toBe(false)
  })

  it('AI USER 실시간 echo가 도착해도 대기 표시를 하나만 유지한다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    connectedApis.ai.sendMessage.mockReturnValue(new Promise(() => {}))
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await vi.waitFor(() => expect(connectedApis.ai.getMessages).toHaveBeenCalled())

    await wrapper.get('#ai-chat-input').setValue('일정을 요약해줘')
    await wrapper.get('#ai-chat-send-btn').trigger('click')
    await nextTick()

    const collaborationTransport = realtime.instances[0]
    collaborationTransport.subscriptions.get('/topic/trips/trip-1/ai')?.({
      tripId: 'trip-1',
      message: {
        id: 'user-server-1',
        role: 'USER',
        requester: null,
        content: '일정을 요약해줘',
        toolCallId: null,
        createdAt: '2026-06-22T00:00:05Z',
      },
    })
    await nextTick()

    const bubbles = wrapper.findAll('.ai-message-bubble').map((bubble) => bubble.text())
    expect(bubbles.filter((text) => text === '...')).toHaveLength(1)
    expect(bubbles.indexOf('일정을 요약해줘')).toBeLessThan(bubbles.indexOf('...'))
    wrapper.unmount()
  })

  it('여행방 채팅을 우측 사이드바의 독립 탭에서 전송한다', async () => {
    connectedApis.chat.sendMessage.mockResolvedValue({
      id: 'chat-1',
      tripId: 'trip-1',
      sender: { id: 'user-1', displayName: '김지훈', profileImageUrl: null },
      content: '숙소 체크인 시간 확인',
      deletedAt: null,
      createdAt: '2026-06-22T00:00:00Z',
    })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    await wrapper.get('#ai-chat-input').setValue('AI에만 보낼 질문')
    const chatTab = wrapper.findAll('.route-utility-tab').find((button) => button.text().includes('채팅'))!
    await chatTab.trigger('click')
    await flushPromises()
    expect((wrapper.get('#trip-chat-input').element as HTMLInputElement).value).toBe('')
    await wrapper.get('#trip-chat-input').setValue('숙소 체크인 시간 확인')
    await wrapper.get('#trip-chat-send-btn').trigger('click')
    await flushPromises()

    expect(connectedApis.chat.sendMessage).toHaveBeenCalledWith('trip-1', '숙소 체크인 시간 확인')
    expect(wrapper.get('#trip-chat-panel').classes()).toContain('show')
    expect((wrapper.get('#ai-chat-input').element as HTMLInputElement).value).toBe('AI에만 보낼 질문')
  })

  it('헤더 없이 패널 경계 버튼으로 우측 사이드바를 접고 펼친다', async () => {
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    expect(wrapper.find('.route-utility-header').exists()).toBe(false)
    const toggle = wrapper.get('.route-utility-toggle')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await toggle.trigger('click')

    expect(wrapper.get('.map-shell').classes()).toContain('is-route-utility-collapsed')
    expect(wrapper.get('.route-utility-sidebar').classes()).toContain('is-collapsed')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('우측 패널 열기')
    expect(wrapper.get('.route-utility-restore').attributes('aria-label')).toBe('우측 패널 열기')

    await wrapper.get('.route-utility-restore').trigger('click')
    expect(wrapper.get('.map-shell').classes()).not.toContain('is-route-utility-collapsed')
    expect(wrapper.find('.route-utility-restore').exists()).toBe(false)
  })

  it('지도 패널에서 여행 메모와 체크리스트 항목을 바로 저장한다', async () => {
    connectedApis.planning.getNote.mockResolvedValue({
      id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
      content: '예약 확인', version: 1, deletedAt: null,
    })
    connectedApis.planning.saveNote.mockResolvedValue({
      note: {
        id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
        content: '렌터카 예약 확인', version: 1, deletedAt: null,
      },
    })
    connectedApis.planning.saveChecklist.mockResolvedValue({
      checklist: {
        id: 'checklist-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
        title: '전체 체크리스트', items: [],
      },
    })
    connectedApis.planning.addChecklistItem.mockResolvedValue({ item: { id: 'item-1' } })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('.note-more').trigger('click')
    await wrapper.get('[aria-label="메모 수정"]').trigger('click')
    expect(wrapper.get('.sticky-board article #memo-textarea').element).toBe(wrapper.get('#memo-textarea').element)
    await wrapper.get('#memo-textarea').setValue('렌터카 예약 확인')
    await wrapper.get('.sticky-board form').trigger('submit')
    await flushPromises()
    expect(connectedApis.planning.saveNote).toHaveBeenCalledWith('trip-1', {
      scopeType: 'TRIP', itineraryDayId: null,
    }, '렌터카 예약 확인', 1)
    expect(wrapper.get('.memo-status').text()).toBe('저장됨')

    await wrapper.get('#todo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('#todo-input').setValue('여권 챙기기')
    await wrapper.get('#todo-add-btn').trigger('click')
    await flushPromises()
    expect(connectedApis.planning.saveChecklist).toHaveBeenCalledWith('trip-1', {
      scopeType: 'TRIP', itineraryDayId: null,
    }, '전체 체크리스트')
    expect(connectedApis.planning.addChecklistItem).toHaveBeenCalledWith(
      'trip-1', 'checklist-1', '여권 챙기기', 0,
    )
  })

  it('작성 중인 메모를 버리지 않도록 날짜 전환 전에 확인한다', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('.add-note').trigger('click')
    await wrapper.get('#memo-textarea').setValue('아직 저장하지 않은 메모')
    const dayOneTab = wrapper.findAll('#memo-day-tags button').find((button) => button.text() === '1일차')
    expect(dayOneTab).toBeDefined()
    await dayOneTab!.trigger('click')

    expect(confirmSpy).toHaveBeenCalledWith('작성 중인 내용을 버리고 다른 메모로 이동할까요?')
    expect(wrapper.get('#memo-day-tags .active-memo').text()).toBe('전체')
    expect((wrapper.get('#memo-textarea').element as HTMLTextAreaElement).value).toBe('아직 저장하지 않은 메모')
    confirmSpy.mockRestore()
  })

  it('메모가 다른 멤버에 의해 먼저 바뀌면 작성 중인 내용을 보존한다', async () => {
    connectedApis.planning.getNote.mockResolvedValue({
      id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
      content: '기존 메모', version: 3, deletedAt: null,
    })
    connectedApis.planning.saveNote.mockRejectedValue({
      response: { status: 409, data: { code: 'PLANNING_VERSION_CONFLICT' } },
    })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('.note-more').trigger('click')
    await wrapper.get('[aria-label="메모 수정"]').trigger('click')
    await wrapper.get('#memo-textarea').setValue('내가 작성 중인 메모')
    await wrapper.get('.sticky-board form').trigger('submit')
    await flushPromises()

    expect(connectedApis.planning.saveNote).toHaveBeenCalledWith('trip-1', {
      scopeType: 'TRIP', itineraryDayId: null,
    }, '내가 작성 중인 메모', 3)
    expect((wrapper.get('#memo-textarea').element as HTMLTextAreaElement).value).toBe('내가 작성 중인 메모')
    expect(wrapper.get('.memo-status').text()).toBe('다른 멤버가 먼저 수정했습니다.')
    expect(wrapper.get('.memo-reload-btn').text()).toBe('최신 메모 불러오기')
  })

  it('작성 중 실시간 메모 변경을 받아도 입력 내용을 갑자기 덮어쓰지 않는다', async () => {
    connectedApis.planning.getNote.mockResolvedValue({
      id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
      content: '기존 메모', version: 2, deletedAt: null,
    })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('.note-more').trigger('click')
    await wrapper.get('[aria-label="메모 수정"]').trigger('click')
    await wrapper.get('#memo-textarea').setValue('내 초안')

    realtime.instances[0].subscriptions.get('/topic/trips/trip-1/planning')?.({
      tripId: 'trip-1',
      actorUserId: 'user-2',
      eventType: 'planning.note.upserted',
      note: {
        id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
        content: '동행자가 저장한 메모', version: 3, deletedAt: null,
      },
    })
    await nextTick()

    expect((wrapper.get('#memo-textarea').element as HTMLTextAreaElement).value).toBe('내 초안')
    expect(wrapper.get('.memo-status').text()).toBe('다른 멤버가 먼저 수정했습니다.')
  })

  it('더 최신 실시간 이벤트 뒤에 도착한 저장 응답으로 상태를 되돌리지 않는다', async () => {
    connectedApis.planning.getNote.mockResolvedValue({
      id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
      content: '기존 메모', version: 2, deletedAt: null,
    })
    let resolveSave!: (value: unknown) => void
    connectedApis.planning.saveNote.mockReturnValue(new Promise((resolve) => {
      resolveSave = resolve
    }))
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    await wrapper.get('.note-more').trigger('click')
    await wrapper.get('[aria-label="메모 수정"]').trigger('click')
    await wrapper.get('#memo-textarea').setValue('내 저장 내용')
    await wrapper.get('.sticky-board form').trigger('submit')

    realtime.instances[0].subscriptions.get('/topic/trips/trip-1/planning')?.({
      tripId: 'trip-1',
      actorUserId: 'user-2',
      eventType: 'planning.note.upserted',
      note: {
        id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
        content: '동행자의 최신 메모', version: 4, deletedAt: null,
      },
    })
    resolveSave({
      note: {
        id: 'note-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
        content: '내 저장 내용', version: 3, deletedAt: null,
      },
    })
    await flushPromises()

    expect((wrapper.get('#memo-textarea').element as HTMLTextAreaElement).value).toBe('내 저장 내용')
    expect(wrapper.get('.memo-status').text()).toBe('다른 멤버가 먼저 수정했습니다.')
    expect(wrapper.find('.memo-reload-btn').exists()).toBe(true)
  })

	it('할 일은 응답 전에 진행률을 갱신하고 실패한 항목만 되돌린다', async () => {
    connectedApis.planning.getChecklists.mockResolvedValue([{
      id: 'checklist-1', scopeType: 'TRIP', itineraryDayId: null,
      items: ['one', 'two'].map((id, sortOrder) => ({ id, sortOrder, content: id, memberStatuses: [] })),
    }])
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    await wrapper.get('#todo-fab').trigger('click')
    await flushPromises()
    connectedApis.planning.getChecklists.mockClear()
    let rejectFirst!: (reason: Error) => void
    connectedApis.planning.updateMyItemStatus
      .mockReturnValueOnce(new Promise((_, reject) => { rejectFirst = reject }))
      .mockResolvedValueOnce({ memberStatus: { user: { id: 'user-1', displayName: '지훈' }, isCompleted: true } })
    const inputs = wrapper.findAll('#todo-list-items input')
    expect(wrapper.get('.todo-percent').text()).toBe('0%')
    await inputs[0]!.setValue(true)
    expect(wrapper.get('.todo-percent').text()).toBe('50%')
    const pending = inputs[0]!.element as HTMLInputElement
    expect(pending.disabled).toBe(false)
    expect(pending.getAttribute('aria-disabled')).toBe('true')
    pending.click()
    await nextTick()
    expect(pending.checked).toBe(true)
    expect(connectedApis.planning.updateMyItemStatus).toHaveBeenCalledTimes(1)
    expect(inputs[1]!.attributes('disabled')).toBeUndefined()
    await inputs[1]!.setValue(true)
    await flushPromises()
    expect(wrapper.get('.todo-percent').text()).toBe('100%')
    rejectFirst(new Error('failed'))
    await flushPromises()
    expect(wrapper.get('.todo-percent').text()).toBe('50%')
    expect((inputs[0]!.element as HTMLInputElement).checked).toBe(false)
    expect((inputs[1]!.element as HTMLInputElement).checked).toBe(true)
    expect(connectedApis.planning.getChecklists).not.toHaveBeenCalled()
  })

  it('실제 여행 멤버와 체크리스트 완료자의 프로필 이미지를 표시한다', async () => {
		connectedApis.planning.getChecklists.mockResolvedValue([{
			id: 'checklist-1', tripId: 'trip-1', scopeType: 'TRIP', itineraryDayId: null,
			title: '전체 체크리스트',
			items: [{
				id: 'todo-1', checklistId: 'checklist-1', sortOrder: 0, content: '여권 챙기기', deletedAt: null,
				memberStatuses: [{
					user: { id: 'user-1', displayName: '김지훈', profileImageUrl: 'https://cdn.example.com/user-1.jpg' },
					isCompleted: true, completedAt: '2026-06-22T00:00:00Z', updatedAt: '2026-06-22T00:00:00Z',
				}],
			}],
		}])
		holder.tripStore.fetchTrip.mockImplementationOnce(async () => {
			holder.tripStore.currentTrip = {
				id: 'trip-1', title: '대전 여행', displayDestination: '대전광역시', status: 'ACTIVE',
				myRole: 'OWNER', itineraryVersion: 3, createdAt: '2026-06-20', ownerUserId: 'user-1',
				regions: [], retrippedFromPostId: null,
				members: [{
					id: 'member-1', tripId: 'trip-1', role: 'OWNER', accessRole: 'OWNER', status: 'ACTIVE',
					joinedAt: '2026-06-20',
					user: { id: 'user-1', displayName: '김지훈', profileImageUrl: 'https://cdn.example.com/user-1.jpg' },
				}],
			}
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()

		expect(wrapper.get('.avatars .avatar-img').attributes('src')).toBe('https://cdn.example.com/user-1.jpg')
		await wrapper.get('.avatars .avatar-img').trigger('error')
		expect(wrapper.get('.avatars .avatar-img').attributes('data-companion')).toBe('BITE')
		await wrapper.get('#todo-fab').trigger('click')
		await flushPromises()
		expect(wrapper.get('.todo-member-avatar img').attributes('src')).toBe('https://cdn.example.com/user-1.jpg')
		expect(wrapper.get('.todo-member-avatar').attributes('title')).toContain('김지훈')
	})

	it('일정 장소를 다른 일차로 드래그하면 전체 재정렬 API를 호출한다', async () => {
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separators = wrapper.findAll('.day-separator')
		const stop = wrapper.get('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 320, width: 320, height: 320,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 72, top: 72, left: 0, right: 320, bottom: 104, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stop.element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 112, top: 112, left: 12, right: 300, bottom: 152, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)

		stop.find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 122 }))
		stop.element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 76 }))
		stop.element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 76 }))
		await flushPromises()

		expect(holder.state.reorder).toHaveBeenCalledWith({
			days: [
				{ dayId: 'unscheduled', sortOrder: 0, itemOrders: [{ itemId: 'item-1', sortOrder: 0 }] },
				{ dayId: 'day-1', sortOrder: 1, itemOrders: [] },
			],
		})
	})

	it('드래그가 취소되면 이동 표시를 지우고 순서를 저장하지 않는다', async () => {
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separators = wrapper.findAll('.day-separator')
		const stop = wrapper.get('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 320, width: 320, height: 320,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 72, top: 72, left: 0, right: 320, bottom: 104, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stop.element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 112, top: 112, left: 12, right: 300, bottom: 152, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)

		stop.find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 122 }))
		stop.element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 76 }))
		stop.element.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true, clientX: 40, clientY: 76 }))
		await flushPromises()

		expect(holder.state.reorder).not.toHaveBeenCalled()
		expect(stop.classes()).not.toContain('is-dragging')
		expect(itineraryEl.classList.contains('dragging-stop')).toBe(false)
	})

	it('삭제 영역으로 드래그하면 자동 스크롤을 멈추고 기존 위치를 복원한다', async () => {
		const requestFrame = vi.fn(() => 1)
		vi.stubGlobal('requestAnimationFrame', requestFrame)
		vi.stubGlobal('cancelAnimationFrame', vi.fn())
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()

		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		Object.defineProperty(itineraryEl, 'clientHeight', { configurable: true, value: 160 })
		Object.defineProperty(itineraryEl, 'scrollHeight', { configurable: true, value: 600 })
		itineraryEl.scrollTop = 80
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 160, width: 320, height: 160,
			toJSON: () => ({}),
		} as DOMRect)

		const stop = wrapper.get('.stop')
		vi.spyOn(stop.element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 124, top: 124, left: 12, right: 300, bottom: 164, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)
		const trashZone = wrapper.get('#trash-drop-zone')
		const nativeGetElementById = document.getElementById.bind(document)
		const getElementById = vi.spyOn(document, 'getElementById').mockImplementation((id) => (
			id === 'trash-drop-zone' ? trashZone.element as HTMLElement : nativeGetElementById(id)
		))
		vi.spyOn(trashZone.element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 120, top: 120, left: 0, right: 320, bottom: 180, width: 320, height: 60,
			toJSON: () => ({}),
		} as DOMRect)
		requestFrame.mockClear()

		stop.find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 130 }))
		stop.element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 150 }))
		expect(trashZone.classes()).toContain('is-drag-over-trash')
		expect(requestFrame).not.toHaveBeenCalled()

		stop.element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 150 }))
		await flushPromises()

		expect(holder.state.deleteItem).toHaveBeenCalledWith('item-1')
		expect(itineraryEl.scrollTop).toBe(80)
		getElementById.mockRestore()
	})

	it('드래그 임계값 전의 클릭 움직임은 일차·여행 카드·연결 그룹의 스크롤과 재정렬을 발생시키지 않는다', async () => {
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			callback(0)
			return 1
		})
		vi.stubGlobal('cancelAnimationFrame', vi.fn())
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [{
				id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
				date: '2026-07-01', title: null, sortOrder: 0,
				items: [
					{
						id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '첫 번째 장소',
						address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '두 번째 장소',
						address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-3', itineraryDayId: 'day-1', sortOrder: 2,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '세 번째 장소',
						address: null, lat: 36.37, lng: 127.4, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
					},
				],
			}]
			holder.state.routes.value = [{
				id: 'route-1',
				originItineraryItemId: 'item-1',
				destinationItineraryItemId: 'item-2',
			}]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		Object.defineProperty(itineraryEl, 'clientHeight', { configurable: true, value: 160 })
		Object.defineProperty(itineraryEl, 'scrollHeight', { configurable: true, value: 600 })
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 160, width: 320, height: 160,
			toJSON: () => ({}),
		} as DOMRect)

		const separator = wrapper.get('.day-separator')
		const stops = wrapper.findAll('.stop')
		;[separator.element, ...stops.map((stop) => stop.element)].forEach((element) => {
			vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
				x: 12, y: 136, top: 136, left: 12, right: 300, bottom: 176, width: 288, height: 40,
				toJSON: () => ({}),
			} as DOMRect)
		})

		const targets = [
			{ handle: separator.find('.grip-icon').element, element: separator.element },
			{ handle: stops[2].find('.stop-num').element, element: stops[2].element },
			{ handle: stops[0].find('.stop-num').element, element: stops[0].element },
		]

		for (const target of targets) {
			itineraryEl.scrollTop = 80
			target.handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 156 }))
			target.element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 158 }))
			target.element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 158 }))
			await nextTick()
			expect(itineraryEl.scrollTop).toBe(80)
		}

		expect(holder.state.reorder).not.toHaveBeenCalled()
	})

	it('여행 카드 클릭 시 itinerary 상태가 다시 반영되어도 기존 스크롤 위치를 유지한다', async () => {
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			callback(0)
			return 1
		})
		vi.stubGlobal('cancelAnimationFrame', vi.fn())
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [{
				id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
				date: '2026-07-01', title: null, sortOrder: 0,
				items: [{
					id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
					itemType: 'CUSTOM_PLACE', place: null, placeName: '첫 번째 장소',
					address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
					sourceStatus: 'AVAILABLE',
				}],
			}]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		Object.defineProperty(itineraryEl, 'clientHeight', { configurable: true, value: 160 })
		Object.defineProperty(itineraryEl, 'scrollHeight', { configurable: true, value: 600 })
		itineraryEl.scrollTop = 80

		const stop = wrapper.get('.stop')
		stop.find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 122 }))
		itineraryEl.scrollTop = 0
		holder.state.days.value = holder.state.days.value.map((day: any) => ({
			...day,
			items: day.items.map((item: any) => ({ ...item })),
		}))
		await nextTick()
		await flushPromises()

		expect(itineraryEl.scrollTop).toBe(80)
	})

	it('순서 저장이 stale snapshot으로 실패하면 최신 전체 일정으로 보강해 한 번 재시도한다', async () => {
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		holder.state.reorder
			.mockRejectedValueOnce(new Error('stale itinerary version'))
			.mockResolvedValueOnce({})
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [
				{
					id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
					date: '2026-07-01', title: null, sortOrder: 0,
					items: [
						{
							id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
							itemType: 'CUSTOM_PLACE', place: null, placeName: '자유 시간',
							address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
							sourceStatus: 'AVAILABLE',
						},
						{
							id: 'item-extra', itineraryDayId: 'day-1', sortOrder: 1,
							itemType: 'CUSTOM_PLACE', place: null, placeName: '새로 추가된 일정',
							address: null, lat: null, lng: null, thumbnailUrl: null,
							sourceStatus: 'AVAILABLE',
						},
					],
				},
				{
					id: 'unscheduled', tripId: 'trip-1', groupType: 'UNSCHEDULED', dayNumber: null,
					date: null, title: null, sortOrder: 1, items: [],
				},
			]
		})

		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separators = wrapper.findAll('.day-separator')
		const stop = wrapper.get('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 320, width: 320, height: 320,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 72, top: 72, left: 0, right: 320, bottom: 104, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stop.element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 112, top: 112, left: 12, right: 300, bottom: 152, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)

		stop.find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 122 }))
		stop.element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 76 }))
		stop.element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 76 }))
		await flushPromises()

		expect(holder.state.reorder).toHaveBeenCalledTimes(2)
		expect(holder.state.reorder).toHaveBeenNthCalledWith(2, {
			days: [
				{ dayId: 'unscheduled', sortOrder: 0, itemOrders: [{ itemId: 'item-1', sortOrder: 0 }] },
				{ dayId: 'day-1', sortOrder: 1, itemOrders: [{ itemId: 'item-extra', sortOrder: 0 }] },
			],
		})
		expect(wrapper.text()).not.toContain('일정 순서를 저장하지 못해 최신 상태로 되돌렸습니다.')
	})

	it('전체 보기에서 일차 구분선을 드래그해도 해당 일차 일정 카드는 함께 이동하지 않는다', async () => {
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [
				{
					id: 'unscheduled', tripId: 'trip-1', groupType: 'UNSCHEDULED', dayNumber: null,
					date: null, title: null, sortOrder: 0, items: [],
				},
				{
					id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
					date: '2026-07-01', title: null, sortOrder: 1,
					items: [{
						id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '첫째 날 장소',
						address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					}],
				},
				{
					id: 'day-2', tripId: 'trip-1', groupType: 'DAY', dayNumber: 2,
					date: '2026-07-02', title: null, sortOrder: 2,
					items: [{
						id: 'item-2', itineraryDayId: 'day-2', sortOrder: 0,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '둘째 날 장소',
						address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					}],
				},
			]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separators = wrapper.findAll('.day-separator')
		const stops = wrapper.findAll('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 360, width: 320, height: 360,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 48, top: 48, left: 0, right: 320, bottom: 80, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stops[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 88, top: 88, left: 12, right: 300, bottom: 128, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separators[2].element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 136, top: 136, left: 0, right: 320, bottom: 168, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stops[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 176, top: 176, left: 12, right: 300, bottom: 216, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)

		separators[2].find('.grip-icon').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 280, clientY: 146 }))
		separators[2].element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 280, clientY: 54 }))
		separators[2].element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 280, clientY: 54 }))
		await flushPromises()

		expect(holder.state.reorder).toHaveBeenCalledWith({
			days: [
				{ dayId: 'unscheduled', sortOrder: 0, itemOrders: [] },
				{ dayId: 'day-2', sortOrder: 1, itemOrders: [] },
				{
					dayId: 'day-1',
					sortOrder: 2,
					itemOrders: [
						{ itemId: 'item-1', sortOrder: 0 },
						{ itemId: 'item-2', sortOrder: 1 },
					],
				},
			],
		})
	})

	it('특정 일차 보기에서 카드 순서를 위로 드래그하면 구분선을 제외하고 저장한다', async () => {
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [
				{
					id: 'unscheduled', tripId: 'trip-1', groupType: 'UNSCHEDULED', dayNumber: null,
					date: null, title: null, sortOrder: 0, items: [],
				},
				{
					id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
					date: '2026-07-01', title: null, sortOrder: 1,
					items: [
						{
							id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
							itemType: 'CUSTOM_PLACE', place: null, placeName: '첫 번째 장소',
							address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
							sourceStatus: 'AVAILABLE',
						},
						{
							id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
							itemType: 'CUSTOM_PLACE', place: null, placeName: '두 번째 장소',
							address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null,
							sourceStatus: 'AVAILABLE',
						},
					],
				},
			]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()
		const dayTab = wrapper.findAll('.day-tab').find((button) => button.text().includes('1일차'))
		expect(dayTab).toBeTruthy()
		await dayTab!.trigger('click')
		await nextTick()

		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separator = wrapper.get('.day-separator')
		const stops = wrapper.findAll('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 260, width: 320, height: 260,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separator.element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stops[0].element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 40, top: 40, left: 12, right: 300, bottom: 80, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(stops[1].element, 'getBoundingClientRect').mockReturnValue({
			x: 12, y: 88, top: 88, left: 12, right: 300, bottom: 128, width: 288, height: 40,
			toJSON: () => ({}),
		} as DOMRect)

		stops[1].find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 98 }))
		stops[1].element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 48 }))
		stops[1].element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 48 }))
		await flushPromises()

		expect(holder.state.reorder).toHaveBeenCalledWith({
			days: [
				{ dayId: 'unscheduled', sortOrder: 0, itemOrders: [] },
				{
					dayId: 'day-1',
					sortOrder: 1,
					itemOrders: [
						{ itemId: 'item-2', sortOrder: 0 },
						{ itemId: 'item-1', sortOrder: 1 },
					],
				},
			],
		})
	})

	it('연결된 카드 체인을 드래그하면 붙어 있는 그룹 단위로 이동하고 경로를 삭제하지 않는다', async () => {
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [{
				id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
				date: '2026-07-01', title: null, sortOrder: 0,
				items: [
					{
						id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '첫 번째 장소',
						address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '두 번째 장소',
						address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-3', itineraryDayId: 'day-1', sortOrder: 2,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '세 번째 장소',
						address: null, lat: 36.37, lng: 127.4, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
				],
			}]
			holder.state.routes.value = [{
				id: 'route-1',
				originItineraryItemId: 'item-1',
				destinationItineraryItemId: 'item-2',
			}]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()

		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separator = wrapper.get('.day-separator')
		const stops = wrapper.findAll('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 320, width: 320, height: 320,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separator.element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		;[40, 88, 136].forEach((top, index) => {
			vi.spyOn(stops[index].element, 'getBoundingClientRect').mockReturnValue({
				x: 12, y: top, top, left: 12, right: 300, bottom: top + 40, width: 288, height: 40,
				toJSON: () => ({}),
			} as DOMRect)
		})

		stops[1].find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 98 }))
		stops[1].element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 190 }))
		stops[1].element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 190 }))
		await flushPromises()

		expect(holder.state.deleteRoute).not.toHaveBeenCalled()
		expect(holder.state.reorder).toHaveBeenCalledWith({
			days: [{
				dayId: 'day-1',
				sortOrder: 0,
				itemOrders: [
					{ itemId: 'item-3', sortOrder: 0 },
					{ itemId: 'item-1', sortOrder: 1 },
					{ itemId: 'item-2', sortOrder: 2 },
				],
			}],
		})
	})

	it('연결된 카드 사이로 다른 여행 카드가 끼어들 수 없도록 그룹 앞에 배치한다', async () => {
		holder.state.fetchItinerary.mockImplementationOnce(async () => {
			holder.state.days.value = [{
				id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
				date: '2026-07-01', title: null, sortOrder: 0,
				items: [
					{
						id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '첫 번째 장소',
						address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '두 번째 장소',
						address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
					{
						id: 'item-3', itineraryDayId: 'day-1', sortOrder: 2,
						itemType: 'CUSTOM_PLACE', place: null, placeName: '세 번째 장소',
						address: null, lat: 36.37, lng: 127.4, thumbnailUrl: null,
						sourceStatus: 'AVAILABLE',
					},
				],
			}]
			holder.state.routes.value = [{
				id: 'route-1',
				originItineraryItemId: 'item-1',
				destinationItineraryItemId: 'item-2',
			}]
		})
		const wrapper = mount(RoutePage, {
			global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
		})
		await flushPromises()

		const itineraryEl = wrapper.get('[data-sidebar-itinerary]').element as HTMLElement
		const separator = wrapper.get('.day-separator')
		const stops = wrapper.findAll('.stop')
		vi.spyOn(itineraryEl, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 320, width: 320, height: 320,
			toJSON: () => ({}),
		} as DOMRect)
		vi.spyOn(separator.element, 'getBoundingClientRect').mockReturnValue({
			x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 32, width: 320, height: 32,
			toJSON: () => ({}),
		} as DOMRect)
		;[40, 88, 136].forEach((top, index) => {
			vi.spyOn(stops[index].element, 'getBoundingClientRect').mockReturnValue({
				x: 12, y: top, top, left: 12, right: 300, bottom: top + 40, width: 288, height: 40,
				toJSON: () => ({}),
			} as DOMRect)
		})

		stops[2].find('.stop-num').element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 146 }))
		stops[2].element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 80 }))
		expect(stops[0].classes()).toContain('is-drag-over-top')
		expect(stops[1].classes()).not.toContain('is-drag-over-top')
		stops[2].element.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 40, clientY: 80 }))
		await flushPromises()

		expect(holder.state.reorder).toHaveBeenCalledWith({
			days: [{
				dayId: 'day-1',
				sortOrder: 0,
				itemOrders: [
					{ itemId: 'item-3', sortOrder: 0 },
					{ itemId: 'item-1', sortOrder: 1 },
					{ itemId: 'item-2', sortOrder: 2 },
				],
			}],
		})
	})

  it('route의 trip 일정과 일차 미정을 실제 상태에서 표시한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(holder.state.fetchItinerary).toHaveBeenCalledOnce()
    expect(holder.tripStore.fetchTrip).toHaveBeenCalledWith('trip-1')
    expect(wrapper.text()).toContain('대전 여행')
    expect(wrapper.text()).toContain('대전광역시')
    expect(wrapper.text()).toContain('1일차')
    expect(wrapper.text()).toContain('일차 미정')
    expect(wrapper.text()).toContain('자유 시간')
    expect(wrapper.findComponent(MapboxItineraryMap).props('stops')).toEqual([
      expect.objectContaining({ id: 'item-1', title: '자유 시간', lat: 36.35, lng: 127.38 }),
    ])
    expect(wrapper.text()).toContain('일정 추가')

    await wrapper.get('.add-stop-dashed').trigger('click')
    expect(wrapper.find('.search-panel-header .search-panel-custom-trigger').exists()).toBe(false)
    const customScheduleTrigger = wrapper.get('.add-stop-container .search-panel-custom-trigger')
    await customScheduleTrigger.trigger('click')
    const customScheduleForm = wrapper.get('.add-stop-container .custom-schedule-form')
    expect(wrapper.find('.search-panel-body .custom-schedule-form').exists()).toBe(false)
    expect(customScheduleForm.element.compareDocumentPosition(customScheduleTrigger.element) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(wrapper.get('#inline-custom-submit').attributes('disabled')).toBeDefined()
    await wrapper.get('.custom-presets button').trigger('click')
    expect((wrapper.get('#inline-custom-title').element as HTMLInputElement).value).toBe('점심 식사')
    await customScheduleForm.trigger('submit')
    expect(holder.state.createItem).toHaveBeenCalledWith({
      itineraryDayId: 'day-1',
      sortOrder: 1,
      itemType: 'CUSTOM_PLACE',
      placeName: '점심 식사',
    })
  })

  it('경로 연결 펜에서 다른 지도 도구로 전환하면 활성 효과와 대기 선택을 해제한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    const routePenButton = wrapper.get('[data-tool="route-pen"]')
    const eraserButton = wrapper.get('[data-tool="eraser"]')

    await routePenButton.trigger('click')
    await wrapper.get('.stop').trigger('click')
    await nextTick()

    expect(routePenButton.classes()).toContain('active')
    expect(wrapper.get('.map-canvas').classes()).toContain('navigation-guide-mode')
    expect(wrapper.getComponent(MapboxItineraryMap).props('navigationMode')).toBe(true)
    expect(wrapper.get('.stop').classes()).toContain('route-pen-pending')

    await eraserButton.trigger('click')
    await nextTick()

    expect(routePenButton.classes()).not.toContain('active')
    expect(eraserButton.classes()).toContain('active')
    expect(wrapper.get('.map-canvas').classes()).not.toContain('navigation-guide-mode')
    expect(wrapper.getComponent(MapboxItineraryMap).props('navigationMode')).toBe(false)
    expect(wrapper.get('.stop').classes()).not.toContain('route-pen-pending')
  })

  it('툴박스 3D 보기 버튼으로 Mapbox Standard 뷰를 켜고 경로 연결 펜 진입 시 해제한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    const standardViewButton = wrapper.get('[data-toggle="standard-view"]')
    expect(standardViewButton.attributes('aria-pressed')).toBe('false')
    expect(wrapper.getComponent(MapboxItineraryMap).props('standardView')).toBe(false)

    await standardViewButton.trigger('click')
    await nextTick()

    expect(standardViewButton.attributes('aria-pressed')).toBe('true')
    expect(standardViewButton.classes()).toContain('is-on')
    expect(wrapper.getComponent(MapboxItineraryMap).props('standardView')).toBe(true)

    await wrapper.get('[data-tool="route-pen"]').trigger('click')
    await nextTick()

    expect(wrapper.getComponent(MapboxItineraryMap).props('navigationMode')).toBe(true)
    expect(wrapper.getComponent(MapboxItineraryMap).props('standardView')).toBe(false)
    expect(wrapper.get('[data-toggle="standard-view"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-toggle="standard-view"]').attributes('aria-label')).toBe('지도 틸트 초기화')
  })

  it('기본 선택과 경로 연결 펜을 왕복 전환하면 활성 상태가 한 버튼에만 남는다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    const cursorButton = wrapper.get('[data-tool="cursor"]')
    const routePenButton = wrapper.get('[data-tool="route-pen"]')

    expect(cursorButton.classes()).toContain('active')
    expect(cursorButton.attributes('aria-pressed')).toBe('true')
    expect(routePenButton.classes()).not.toContain('active')
    expect(routePenButton.attributes('aria-pressed')).toBe('false')

    await routePenButton.trigger('click')
    await nextTick()

    expect(cursorButton.classes()).not.toContain('active')
    expect(cursorButton.attributes('aria-pressed')).toBe('false')
    expect(routePenButton.classes()).toContain('active')
    expect(routePenButton.attributes('aria-pressed')).toBe('true')

    await cursorButton.trigger('click')
    await nextTick()

    expect(cursorButton.classes()).toContain('active')
    expect(cursorButton.attributes('aria-pressed')).toBe('true')
    expect(routePenButton.classes()).not.toContain('active')
    expect(routePenButton.attributes('aria-pressed')).toBe('false')
  })

  it('긴 일차 메모는 원문을 유지하고 지도 위치를 연결해 보드에서 다시 읽는다', async () => {
    const content = '여행 준비와 예약 정보를 공유해요. '.repeat(20) + '마지막 줄'
    connectedApis.planning.getNote.mockImplementation(async (_id, scope) => scope.scopeType === 'DAY'
      ? { ...scope, id: 'old-' + scope.itineraryDayId, version: 3, content } : null)
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    await wrapper.get('#memo-fab').trigger('click')
    await flushPromises()
    const day = wrapper.findAll('#memo-day-tags button').find(b => b.text() === '1일차')!
    await day.trigger('click')
    await flushPromises()
    expect(wrapper.get('.sticky-board article p').text()).toBe(content)
    expect(wrapper.find('.note-menu').exists()).toBe(false)
    await wrapper.get('.note-more').trigger('click')
    expect(wrapper.get('.note-menu').text()).toContain('삭제')
    await wrapper.get('.note-more').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.note-menu').exists()).toBe(false)
    await wrapper.get('.sticky-board article .note-pin').trigger('click')
    const map = wrapper.getComponent(MapboxItineraryMap)
    map.vm.$emit('mapObjectPlace', { centerLng: 127, centerLat: 36, widthMeters: 100, heightMeters: 100, rotationDeg: 0 })
    await flushPromises()
    const note = holder.state.createDrawing.mock.calls[0][0]
    expect(note.style.sourceNoteId).toBe('old-' + note.itineraryDayId)
    expect(note.style.pinned).toBe(true)
    holder.state.mapDrawings.value = [{ ...note, id: 'pin', version: 1 }]
    await flushPromises()
    expect(map.props('mapObjects')?.[0]?.label).toHaveLength(100)
    map.vm.$emit('readNote', 'pin')
    await flushPromises()
    expect(wrapper.get('.note-expand').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('.sticky-board article p').text()).toBe(content)
    expect(connectedApis.planning.deleteNote).not.toHaveBeenCalled()
  })

  it('공유 메모는 보드에 보관하고 지도에서 고른 위치에만 붙인다', async () => {
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    await wrapper.get('#memo-fab').trigger('click')
    expect(wrapper.find('#note-tools').exists()).toBe(false)
    expect(wrapper.find('#memo-textarea').exists()).toBe(false)
    await wrapper.get('.add-note').trigger('click')
    expect(wrapper.find('.sticky-board article #memo-textarea').exists()).toBe(true)
    await wrapper.get('.note-tools-trigger').trigger('click')
    expect(wrapper.findAll('.paper-color')).toHaveLength(4)
    await wrapper.get('[aria-label="민트"]').trigger('click')
    expect(wrapper.find('#note-tools').exists()).toBe(false)
    await wrapper.get('.sticky-board textarea').setValue('역 앞에서 만나요')
    await wrapper.get('.sticky-board form').trigger('submit')
    await flushPromises()
    const note = holder.state.createDrawing.mock.calls[0][0]
    expect(note.label).toBe('역 앞에서 만나요')
    expect(note.style).toMatchObject({ kind: 'sticky-note', pinned: false, paper: 2 })
    holder.state.mapDrawings.value = [{ ...note, id: 'sticky', version: 1 }]
    await nextTick()
    const map = wrapper.getComponent(MapboxItineraryMap)
    expect(map.props('mapObjects')).toHaveLength(0)
    await wrapper.get('.sticky-board article .note-pin').trigger('click')
    expect(map.props('mapObjectPlacement')).toBe(true)
    map.vm.$emit('mapObjectPlace', { centerLng: 127.1, centerLat: 37.5, widthMeters: 100, heightMeters: 100, rotationDeg: 0 })
    realtime.instances[0].subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.lock', tripId: 'trip-1', drawingId: 'sticky', locked: true,
      userId: 'user-1', clientId: 'session-1', expiresAt: new Date(Date.now() + 15_000).toISOString(),
    })
    await flushPromises()
    expect(holder.state.updateDrawing).toHaveBeenCalledWith('sticky', expect.objectContaining({
      geometry: { type: 'Point', coordinates: [127.1, 37.5] },
      style: { ...note.style, pinned: true },
    }))
    expect(map.props('mapObjectPlacement')).toBe(false)
  })

  it('스티커를 한 번 배치하면 기본 선택 도구로 돌아간다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('[data-tool="sticker"]').trigger('click')
    await nextTick()
    expect(wrapper.getComponent(MapboxItineraryMap).props('drawingTool')).toBe('sticker')

    wrapper.getComponent(MapboxItineraryMap).vm.$emit('mapObjectPlace', {
      centerLng: 127.1,
      centerLat: 37.5,
      widthMeters: 800,
      heightMeters: 800,
      rotationDeg: 0,
    })
    await flushPromises()

    expect(holder.state.createDrawing).toHaveBeenCalledWith(expect.objectContaining({
      drawingType: 'STICKER',
      stickerCode: 'HEART',
    }))
    expect(wrapper.getComponent(MapboxItineraryMap).props('drawingTool')).toBe('cursor')
    expect(wrapper.get('[data-tool="cursor"]').classes()).toContain('active')
  })

  it('KTO 일정 장소의 접근성을 batch 조회해 지도 마커에 전달한다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [{
          id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
          itemType: 'PLACE', place: { provider: 'KTO', externalPlaceId: '126508' },
          placeName: '해운대해수욕장', address: '부산 해운대구',
          lat: 35.1587, lng: 129.1604, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
        }],
      }]
    })
    connectedApis.place.getAccessibilityBatch.mockResolvedValueOnce({
      'KTO:126508': {
        openingHours: '09:00~18:00',
        closedDays: null,
        parkingType: 'FREE',
        flags: ['WHEELCHAIR'],
      },
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(connectedApis.place.getAccessibilityBatch).toHaveBeenCalledWith([
      { provider: 'KTO', externalPlaceId: '126508' },
    ])
    expect(wrapper.getComponent(MapboxItineraryMap).props('stops')).toEqual([
      expect.objectContaining({
        placeId: '126508',
        accessibility: expect.objectContaining({ flags: ['WHEELCHAIR'] }),
      }),
    ])
  })

  it.each(['WALKING', 'CYCLING', 'DRIVING'] as const)('경로 펜에서 선택한 %s 이동수단으로 두 장소를 연결한다', async (mode) => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
    })
    holder.state.mapMatchRoute.mockResolvedValueOnce({
      id: 'route-1',
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      mode: 'WALKING',
      provider: 'MAPBOX',
      providerProfile: 'walking',
      geometryFormat: 'GEOJSON',
      geometry: { type: 'LineString', coordinates: [[127.38, 36.35], [127.39, 36.36]] },
      distanceMeters: null,
      durationSeconds: null,
      confidence: null,
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    const visibleStopsBeforeConnecting = wrapper.getComponent(MapboxItineraryMap).props('stops')
    await wrapper.get('button[data-tool="route-pen"]').trigger('click')
    expect(wrapper.getComponent(MapboxItineraryMap).props('stops')).toEqual(visibleStopsBeforeConnecting)
    await nextTick()
    const modeLabels = {
      WALKING: '도보',
      CYCLING: '자전거',
      DRIVING: '자동차',
    } as const
    await wrapper.get(`#route-mode-popover button[aria-label="${modeLabels[mode]}"]`).trigger('click')
    map.vm.$emit('selectPlace', undefined, undefined, 'item-1')
    await nextTick()
    map.vm.$emit('selectPlace', undefined, undefined, 'item-2')
    await flushPromises()

    expect(holder.state.mapMatchRoute).toHaveBeenCalledWith({
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      mode,
      coordinates: [{ lng: 127.38, lat: 36.35 }, { lng: 127.39, lat: 36.36 }],
    })
    expect(connectedApis.swipe.getRecommendations).toHaveBeenCalledWith('trip-1', expect.objectContaining({
      tab: 'BASIC',
      page: 0,
      size: 30,
    }))
  })

  it('sends at most 25 Directions waypoints when many route points are selected', async () => {
    vi.stubGlobal('fetch', vi.fn())
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
    })
    holder.state.mapMatchRoute.mockResolvedValueOnce({
      id: 'route-1',
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      mode: 'WALKING',
      provider: 'MAPBOX',
      providerProfile: 'walking',
      geometryFormat: 'GEOJSON',
      geometry: { type: 'LineString', coordinates: [[127.38, 36.35], [127.39, 36.36]] },
      distanceMeters: null,
      durationSeconds: null,
      confidence: null,
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    await wrapper.get('button[data-tool="route-pen"]').trigger('click')
    map.vm.$emit('selectPlace', undefined, undefined, 'item-1')
    await nextTick()
    for (let index = 0; index < 120; index += 1) {
      map.vm.$emit('routePoint', { lng: 127.381 + index / 100000, lat: 36.351 + index / 100000 })
    }
    await nextTick()
    map.vm.$emit('selectPlace', undefined, undefined, 'item-2')
    await flushPromises()

    expect(fetch).not.toHaveBeenCalled()
    const request = holder.state.mapMatchRoute.mock.calls[0][0]
    expect(request.coordinates).toHaveLength(25)
    expect(request.coordinates[0]).toEqual({ lng: 127.38, lat: 36.35 })
    expect(request.coordinates.at(-1)).toEqual({ lng: 127.39, lat: 36.36 })
    expect(request.radiuses).toBeUndefined()
    expect(request.tidy).toBeUndefined()
  })

  it('경로 펜에서 지도 위에 찍은 중간점을 포함해 두 일정 장소를 연결한다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
    })
    holder.state.mapMatchRoute.mockResolvedValueOnce({
      id: 'route-1',
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      mode: 'WALKING',
      provider: 'MAPBOX',
      providerProfile: 'walking',
      geometryFormat: 'GEOJSON',
      geometry: {
        type: 'LineString',
        coordinates: [[127.38, 36.35], [127.385, 36.358], [127.39, 36.36]],
      },
      distanceMeters: null,
      durationSeconds: null,
      confidence: null,
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const waypoint = { lng: 127.385, lat: 36.358 }

    await wrapper.get('button[data-tool="route-pen"]').trigger('click')
    map.vm.$emit('selectPlace', undefined, undefined, 'item-1')
    await nextTick()
    map.vm.$emit('routePoint', waypoint)
    await nextTick()
    expect(wrapper.getComponent(MapboxItineraryMap).props('routeWaypoints')).toEqual([waypoint])

    map.vm.$emit('selectPlace', undefined, undefined, 'item-2')
    await flushPromises()

    expect(holder.state.mapMatchRoute).toHaveBeenCalledWith({
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      mode: 'WALKING',
      coordinates: [
        { lng: 127.38, lat: 36.35 },
        waypoint,
        { lng: 127.39, lat: 36.36 },
      ],
    })
    expect(wrapper.getComponent(MapboxItineraryMap).props('routeWaypoints')).toEqual([])
    expect(holder.state.createDrawing).not.toHaveBeenCalled()
    expect(connectedApis.swipe.getRecommendations).toHaveBeenCalledWith('trip-1', expect.objectContaining({
      tab: 'BASIC',
      page: 0,
      size: 30,
    }))
    expect(wrapper.find('.route-connector').exists()).toBe(true)
    const groupedStops = wrapper.findAll('.stop.route-grouped')
    expect(groupedStops).toHaveLength(2)
    expect(groupedStops[0].classes()).toContain('route-group-start')
    expect(groupedStops[1].classes()).toContain('route-group-end')
  })

  it('출발 관광지 선택 전 찍은 경로 중간점은 저장하지 않는다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    await wrapper.get('button[data-tool="route-pen"]').trigger('click')
    map.vm.$emit('routePoint', { lng: 127.385, lat: 36.355 })
    await nextTick()

    expect(wrapper.getComponent(MapboxItineraryMap).props('routeWaypoints')).toEqual([])
    expect(holder.state.mapMatchRoute).not.toHaveBeenCalled()
  })

  it('경로 펜에서 들어온 drawingCreate 이벤트는 지도 그림이나 경로를 만들지 않는다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    await wrapper.get('button[data-tool="route-pen"]').trigger('click')
    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127.376, lat: 36.346 }, { lng: 127.394, lat: 36.364 }],
      color: '#6d4aff',
      width: 5,
    })
    await flushPromises()

    expect(holder.state.mapMatchRoute).not.toHaveBeenCalled()
    expect(holder.state.createDrawing).not.toHaveBeenCalled()
    expect(map.props('drawings')).toEqual([])
  })

  it('2일차에 연결된 여행 카드 실선은 2일차 색상 클래스를 사용하고 단일 선 요소로 표시한다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [
        {
          id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
          date: '2026-07-01', title: null, sortOrder: 0,
          items: [{
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '첫째 날',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          }],
        },
        {
          id: 'day-2', tripId: 'trip-1', groupType: 'DAY', dayNumber: 2,
          date: '2026-07-02', title: null, sortOrder: 1,
          items: [
            {
              id: 'item-2', itineraryDayId: 'day-2', sortOrder: 0,
              itemType: 'CUSTOM_PLACE', place: null, placeName: '둘째 날 출발',
              address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
            },
            {
              id: 'item-3', itineraryDayId: 'day-2', sortOrder: 1,
              itemType: 'CUSTOM_PLACE', place: null, placeName: '둘째 날 도착',
              address: null, lat: 36.37, lng: 127.4, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
            },
          ],
        },
      ]
      holder.state.routes.value = [{
        id: 'route-2',
        originItineraryItemId: 'item-2',
        destinationItineraryItemId: 'item-3',
      }]
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.route-connector').classes()).toContain('day-color-2')
    expect(wrapper.findAll('.route-connector-line')).toHaveLength(1)
  })

  it('새로고침 후 기존 연결 경로로 주변 관광지를 다시 불러온다', async () => {
    holder.state.routes.value = [{
      id: 'route-1',
      originItineraryItemId: 'item-1',
      destinationItineraryItemId: 'item-2',
      geometry: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [{ lng: 127.38, lat: 36.35 }, { lng: 127.39, lat: 36.36 }],
        },
      },
    }]
    connectedApis.swipe.getRecommendations.mockResolvedValueOnce({
      items: [{
        place: {
          provider: 'KTO',
          externalPlaceId: 'nearby-1',
          placeName: '주변 명소',
          category: '관광지',
          lat: 36.355,
          lng: 127.385,
        },
      }],
      page: { page: 0, size: 30, totalElements: 1, totalPages: 1, sort: [] },
    })
    connectedApis.place.getAccessibilityBatch.mockResolvedValueOnce({
      'KTO:nearby-1': {
        openingHours: null,
        closedDays: null,
        parkingType: 'UNKNOWN',
        flags: ['WHEELCHAIR'],
        unavailableFlags: [],
      },
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    // 주변 추천은 기본으로 켜져 있어, 경로가 있으면 마운트 직후 경로 범위로 조회된다.
    expect(connectedApis.swipe.getRecommendations).toHaveBeenCalledWith('trip-1', expect.objectContaining({
      bbox: '127.365,36.335,127.405,36.375',
      tab: 'BASIC',
      page: 0,
      size: 30,
    }))
    expect(connectedApis.place.getAccessibilityBatch).toHaveBeenCalledWith([
      { provider: 'KTO', externalPlaceId: 'nearby-1' },
    ])
    expect(wrapper.getComponent(MapboxItineraryMap).props('nearbyPlaces')).toEqual([expect.objectContaining({
      externalPlaceId: 'nearby-1',
      accessibility: expect.objectContaining({ flags: ['WHEELCHAIR'] }),
      title: '주변 명소',
    })])
  })

  it('생성된 경로가 없으면 주변 여행지를 일정 위치 기준으로 조회하지 않는다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('.nearby-toggle').trigger('click')
    await flushPromises()

    expect(connectedApis.swipe.getRecommendations).not.toHaveBeenCalled()
    expect(wrapper.getComponent(MapboxItineraryMap).props('nearbyPlaces')).toEqual([])
  })

  it('마지막 경로가 삭제되면 주변 여행지 표시를 끄고 마커를 비운다', async () => {
    holder.state.fetchItinerary.mockImplementationOnce(async () => {
      holder.state.days.value = [{
        id: 'day-1', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
        date: '2026-07-01', title: null, sortOrder: 0,
        items: [
          {
            id: 'item-1', itineraryDayId: 'day-1', sortOrder: 0,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '출발지',
            address: null, lat: 36.35, lng: 127.38, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
          {
            id: 'item-2', itineraryDayId: 'day-1', sortOrder: 1,
            itemType: 'CUSTOM_PLACE', place: null, placeName: '도착지',
            address: null, lat: 36.36, lng: 127.39, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
          },
        ],
      }]
      holder.state.routes.value = [{
        id: 'route-1',
        originItineraryItemId: 'item-1',
        destinationItineraryItemId: 'item-2',
        geometry: { type: 'LineString', coordinates: [[127.38, 36.35], [127.39, 36.36]] },
      }]
    })
    connectedApis.swipe.getRecommendations.mockResolvedValueOnce({
      items: [{
        place: {
          provider: 'KTO',
          externalPlaceId: 'nearby-1',
          placeName: '주변 명소',
          category: '관광지',
          lat: 36.355,
          lng: 127.385,
        },
      }],
      page: { page: 0, size: 30, totalElements: 1, totalPages: 1, sort: [] },
    })

    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    // 기본으로 켜져 있으므로 경로가 있으면 마운트 직후 주변 추천이 채워진다.
    expect(wrapper.getComponent(MapboxItineraryMap).props('nearbyPlaces')).toHaveLength(1)

    await wrapper.get('.route-connector').trigger('click')
    await flushPromises()

    // 경로가 사라지면 마커는 비지만(테스트 환경엔 지도 뷰포트가 없음) 추천 자체는 계속 켜둔다.
    expect(holder.state.deleteRoute).toHaveBeenCalledWith('route-1')
    expect(wrapper.getComponent(MapboxItineraryMap).props('nearbyPlaces')).toEqual([])
    expect(wrapper.get('.nearby-toggle').attributes('aria-pressed')).toBe('true')
  })

  it('주변 관광지 상세를 열고 상세 패널에서 일정에 추가한다', async () => {
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO',
      externalPlaceId: 'nearby-1',
      placeName: '주변 명소',
      address: '대전광역시 중구',
      lat: 36.355,
      lng: 127.385,
      thumbnailUrl: 'https://cdn.example.com/nearby.jpg',
      photos: ['https://cdn.example.com/nearby-detail.jpg'],
      description: '도심에서 산책하기 좋은 주변 관광지입니다.',
      category: '관광지',
    })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    wrapper.getComponent(MapboxItineraryMap).vm.$emit('selectNearbyPlace', 'KTO', 'nearby-1')
    await flushPromises()

    expect(wrapper.get('.detailbar-main-title').text()).toBe('주변 명소')
    expect(wrapper.get('.photo-counter').text()).toBe('1 / 2')
    await wrapper.get('[aria-label="다음 사진"]').trigger('click')
    expect(wrapper.get('.detailbar-hero').attributes('src')).toContain('nearby-detail.jpg')
    await wrapper.get('[aria-label="다음 사진"]').trigger('click')
    expect(wrapper.get('.photo-counter').text()).toBe('1 / 2')
    await wrapper.get('.detailbar-hero').trigger('error')
    expect(wrapper.find('.photo-counter').exists()).toBe(false)
    expect(wrapper.get('.detailbar-hero').attributes('src')).toContain('nearby-detail.jpg')
    expect(wrapper.get('.detailbar-desc-text').text()).toContain('도심에서 산책하기 좋은')
    const saveButton = wrapper.get('.detailbar-save-place-btn')
    expect(saveButton.text()).toContain('슈퍼라이크')
    await saveButton.trigger('click')
    await flushPromises()
    expect(connectedApis.swipe.react).toHaveBeenCalledWith('KTO', 'nearby-1', 'SUPER_LIKE')
    expect(connectedApis.swipe.savePlace).toHaveBeenCalledWith('KTO', 'nearby-1')
    const addButton = wrapper.get('.detailbar-add-plan-btn')
    expect(addButton.text()).toContain('일정에 추가')
    await addButton.trigger('click')
    await flushPromises()

    expect(holder.state.createItem).toHaveBeenCalledWith(expect.objectContaining({
      itineraryDayId: 'unscheduled',
      sortOrder: 0,
      itemType: 'PLACE',
      place: { provider: 'KTO', externalPlaceId: 'nearby-1' },
      placeName: '주변 명소',
      thumbnailUrl: 'https://cdn.example.com/nearby.jpg',
    }))
  })

  it('저장된 썸네일이 없으면 장소 상세 이미지로 지도 카드를 보충한다', async () => {
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO', externalPlaceId: '10001', placeName: '경복궁', address: '서울 종로구',
      lat: 37.5796, lng: 126.977, thumbnailUrl: 'https://cdn.example.com/gyeongbokgung.jpg', photos: [],
    })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    holder.state.days.value = [{
      id: 'day-image', tripId: 'trip-1', groupType: 'DAY', dayNumber: 1,
      date: '2026-07-01', title: null, sortOrder: 0,
      items: [{
        id: 'item-image', itineraryDayId: 'day-image', sortOrder: 0, itemType: 'PLACE',
        place: { provider: 'KTO', externalPlaceId: '10001' }, placeName: '경복궁',
        address: '서울 종로구', lat: 37.5796, lng: 126.977, thumbnailUrl: null, sourceStatus: 'AVAILABLE',
      }],
    }]
    await flushPromises()

    expect(wrapper.getComponent(MapboxItineraryMap).props('stops')).toEqual([
      expect.objectContaining({ image: 'https://cdn.example.com/gyeongbokgung.jpg' }),
    ])
  })

  it('관리 모달에서 여행 날짜를 수정할 때 순서 저장을 다시 호출하지 않는다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    holder.state.reorder.mockClear()
    holder.state.fetchItinerary.mockClear()

    await wrapper.get('.trip-settings-button').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="trip-period-card"]').trigger('click')
    wrapper.getComponent(TripDateRangeDialog).vm.$emit('apply', '2026-07-01', '2026-07-02')
    await wrapper.get('#trip-settings-form').trigger('submit')
    await flushPromises()

    expect(holder.state.updateDay).toHaveBeenCalledWith('day-1', {
      dayNumber: 1,
      date: '2026-07-01',
      sortOrder: 1,
    })
    expect(holder.state.createDay).toHaveBeenCalledWith({
      groupType: 'DAY',
      dayNumber: 2,
      date: '2026-07-02',
      sortOrder: 2,
    })
    expect(holder.state.reorder).not.toHaveBeenCalled()
    expect(holder.state.fetchItinerary).toHaveBeenCalled()
  })

  it('관리 모달을 열면 route 일정 날짜를 여행 기간 입력값에 자동 기입한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('.trip-settings-button').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="trip-period-card"]').text()).toContain('2026-07-01 → 2026-07-01')
    expect(wrapper.text()).not.toContain('여행 상태 설정')
  })

  it('페이지 재진입 시 저장된 여행 기간을 기준으로 일차 탭을 생성한다', async () => {
    holder.tripStore.fetchTrip.mockImplementationOnce(async () => {
      holder.tripStore.currentTrip = {
        id: 'trip-1', title: '대전 여행', displayDestination: '대전광역시',
        status: 'ACTIVE', myRole: 'OWNER', itineraryVersion: 3, createdAt: '2026-06-20',
        startDate: '2026-07-01', endDate: '2026-07-03',
        ownerUserId: 'user-1', regions: [], retrippedFromPostId: null,
        members: [{
          id: 'member-1', tripId: 'trip-1', role: 'OWNER', accessRole: 'OWNER', status: 'ACTIVE',
          joinedAt: '2026-06-20', user: { id: 'user-1', displayName: '김지훈', profileImageUrl: null },
        }],
      }
    })

    mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(holder.state.updateDay).toHaveBeenCalledWith('day-1', {
      dayNumber: 1,
      date: '2026-07-01',
      sortOrder: 1,
    })
    expect(holder.state.createDay).toHaveBeenCalledWith({
      groupType: 'DAY',
      dayNumber: 2,
      date: '2026-07-02',
      sortOrder: 2,
    })
    expect(holder.state.createDay).toHaveBeenCalledWith({
      groupType: 'DAY',
      dayNumber: 3,
      date: '2026-07-03',
      sortOrder: 3,
    })
    expect(holder.state.fetchItinerary).toHaveBeenCalledTimes(2)
  })

  it('장소 탐색 결과 상세 모달에서 실제 장소 참조로 일정에 추가한다', async () => {
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO',
      externalPlaceId: '126508',
      placeName: '해운대해수욕장',
      address: '부산 해운대구',
      lat: 35.1587,
      lng: 129.1604,
      thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
      photos: [],
      description: '부산을 대표하는 해변입니다.',
      category: '관광지',
    })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const discovery = wrapper.getComponent(PlaceDiscoveryPanel)
    expect(discovery.props('tripId')).toBe('trip-1')
    expect(discovery.props('bbox')).toBe('')

    discovery.vm.$emit('select', {
      provider: 'KTO',
      externalPlaceId: '126508',
      placeName: '해운대해수욕장',
      address: '부산 해운대구',
      lat: 35.1587,
      lng: 129.1604,
      thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
    })
    await flushPromises()
    await wrapper.get('.detailbar-add-plan-btn').trigger('click')
    await flushPromises()

    expect(holder.state.ensureUnscheduledDay).toHaveBeenCalled()
    expect(holder.state.createItem).toHaveBeenCalledWith({
      itineraryDayId: 'unscheduled',
      sortOrder: 0,
      itemType: 'PLACE',
      place: { provider: 'KTO', externalPlaceId: '126508' },
      placeName: '해운대해수욕장',
      address: '부산 해운대구',
      lat: 35.1587,
      lng: 129.1604,
      thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
    })
	  })

  it('제주 여행은 지도 viewport가 아직 없어도 장소 추천용 제주 bbox를 전달한다', async () => {
    holder.tripStore.fetchTrip.mockImplementationOnce(async () => {
      holder.tripStore.currentTrip = {
        id: 'trip-1', title: '제주 여행', displayDestination: '제주특별자치도',
        status: 'ACTIVE', myRole: 'OWNER', itineraryVersion: 3, createdAt: '2026-06-20',
        ownerUserId: 'user-1', regions: [], retrippedFromPostId: null,
        members: [{
          id: 'member-1', tripId: 'trip-1', role: 'OWNER', accessRole: 'OWNER', status: 'ACTIVE',
          joinedAt: '2026-06-20', user: { id: 'user-1', displayName: '김지훈', profileImageUrl: null },
        }],
      }
    })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.getComponent(PlaceDiscoveryPanel).props('bbox')).toBe('126.1,33.0,127.1,33.7')
  })

  it('추천 관광지를 선택하면 지도에 임시 카드 위치를 전달한다', async () => {
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO',
      externalPlaceId: '126508',
      placeName: '해운대해수욕장',
      address: '부산 해운대구',
      lat: 35.1587,
      lng: 129.1604,
      thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
      photos: [],
      description: '부산을 대표하는 해변입니다.',
      category: '관광지',
    })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    wrapper.getComponent(PlaceDiscoveryPanel).vm.$emit('select', {
      provider: 'KTO',
      externalPlaceId: '126508',
      placeName: '해운대해수욕장',
      address: '부산 해운대구',
      lat: 35.1587,
      lng: 129.1604,
      thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
      category: '관광지',
    })
    await flushPromises()

    expect(wrapper.getComponent(MapboxItineraryMap).props('previewPlace')).toEqual({
      id: 'recommendation:KTO:126508',
      provider: 'KTO',
      externalPlaceId: '126508',
      title: '해운대해수욕장',
      category: '관광지',
      lat: 35.1587,
      lng: 129.1604,
      dayIndex: 1,
      image: 'https://cdn.example.com/haeundae.jpg',
    })

    await wrapper.get('.detailbar-add-plan-btn').trigger('click')
    await flushPromises()

    expect(wrapper.getComponent(MapboxItineraryMap).props('previewPlace')).toBeNull()
  })

  it('취향 마커를 선택하면 별도 추천 카드를 만들지 않고 사진을 마커에 전달한다', async () => {
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO', externalPlaceId: 'taste-1', placeName: '오설록 티뮤지엄',
      address: '제주', lat: 33.3, lng: 126.3, thumbnailUrl: 'https://cdn.example.com/tea.jpg',
      photos: [], category: '문화시설',
    })
    connectedApis.swipe.getTripPreferencePlaces.mockResolvedValue([])
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    const taste = wrapper.getComponent(MapTasteControl)
    taste.vm.$emit('places', [{
      id: 'taste:KTO:taste-1', provider: 'KTO', externalPlaceId: 'taste-1', title: '오설록 티뮤지엄',
      category: '문화시설', lat: 33.3, lng: 126.3, image: null, taste: 'star',
      reactions: [{ userId: 'friend', displayName: '민지', profileImageUrl: null, reaction: 'SUPER_LIKE' }],
    }])
    taste.vm.$emit('select', {
      provider: 'KTO', externalPlaceId: 'taste-1', placeName: '오설록 티뮤지엄',
      address: '제주', lat: 33.3, lng: 126.3, thumbnailUrl: null,
    }, {
      place: { provider: 'KTO', externalPlaceId: 'taste-1', placeName: '오설록 티뮤지엄' },
      matchedMembers: [{ id: 'friend', displayName: '민지', profileImageUrl: null }],
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    expect(map.props('previewPlace')).toBeNull()
    expect(map.props('tastePlaces')).toEqual([expect.objectContaining({ image: 'https://cdn.example.com/tea.jpg' })])
    expect(wrapper.get('.detailbar-social-likes').text()).toContain('민지')
  })

  it.each([true, false])('관광지 상세를 접고 다시 펼쳐 닫으면 기존 협업 패널 상태를 유지한다 (접힘 %s)', async (collapsed) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 })
    connectedApis.place.getPlace.mockResolvedValueOnce({
      provider: 'KTO', externalPlaceId: 'nearby-1', placeName: '주변 명소',
      address: '대전', lat: 36.3, lng: 127.3, thumbnailUrl: null, photos: [],
    })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    expect(wrapper.get('#route-utility-sidebar').classes()).toContain('is-collapsed')
    if (!collapsed) await wrapper.get('.route-utility-restore').trigger('click')
    wrapper.getComponent(PlaceDiscoveryPanel).vm.$emit('select', {
      provider: 'KTO', externalPlaceId: 'nearby-1', placeName: '주변 명소',
      address: '대전', lat: 36.3, lng: 127.3, thumbnailUrl: null,
    })
    await flushPromises()
    expect(wrapper.get('.detailbar').classes()).not.toContain('is-hidden')
    expect(wrapper.get('#route-utility-sidebar').classes().includes('is-collapsed')).toBe(collapsed)
    const members = wrapper.get('.place-toolbar .avatars-group').element
    await wrapper.get('.detail-collapse').trigger('click')
    expect(wrapper.get('.trip-map-actions .avatars-group').element).toBe(members)
    expect(wrapper.get('.detailbar').classes()).toContain('is-hidden')
    expect(wrapper.get('.route-utility-restore').attributes('aria-controls')).toBe('route-place-detail')
    await wrapper.get('.route-utility-restore').trigger('click')
    expect(wrapper.get('.place-toolbar .avatars-group').element).toBe(members)
    expect(wrapper.get('.detailbar').classes()).not.toContain('is-hidden')
    expect(wrapper.get('.detailbar-main-title').text()).toBe('주변 명소')
    expect(wrapper.get('#route-utility-sidebar').classes().includes('is-collapsed')).toBe(collapsed)
    await wrapper.get('.detailbar-close').trigger('click')
    expect(wrapper.get('#route-utility-sidebar').classes().includes('is-collapsed')).toBe(collapsed)
    expect(wrapper.find('.route-utility-restore').exists()).toBe(collapsed)
    wrapper.unmount()
  })

  it('지도 범위 동기화 실패를 표시하고 재시도한다', async () => {
    holder.viewportState.error.value = '지도 범위를 동기화하지 못했습니다.'
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.map-viewport-status[role="alert"]').text()).toContain('지도 범위를 동기화하지 못했습니다.')
    await wrapper.get('.map-viewport-retry').trigger('click')
    expect(holder.viewportState.retry).toHaveBeenCalledOnce()
  })

  it('긴 그림의 굴곡을 100점으로 다시 줄이지 않고 저장한다', async () => {
    const wrapper = mount(RoutePage, { global: { stubs: {
      AppShell: { template: '<div><slot /></div>' },
      LoadingState: true, ErrorState: true, EmptyState: true,
    } } })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const coordinates = Array.from({ length: 1001 }, (_, index) => ({
      lng: 127 + index / 100000, lat: 36 + (index % 2) / 1000,
    }))
    map.vm.$emit('drawingCreate', { coordinates, color: '#000', width: 4 })
    await flushPromises()
    expect(geo.simplifyCoordinates).not.toHaveBeenCalled()
    expect(holder.state.createDrawing).toHaveBeenCalledWith(expect.objectContaining({
      geometry: { type: 'LineString', coordinates: coordinates.map(p => [p.lng, p.lat]) },
    }))
    expect(map.props('drawings')?.[0]?.coordinates).toEqual(coordinates)
  })

  it('그리기 모드의 커서를 전송하고 지도 위에 멈춰 있어도 주기적으로 갱신한다', async () => {
    let now = 1_000
    const dateNow = vi.spyOn(Date, 'now').mockImplementation(() => now)
    const timer = { callback: null as (() => void) | null }
    const setInterval = vi.spyOn(window, 'setInterval').mockImplementation(((handler: TimerHandler) => {
      timer.callback = handler as () => void
      return 123 as unknown as ReturnType<typeof window.setInterval>
    }) as unknown as typeof window.setInterval)
    const clearInterval = vi.spyOn(window, 'clearInterval')
      .mockImplementation((() => undefined) as typeof window.clearInterval)
    const wrapper = mount(RoutePage, { global: { stubs: {
      AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true,
    } } })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const transport = realtime.instances[0]

    map.vm.$emit('cursorMove', { lng: 127.1, lat: 36.1 })
    await nextTick()
    expect(transport.published.at(-1)).toEqual({
      destination: '/app/trips/trip-1/cursor',
      payload: { longitude: 127.1, latitude: 36.1, sequence: 1 },
    })

    now += 3_000
    timer.callback?.()
    expect(transport.published.at(-1)).toEqual({
      destination: '/app/trips/trip-1/cursor',
      payload: { longitude: 127.1, latitude: 36.1, sequence: 2 },
    })

    map.vm.$emit('cursorLeave')
    now += 3_000
    timer.callback?.()
    expect(transport.published.filter((item: { destination: string }) => item.destination.endsWith('/cursor'))).toHaveLength(2)
    wrapper.unmount()
    expect(clearInterval).toHaveBeenCalledWith(123)
    dateNow.mockRestore()
    setInterval.mockRestore()
    clearInterval.mockRestore()
  })

  it('새 지도 그림을 좌표 단순화한 뒤 표시하고 지운다', async () => {
    localStorage.setItem('accessToken', 'e30.eyJ1c2VySWQiOiJ1c2VyLTEifQ.')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const draft = {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 127.5, lat: 36.5 }, { lng: 128, lat: 37 }],
      color: '#ef4444',
      width: 6,
    }

    map.vm.$emit('drawingCreate', draft)
    await flushPromises()

    expect(geo.simplifyCoordinates).toHaveBeenCalledWith({ coordinates: draft.coordinates, maxPoints: 100 })
    expect(map.props('drawings')).toEqual([{
      id: 'drawing-1',
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#ef4444',
      width: 6,
    }])

    const localDrawingId = (map.props('drawings') as Array<{ id: string }>)[0].id
    map.vm.$emit('drawingErase', [localDrawingId])
    await nextTick()
		expect(map.props('drawings')).toHaveLength(1)
    realtime.instances[0].subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.lock',
      tripId: 'trip-1',
      drawingId: 'drawing-1',
      locked: true,
      userId: 'user-1',
      clientId: 'session-1',
			expiresAt: new Date(Date.now() + 15_000).toISOString(),
    })
    await flushPromises()
    expect(map.props('drawings')).toEqual([])
		expect(holder.state.deleteDrawings).toHaveBeenCalledWith(['drawing-1'])
  })

  it('실시간 연결이 잠시 끊겨도 그린 선을 화면에 유지하고 재연결 후 저장한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const transport = realtime.instances[0]
    clearCollaborationSessionIds()
    transport.connected = false
    transport.sessionId = null

    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await nextTick()

    expect(map.props('drawings')).toEqual([expect.objectContaining({
      id: 'local-drawing-1',
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
    })])
    expect(wrapper.get('.map-drawing-status').text()).toContain('그림 저장을 완료하지 못했습니다.')
    expect(geo.simplifyCoordinates).not.toHaveBeenCalled()

    transport.connect()
    await flushPromises()

    expect(geo.simplifyCoordinates).toHaveBeenCalledOnce()
    expect(holder.state.createDrawing).toHaveBeenCalledOnce()
    expect(map.props('drawings')).toEqual([expect.objectContaining({ id: 'drawing-1' })])
  })

  it('서버 일정이 갱신되어도 저장 대기 중인 로컬 선을 유지한다', async () => {
    geo.simplifyCoordinates.mockImplementationOnce(() => new Promise(() => undefined))
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await nextTick()

    holder.state.mapDrawings.value = [{
      id: 'server-drawing',
      drawingType: 'FREEHAND',
      geometry: { type: 'LineString', coordinates: [[126, 35], [127, 36]] },
      style: { color: '#ef4444', width: 2 },
    }]
    await nextTick()

    expect(map.props('drawings')).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'server-drawing' }),
      expect.objectContaining({ id: 'local-drawing-1' }),
    ]))
  })

  it('지도 drawing preview를 전송하고 다른 사용자의 preview를 표시한다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const transport = realtime.instances[0]
    const coordinates = Array.from({ length: 40 }, (_, index) => ({ lng: 127 + index / 100, lat: 36 }))

    map.vm.$emit('drawingPreview', {
      previewId: 'local-preview', sequence: 1, phase: 'UPDATE', coordinates,
      color: '#1f2937', width: 4,
    })
    await nextTick()

    expect(transport.connected).toBe(true)
    expect(transport.published).toEqual([expect.objectContaining({
      destination: '/app/trips/trip-1/map-drawing-preview',
      payload: expect.objectContaining({ previewId: 'local-preview', coordinates: expect.any(Array) }),
    })])
    expect(transport.published[0].payload.coordinates.length).toBeLessThanOrEqual(100)

    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      tripId: 'trip-1', clientId: 'remote-client', previewId: 'remote-preview', sequence: 1,
      phase: 'UPDATE', coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#ef4444', width: 6, sentAt: '2026-06-21T05:00:00Z',
    })
    await nextTick()

    expect(map.props('drawings')).toEqual([expect.objectContaining({
      id: 'remote:remote-client:remote-preview', color: '#ef4444', width: 6,
    })])
  })

  it('다른 참여자가 편집하는 지도 오브젝트 transform을 즉시 표시하고 내 편집도 중계한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const transport = realtime.instances[0]
    holder.state.fetchItinerary.mockClear()
    const transform = {
      centerLng: 127.1, centerLat: 37.5, widthMeters: 1200, heightMeters: 800, rotationDeg: 15,
    }

    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.transform.preview',
      tripId: 'trip-1', drawingId: 'drawing-remote', userId: 'user-2', clientId: 'session-2',
      sequence: 1, phase: 'UPDATE', transform,
    })
    await nextTick()

    expect(map.props('mapObjectPreviewTransforms')).toEqual({ 'drawing-remote': transform })

    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.transform.preview',
      tripId: 'trip-1', drawingId: 'drawing-remote', userId: 'user-2', clientId: 'session-2',
      sequence: 2, phase: 'END', transform,
    })
    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.lock', tripId: 'trip-1', drawingId: 'drawing-remote', locked: false,
      userId: null, clientId: null, expiresAt: null,
    })
    await nextTick()

    expect(map.props('mapObjectPreviewTransforms')).toEqual({ 'drawing-remote': transform })
    await new Promise((resolve) => setTimeout(resolve, 70))
    await flushPromises()
    expect(holder.state.fetchItinerary).toHaveBeenCalledOnce()
    expect(map.props('mapObjectPreviewTransforms')).toEqual({})

    map.vm.$emit('mapObjectEditStart', 'drawing-remote')
    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.({
      eventType: 'map.object.lock', tripId: 'trip-1', drawingId: 'drawing-remote', locked: true,
      userId: 'user-1', clientId: 'session-1', expiresAt: new Date(Date.now() + 15_000).toISOString(),
    })
    await flushPromises()
    map.vm.$emit('mapObjectPreview', 'drawing-remote', transform)
    await nextTick()

    expect(transport.published).toContainEqual({
      destination: '/app/trips/trip-1/map-object-transform-preview',
      payload: expect.objectContaining({ drawingId: 'drawing-remote', phase: 'UPDATE', transform }),
    })

    holder.state.fetchItinerary.mockClear()
    map.vm.$emit('mapObjectChange', 'drawing-remote', transform)
    await flushPromises()
    expect(holder.state.updateDrawing).toHaveBeenCalledWith('drawing-remote', {
      geometry: { type: 'Point', coordinates: [127.1, 37.5] },
      transform,
    })
    expect(holder.state.fetchItinerary).not.toHaveBeenCalled()
  })

  it('일정 갱신 중 도착한 지도 오브젝트 변경도 후속 조회로 반영한다', async () => {
    let finishFirstRefresh: (() => void) | undefined
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    holder.state.fetchItinerary.mockClear()
    holder.state.fetchItinerary
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirstRefresh = resolve }))
      .mockResolvedValue(undefined)
    const transport = realtime.instances[0]
    const event = (commandEventId: number) => ({
      commandEventId,
      tripId: 'trip-1',
      actorUserId: 'user-2',
      websocketSessionId: 'session-2',
      source: 'USER',
      commandType: 'UPDATE_MAP_DRAWING',
      aggregateType: 'MAP_DRAWING',
      aggregateId: 'drawing-remote',
      versionBefore: commandEventId + 2,
      versionAfter: commandEventId + 3,
      payload: '{}',
      createdAt: '2026-09-21T00:00:00Z',
    })

    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.(event(1))
    await new Promise((resolve) => setTimeout(resolve, 70))
    expect(holder.state.fetchItinerary).toHaveBeenCalledOnce()

    transport.subscriptions.get('/topic/trips/trip-1/map-drawings')?.(event(2))
    finishFirstRefresh?.()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 70))
    await flushPromises()

    expect(holder.state.fetchItinerary).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('지도 이미지 업로드 직후 원본 파일 URL을 미리보기에 재사용한다', async () => {
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-map-preview')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const input = wrapper.get('input.map-object-file-input')
    const file = new File(['map-image'], 'map.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

    await input.trigger('change')
    await flushPromises()

    expect(connectedApis.media.uploadFile).toHaveBeenCalledWith(file, 'MAP_OVERLAY', {
      linkedResourceType: 'TRIP', linkedResourceId: 'trip-1',
    })
    expect(connectedApis.media.getContentObjectUrl).not.toHaveBeenCalled()
    expect(wrapper.getComponent(MapboxItineraryMap).props('mapObjectImageUrls')).toEqual({
      'media-1': 'blob:local-map-preview',
    })
    createObjectUrl.mockRestore()
  })

  it('여행방 itinerary topic의 최신 버전 이벤트를 받으면 일정을 다시 불러온다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const collaborationTransport = realtime.instances[0]

    collaborationTransport.subscriptions.get('/topic/trips/trip-1/itinerary')?.({
      tripId: 'trip-1',
      itineraryVersion: 4,
    })
    await new Promise((resolve) => setTimeout(resolve, 80))
    await flushPromises()

    expect(holder.state.fetchItinerary).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('여행방 chat topic의 새 메시지를 화면에 병합한다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const collaborationTransport = realtime.instances[0]

    collaborationTransport.subscriptions.get('/topic/trips/trip-1/chat')?.({
      id: 'chat-remote',
      tripId: 'trip-1',
      sender: { id: 'user-2', displayName: '동행자', profileImageUrl: null },
      content: '저녁 식당 예약했어요',
      deletedAt: null,
      createdAt: '2026-06-22T01:00:00Z',
    })
    await nextTick()

    expect(wrapper.text()).toContain('저녁 식당 예약했어요')
    wrapper.unmount()
  })

  it('collaboration topic의 접속자 snapshot을 avatars-group 온라인 뱃지에 반영한다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const collaborationTransport = realtime.instances[0]

    expect(collaborationTransport.subscriptions.has('/topic/trips/trip-1/presence')).toBe(true)
    expect(wrapper.findAll('.avatar-presence-badge')).toHaveLength(0)

    collaborationTransport.subscriptions.get('/topic/trips/trip-1/presence')?.({
      tripId: 'trip-1',
      eventType: 'presence.snapshot',
      activeUserIds: ['user-1', 'user-2'],
    })
    await nextTick()

    expect(wrapper.findAll('.avatar.is-online')).toHaveLength(2)
    expect(wrapper.findAll('.avatar-presence-badge')).toHaveLength(2)
    expect(wrapper.text()).toContain('접속 중')
    const toggle = wrapper.get('#route-utility-sidebar .route-utility-toggle')
    if (toggle.attributes('aria-expanded') === 'false') await toggle.trigger('click')
    const group = wrapper.get('.workspace-heading .avatars-group').element
    expect(group.getAttribute('aria-label')).toBe('2명 접속 중')
    await toggle.trigger('click')
    expect(wrapper.get('.trip-map-actions .avatars-group').element).toBe(group)
    await toggle.trigger('click')
    expect(wrapper.get('.workspace-heading .avatars-group').element).toBe(group)
    wrapper.unmount()
  })

  it('voting topic의 상태 변경 이벤트를 받으면 투표 상태를 다시 불러온다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const collaborationTransport = realtime.instances[0]

    expect(collaborationTransport.subscriptions.has('/topic/trips/trip-1/voting')).toBe(true)
    collaborationTransport.subscriptions.get('/topic/trips/trip-1/voting')?.({
      tripId: 'trip-1',
      sessionId: 'vote-1',
      status: 'OPEN',
      eventType: 'vote.session.updated',
    })
    await flushPromises()

    expect(holder.votingStore.load).toHaveBeenCalledWith('trip-1')
    wrapper.unmount()
  })

  it('여행방 취향 이벤트를 받으면 지도 범위의 반응을 다시 불러온다', async () => {
    holder.viewportState.viewport.value = { minLng: 126, minLat: 33, maxLng: 127, maxLat: 34 }
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()
    const transport = realtime.instances[0]
    expect(transport.subscriptions.has('/topic/trips/trip-1/preferences')).toBe(true)
    const before = connectedApis.swipe.getTripPreferencePlaces.mock.calls.length
    transport.subscriptions.get('/topic/trips/trip-1/preferences')?.({
      tripId: 'trip-1', eventType: 'preference.reaction.updated',
    })
    await flushPromises()
    expect(connectedApis.swipe.getTripPreferencePlaces.mock.calls.length).toBeGreaterThan(before)
    wrapper.unmount()
    holder.viewportState.viewport.value = null
  })

  it('planning topic의 체크리스트 이벤트를 즉시 화면에 병합한다', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const todoTab = wrapper.findAll('.route-utility-tab').find((button) => button.text().includes('할 일'))!
    await todoTab.trigger('click')
    await flushPromises()
    const collaborationTransport = realtime.instances[0]

    collaborationTransport.subscriptions.get('/topic/trips/trip-1/planning')?.({
      tripId: 'trip-1',
      actorUserId: 'user-2',
      eventType: 'planning.checklist.upserted',
      checklist: {
        id: 'checklist-1',
        tripId: 'trip-1',
        scopeType: 'TRIP',
        itineraryDayId: null,
        title: '전체 체크리스트',
        items: [{
          id: 'todo-1',
          checklistId: 'checklist-1',
          sortOrder: 0,
          content: '예약 확인',
          memberStatuses: [],
          deletedAt: null,
        }],
      },
    })
    await nextTick()

    expect(wrapper.text()).toContain('예약 확인')
    wrapper.unmount()
  })

  it('저장 전 지도 그림 생성과 삭제를 로컬에서 실행 취소하고 다시 실행한다', async () => {
		geo.simplifyCoordinates.mockImplementation(() => new Promise(() => undefined))
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await flushPromises()

    const undoButton = wrapper.get('button[data-action="undo"]')
    const redoButton = wrapper.get('button[data-action="redo"]')
    expect(undoButton.attributes('disabled')).toBeUndefined()

    await undoButton.trigger('click')
    expect(map.props('drawings')).toEqual([])
    expect(redoButton.attributes('disabled')).toBeUndefined()

    await redoButton.trigger('click')
    expect(map.props('drawings')).toHaveLength(1)

    const localDrawingId = (map.props('drawings') as Array<{ id: string }>)[0].id
    map.vm.$emit('drawingErase', [localDrawingId])
    await flushPromises()
    expect(map.props('drawings')).toEqual([])

    await undoButton.trigger('click')
    expect(map.props('drawings')).toHaveLength(1)
  })

	it('현재 WebSocket 세션의 저장 작업을 서버에서 실행 취소하고 다시 실행한다', async () => {
		const wrapper = mount(RoutePage, {
			global: {
				stubs: {
					AppShell: { template: '<div><slot /></div>' },
					LoadingState: true,
					ErrorState: true,
					EmptyState: true,
				},
			},
		})
		await flushPromises()

		const transport = realtime.instances[0]
		transport.subscriptions.get('/topic/trips/trip-1/collaboration')?.({
			commandEventId: 1,
			tripId: 'trip-1',
			actorUserId: 'user-1',
			websocketSessionId: 'session-1',
			source: 'USER',
			commandType: 'CREATE_MAP_DRAWING',
			aggregateType: 'MAP_DRAWING',
			aggregateId: 'drawing-1',
			versionBefore: 3,
			versionAfter: 4,
			payload: '{}',
			createdAt: '2026-08-24T00:00:00Z',
		})
		await nextTick()

		await wrapper.get('button[data-action="undo"]').trigger('click')
		await flushPromises()
		expect(connectedApis.collaboration.undo).toHaveBeenCalledWith('trip-1', {
			baseVersion: 3,
			commandEventId: null,
		})
		expect(holder.state.fetchItinerary).toHaveBeenCalled()
		expect(wrapper.get('button[data-action="redo"]').attributes('disabled')).toBeUndefined()

		await wrapper.get('button[data-action="redo"]').trigger('click')
		await flushPromises()
		expect(connectedApis.collaboration.redo).toHaveBeenCalledWith('trip-1', {
			baseVersion: 3,
			commandEventId: null,
		})
	})

  it('실행 취소 후 새 그림을 만들면 로컬 다시 실행 이력을 비운다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const draft = {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    }

    map.vm.$emit('drawingCreate', draft)
    await flushPromises()
    await wrapper.get('button[data-action="undo"]').trigger('click')
    expect(wrapper.get('button[data-action="redo"]').attributes('disabled')).toBeUndefined()

    map.vm.$emit('drawingCreate', { ...draft, color: '#ef4444' })
    await flushPromises()

    expect(wrapper.get('button[data-action="redo"]').attributes('disabled')).toBeDefined()
    expect(map.props('drawings')).toHaveLength(1)
  })

  it('지도 그림 실행 취소가 이후 반영된 일정 상태를 되돌리지 않는다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await flushPromises()

    holder.state.days.value[0].items[0].placeName = '외부에서 갱신된 일정'
    await nextTick()
    await wrapper.get('button[data-action="undo"]').trigger('click')

    expect(map.props('drawings')).toEqual([])
    expect(wrapper.text()).toContain('외부에서 갱신된 일정')
    expect(holder.state.reorder).not.toHaveBeenCalled()
  })

  it('텍스트 입력 중에는 실행 취소 단축키로 지도 그림을 변경하지 않는다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await flushPromises()

    const textInput = wrapper.get('#todo-input')
    await textInput.setValue('부산')
    await textInput.trigger('keydown', { key: 'z', ctrlKey: true })

    expect(map.props('drawings')).toHaveLength(1)
    expect(textInput.element).toHaveProperty('value', '부산')
  })

  it('좌표 단순화 중 실행 취소와 다시 실행을 해도 요청을 중복하지 않는다', async () => {
    let resolveSimplification: ((value: {
      coordinates: Array<{ lng: number; lat: number }>
      originalCount: number
      simplifiedCount: number
      maxPoints: number
    }) => void) | undefined
    geo.simplifyCoordinates.mockImplementationOnce(() => new Promise((resolve) => {
      resolveSimplification = resolve
    }))
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)

    map.vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 127.5, lat: 36.5 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await nextTick()
    await wrapper.get('button[data-action="undo"]').trigger('click')
    await wrapper.get('button[data-action="redo"]').trigger('click')

    expect(geo.simplifyCoordinates).toHaveBeenCalledOnce()
    resolveSimplification?.({
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      originalCount: 3,
      simplifiedCount: 2,
      maxPoints: 100,
    })
    await flushPromises()

    const drawings = map.props('drawings') ?? []
    expect(drawings).toHaveLength(1)
    expect(drawings[0]?.coordinates).toEqual([
      { lng: 127, lat: 36 },
      { lng: 128, lat: 37 },
    ])
  })

  it('로컬 실행 취소 이력을 최근 5개로 제한한다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    const map = wrapper.getComponent(MapboxItineraryMap)
    const undoButton = wrapper.get('button[data-action="undo"]')

    for (let index = 0; index < 6; index += 1) {
      map.vm.$emit('drawingCreate', {
        coordinates: [{ lng: 127 + index, lat: 36 }, { lng: 128 + index, lat: 37 }],
        color: '#1f2937',
        width: 4,
      })
      await flushPromises()
    }
    for (let index = 0; index < 5; index += 1) {
      await undoButton.trigger('click')
    }

    expect(map.props('drawings')).toHaveLength(1)
    expect(undoButton.attributes('disabled')).toBeDefined()
  })

  it('좌표 단순화 실패를 표시하고 재시도한다', async () => {
    geo.simplifyCoordinates
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
        originalCount: 2,
        simplifiedCount: 2,
        maxPoints: 100,
      })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()
    wrapper.getComponent(MapboxItineraryMap).vm.$emit('drawingCreate', {
      coordinates: [{ lng: 127, lat: 36 }, { lng: 128, lat: 37 }],
      color: '#1f2937',
      width: 4,
    })
    await flushPromises()

    expect(wrapper.get('.map-drawing-status[role="alert"]').text()).toContain('그림 저장을 완료하지 못했습니다.')
    wrapper.getComponent(MapboxItineraryMap).vm.$emit('drawingCreate', {
      coordinates: [{ lng: 126, lat: 35 }, { lng: 127, lat: 36 }],
      color: '#ef4444',
      width: 2,
    })
    await flushPromises()
    expect(wrapper.find('.map-drawing-status').exists()).toBe(true)

    await wrapper.get('.map-drawing-status button').trigger('click')
    await flushPromises()
    expect(geo.simplifyCoordinates).toHaveBeenCalledTimes(3)
    expect(wrapper.find('.map-drawing-status').exists()).toBe(false)
  })

  it('화면 폭에 맞춰 좌측 일정 패널과 우측 협업 패널의 기본 상태를 전환한다', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 900 })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    const shell = wrapper.get('.map-shell')
    expect(shell.classes()).toContain('route-layout--overlay')
    expect(shell.classes()).toContain('is-sidebar-hidden')
    expect(shell.classes()).toContain('is-route-utility-collapsed')

    await wrapper.get('.route-sidebar-restore').trigger('click')
    expect(shell.classes()).toContain('is-sidebar-open')
    expect(wrapper.find('.route-panel-backdrop').exists()).toBe(true)
    expect(wrapper.get('.sidebar-toggle').attributes('aria-label')).toBe('일정 패널 닫기')

    await wrapper.get('.route-utility-restore').trigger('click')
    await wrapper.get('.route-utility-tab--chat').trigger('click')
    expect(shell.classes()).toContain('is-sidebar-hidden')
    expect(shell.classes()).not.toContain('is-route-utility-collapsed')

    window.innerWidth = 1440
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(shell.classes()).toContain('route-layout--wide')
    expect(shell.classes()).toContain('is-sidebar-open')
    expect(shell.classes()).not.toContain('is-route-utility-collapsed')
  })

  it('모바일에서는 일정 패널을 닫은 상태와 bottom sheet 레이아웃 클래스로 시작한다', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.map-shell').classes()).toEqual(expect.arrayContaining([
      'route-layout--mobile',
      'is-sidebar-hidden',
      'is-route-utility-collapsed',
    ]))
    expect(wrapper.get('.route-sidebar-restore').attributes('aria-label')).toBe('일정 패널 열기')
    expect(wrapper.get('.route-utility-restore').attributes('aria-label')).toBe('우측 패널 열기')
    await wrapper.get('.route-sidebar-restore').trigger('click')
    expect(wrapper.find('.sidebar-sheet-handle').exists()).toBe(true)
    expect(wrapper.get('.sidebar-toggle').attributes('aria-label')).toBe('일정 패널 닫기')
  })

  it('모바일에서는 테마와 관리를 더보기 메뉴에 모으고, 넓힌 패널은 닫으면 기본 높이로 돌아온다', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
    const wrapper = mount(RoutePage, {
      global: { stubs: { AppShell: { template: '<div><slot /></div>' }, LoadingState: true, ErrorState: true, EmptyState: true } },
    })
    await flushPromises()

    expect(wrapper.find('.map-tour-help-button').exists()).toBe(false)
    expect(wrapper.find('.trip-map-buttons .trip-settings-button').exists()).toBe(false)
    await wrapper.get('.map-more-button').trigger('click')
    expect(wrapper.findAll('.map-more-menu button').map(button => button.text())).toEqual([
      expect.stringContaining('지도 테마'), expect.stringContaining('여행방 관리'), expect.stringContaining('화면 안내'),
    ])
    await wrapper.findAll('.map-more-menu button')[0]!.trigger('click')
    expect(wrapper.find('.map-more-menu').exists()).toBe(false)
    expect(wrapper.find('.map-theme-popover').exists()).toBe(true)

    await wrapper.get('.route-sidebar-restore').trigger('click')
    await wrapper.get('.sidebar .sidebar-sheet-handle').trigger('click')
    expect(wrapper.get('.map-shell').classes()).toContain('is-sheet-expanded')
    await wrapper.get('.route-panel-backdrop').trigger('click')
    expect(wrapper.get('.map-shell').classes()).not.toContain('is-sheet-expanded')
  })

  it('그리기와 스티커 옵션 상자를 클릭한 도구 버튼 바로 위에 배치한다', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.map-tools-viewport').find('.map-tools').exists()).toBe(true)
    const rect = (left: number, top: number, width: number, height: number) => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    } as DOMRect)
    vi.spyOn(wrapper.get('.map-canvas').element, 'getBoundingClientRect').mockReturnValue(rect(360, 72, 600, 728))
    vi.spyOn(wrapper.get('[data-tool="pen"]').element, 'getBoundingClientRect').mockReturnValue(rect(480, 700, 40, 40))
    vi.spyOn(wrapper.get('#pen-popover').element, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 240, 160))

    await wrapper.get('[data-tool="pen"]').trigger('click')
    await nextTick()
    expect(wrapper.get('#pen-popover').attributes('style')).toContain('left: 140px')
    expect(wrapper.get('#pen-popover').attributes('style')).toContain('bottom: 110px')

    vi.spyOn(wrapper.get('[data-tool="sticker"]').element, 'getBoundingClientRect').mockReturnValue(rect(568, 700, 40, 40))
    await wrapper.get('[data-tool="sticker"]').trigger('click')
    await nextTick()
    vi.spyOn(wrapper.get('#sticker-popover').element, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 204, 210))
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.get('#sticker-popover').attributes('style')).toContain('left: 228px')
    expect(wrapper.get('#sticker-popover').attributes('style')).toContain('bottom: 110px')
  })
  it('방장에게는 투표가 없을 때 여행 카드에 투표 시작 버튼을 보여준다', async () => {
    const wrapper = mount(RoutePage, {
      global: {
        stubs: {
          AppShell: { template: '<div><slot /></div>' },
          LoadingState: true,
          ErrorState: true,
          EmptyState: true,
          TripVoteFlow: true,
        },
      },
    })
    await flushPromises()

    const button = wrapper.findAll('button').find((candidate) => candidate.text().includes('투표 시작'))
    expect(button, '방장 여행 카드에 투표 시작 버튼이 없다').toBeTruthy()
    // 누르면 페이지 이동이 아니라 모달이 열린다. 모달 동작은 별도 테스트에서 검증한다.
    await button!.trigger('click')
    expect(routing.push).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'TripVote' }))
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(true)
  })

  it('멤버에게는 투표가 없으면 버튼을 숨기고, 끝난 투표는 결과 버튼으로 보여준다', async () => {
    const previousToken = localStorage.getItem('accessToken')
    localStorage.setItem('accessToken', `header.${btoa(JSON.stringify({ sub: 'user-2' }))}.signature`)
    try {
      const wrapper = mount(RoutePage, {
        global: {
          stubs: {
            AppShell: { template: '<div><slot /></div>' },
            LoadingState: true,
            ErrorState: true,
            EmptyState: true,
          },
        },
      })
      await flushPromises()
      holder.tripStore.currentTrip.myRole = 'MEMBER'
      await flushPromises()

      expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('투표'))).toBe(false)

      holder.votingStore.session = { status: 'COMPLETED' }
      await flushPromises()

      expect(wrapper.findAll('button').some((candidate) => candidate.text().includes('투표 결과'))).toBe(true)
    } finally {
      if (previousToken === null) localStorage.removeItem('accessToken')
      else localStorage.setItem('accessToken', previousToken)
    }
  })
  const voteFlowStub = {
    name: 'TripVoteFlow',
    props: ['tripId', 'embedded'],
    emits: ['close', 'ai-arrange'],
    template: `
      <div data-testid="vote-flow-stub">
        <button type="button" data-testid="vote-flow-close" @click="$emit('close', false)">close</button>
        <button type="button" data-testid="vote-flow-ai" @click="$emit('ai-arrange', ['성산일출봉', '만장굴'])">ai</button>
      </div>`,
  }
  const voteStubs = {
    AppShell: { template: '<div><slot /></div>' },
    LoadingState: true,
    ErrorState: true,
    EmptyState: true,
    TripVoteFlow: voteFlowStub,
  }

  it('생성 또는 투표 링크로 진입하면 지도 모달을 연다', async () => {
    routing.query = { vote: '1' }
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(true)
    await wrapper.get('[data-testid="vote-flow-close"]').trigger('click')
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(false)
  })

  it.each([['info', 'tab-settings'], ['members', 'tab-members']])('홈에서 %s 관리 링크로 들어오면 해당 탭을 연다', async (manage, tab) => {
    routing.query = { manage }
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    const settings = wrapper.getComponent({ name: 'TripSettingsModal' })
    expect(settings.props()).toMatchObject({ open: true, defaultTab: tab })
    expect(routing.replace).toHaveBeenCalledWith({ query: {} })
  })

  it('관리 오른쪽에서 지도 테마를 선택하고 저장한다', async () => {
    localStorage.removeItem('soomgil-map-theme')
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    await wrapper.get('.map-theme-button').trigger('click')
    expect(wrapper.findComponent(MapboxItineraryMap).props('mapTheme')).toBe('standard')
    expect(wrapper.findAll('.map-theme-popover input')[0].attributes('value')).toBe('standard')
    await wrapper.get('input[value="navigation-night"]').element.closest('label')!.querySelectorAll('span')[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(wrapper.findComponent(MapboxItineraryMap).props('mapTheme')).toBe('navigation-night')
    expect(localStorage.getItem('soomgil-map-theme')).toBe('navigation-night')
    expect(wrapper.find('.map-theme-popover').exists()).toBe(false)
  })

  it('제출하지 않은 투표가 열려 있으면 지도 위에 투표 모달을 자동으로 띄운다', async () => {
    holder.votingStore.session = { status: 'OPEN' }
    holder.votingStore.myParticipation = { status: 'NOT_STARTED' }
    holder.votingStore.isSubmitted = false
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()

    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="vote-flow-stub"]').exists()).toBe(true)
    expect(routing.push).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'TripVote' }))
  })

  it('투표 안내 카드는 한 줄로 표시하고 클릭하면 닫히며 투표 버튼으로 다시 연다', async () => {
    holder.votingStore.session = { status: 'OPEN' }
    holder.votingStore.myParticipation = { status: 'NOT_STARTED' }
    holder.votingStore.isSubmitted = false
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()

    await wrapper.get('[data-testid="vote-flow-close"]').trigger('click')
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(false)

    const voteButton = wrapper.get('.trip-vote-button')
    expect(voteButton.classes()).toContain('trip-vote-button--alert')
    expect(voteButton.text()).toContain('미제출')
    expect(wrapper.find('[data-testid="vote-pending-banner"]').exists()).toBe(false)
    const banner = wrapper.get('.trip-vote-control [data-testid="vote-pending-card"]')
    expect(banner.text()).toBe('투표가 진행 중이에요')

    await banner.trigger('click')
    expect(wrapper.find('[data-testid="vote-pending-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(false)
    await voteButton.trigger('click')
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(true)
  })

  it('방장이 투표 시작을 누르면 페이지 이동 없이 모달이 열린다', async () => {
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(false)

    const button = wrapper.findAll('button').find((candidate) => candidate.text().includes('투표 시작'))
    expect(button, '투표 시작 버튼이 없다').toBeTruthy()
    await button!.trigger('click')

    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(true)
    expect(routing.push).not.toHaveBeenCalled()
  })

  it('결과에서 AI 배치를 맡기면 모달을 닫고 AI 요청을 즉시 전송한 뒤 일정을 동기화한다', async () => {
    holder.votingStore.session = { status: 'OPEN' }
    holder.votingStore.myParticipation = { status: 'NOT_STARTED' }
    holder.votingStore.isSubmitted = false
    connectedApis.ai.sendMessage.mockResolvedValue({
      message: { id: 'ai-arranged', role: 'ASSISTANT', requester: null, content: '일정에 배치했어요.', toolCallId: 'tool-1', createdAt: '2026-06-22T00:00:01Z' },
      toolCalls: [{ id: 'tool-1', toolName: 'moveItineraryItem', executionPolicy: 'REVERSIBLE_WRITE', status: 'SUCCEEDED', versionBefore: 3, versionAfter: 4, undoRedoAvailable: true, errorCode: null }],
      itineraryVersion: 4,
      undoAvailable: true,
      redoAvailable: false,
    })
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()
    holder.state.fetchItinerary.mockClear()

    await wrapper.get('[data-testid="vote-flow-ai"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="vote-modal"]').exists()).toBe(false)
    expect(connectedApis.ai.sendMessage).toHaveBeenCalledWith('trip-1', expect.objectContaining({
      content: expect.stringMatching(/성산일출봉.*만장굴.*실제 배치/s),
      baseVersion: expect.anything(),
    }))
    expect(holder.state.fetchItinerary).toHaveBeenCalled()
    expect((wrapper.get('#ai-chat-input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.text()).toContain('일정에 배치했어요.')
  })

  it('AI 대화가 비어 있으면 핵심 기능 온보딩과 기능 분류 바로가기를 보여준다', async () => {
    holder.state.days.value = []
    holder.state.fetchItinerary.mockImplementation(async () => {})
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()

    expect(wrapper.get('.ai-welcome').text()).toContain('여행 계획, 무엇부터 도와드릴까요?')
    expect(wrapper.findAll('.ai-feature-guide-tabs button').map((button) => button.text())).toEqual([
      '일정 보기',
      '장소 찾기',
      '일정 편집',
      '장소 정리',
      '여행 준비',
      '이동 계획',
    ])
    expect(wrapper.find('.ai-feature-guide').exists()).toBe(false)
  })

  it('기능 안내의 예시를 선택하면 자동 전송하지 않고 입력창에 채운다', async () => {
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()

    const placeTab = wrapper.findAll('.ai-feature-guide-tabs button').find((button) => button.text().includes('장소 찾기'))
    expect(placeTab, '장소 찾기 탭이 없다').toBeTruthy()
    await wrapper.get('#ai-chat-input').setValue('내가 쓰던 질문')
    await placeTab!.trigger('click')
    expect(wrapper.get('.ai-feature-guide').text()).toContain('장소 찾기 예시')
    expect(wrapper.get('.ai-feature-guide').text()).not.toContain('기능을 고르고 예시 문장을 사용해 보세요.')

    const example = wrapper.findAll('.ai-feature-guide-examples button').find((button) => button.text().includes('경복궁 검색해줘'))
    expect(example, '장소 검색 예시가 없다').toBeTruthy()
    await example!.trigger('click')

    expect((wrapper.get('#ai-chat-input').element as HTMLInputElement).value).toBe('경복궁 검색해줘')
    await wrapper.get('.prompt-preview button').trigger('click')
    expect((wrapper.get('#ai-chat-input').element as HTMLTextAreaElement).value).toBe('내가 쓰던 질문')
    expect(wrapper.find('.ai-feature-guide').exists()).toBe(false)
    expect(connectedApis.ai.sendMessage).not.toHaveBeenCalled()
  })

  it('일정 편집 예시에는 지역을 암시하지 않는 이름을 쓰고 탭을 다시 누르면 안내가 닫힌다', async () => {
    const wrapper = mount(RoutePage, { global: { stubs: voteStubs } })
    await flushPromises()

    const editingTab = wrapper.findAll('.ai-feature-guide-tabs button').find((button) => button.text().includes('일정 편집'))!
    await editingTab.trigger('click')
    expect(wrapper.get('.ai-feature-guide').text()).toContain('2일차 이름을 도심 산책 코스로 바꿔줘')
    expect(wrapper.get('.ai-feature-guide').text()).not.toContain('서울 동부 코스')
    expect(editingTab.attributes('aria-expanded')).toBe('true')

    await editingTab.trigger('click')
    expect(wrapper.find('.ai-feature-guide').exists()).toBe(false)
    expect(editingTab.attributes('aria-expanded')).toBe('false')
  })
})
