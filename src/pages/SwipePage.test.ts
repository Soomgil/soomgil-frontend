import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getFeed, react, removeReaction, push, replace, routeState, getPreferenceSurvey, completePreferenceSurvey } = vi.hoisted(() => ({
  getFeed: vi.fn(),
  react: vi.fn(),
  removeReaction: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  routeState: { name: 'Swipe', query: {} as Record<string, string> },
  getPreferenceSurvey: vi.fn(),
  completePreferenceSurvey: vi.fn(),
}))

const saved = vi.hoisted(() => vi.fn().mockResolvedValue([]))
vi.mock('@/api/user.api', () => ({ userApi: { getSavedPlaces: saved } }))
vi.mock('@/api/place.api', () => ({ placeApi: { getPlace: vi.fn().mockResolvedValue(null) } }))
vi.mock('@/api/swipe.api', () => ({ swipeApi: { getFeed, react, removeReaction } }))
vi.mock('@/api/onboarding.api', () => ({ onboardingApi: { getPreferenceSurvey, completePreferenceSurvey } }))
vi.mock('vue-router', () => ({
  useRoute: () => routeState,
  useRouter: () => ({ push, replace }),
}))

import { useAuthStore } from '@/stores/auth.store'
import SwipePage from './SwipePage.vue'

const feedItem = {
  place: {
    provider: 'KTO',
    externalPlaceId: '126508',
    placeName: '해운대해수욕장',
    address: '부산 해운대구',
    lat: 35.1587,
    lng: 129.1604,
    thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
    category: 'ATTRACTION',
    sourceStatus: 'AVAILABLE',
    description: '장수역의 역사와 지역 이야기를 전시로 만날 수 있는 공간입니다. '.repeat(8),
    accessibility: {
      openingHours: '09:00~18:00',
      closedDays: null,
      parkingType: 'FREE',
      flags: ['WHEELCHAIR', 'STROLLER'],
      unavailableFlags: ['PET'],
    },
  },
  myReaction: null,
  likedByFollowees: [],
}

