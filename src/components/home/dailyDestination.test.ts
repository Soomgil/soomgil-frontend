import { describe, expect, it } from 'vitest'
import { dailyDestination } from './dailyDestination'

describe('홈의 한국 시간 기준 여행지', () => {
  it('자정에 바뀌고 닷새 뒤 같은 지역이 돌아온다', () => {
    const before = Date.parse('2026-12-21T23:59:59.999+09:00')
    const cities = [0,1,2,3,4,5].map(day => dailyDestination(before + 1 + day * 86400000))
    expect(dailyDestination(before).city).toBe('서울')
    expect(cities.map(item => item.city)).toEqual(['부산','제주','대전','경주','서울','부산'])
    expect(new Set(cities.map(item => item.art)).size).toBe(5)
  })
})
