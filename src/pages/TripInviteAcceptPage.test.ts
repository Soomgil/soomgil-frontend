import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TripInviteAcceptPage from './TripInviteAcceptPage.vue'
import { readPendingInvite, savePendingInvite } from '@/utils/tripInvite'

const preview = {
  availability: 'AVAILABLE', tripId: null, tripTitle: '부산 여행', displayDestination: '부산광역시',
  startDate: '2026-07-01', endDate: '2026-07-03', inviterName: '지훈', inviterProfileImageUrl: null, memberCount: 3,
}
const mocks = vi.hoisted(() => ({
  push: vi.fn(), replace: vi.fn(), acceptInvite: vi.fn(), previewInvite: vi.fn(),
  auth: { isAuthenticated: true }, route: null as { params: { inviteCode: string } } | null,
}))

vi.mock('@/stores/trip.store', () => ({ useTripStore: () => ({ acceptInvite: mocks.acceptInvite }) }))
vi.mock('@/api/trip.api', () => ({ tripApi: { previewInvite: mocks.previewInvite } }))
vi.mock('@/composables/useAuth', () => ({ useAuth: () => mocks.auth }))
vi.mock('vue-router', async () => {
  const { reactive } = await import('vue')
  mocks.route = reactive({ params: { inviteCode: 'JOIN-ME' } })
  return { useRoute: () => mocks.route, useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }
})

async function open() {
  const wrapper = mount(TripInviteAcceptPage)
  await flushPromises()
  return wrapper
}

describe('TripInviteAcceptPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    mocks.route!.params.inviteCode = 'JOIN-ME'
    mocks.auth.isAuthenticated = true
    mocks.previewInvite.mockResolvedValue(preview)
  })

  it('참여하기 전에 여행·초대한 사람과 서로 팔로우됨을 알린다', async () => {
    const wrapper = await open()

    expect(wrapper.text()).toContain('지훈')
    expect(wrapper.text()).toContain('부산 여행')
    expect(wrapper.text()).toContain('3명')
    expect(wrapper.text()).not.toContain('팔로우')
    expect(mocks.acceptInvite).not.toHaveBeenCalled()
  })

  it('참여하면 여행방으로 바로 이동한다', async () => {
    mocks.acceptInvite.mockResolvedValue({ id: 'trip-1' })
    const wrapper = await open()

    await wrapper.get('[data-testid="join-trip"]').trigger('click')
    await flushPromises()

    expect(mocks.acceptInvite).toHaveBeenCalledWith('JOIN-ME')
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'Route', params: { tripId: 'trip-1' } })
  })

  it('비로그인 사용자의 초대를 기억하고 로그인으로 보낸다', async () => {
    mocks.auth.isAuthenticated = false
    const wrapper = await open()
    expect(wrapper.text()).toContain('부산 여행')

    await wrapper.get('[data-testid="join-trip"]').trigger('click')

    expect(readPendingInvite()).toBe('JOIN-ME')
    expect(mocks.push).toHaveBeenCalledWith({ name: 'Login', query: { redirect: '/trip-invites/JOIN-ME' } })
    expect(mocks.acceptInvite).not.toHaveBeenCalled()
  })

  it('참여를 누르고 가입을 마친 사용자는 다시 누르지 않아도 참여된다', async () => {
    savePendingInvite('JOIN-ME')
    mocks.acceptInvite.mockResolvedValue({ id: 'trip-1' })
    await open()

    expect(mocks.acceptInvite).toHaveBeenCalledOnce()
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'Route', params: { tripId: 'trip-1' } })
    expect(readPendingInvite()).toBeNull()
  })

  it('다른 초대를 기억하고 있어도 지금 연 초대에 자동 참여하지 않는다', async () => {
    savePendingInvite('OTHER')
    await open()
    expect(mocks.acceptInvite).not.toHaveBeenCalled()
    expect(readPendingInvite()).toBeNull()
  })

  it.each([
    ['EXPIRED', '초대가 만료되었습니다'],
    ['UNAVAILABLE', '사용할 수 없는 초대입니다'],
  ])('%s 초대는 참여 버튼 없이 안내한다', async (availability, message) => {
    mocks.previewInvite.mockResolvedValue({ ...preview, availability, tripTitle: null, inviterName: null })
    const wrapper = await open()
    expect(wrapper.text()).toContain(message)
    expect(wrapper.find('[data-testid="join-trip"]').exists()).toBe(false)
  })

  it('이미 참여 중이면 여행을 바로 열 수 있다', async () => {
    mocks.previewInvite.mockResolvedValue({ ...preview, availability: 'ALREADY_MEMBER', tripId: 'trip-1' })
    const wrapper = await open()
    await wrapper.get('[data-testid="open-trip"]').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({ name: 'Route', params: { tripId: 'trip-1' } })
  })

  it('참여하는 사이 만료되면 만료로 안내하고, 일시 오류는 다시 시도할 수 있다', async () => {
    mocks.acceptInvite.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Trip invite has expired.' } } })
    const expired = await open()
    await expired.get('[data-testid="join-trip"]').trigger('click')
    await flushPromises()
    expect(expired.text()).toContain('초대가 만료되었습니다')

    mocks.previewInvite.mockRejectedValueOnce({ response: { status: 500 } })
    const failed = await open()
    await failed.get('[data-testid="retry-invite"]').trigger('click')
    await flushPromises()
    expect(failed.text()).toContain('부산 여행')
  })

  it('이전 초대 응답이 늦게 도착해도 새 초대를 유지한다', async () => {
    let resolveFirst!: (value: unknown) => void
    mocks.previewInvite
      .mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve }))
      .mockResolvedValueOnce({ ...preview, tripTitle: '제주 여행' })
    const wrapper = mount(TripInviteAcceptPage)
    mocks.route!.params.inviteCode = 'NEXT'
    await flushPromises()
    resolveFirst(preview)
    await flushPromises()
    expect(wrapper.text()).toContain('제주 여행')
    expect(wrapper.text()).not.toContain('부산 여행')
  })
})