describe('SwipePage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    getFeed.mockReset()
    react.mockReset()
    removeReaction.mockReset()
    push.mockReset()
    replace.mockReset()
    getPreferenceSurvey.mockReset()
    completePreferenceSurvey.mockReset()
    routeState.name = 'Swipe'
    routeState.query = {}
    localStorage.clear()
  })

  it('loads a place, persists LIKE, and shows the completed state', async () => {
    vi.useFakeTimers()
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    react.mockResolvedValue({ reaction: 'LIKE', savedPlaceEligible: true })
    const wrapper = mount(SwipePage, {
      global: { stubs: { AppHeader: true, SwipeIntroTour: true } },
    })

    await flushPromises()
    expect(wrapper.text()).toContain('해운대해수욕장')
    expect(wrapper.find('.swipe-card .swipe-body').exists()).toBe(false)
    expect(wrapper.get('.place-detail-panel .swipe-body').text()).toContain('부산 해운대구')
    expect(wrapper.text()).toContain('09:00~18:00')
    expect(wrapper.text()).toContain('무료')
    expect(wrapper.text()).toContain('휠체어')
    expect(wrapper.text()).toContain('유모차')
    expect(wrapper.get('[data-accessibility="PET"]').classes()).toContain('is-unavailable')
    expect(wrapper.get('[data-accessibility="PET"]').text()).toContain('불가')
    expect(wrapper.get('[data-accessibility="DISABLED_TOILET"]').classes()).toContain('is-unknown')
    expect(wrapper.text()).toContain('장소 이야기')
    expect(wrapper.find('.swipe-body > p.muted').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="LIKE"]').exists()).toBe(false)
    expect(wrapper.find('.swipe-xp-bar').exists()).toBe(false)

    expect(wrapper.find('.place-description-toggle').exists()).toBe(false)
    expect(wrapper.get('.place-description-text').text()).toContain('장수역')

    const swipeCard = wrapper.get('.swipe-card')
    swipeCard.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, clientY: 0, button: 0, bubbles: true }))
    swipeCard.element.dispatchEvent(new MouseEvent('pointermove', { clientX: 120, clientY: 0, bubbles: true }))
    swipeCard.element.dispatchEvent(new MouseEvent('pointerup', { clientX: 120, clientY: 0, bubbles: true }))
    await flushPromises()
    expect(react).toHaveBeenCalledWith('KTO', '126508', 'LIKE')

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('취향 수집 완료')

    await wrapper.get('a').trigger('click')
    expect(push).toHaveBeenCalledWith('/my-trips')
    vi.useRealTimers()
  })

  it('removes region selection and followee reactions', async () => {
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()
    expect(wrapper.find('select[aria-label="지역 필터"]').exists()).toBe(false)
    expect(wrapper.find('.detail-reaction-card').exists()).toBe(false)
    expect(getFeed).toHaveBeenLastCalledWith({ limit: 10, excludeRecent: true })
  })

  it('keeps description and guidance placeholders visible when KTO omits optional fields', async () => {
    getFeed.mockResolvedValue({
      items: [{
        ...feedItem,
        place: {
          ...feedItem.place,
          description: undefined,
          accessibility: {
            openingHours: null,
            closedDays: null,
            parkingType: 'UNKNOWN',
            flags: [],
            unavailableFlags: [],
          },
        },
      }],
      nextSeed: null,
    })
    const wrapper = mount(SwipePage, {
      global: { stubs: { AppHeader: true, SwipeIntroTour: true } },
    })

    await flushPromises()

    expect(wrapper.get('.place-description-card').text()).toContain('상세 설명이 제공되지 않았습니다.')
    expect(wrapper.get('[data-guide="opening-hours"]').text()).toContain('-')
    expect(wrapper.get('[data-guide="closed-days"]').text()).toContain('-')
    expect(wrapper.get('[data-guide="parking"]').text()).toContain('-')
    expect(wrapper.findAll('.accessibility-status')).toHaveLength(5)
    expect(wrapper.findAll('.accessibility-status.is-unknown')).toHaveLength(5)
  })

  it('shows each KTO photo only once when the thumbnail is repeated in photos', async () => {
    getFeed.mockResolvedValue({
      items: [{
        ...feedItem,
        place: {
          ...feedItem.place,
          photos: [
            'https://cdn.example.com/haeundae.jpg',
            'https://cdn.example.com/haeundae.jpg',
            'https://cdn.example.com/haeundae-2.jpg',
          ],
        },
      }],
      nextSeed: null,
    })
    const wrapper = mount(SwipePage, {
      global: { stubs: { AppHeader: true, SwipeIntroTour: true } },
    })

    await flushPromises()

    expect(wrapper.find('[data-view]').exists()).toBe(false)
    const image = () => wrapper.get('[data-place-image]').attributes('src')
    expect(image()).toBe('https://cdn.example.com/haeundae.jpg')
    expect(wrapper.find('.board-photos button').exists()).toBe(false)
    const card = wrapper.get('.swipe-card')
    for (const [type, clientX] of [['pointerdown', 0], ['pointermove', 16], ['pointerup', 16]] as const) {
      card.element.dispatchEvent(new MouseEvent(type, { clientX, bubbles:true }))
    }
    card.element.dispatchEvent(new MouseEvent('click', { detail:1, bubbles:true }))
    await flushPromises()
    expect(image()).toBe('https://cdn.example.com/haeundae.jpg')
    card.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles:true }))
    card.element.dispatchEvent(new MouseEvent('pointerup', { bubbles:true }))
    card.element.dispatchEvent(new MouseEvent('click', { detail:1, bubbles:true }))
    await flushPromises()
    expect(image()).toBe('https://cdn.example.com/haeundae-2.jpg')
    await card.trigger('click')
    expect(image()).toBe('https://cdn.example.com/haeundae.jpg')
    await card.trigger('keydown', { key:'Enter' })
    expect(react).not.toHaveBeenCalled()
    expect(wrapper.get('[data-place-image]').attributes('src')).toBe('https://cdn.example.com/haeundae-2.jpg')
  })

  it('shows the new description when advancing to another place', async () => {
    vi.useFakeTimers()
    getFeed.mockResolvedValue({ items: [feedItem, { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'next', description: '짧은 설명' } }], nextSeed: null })
    react.mockResolvedValue({ reaction: 'LIKE', savedPlaceEligible: true })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()
    const card = wrapper.get('.swipe-card')
    card.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, clientY: 0, button: 0, bubbles: true }))
    card.element.dispatchEvent(new MouseEvent('pointerup', { clientX: 120, clientY: 0, bubbles: true }))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(700)
    expect(wrapper.get('.place-description-text').text()).toBe('짧은 설명')
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('shows a retry action when feed loading fails', async () => {
    getFeed.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ items: [], nextSeed: null })
    const wrapper = mount(SwipePage, {
      global: { stubs: { AppHeader: true, SwipeIntroTour: true } },
    })

    await flushPromises()
    expect(wrapper.text()).toContain('장소를 불러오지 못했습니다')

    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(getFeed).toHaveBeenCalledTimes(2)
  })

  it('shows stable placeholders when place and friend images are missing', async () => {
    getFeed.mockResolvedValue({
      items: [{
        ...feedItem,
        place: { ...feedItem.place, thumbnailUrl: null },
        likedByFollowees: [{ id: 'friend-1', displayName: '지호', profileImageUrl: null }],
      }],
      nextSeed: null,
    })
    const wrapper = mount(SwipePage, {
      global: { stubs: { AppHeader: true, SwipeIntroTour: true } },
    })

    await flushPromises()

    expect(wrapper.get('.swipe-place-placeholder').text()).toContain('해운대해수욕장')
    expect(wrapper.find('.liked-by-avatar-fallback').exists()).toBe(false)
    expect(wrapper.find('img[src=""]').exists()).toBe(false)
  })

  it('uses the shared swipe UI and submits SUPER_LIKE during first-user onboarding', async () => {
    vi.useFakeTimers()
    routeState.name = 'OnboardingPreferences'
    const auth = useAuthStore()
    auth.user = {
      id: 'new-user',
      email: 'new@soomgil.local',
      displayName: '새 여행자',
      profileImageUrl: null,
      profileMediaFileId: null,
      bio: null,
      profileVisibility: 'PUBLIC',
      status: 'ACTIVE',
      displayLanguage: 'ko',
      timezone: 'Asia/Seoul',
      marketingEmailOptIn: false,
      tripInviteEmailOptIn: true,
      lastLoginAt: null,
      createdAt: '2026-09-20T00:00:00Z',
    }
    getPreferenceSurvey.mockResolvedValue({
      surveyVersionId: 'survey-v1',
      code: 'initial-taste',
      requiredPlaceCount: 1,
      completedAt: null,
      completed: false,
      places: [{
        provider: 'KTO',
        externalPlaceId: '126508',
        name: '해운대해수욕장',
        address: '부산 해운대구',
        thumbnailUrl: 'https://cdn.example.com/haeundae.jpg',
        category: '자연',
        description: '바다 여행지',
        tags: ['바다'],
        sortOrder: 1,
      }],
    })
    completePreferenceSurvey.mockResolvedValue({
      surveyVersionId: 'survey-v1',
      completedAt: '2026-09-20T00:01:00Z',
    })

    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()

    expect(wrapper.text()).toContain('첫 여행 취향 찾기')
    expect(wrapper.find('.swipe-card').exists()).toBe(true)
    expect(wrapper.find('.place-detail-panel').exists()).toBe(true)
    expect(wrapper.find('[data-testid=swipe-superlike]').exists()).toBe(true)
    expect(wrapper.find('.preference-card').exists()).toBe(false)

    const card = wrapper.get('.swipe-card')
    card.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, clientY: 120, button: 0, bubbles: true }))
    card.element.dispatchEvent(new MouseEvent('pointerup', { clientX: 0, clientY: 0, bubbles: true }))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1000)
    await flushPromises()

    expect(completePreferenceSurvey).toHaveBeenCalledWith('survey-v1', [{
      provider: 'KTO',
      externalPlaceId: '126508',
      reaction: 'SUPER_LIKE',
    }])
    expect(replace).toHaveBeenCalledWith('/home')
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('reacts via clickable direction arrows', async () => {
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    react.mockResolvedValue({ reaction: 'LIKE', savedPlaceEligible: true })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()

    expect(wrapper.find('.deck-controls .action-row').exists()).toBe(true)
    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
    await flushPromises()
    expect(react).toHaveBeenLastCalledWith('KTO', '126508', 'LIKE')
    wrapper.unmount()
  })

  it('reacts via keyboard arrow keys', async () => {
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    react.mockResolvedValue({ reaction: 'SUPER_LIKE', savedPlaceEligible: true })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } }, attachTo: document.body })
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(react).toHaveBeenLastCalledWith('KTO', '126508', 'SUPER_LIKE')
    wrapper.unmount()
  })

  it('exposes the interaction-guide targets and a help trigger', async () => {
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()

    // 스포트라이트 투어가 비출 실제 요소들.
    expect(wrapper.find('[data-swipe-tour="card"]').exists()).toBe(true)
    expect(wrapper.find('[data-swipe-tour="like"]').exists()).toBe(true)
    expect(wrapper.find('[data-swipe-tour="superlike"]').exists()).toBe(true)
    expect(wrapper.find('[data-swipe-tour="nope"]').exists()).toBe(true)
    // 다시 열 수 있는 '사용법 보기' 버튼.
    expect(wrapper.find('[data-testid="swipe-help"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

it('보드에서 고른 장소를 카드에서도 유지하고 해당 장소만 저장하고 되돌린다', async () => {
  setActivePinia(createPinia())
  routeState.name = 'Swipe'
  vi.useFakeTimers()
  const second = { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'two', placeName: '광안리' } }
  getFeed.mockResolvedValue({ items: [feedItem, second], nextSeed: null })
  react.mockResolvedValue({})
  removeReaction.mockResolvedValue(undefined)
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()

    const collection = wrapper.get('.album-taste')
    expect(collection.get('h1').text()).toBe('취향 수집')
    expect(collection.get('button').attributes('aria-label')).toBe('사용법 보기')
    expect(wrapper.get('.deck-controls .next-batch').attributes('aria-label')).toContain('다음 10장')
    expect(wrapper.get('.deck-count strong').text()).toBe('01')
    expect(wrapper.find('.expanded-cell .place-tile').exists()).toBe(false)
    await wrapper.get('.swipe-card').trigger('click')
    expect(wrapper.get('.swipe-card').text()).toContain('해운대')
    await wrapper.get('.deck-next .place-tile').trigger('click')

    expect(wrapper.find('[aria-label="다음 사진"]').exists()).toBe(false)
    expect(wrapper.get('.deck-count strong').text()).toBe('02')
    expect(wrapper.get('.swipe-card').text()).toContain('광안리')
    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(react).toHaveBeenCalledWith('KTO','two','LIKE')
    expect(wrapper.get('.expanded-cell .swipe-card').text()).toContain('해운대')
    expect(wrapper.get('.recent-choices').text()).toContain('광안리')
    expect(collection.find('progress[value="1"]').exists()).toBe(true)
    await wrapper.get('.undo-pick').trigger('click')
    await flushPromises()
    expect(removeReaction).toHaveBeenCalledWith('KTO','two')
    expect(collection.find('progress[value="0"]').exists()).toBe(true)
    expect(wrapper.findAll('.place-tile')).toHaveLength(1)
    expect(wrapper.get('.expanded-cell .swipe-card').text()).toContain('광안리')
    react.mockRejectedValueOnce(new Error('offline'))

    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.place-tile')).toHaveLength(1)
    expect(wrapper.text()).toContain('저장하지 못했습니다')
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('다음에 카드를 다시 열어 실패 후 재시도해도 탐색 중인 장소가 바뀌지 않는다', async () => {
  setActivePinia(createPinia())
  routeState.name = 'Swipe'
  vi.useFakeTimers()
  getFeed.mockResolvedValue({ items: [feedItem, { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'next', placeName: '다음 장소' } }], nextSeed: null })
  react.mockResolvedValue({})
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()
    await wrapper.get('[data-testid=swipe-nope]').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    const recent = wrapper.get('.recent-choice')
    expect(recent.text()).toContain('다음에')
    expect(wrapper.find('.album-taste progress[value="0"]').exists()).toBe(true)
    const dialog = wrapper.get('.review-dialog').element as HTMLDialogElement
    dialog.showModal = () => dialog.setAttribute('open','')
    dialog.close = () => dialog.removeAttribute('open')
    await recent.trigger('click')
    expect(dialog.textContent).toContain('해운대해수욕장')
    react.mockRejectedValueOnce(new Error('offline'))
    await wrapper.get('[data-edit=LIKE]').trigger('click')
    await flushPromises()
    expect(dialog.open).toBe(true)
    expect(recent.text()).toContain('다음에')
    await wrapper.get('[data-edit=LIKE]').trigger('click')
    await flushPromises()
    expect(react).toHaveBeenLastCalledWith('KTO','126508','LIKE')
    expect(dialog.open).toBe(false)
    expect(wrapper.findAll('.recent-choice')).toHaveLength(1)
    expect(wrapper.get('.recent-choice').text()).toContain('좋아요')
    expect(wrapper.find('.album-taste progress[value="1"]').exists()).toBe(true)
    expect(wrapper.get('.expanded-cell .swipe-card').text()).toContain('다음 장소')
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('저장한 열 곳의 중복 태그를 장소별로 한 번만 집계하고 취향별 비중을 보여준다', async () => {
  setActivePinia(createPinia())
  routeState.name = 'Swipe'
  saved.mockResolvedValueOnce(Array.from({ length: 10 }, (_, i) => ({
    ...feedItem.place, externalPlaceId: String(i), tags: i < 6 ? ['바다', '#바다'] : ['산'],
  })))
  getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()
    const hero = wrapper.get('.album-taste')
    expect(hero.find('.breakdown button').exists()).toBe(false)
    expect(hero.get('progress').attributes('max')).toBe('10')
    expect(hero.get('progress').attributes('value')).toBe('6')
    expect(hero.text()).toContain('바다 6곳')
    expect(hero.text()).toContain('산 4곳')
  } finally { wrapper.unmount() }
})

it.each(['nope', 'superlike', 'like'])('%s 버튼은 저장 응답 전에 반응하고 늦은 응답 뒤에 다시 기다리지 않는다', async button => {
  setActivePinia(createPinia())
  routeState.name = 'Swipe'
  vi.useFakeTimers()
  getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
  let finish!: () => void
  react.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()
    await wrapper.get('[data-testid="swipe-' + button + '"]').trigger('click')
    expect(wrapper.get('.action-row').attributes('data-pick')).toBe(button)
    expect(wrapper.findAll('.action-row svg.pick-icon')).toHaveLength(3)
    expect(document.querySelector('.pick-burst')?.getAttribute('data-kind')).toBe(button)
    expect(wrapper.find('.swipe-success').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(800)
    expect(wrapper.find('.expanded-cell').exists()).toBe(true)
    finish()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.expanded-cell').exists()).toBe(false)
  } finally {
    finish()
    wrapper.unmount()
    expect(document.querySelector('.pick-burst')).toBeNull()
    vi.useRealTimers()
  }
})
