import busan from '@/assets/backgrounds/landscape-busan.jpg'
import busanLanding from '@/assets/backgrounds/home-busan.jpg'
import seoul from '@/assets/backgrounds/landscape-seoul.jpg'
import seoulLanding from '@/assets/backgrounds/home-seoul.jpg'
import jeju from '@/assets/backgrounds/landscape-jeju.jpg'
import jejuLanding from '@/assets/backgrounds/home-jeju.jpg'
import daejeon from '@/assets/backgrounds/landscape-daejeon.jpg'
import daejeonLanding from '@/assets/backgrounds/home-daejeon.jpg'
import gyeongju from '@/assets/backgrounds/landscape-gyeongju.jpg'
import gyeongjuLanding from '@/assets/backgrounds/home-gyeongju.jpg'

export const destinations = [
  { city:'서울', label:'한강공원 피크닉', art:seoul, landingArt:seoulLanding, tags:['한강','남산','피크닉'] },
  { city:'부산', label:'해운대 스카이캡슐', art:busan, landingArt:busanLanding, tags:['스카이캡슐','해운대','바다'] },
  { city:'제주', label:'성산 해안도로', art:jeju, landingArt:jejuLanding, tags:['성산일출봉','유채꽃','드라이브'] },
  { city:'대전', label:'성심당', art:daejeon, landingArt:daejeonLanding, tags:['성심당','빵지순례','은행동'] },
  { city:'경주', label:'황리단길', art:gyeongju, landingArt:gyeongjuLanding, tags:['황리단길','대릉원','한복'] },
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
