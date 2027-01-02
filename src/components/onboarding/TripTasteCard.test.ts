import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onboardingApi } from '@/api/onboarding.api'
import TripTasteCard from './TripTasteCard.vue'

vi.mock('@/api/onboarding.api', () => ({
  onboardingApi: { getPreferenceSurvey: vi.fn(), completePreferenceSurvey: vi.fn() },
}))

const survey = {
  surveyVersionId: 'v1', code: 'taste', requiredPlaceCount: 2, completedAt: null, completed: false,
  places: ['해운대', '성산일출봉'].map((name, index) => ({
    provider: 'KTO' as const, externalPlaceId: String(index), name, address: '주소', thumbnailUrl: null,
    category: null, description: null, tags: [], sortOrder: index,
  })),
}

async function open() {
  setActivePinia(createPinia())
  const wrapper = mount(TripTasteCard, { props: { userId: 'user-1' } })
  await flushPromises()
  return wrapper
}

describe('지도 취향 카드', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    vi.mocked(onboardingApi.getPreferenceSurvey).mockResolvedValue(survey)
    vi.mocked(onboardingApi.completePreferenceSurvey).mockResolvedValue({ surveyVersionId: 'v1', completedAt: 'now' })
  })

  it('평가하지 않은 멤버에게 진행도와 함께 시작을 권한다', async () => {
    const wrapper = await open()
    expect(wrapper.text()).toContain('내 취향 알려주기')
    expect(wrapper.text()).toContain('0/2')
    expect(wrapper.text()).not.toContain('해운대')
  })

  it('이미 마쳤거나 설문을 불러오지 못하면 보이지 않는다', async () => {
    vi.mocked(onboardingApi.getPreferenceSurvey).mockResolvedValueOnce({ ...survey, completed: true })
    expect((await open()).find('.taste-card').exists()).toBe(false)
    vi.mocked(onboardingApi.getPreferenceSurvey).mockRejectedValueOnce(new Error('offline'))
    expect((await open()).find('.taste-card').exists()).toBe(false)
  })

  it('지도 위에서 모두 고르면 완료를 알린다', async () => {
    const wrapper = await open()
    await wrapper.get('[data-testid="taste-start"]').trigger('click')
    expect(wrapper.text()).toContain('해운대')
    await wrapper.get('[data-reaction="LIKE"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('성산일출봉')
    expect(wrapper.text()).toContain('1/2')
    await wrapper.get('[data-reaction="NOPE"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('completed')).toHaveLength(1)
    expect(wrapper.text()).toContain('취향을 저장했어요')
  })

  it('나중에로 미루면 작은 버튼으로 남고, 다시 들어와도 그 상태에서 이어 간다', async () => {
    const wrapper = await open()
    await wrapper.get('[data-testid="taste-start"]').trigger('click')
    await wrapper.get('[data-reaction="LIKE"]').trigger('click')
    await wrapper.get('[data-testid="taste-later"]').trigger('click')
    expect(wrapper.text()).not.toContain('성산일출봉')

    const again = await open()
    expect(again.find('[data-testid="taste-start"]').exists()).toBe(false)
    expect(again.get('[data-testid="taste-resume"]').text()).toContain('1/2')
    await again.get('[data-testid="taste-resume"]').trigger('click')
    expect(again.text()).toContain('성산일출봉')
  })
})
