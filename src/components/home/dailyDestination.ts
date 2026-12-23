import busan from '@/assets/backgrounds/travel-capsule.webp'
import seoul from '@/assets/backgrounds/travel-seoul.webp'
import jeju from '@/assets/backgrounds/travel-jeju.webp'

export const destinations = [
  { city:'서울', label:'한강과 남산', art:seoul, scenes:['한강공원 피크닉','철교 위 전철 여행','한강의 푸른 밤'], tags:['한강','남산','야경'] },
  { city:'부산', label:'해운대와 광안리', art:busan, scenes:['광안리 모래놀이','해운대 스카이캡슐','광안대교의 밤'], tags:['스카이캡슐','바다','야경'] },
  { city:'제주', label:'감귤밭과 성산', art:jeju, scenes:['제주 해안 산책','감귤밭 나들이','성산의 노을'], tags:['성산일출봉','감귤','노을'] },
]
const day = 86400000
const kstMidnight = Date.parse('2026-12-21T00:00:00+09:00')
export function dailyDestination(now: number) {
  const elapsed = Math.floor((now - kstMidnight) / day)
  return destinations[((elapsed % destinations.length) + destinations.length) % destinations.length]!
}
export function untilMidnight(now: number) {
  return day - (((now - kstMidnight) % day + day) % day)
}
