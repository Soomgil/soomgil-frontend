import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { applyGuards } from './guards'
import { savePendingInvite } from '@/utils/tripInvite'

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: () => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    isAuthenticated: true,
    user: { id: 'user-1', status: 'ACTIVE' },
  }),
}))
vi.mock('@/stores/swipe.store', () => ({ useSwipeStore: () => ({ warm: vi.fn() }) }))
vi.mock('@/stores/voting.store', () => ({ useVotingStore: () => ({ ensureGate: vi.fn() }) }))

const blank = { template: '<div />' }

function buildRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/home', name: 'Home', component: blank, meta: { requiresAuth: true } },
      { path: '/trip-invites/:inviteCode', name: 'TripInviteAccept', component: blank },
      { path: '/trips/:tripId/route', name: 'Route', component: blank, meta: { requiresAuth: true } },
	  { path: '/mypage', name: 'MyPage', component: blank, meta: { requiresAuth: true } },
	  { path: '/mypage/:userId', name: 'UserProfile', component: blank },
    ],
  })
  applyGuards(router)
  return router
}

describe('로그인 사용자 진입 가드', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('취향 평가를 하지 않아도 여행방에 들어간다', async () => {
    const router = buildRouter()
    await router.push('/trips/trip-1/route')
    expect(router.currentRoute.value.name).toBe('Route')
  })

  it('참여하려던 초대가 있으면 가입 후 어디로 가든 초대로 돌아온다', async () => {
    savePendingInvite('JOIN-ME')
    const router = buildRouter()
    await router.push('/home')
    expect(router.currentRoute.value.fullPath).toBe('/trip-invites/JOIN-ME')
  })

  it('내 사용자 ID의 공개 프로필 주소는 내 마이페이지 주소로 정규화한다', async () => {
    const router = buildRouter()
    await router.push('/mypage/user-1')
    expect(router.currentRoute.value.fullPath).toBe('/mypage')
  })
})
