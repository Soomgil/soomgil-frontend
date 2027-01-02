import { describe, expect, it } from 'vitest'
import type { ItineraryDay } from '@/types/itinerary'
import type { TripSummary } from '@/types/trip'
import type { TripVoteSessionState } from '@/types/voting'
import { nextTripStep, pickNextTrip, tripTiming, type TripProgress } from './nextTripStep'

const today = '2027-01-03'
const trip = (overrides: Partial<TripSummary> = {}): TripSummary => ({
  id: 'trip-1', title: '부산', displayDestination: '부산광역시', status: 'ACTIVE', myRole: 'OWNER',
  itineraryVersion: 1, createdAt: '2027-01-01T00:00:00Z', startDate: '2027-01-15', endDate: '2027-01-16', ...overrides,
})
const day = (date: string | null, count: number): ItineraryDay => ({
  id: `day-${date}`, tripId: 'trip-1', groupType: date ? 'DAY' : 'UNSCHEDULED', dayNumber: null, date, title: null, sortOrder: 0,
  items: Array.from({ length: count }, (_, i) => ({ id: `${date}-${i}` })) as ItineraryDay['items'],
})
const vote = (status: 'OPEN' | 'COMPLETED', mine: 'NOT_STARTED' | 'SUBMITTED' | null) => ({
  hasSession: true, nextScreen: 'MAP', session: { status },
  myParticipation: mine && { status: mine },
}) as TripVoteSessionState
const noVote = { hasSession: false, nextScreen: 'MAP', session: null, myParticipation: null } as TripVoteSessionState
const step = (overrides: Partial<TripProgress> = {}) => nextTripStep({
  trip: trip(), memberCount: 3, days: [day('2027-01-15', 2)], vote: noVote, ...overrides,
}, today)

describe('홈에서 보여줄 여행 고르기', () => {
  it('여행 중인 여행, 다가오는 여행, 날짜 없는 여행 순으로 고른다', () => {
    const ongoing = trip({ id: 'ongoing', startDate: '2027-01-02', endDate: '2027-01-03' })
    const soon = trip({ id: 'soon', startDate: '2027-01-10' })
    const later = trip({ id: 'later', startDate: '2027-02-10', endDate: '2027-02-11' })
    const undated = trip({ id: 'undated', startDate: null, endDate: null })
    expect(pickNextTrip([undated, later, soon, ongoing], today)?.id).toBe('ongoing')
    expect(pickNextTrip([undated, later, soon], today)?.id).toBe('soon')
    expect(pickNextTrip([undated], today)?.id).toBe('undated')
  })

  it('지난 여행과 보관한 여행만 있으면 고르지 않는다', () => {
    expect(pickNextTrip([
      trip({ startDate: '2026-12-01', endDate: '2026-12-02' }), trip({ status: 'ARCHIVED' }),
    ], today)).toBeNull()
  })

  it('날짜 없는 여행은 최근에 만든 것을 고른다', () => {
    const undated = (id: string, createdAt: string) => trip({ id, createdAt, startDate: null, endDate: null })
    expect(pickNextTrip([undated('old', '2026-01-01T00:00:00Z'), undated('new', '2027-01-01T00:00:00Z')], today)?.id).toBe('new')
  })
})

describe('남은 날짜', () => {
  it.each([
    [trip(), 12], [trip({ startDate: today }), 0],
    [trip({ startDate: '2027-01-02' }), 'ongoing'], [trip({ startDate: null, endDate: null }), null],
  ])('%#', (value, expected) => expect(tripTiming(value, today)).toBe(expected))

  it('해가 바뀌어도 하루 단위로 센다', () => {
    expect(tripTiming(trip({ startDate: '2027-01-01' }), '2026-12-31')).toBe(1)
  })
})

describe('다음 할 일', () => {
  it('제출하지 않은 투표를 일정보다 먼저 보여준다', () => {
    expect(step({ vote: vote('OPEN', 'NOT_STARTED'), days: [] })).toEqual({ kind: 'VOTE', to: '/trips/trip-1/vote' })
  })

  it('여행 중에는 오늘 일정을 보여주고, 비어 있으면 장소 추가를 권한다', () => {
    const ongoing = trip({ startDate: '2027-01-02', endDate: '2027-01-04' })
    expect(step({ trip: ongoing, days: [day('2027-01-02', 4), day(today, 2)], vote: vote('OPEN', 'NOT_STARTED') }))
      .toEqual({ kind: 'TODAY', count: 2, to: '/trips/trip-1/route' })
    expect(step({ trip: ongoing, days: [day(today, 0)] })).toMatchObject({ kind: 'TODAY_EMPTY' })
  })

  it('출발일 당일도 여행 중으로 본다', () => {
    expect(step({ trip: trip({ startDate: today }), days: [day(today, 1)] }).kind).toBe('TODAY')
  })

  it('날짜가 없으면 날짜 정하기로 연결한다', () => {
    expect(step({ trip: trip({ startDate: null, endDate: null }) })).toEqual({ kind: 'DATES', to: '/trips/trip-1/route?manage=info' })
  })

  it('혼자이고 아직 담은 장소가 없을 때만 방장에게 초대를 권한다', () => {
    expect(step({ memberCount: 1, days: [] })).toEqual({ kind: 'INVITE', to: '/trips/trip-1/route?manage=members' })
    expect(step({ memberCount: 1 }).kind).toBe('READY')
    expect(step({ memberCount: 1, days: [], trip: trip({ myRole: 'MEMBER' }) }).kind).toBe('ADD_PLACES')
  })

  it('제출한 뒤에는 투표 현황을 보여준다', () => {
    expect(step({ vote: vote('OPEN', 'SUBMITTED') }).kind).toBe('VOTE_WAITING')
    expect(step({ vote: vote('OPEN', null) }).kind).toBe('VOTE_WAITING')
  })

  it('장소가 없으면 방장은 투표를 시작하고 멤버는 장소를 추가한다', () => {
    expect(step({ days: [] })).toEqual({ kind: 'START_VOTE', to: '/trips/trip-1/vote' })
    expect(step({ days: [], trip: trip({ myRole: 'MEMBER' }) }).kind).toBe('ADD_PLACES')
    expect(step({ days: [], vote: vote('COMPLETED', 'SUBMITTED') }).kind).toBe('ADD_PLACES')
  })

  it('일차를 정하지 않은 장소가 있으면 일정 정리를 권한다', () => {
    expect(step({ days: [day('2027-01-15', 1), day(null, 3)] })).toMatchObject({ kind: 'ARRANGE', count: 3 })
  })

  it('할 일이 없으면 담은 장소 수와 함께 일정을 보여준다', () => {
    expect(step({ vote: vote('COMPLETED', 'SUBMITTED') })).toMatchObject({ kind: 'READY', count: 2 })
  })

  it('일부 정보를 불러오지 못하면 추측하지 않고 여행방으로 연결한다', () => {
    expect(step({ days: null, vote: null, memberCount: null })).toEqual({ kind: 'OPEN_ROOM', to: '/trips/trip-1/route' })
    expect(step({ days: [], vote: null }).kind).toBe('ADD_PLACES')
  })
})
