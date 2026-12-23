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
  it('새 보드에서 중복을 제외하고 선택 기록과 되돌리기를 유지한다', async () => {
    const card = (id: number) => ({ ...item, place: { ...item.place, externalPlaceId: String(id) } })
    const getFeed = vi.fn()
      .mockResolvedValueOnce({ items: Array.from({ length: 10 }, (_, i) => card(i)), nextSeed: 'second' })
      .mockResolvedValueOnce({ items: [card(10)], nextSeed: 'third' })
      .mockResolvedValueOnce({ items: [card(0), card(1), card(11), card(11)], nextSeed: 'fourth' })
      .mockResolvedValueOnce({ items: Array.from({ length: 9 }, (_, i) => card(i + 12)), nextSeed: null })
    const gateway = { getFeed, react: vi.fn().mockResolvedValue({}), removeReaction: vi.fn() }
    const feed = useSwipeFeed(gateway)
    await feed.load()
    await feed.react('LIKE')
    expect(await feed.nextBatch()).toBe(10)
    expect(getFeed).toHaveBeenNthCalledWith(3, { seed: 'third', limit: 10, excludeRecent: true })
    expect(feed.activeQueue.value.map(i => i.place.externalPlaceId)).toEqual(Array.from({ length: 10 }, (_, i) => String(i + 11)))
    expect(feed.choices.value).toHaveLength(1)
    expect(gateway.react).toHaveBeenCalledTimes(1)
    await feed.undoLast()
    expect(feed.currentItem.value?.place.externalPlaceId).toBe('0')
  })

  it('새 보드 요청이 실패하거나 기존 장소만 오면 현재 보드를 유지한다', async () => {
    const getFeed = vi.fn().mockResolvedValue({ items: [item], nextSeed: null })
    const feed = useSwipeFeed({ getFeed, react: vi.fn() })
    await feed.load()
    getFeed.mockRejectedValueOnce(new Error('offline'))
    await Promise.all([feed.nextBatch(), feed.nextBatch()])
    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(feed.error.value).toBeTruthy()
    expect(await feed.nextBatch()).toBe(0)
    expect(feed.currentItem.value).toEqual(item)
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
