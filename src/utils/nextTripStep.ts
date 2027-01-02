import type { ItineraryDay } from '@/types/itinerary'
import type { TripSummary } from '@/types/trip'
import type { TripVoteSessionState } from '@/types/voting'

export type TripStepKind =
  | 'TODAY' | 'TODAY_EMPTY' | 'VOTE' | 'DATES' | 'VOTE_WAITING' | 'INVITE'
  | 'START_VOTE' | 'ADD_PLACES' | 'ARRANGE' | 'READY' | 'OPEN_ROOM'

export interface TripStep {
  kind: TripStepKind
  to: string
  count?: number
}

/** 불러오지 못한 값은 null이다. 빈 값과 구분해야 틀린 할 일을 권하지 않는다. */
export interface TripProgress {
  trip: TripSummary
  memberCount: number | null
  days: ItineraryDay[] | null
  vote: TripVoteSessionState | null
}

/** 내가 해야 끝나는 일. 구경하거나 기다리는 단계는 할 일로 알리지 않는다. */
const TODO_KINDS: TripStepKind[] = ['TODAY_EMPTY', 'VOTE', 'DATES', 'INVITE', 'START_VOTE', 'ADD_PLACES', 'ARRANGE']
export const isTodo = (step: TripStep) => TODO_KINDS.includes(step.kind)

type TripDates = Pick<TripSummary, 'startDate' | 'endDate'>

/** 서비스의 하루 기준인 한국 날짜(YYYY-MM-DD). */
export function koreaToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

const lastDay = (trip: TripDates) => trip.endDate || trip.startDate || ''

/** 여행 중, 가까운 출발일, 최근에 만든 날짜 미정 여행 순으로 하나를 고른다. */
export function pickNextTrip(trips: TripSummary[], today: string): TripSummary | null {
  const active = trips.filter(trip => trip.status === 'ACTIVE')
  const dated = active.filter(trip => trip.startDate && lastDay(trip) >= today)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!) || lastDay(a).localeCompare(lastDay(b)))
  if (dated[0]) return dated[0]
  return active.filter(trip => !trip.startDate).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
}

/** 출발까지 남은 일수. 출발한 뒤에는 'ongoing', 날짜가 없으면 null이다. */
export function tripTiming(trip: TripDates, today: string): number | 'ongoing' | null {
  if (!trip.startDate) return null
  const days = Math.round((Date.parse(trip.startDate) - Date.parse(today)) / 86_400_000)
  return days < 0 ? 'ongoing' : days
}

/** 지금 가장 먼저 할 일 하나를 고른다. 위에 있는 조건일수록 먼저다. */
export function nextTripStep({ trip, memberCount, days, vote }: TripProgress, today: string): TripStep {
  const room = `/trips/${trip.id}/route`
  const votePage = `/trips/${trip.id}/vote`
  const owner = trip.myRole === 'OWNER'
  const voting = vote?.session?.status === 'OPEN'
  const placeCount = days?.reduce((total, day) => total + day.items.length, 0)

  if (days && trip.startDate && trip.startDate <= today) {
    const count = days.filter(day => day.date === today).reduce((total, day) => total + day.items.length, 0)
    return count ? { kind: 'TODAY', count, to: room } : { kind: 'TODAY_EMPTY', to: room }
  }
  if (voting && vote?.myParticipation && vote.myParticipation.status !== 'SUBMITTED') return { kind: 'VOTE', to: votePage }
  if (!trip.startDate) return { kind: 'DATES', to: `${room}?manage=info` }
  if (voting) return { kind: 'VOTE_WAITING', to: votePage }
  if (!days) return { kind: 'OPEN_ROOM', to: room }
  if (!placeCount) {
    if (owner && memberCount === 1) return { kind: 'INVITE', to: `${room}?manage=members` }
    if (owner && vote && !vote.hasSession) return { kind: 'START_VOTE', to: votePage }
    return { kind: 'ADD_PLACES', to: room }
  }
  const unscheduled = days.filter(day => day.groupType === 'UNSCHEDULED').reduce((total, day) => total + day.items.length, 0)
  if (unscheduled) return { kind: 'ARRANGE', count: unscheduled, to: room }
  return { kind: 'READY', count: placeCount, to: room }
}
