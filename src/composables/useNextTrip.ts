import { computed, ref } from 'vue'
import { itineraryApi } from '@/api/itinerary.api'
import { tripApi } from '@/api/trip.api'
import { votingApi } from '@/api/voting.api'
import { formatUiText } from '@/i18n/ui-localizer'
import type { ItineraryDay } from '@/types/itinerary'
import type { TripSummary } from '@/types/trip'
import { isTodo, koreaToday, nextTripStep, pickNextTrip, tripTiming, type TripStep } from '@/utils/nextTripStep'

interface NextTrip {
  trip: TripSummary
  step: TripStep
  /** 일정으로 보여줄 날. 장소가 있는 가장 가까운 날이며 없으면 null이다. */
  day: ItineraryDay | null
  today: string
}

const valueOrNull = <T>(request: Promise<T>) => request.catch(() => null)

async function fetchNextTrip(): Promise<NextTrip | null> {
  const today = koreaToday()
  const { items } = await tripApi.getTrips({ status: 'ACTIVE', page: 0, size: 100 })
  const trip = pickNextTrip(items, today)
  if (!trip) return null
  // 일부를 못 불러와도 여행방으로 가는 길은 남긴다.
  const [itinerary, vote] = await Promise.all([
    valueOrNull(itineraryApi.getItinerary(trip.id)),
    valueOrNull(votingApi.getCurrentSession(trip.id)),
  ])
  const days = itinerary?.days ?? null
  const emptyOwnTrip = trip.myRole === 'OWNER' && days?.every(day => !day.items.length)
  const members = emptyOwnTrip ? await valueOrNull(tripApi.getMembers(trip.id)) : null
  const day = days?.filter(day => day.groupType === 'DAY' && day.date && day.date >= today && day.items.length)
    .sort((a, b) => a.date!.localeCompare(b.date!) || a.sortOrder - b.sortOrder)[0]
  return {
    trip,
    today,
    step: nextTripStep({
      trip, days, vote, memberCount: members?.filter(member => member.status === 'ACTIVE').length ?? null,
    }, today),
    day: day ? { ...day, items: [...day.items].sort((a, b) => a.sortOrder - b.sortOrder) } : null,
  }
}

/** 헤더 일정 창에 보여줄 다음 여행과 지금 할 일 하나. */
export function useNextTrip() {
  const next = ref<NextTrip | null>(null)
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  let request = 0

  /** 이미 보여주던 내용은 새로 고치는 동안과 실패했을 때 그대로 둔다. */
  async function load() {
    const current = ++request
    if (status.value === 'error') status.value = 'loading'
    try {
      const loaded = await fetchNextTrip()
      if (current !== request) return
      next.value = loaded
      status.value = 'ready'
    } catch {
      if (current === request && status.value !== 'ready') status.value = 'error'
    }
  }

  function reset() {
    request++
    next.value = null
    status.value = 'loading'
  }

  const hasTodo = computed(() => Boolean(next.value && isTodo(next.value.step)))

  const timing = computed(() => {
    const value = next.value && tripTiming(next.value.trip, next.value.today)
    if (value === 'ongoing') return '여행 중'
    if (value === 0) return '오늘 출발'
    return value ? `D-${value}` : ''
  })

  const copy = computed<{ message: string; action: string }>(() => {
    const count = next.value?.step.count ?? 0
    switch (next.value?.step.kind) {
      case 'TODAY': return { message: formatUiText('오늘은 {0}곳에 가요', 'Places to visit today: {0}', [count]), action: '오늘 일정 보기' }
      case 'TODAY_EMPTY': return { message: '오늘 일정이 비어 있어요', action: '장소 추가하기' }
      case 'VOTE': return { message: '아직 투표하지 않았어요', action: '투표하기' }
      case 'DATES': return { message: '아직 여행 날짜를 정하지 않았어요', action: '날짜 정하기' }
      case 'VOTE_WAITING': return { message: '친구들이 투표하고 있어요', action: '투표 현황 보기' }
      case 'INVITE': return { message: '함께 갈 친구를 초대해 보세요', action: '친구 초대하기' }
      case 'START_VOTE': return { message: '친구들과 가고 싶은 곳을 골라 보세요', action: '투표 시작하기' }
      case 'ADD_PLACES': return { message: '아직 담은 장소가 없어요', action: '장소 추가하기' }
      case 'ARRANGE': return { message: formatUiText('일차를 정하지 않은 장소가 {0}곳 있어요', 'Places without a day: {0}', [count]), action: '일정 정리하기' }
      case 'READY': return { message: formatUiText('장소 {0}곳을 담았어요', 'Places added: {0}', [count]), action: '일정 보기' }
      default: return { message: '일정을 이어서 짜 보세요', action: '여행방 열기' }
    }
  })

  return { next, status, hasTodo, timing, copy, load, reset }
}
