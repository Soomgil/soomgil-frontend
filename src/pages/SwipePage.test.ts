import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getFeed, react, removeReaction, markViewed, push, replace } = vi.hoisted(() => ({
  getFeed: vi.fn(),
  react: vi.fn(),
  removeReaction: vi.fn(),
  markViewed: vi.fn().mockResolvedValue(undefined),
  push: vi.fn(),
  replace: vi.fn(),
}))

const saved = vi.hoisted(() => vi.fn().mockResolvedValue([]))
vi.mock('@/api/user.api', () => ({ userApi: { getSavedPlaces: saved } }))
vi.mock('@/api/place.api', () => ({ placeApi: { getPlace: vi.fn().mockResolvedValue(null) } }))
vi.mock('@/api/swipe.api', () => ({ swipeApi: { getFeed, react, removeReaction, markViewed } }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push, replace }),
}))

import type { DOMWrapper } from '@vue/test-utils'
import SwipePage from './SwipePage.vue'

/** 손가락으로 누른 채 옮긴 뒤 놓는 동작. */
function drag(target: Pick<DOMWrapper<Element>, 'element'>, dx: number, dy: number) {
  for (const [type, clientX, clientY] of [['pointerdown', 0, 0], ['pointermove', dx, dy], ['pointerup', dx, dy]] as const) {
    target.element.dispatchEvent(new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true }))
  }
}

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
    markViewed.mockClear()
    push.mockReset()
    replace.mockReset()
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
    expect(wrapper.get('.place-detail-panel .place-summary').text()).toContain('부산 해운대구')
    expect(wrapper.text()).toContain('09:00~18:00')
    expect(wrapper.text()).toContain('무료')
    expect(wrapper.text()).toContain('휠체어')
    expect(wrapper.text()).toContain('유모차')
    expect(wrapper.get('[data-accessibility="PET"]').classes()).toContain('is-unavailable')
    expect(wrapper.get('[data-accessibility="PET"]').text()).toContain('불가')
    expect(wrapper.get('[data-accessibility="DISABLED_TOILET"]').classes()).toContain('is-unknown')
    expect(wrapper.text()).toContain('장소 이야기')
    expect(wrapper.find('button[aria-label="LIKE"]').exists()).toBe(false)
    expect(wrapper.find('.swipe-xp-bar').exists()).toBe(false)

    expect(wrapper.find('.place-description-toggle').exists()).toBe(false)
    expect(wrapper.get('.place-description-text').text()).toContain('장수역')

    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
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
    const card = wrapper.get('.reel-slide.now')
    drag(card, 16, 0)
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
    await card.get('[role=button]').trigger('keydown', { key:'Enter' })
    expect(image()).toBe('https://cdn.example.com/haeundae-2.jpg')
    drag(card, 120, 0)
    await flushPromises()
    expect(image()).toBe('https://cdn.example.com/haeundae.jpg')
    drag(card, -120, 0)
    await flushPromises()
    expect(image()).toBe('https://cdn.example.com/haeundae-2.jpg')
    expect(react).not.toHaveBeenCalled()
  })

  it('shows the new description when advancing to another place', async () => {
    vi.useFakeTimers()
    getFeed.mockResolvedValue({ items: [feedItem, { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'next', description: '짧은 설명' } }], nextSeed: null })
    react.mockResolvedValue({ reaction: 'LIKE', savedPlaceEligible: true })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()
    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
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

    await wrapper.findAll('.reel button').find(button => button.text().includes('다시'))!.trigger('click')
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

    expect(wrapper.find('.reel-slide.now .photo-empty').exists()).toBe(true)
    expect(wrapper.get('.reel-slide.now').text()).toContain('해운대해수욕장')
    expect(wrapper.find('.liked-by-avatar-fallback').exists()).toBe(false)
    expect(wrapper.find('img[src=""]').exists()).toBe(false)
  })

  describe('앞뒤로 넘기기', () => {
    const second = { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'two', placeName: '광안리' } }
    const third = { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'three', placeName: '다대포' } }
    let wrapper: ReturnType<typeof mount>
    const shown = () => wrapper.get('.reel-slide.now h2').text()
    const key = (key: string, target: EventTarget = window) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    const settle = () => vi.advanceTimersByTimeAsync(1000)
    beforeEach(async () => {
      vi.useFakeTimers()
      getFeed.mockResolvedValue({ items: [feedItem, second, third], nextSeed: null })
      react.mockResolvedValue({})
      wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
      await flushPromises()
    })
    afterEach(() => { wrapper.unmount(); vi.useRealTimers() })

    it('사진을 위로 밀면 반응 없이 본 곳으로만 남기고, 아래로 밀면 이전 여행지로 돌아간다', async () => {
      drag(wrapper.get('.reel-slide.now'), 0, 300)
      await settle()
      expect(shown()).toBe('해운대해수욕장')
      drag(wrapper.get('.reel-slide.now'), 0, -300)
      await settle()
      expect(shown()).toBe('광안리')
      expect(markViewed.mock.calls).toEqual([['KTO', '126508']])
      drag(wrapper.get('.reel-slide.now'), 0, 300)
      await settle()
      expect(shown()).toBe('해운대해수욕장')
      expect(react).not.toHaveBeenCalled()
      expect(wrapper.findAll('.recent-choice')).toHaveLength(0)
    })

    it('마우스 휠은 한 번 굴리면 신호가 여러 번 와도 한 곳만, 굴린 방향으로 넘긴다', async () => {
      const roll = (deltaY: number) => wrapper.get('.reel').trigger('wheel', { deltaY })
      for (let i = 0; i < 12; i++) {
        await roll(100)
        await vi.advanceTimersByTimeAsync(80)
      }
      await settle()
      expect(shown()).toBe('광안리')
      await roll(100)
      await settle()
      expect(shown()).toBe('다대포')
      await roll(-100)
      await settle()
      expect(shown()).toBe('광안리')
      expect(react).not.toHaveBeenCalled()
    })

    it('넘어가는 도중에 또 넘기면 이어서 한 번 더 넘긴다', async () => {
      key('ArrowDown')
      await vi.advanceTimersByTimeAsync(100)
      key('ArrowDown')
      await settle()
      expect(shown()).toBe('다대포')
    })

    it('키보드 위아래는 여행지를, 1·2·3은 아래 버튼을 고르고 정보 칸 안에서는 스크롤을 막지 않는다', async () => {
      key('ArrowUp')
      key('ArrowDown', wrapper.get('.place-detail-panel').element)
      key('ArrowLeft')
      await settle()
      expect(shown()).toBe('해운대해수욕장')
      key('1'); await settle()
      key('2'); await settle()
      key('3'); await settle()
      expect(react.mock.calls.map(call => call.slice(1))).toEqual([['126508', 'LIKE'], ['two', 'NOPE'], ['three', 'SUPER_LIKE']])
      expect(markViewed).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('취향 수집 완료')
      key('ArrowUp')
      await settle()
      expect(shown()).toBe('다대포')
    })

    it('고른 곳으로 돌아가면 선택이 표시되고, 다시 누르면 취소된다', async () => {
      const pressed = () => wrapper.findAll('.action-row [aria-pressed=true]').map(button => button.text())
      await wrapper.get('[data-testid="swipe-nope"]').trigger('click')
      await settle()
      expect(pressed()).toEqual([])
      key('ArrowUp')
      await settle()
      expect(pressed()).toEqual(['싫어요'])
      await wrapper.get('[data-testid="swipe-nope"]').trigger('click')
      await settle()
      expect(removeReaction).toHaveBeenCalledWith('KTO', '126508')
      expect(pressed()).toEqual([])
      expect(shown()).toBe('해운대해수욕장')
      expect(react).toHaveBeenCalledTimes(1)
    })

    it('정보 칸에서 여행지 정보와 앨범을 바꿔 볼 수 있다', async () => {
      expect(wrapper.get('.place-detail-panel').classes()).toContain('shown')
      expect(wrapper.get('.album-side').classes()).not.toContain('shown')
      await wrapper.get('[data-testid="album-tab"]').trigger('click')
      expect(wrapper.get('.place-detail-panel').classes()).not.toContain('shown')
      expect(wrapper.get('.album-side').classes()).toContain('shown')
    })
  })

  it('exposes the interaction-guide targets and a help trigger', async () => {
    getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
    const wrapper = mount(SwipePage, { global: { stubs: { AppHeader: true, SwipeIntroTour: true } } })
    await flushPromises()

    // 스포트라이트 투어가 비출 실제 요소들.
    expect(wrapper.find('[data-swipe-tour="card"]').exists()).toBe(true)
    expect(wrapper.find('[data-swipe-tour="actions"]').exists()).toBe(true)
    // 다시 열 수 있는 '사용법 보기' 버튼.
    expect(wrapper.find('[data-testid="swipe-help"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

it('고른 여행지를 앨범에 모으고, 저장에 실패하면 그 여행지를 다시 보여준다', async () => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  const second = { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'two', placeName: '광안리' } }
  getFeed.mockResolvedValue({ items: [feedItem, second], nextSeed: null })
  react.mockResolvedValue({})
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  const shown = () => wrapper.get('.reel-slide.now').text()
  try {
    await flushPromises()
    const collection = wrapper.get('.album-taste')
    expect(collection.get('h1').text()).toBe('취향 수집')
    expect(collection.get('button').attributes('aria-label')).toBe('사용법 보기')
    expect(shown()).toContain('해운대')
    expect(wrapper.get('.reel-slide.aside').text()).toContain('광안리')

    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(react).toHaveBeenCalledWith('KTO', '126508', 'LIKE')
    expect(shown()).toContain('광안리')
    expect(wrapper.get('.recent-choices').text()).toContain('해운대')
    expect(collection.find('progress[value="1"]').exists()).toBe(true)

    react.mockRejectedValueOnce(new Error('offline'))
    await wrapper.get('[data-testid="swipe-like"]').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(shown()).toContain('광안리')
    expect(wrapper.get('.reel [role=alert]').text()).toContain('저장하지 못했습니다')
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('싫어요로 넘긴 곳을 다시 열어 실패 후 재시도해도 탐색 중인 장소가 바뀌지 않는다', async () => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  getFeed.mockResolvedValue({ items: [feedItem, { ...feedItem, place: { ...feedItem.place, externalPlaceId: 'next', placeName: '다음 장소' } }], nextSeed: null })
  react.mockResolvedValue({})
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()
    await wrapper.get('[data-testid=swipe-nope]').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    const recent = wrapper.get('.recent-choice')
    expect(recent.text()).toContain('싫어요')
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
    expect(recent.text()).toContain('싫어요')
    await wrapper.get('[data-edit=LIKE]').trigger('click')
    await flushPromises()
    expect(react).toHaveBeenLastCalledWith('KTO','126508','LIKE')
    expect(dialog.open).toBe(false)
    expect(wrapper.findAll('.recent-choice')).toHaveLength(1)
    expect(wrapper.get('.recent-choice').text()).toContain('좋아요')
    expect(wrapper.find('.album-taste progress[value="1"]').exists()).toBe(true)
    expect(wrapper.get('.reel-slide.now').text()).toContain('다음 장소')
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('저장한 열 곳의 중복 태그를 장소별로 한 번만 집계하고 취향별 비중을 보여준다', async () => {
  setActivePinia(createPinia())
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
  vi.useFakeTimers()
  getFeed.mockResolvedValue({ items: [feedItem], nextSeed: null })
  let finish!: () => void
  react.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))
  const wrapper = mount(SwipePage, { global: { stubs: { SwipeIntroTour: true } } })
  try {
    await flushPromises()
    await wrapper.get('[data-testid="swipe-' + button + '"]').trigger('click')
    expect(wrapper.get('[data-testid="swipe-' + button + '"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('.action-row svg.pick-icon')).toHaveLength(3)
    expect(document.querySelector('.pick-burst')?.getAttribute('data-kind')).toBe(button)
    await vi.advanceTimersByTimeAsync(800)
    expect(wrapper.find('.reel-slide.now').exists()).toBe(true)
    finish()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.reel-slide.now').exists()).toBe(false)
  } finally {
    finish()
    wrapper.unmount()
    expect(document.querySelector('.pick-burst')).toBeNull()
    vi.useRealTimers()
  }
})
