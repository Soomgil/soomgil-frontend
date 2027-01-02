import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onboardingApi } from '@/api/onboarding.api'
import type { OnboardingPreferenceSurvey } from '@/types/onboarding'
import { useOnboardingStore } from './onboarding.store'

vi.mock('@/api/onboarding.api', () => ({
  onboardingApi: { getPreferenceSurvey: vi.fn(), completePreferenceSurvey: vi.fn() },
}))

const place = (id: string) => ({
  provider: 'KTO' as const, externalPlaceId: id, name: `장소 ${id}`, address: null, thumbnailUrl: null,
  category: null, description: null, tags: [], sortOrder: Number(id),
})
const survey: OnboardingPreferenceSurvey = {
  surveyVersionId: 'survey-v1', code: 'taste', requiredPlaceCount: 3, completedAt: null, completed: false,
  places: [place('1'), place('2'), place('3')],
}
const completedAt = '2026-09-19T12:00:00+09:00'

describe('취향 평가 저장소', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    localStorage.clear()
    vi.mocked(onboardingApi.getPreferenceSurvey).mockResolvedValue(survey)
    vi.mocked(onboardingApi.completePreferenceSurvey).mockResolvedValue({ surveyVersionId: 'survey-v1', completedAt })
  })

  it('같은 사용자의 설문은 한 번만 조회하고 다른 사용자와 섞지 않는다', async () => {
    const store = useOnboardingStore()
    await store.load('user-1')
    await store.load('user-1')
    expect(onboardingApi.getPreferenceSurvey).toHaveBeenCalledTimes(1)
    await store.answer('NOPE')

    await store.load('user-2')
    expect(onboardingApi.getPreferenceSurvey).toHaveBeenCalledTimes(2)
    expect(store.answeredCount).toBe(0)
  })

  it('중간에 나가도 고른 곳 다음부터 이어 간다', async () => {
    const before = useOnboardingStore()
    await before.load('user-1')
    await before.answer('LIKE')
    await before.answer('SUPER_LIKE')

    setActivePinia(createPinia())
    const after = useOnboardingStore()
    await after.load('user-1')
    expect(after.answeredCount).toBe(2)
    expect(after.currentPlace?.externalPlaceId).toBe('3')
    expect(onboardingApi.completePreferenceSurvey).not.toHaveBeenCalled()
  })

  it('마지막 장소까지 고르면 순서대로 모두 제출한다', async () => {
    const store = useOnboardingStore()
    await store.load('user-1')
    await store.answer('LIKE')
    await store.answer('NOPE')
    await store.answer('SUPER_LIKE')

    expect(onboardingApi.completePreferenceSurvey).toHaveBeenCalledWith('survey-v1', [
      { provider: 'KTO', externalPlaceId: '1', reaction: 'LIKE' },
      { provider: 'KTO', externalPlaceId: '2', reaction: 'NOPE' },
      { provider: 'KTO', externalPlaceId: '3', reaction: 'SUPER_LIKE' },
    ])
    expect(store.completed).toBe(true)
    expect(localStorage.length).toBe(0)
  })

  it('제출에 실패해도 답을 잃지 않고 다시 제출할 수 있다', async () => {
    vi.mocked(onboardingApi.completePreferenceSurvey).mockRejectedValueOnce(new Error('offline'))
    const store = useOnboardingStore()
    await store.load('user-1')
    for (const reaction of ['LIKE', 'LIKE', 'LIKE'] as const) await store.answer(reaction)
    expect(store.submitFailed).toBe(true)
    expect(store.answeredCount).toBe(3)

    await store.submit()
    expect(store.completed).toBe(true)
  })

  it('직전 선택을 되돌리고, 손상된 저장값은 무시한다', async () => {
    const store = useOnboardingStore()
    await store.load('user-1')
    await store.answer('LIKE')
    store.undo()
    expect(store.currentPlace?.externalPlaceId).toBe('1')

    localStorage.setItem('soomgil:onboarding-preferences:user-1:survey-v1', '{broken')
    setActivePinia(createPinia())
    const restored = useOnboardingStore()
    await restored.load('user-1')
    expect(restored.answeredCount).toBe(0)
  })
})
