import type { MapDrawing } from '@/types/itinerary'

export const papers = [
  { name: '레몬', color: '#fff2ae' },
  { name: '하늘', color: '#d6efff' },
  { name: '민트', color: '#d3f7e5' },
  { name: '피치', color: '#ffdfdc' },
]

export function paperColor(index: unknown) {
  return papers[typeof index === 'number' ? index : 0]?.color ?? '#fff2ae'
}

export function isSticky(note: MapDrawing) {
  return note.drawingType === 'STICKER' && note.style?.kind === 'sticky-note'
}
