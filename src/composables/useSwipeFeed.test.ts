import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useSwipeFeed } from './useSwipeFeed'
import type { SwipeFeedGateway } from './useSwipeFeed'

const item = {
  place: {
    provider: 'KTO' as const,
    externalPlaceId: '126508',
    placeName: '해운대해수욕장',
    address: '부산 해운대구',
    lat: 35.1587,
    lng: 129.1604,
    thumbnailUrl: null,
    category: 'ATTRACTION',
    sourceStatus: 'AVAILABLE' as const,
  },
  myReaction: null,
  likedByFollowees: [],
}

describe('useSwipeFeed', () => {
  const card = (id: number, extra = {}) => ({ ...item, ...extra, place: { ...item.place, externalPlaceId: String(id) } })
  const cards = (...ids: number[]) => ids.map(id => card(id))
  const ids = (items: { place: { externalPlaceId: string } }[]) => items.map(i => Number(i.place.externalPlaceId))
  const gatewayOf = (...pages: unknown[]) => {
    const getFeed = vi.fn()
    for (const page of pages) getFeed.mockResolvedValueOnce(page)
    return {
      getFeed, react: vi.fn().mockResolvedValue({}),
      removeReaction: vi.fn().mockResolvedValue(undefined), markViewed: vi.fn().mockResolvedValue(undefined),
    }
  }

  it('그냥 넘긴 곳은 반응 없이 본 곳으로 한 번만 기록하고, 뒤로 가면 순서대로 다시 나온다', async () => {
    const gateway = gatewayOf({ items: cards(0, 1, 2), nextSeed: null })
    const feed = useSwipeFeed(gateway)
    await feed.load()
    feed.back()
    expect(feed.currentItem.value).toEqual(card(0))

    feed.advance()
    feed.advance()
    expect(ids(feed.items.value)).toEqual([2])
    feed.back()
    expect(feed.previousItem.value).toEqual(card(0))
    feed.back()
    expect(ids(feed.items.value)).toEqual([0, 1, 2])
    expect(feed.previousItem.value).toBeNull()
    feed.advance()
    feed.advance()
    feed.advance()
    expect(feed.finished.value).toBe(true)
    feed.back()
    expect(feed.finished.value).toBe(false)
    expect(gateway.markViewed.mock.calls).toEqual([['KTO', '0'], ['KTO', '1'], ['KTO', '2']])
    expect(gateway.react).not.toHaveBeenCalled()
    expect(feed.choices.value).toEqual([])
  })

  it('고른 곳은 본 곳으로 기록하지 않고, 돌아가서 바꾸거나 취소할 수 있다', async () => {
    const gateway = gatewayOf({ items: [card(0), card(1, { myReaction: 'LIKE' })], nextSeed: null })
    const feed = useSwipeFeed(gateway)
    await feed.load()
    await feed.react('LIKE')
    expect(feed.reactionOf(feed.currentItem.value!)).toBe('LIKE')
    feed.back()
    expect(feed.reactionOf(feed.currentItem.value!)).toBe('LIKE')
    await feed.react('SUPER_LIKE')
    expect(feed.choices.value.map(c => c.action)).toEqual(['SUPER_LIKE'])
    expect(gateway.markViewed).not.toHaveBeenCalled()

    feed.back()
    expect(await feed.cancelReaction()).toBe(true)
    expect(gateway.removeReaction).toHaveBeenCalledWith('KTO', '0')
    expect(feed.choices.value).toEqual([])
    expect(feed.reactionOf(feed.currentItem.value!)).toBeNull()
    feed.advance()
    expect(gateway.markViewed.mock.calls).toEqual([['KTO', '0']])

    gateway.removeReaction.mockRejectedValueOnce(new Error('offline'))
    expect(await feed.cancelReaction()).toBe(false)
    expect(feed.reactionOf(feed.currentItem.value!)).toBe('LIKE')
    expect(feed.error.value).toBeTruthy()
    expect(await feed.cancelReaction()).toBe(true)
    expect(feed.reactionOf(feed.currentItem.value!)).toBeNull()
  })

  it('이번에 이미 지나온 곳은 다시 받아도 뒤에 붙이지 않고, 본 기록이 실패해도 계속 넘어간다', async () => {
    const gateway = gatewayOf(
      { items: cards(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), nextSeed: 'two' },
      { items: cards(0, 10), nextSeed: null },
    )
    gateway.markViewed.mockRejectedValue(new Error('offline'))
    const feed = useSwipeFeed(gateway)
    await feed.load()
    feed.advance()
    await vi.waitFor(() => expect(feed.items.value).toHaveLength(10))
    expect(ids(feed.items.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(feed.error.value).toBeNull()
  })

  it('loads candidates and advances only after reaction persistence succeeds', async () => {
    const gateway: SwipeFeedGateway = {
      getFeed: vi.fn().mockResolvedValue({ items: [item], nextSeed: null }),
      react: vi.fn().mockResolvedValue({
        place: { provider: 'KTO', externalPlaceId: '126508' },
        reaction: 'LIKE',
        savedPlaceEligible: true,
        updatedAt: '2026-06-21T00:00:00Z',
      }),
    }
    const feed = useSwipeFeed(gateway)

    await feed.load()
    expect(feed.currentItem.value?.place.placeName).toBe('해운대해수욕장')

    await feed.react('LIKE')
    expect(gateway.react).toHaveBeenCalledWith('KTO', '126508', 'LIKE')
    expect(feed.finished.value).toBe(true)
  })

  it('keeps the current card and exposes a retryable error when persistence fails', async () => {
    const gateway: SwipeFeedGateway = {
      getFeed: vi.fn().mockResolvedValue({ items: [item], nextSeed: null }),
      react: vi.fn().mockRejectedValue(new Error('network down')),
    }
    const feed = useSwipeFeed(gateway)

    await feed.load()
    await feed.react('SUPER_LIKE')
    await nextTick()

    expect(feed.currentItem.value?.place.externalPlaceId).toBe('126508')
    expect(feed.finished.value).toBe(false)
    expect(feed.error.value).toBe('반응을 저장하지 못했습니다. 다시 시도해 주세요.')
  })

  it('shows an empty completion state when no candidates are returned', async () => {
    const gateway: SwipeFeedGateway = {
      getFeed: vi.fn().mockResolvedValue({ items: [], nextSeed: null }),
      react: vi.fn(),
    }
    const feed = useSwipeFeed(gateway)

    await feed.load()

    expect(feed.loading.value).toBe(false)
    expect(feed.finished.value).toBe(true)
    expect(feed.completedCount.value).toBe(0)
  })

  it('keeps one current card and nine waiting cards, then refills only the missing space', async () => {
    const firstItems = Array.from({ length: 10 }, (_, index) => ({
      ...item,
      place: { ...item.place, externalPlaceId: `place-${index}` },
    }))
    const nextItems = Array.from({ length: 10 }, (_, index) => ({
      ...item,
      place: { ...item.place, externalPlaceId: `next-${index}` },
    }))
    const gateway: SwipeFeedGateway = {
      getFeed: vi.fn()
        .mockResolvedValueOnce({ items: firstItems, nextSeed: 'page-2' })
        .mockResolvedValueOnce({ items: nextItems, nextSeed: 'page-3' }),
      react: vi.fn().mockResolvedValue({}),
    }
    const feed = useSwipeFeed(gateway)

    await feed.load()
    expect(gateway.getFeed).toHaveBeenCalledWith(expect.objectContaining({ limit: 10 }))
    expect(feed.currentItem.value?.place.externalPlaceId).toBe('place-0')
    expect(feed.items.value).toHaveLength(10)

    feed.advance()
    await vi.waitFor(() => expect(gateway.getFeed).toHaveBeenCalledTimes(2))

    expect(gateway.getFeed).toHaveBeenLastCalledWith(expect.objectContaining({ seed: 'page-2', limit: 1 }))
    expect(feed.currentItem.value?.place.externalPlaceId).toBe('place-1')
    expect(feed.items.value).toHaveLength(10)
  })
})
