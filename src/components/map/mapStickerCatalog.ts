import starUrl from '@/assets/stickers/sketch/star.png?url'
import flagUrl from '@/assets/stickers/sketch/flag.png?url'
import circleUrl from '@/assets/stickers/sketch/circle.png?url'
import heartUrl from '@/assets/stickers/sketch/heart.png?url'
import checkUrl from '@/assets/stickers/sketch/check.png?url'
import xMarkUrl from '@/assets/stickers/sketch/x-mark.png?url'
import curvedArrowUrl from '@/assets/stickers/sketch/curved-arrow.png?url'
import upArrowUrl from '@/assets/stickers/sketch/up-arrow.png?url'
import locationPinUrl from '@/assets/stickers/sketch/location-pin.png?url'
import sparkleUrl from '@/assets/stickers/sketch/sparkle.png?url'
import exclamationUrl from '@/assets/stickers/sketch/exclamation.png?url'
import speechBubbleUrl from '@/assets/stickers/sketch/speech-bubble.png?url'
import type { MapStickerCode } from '@/types/itinerary'

export interface MapStickerDefinition {
  code: MapStickerCode
  label: string
  imageUrl: string
}

const sketchStickers: readonly MapStickerDefinition[] = [
  { code: 'STAR', label: '별', imageUrl: starUrl },
  { code: 'FOOD', label: '깃발', imageUrl: flagUrl },
  { code: 'CAMERA', label: '동그라미', imageUrl: circleUrl },
  { code: 'HEART', label: '하트', imageUrl: heartUrl },
  { code: 'CHECK', label: '체크', imageUrl: checkUrl },
  { code: 'CAFE', label: 'X 표시', imageUrl: xMarkUrl },
  { code: 'SHOPPING', label: '곡선 화살표', imageUrl: curvedArrowUrl },
  { code: 'HOTEL', label: '위쪽 화살표', imageUrl: upArrowUrl },
  { code: 'NATURE', label: '위치 핀', imageUrl: locationPinUrl },
  { code: 'BEACH', label: '반짝이', imageUrl: sparkleUrl },
  { code: 'MUSEUM', label: '느낌표', imageUrl: exclamationUrl },
  { code: 'TRANSPORT', label: '말풍선', imageUrl: speechBubbleUrl },
] as const

const images = import.meta.glob<string>('/src/assets/stickers/travel/*.png', { eager: true, import: 'default', query: '?url' })
export const MAP_STICKERS: readonly MapStickerDefinition[] = [
  { code: 'STAR', label: '쉼표 물범', imageUrl: images['/src/assets/stickers/travel/star.png']! },
  { code: 'CAMERA', label: '찰칵 햄스터', imageUrl: images['/src/assets/stickers/travel/camera.png']! },
  { code: 'CHECK', label: '탐험 수달', imageUrl: images['/src/assets/stickers/travel/check.png']! },
  { code: 'HEART', label: '한입 토끼', imageUrl: images['/src/assets/stickers/travel/heart.png']! },
  { code: 'FOOD', label: '맛집', imageUrl: images['/src/assets/stickers/travel/food.png']! },
  { code: 'CAFE', label: '카페', imageUrl: images['/src/assets/stickers/travel/cafe.png']! },
  { code: 'SHOPPING', label: '쇼핑', imageUrl: images['/src/assets/stickers/travel/shopping.png']! },
  { code: 'HOTEL', label: '숙소', imageUrl: images['/src/assets/stickers/travel/hotel.png']! },
  { code: 'NATURE', label: '자연', imageUrl: images['/src/assets/stickers/travel/nature.png']! },
  { code: 'BEACH', label: '바다', imageUrl: images['/src/assets/stickers/travel/beach.png']! },
  { code: 'MUSEUM', label: '명소', imageUrl: images['/src/assets/stickers/travel/museum.png']! },
  { code: 'TRANSPORT', label: '기차', imageUrl: images['/src/assets/stickers/travel/transport.png']! },
]

export function stickerHref(code: MapStickerCode, legacy = false) {
  if (legacy) return sketchStickers.find(candidate => candidate.code === code)?.imageUrl ?? null
  return MAP_STICKERS.find((candidate) => candidate.code === code)?.imageUrl ?? null
}
