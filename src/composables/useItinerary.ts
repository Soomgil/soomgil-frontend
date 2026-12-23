import { computed, ref } from 'vue'
import { itineraryApi } from '@/api/itinerary.api'
import type {
  CreateItineraryDayInput,
  CreateItineraryItemInput,
  ItineraryDay,
  ItineraryItem,
  ItineraryMutationResponse,
  MapMatchRouteInput,
  MapDrawing,
  CreateMapDrawingInput,
  ReorderItineraryInput,
  TripRoute,
  RouteMode,
  UpdateItineraryDayInput,
  UpdateItineraryItemInput,
  UpdateMapDrawingInput,
} from '@/types/itinerary'

export function useItinerary(tripId: string) {
  const itineraryVersion = ref(0)
  const days = ref<ItineraryDay[]>([])
  const routes = ref<TripRoute[]>([])
  const mapDrawings = ref<MapDrawing[]>([])
  const loading = ref(false)
  let hasSnapshot = false
  const mutating = ref(false)
  const error = ref<string | null>(null)
  let unscheduledDayCreation: Promise<ItineraryDay> | null = null

  const allItems = computed(() => days.value.flatMap((day) => day.items))
  const unscheduledDay = computed(() => days.value.find((day) => day.groupType === 'UNSCHEDULED') ?? null)

  function getItemsByDay(dayId: string) {
    return days.value.find((day) => day.id === dayId)?.items ?? []
  }

  function applyMutation(response: ItineraryMutationResponse) {
    itineraryVersion.value = response.itineraryVersion
    const affectedRouteIds = response.affectedRouteIds ?? []
    if (affectedRouteIds.length > 0) {
      const affectedIds = new Set(affectedRouteIds)
      routes.value = routes.value.filter((route) => !affectedIds.has(route.id))
    }
  }

  function upsertDay(day: ItineraryDay) {
    const index = days.value.findIndex((current) => current.id === day.id)
    if (index < 0) {
      days.value.push(day)
    } else {
      const existingItems = days.value[index].items
      days.value[index] = { ...day, items: day.items.length > 0 ? day.items : existingItems }
    }
    days.value.sort((left, right) => left.sortOrder - right.sortOrder)
  }

  function upsertItem(item: ItineraryItem) {
    const targetDay = days.value.find((day) => day.id === item.itineraryDayId)
    if (!targetDay) throw new Error('Itinerary day not found for item.')

    for (const day of days.value) {
      day.items = day.items.filter((current) => current.id !== item.id)
    }
    targetDay.items.push(item)
    targetDay.items.sort((left, right) => left.sortOrder - right.sortOrder)
  }

  async function runMutation<T>(operation: () => Promise<T>) {
    mutating.value = true
    error.value = null
    try {
      return await operation()
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '일정을 변경하지 못했습니다.'
      throw cause
    } finally {
      mutating.value = false
    }
  }

  function isVersionConflict(cause: unknown) {
    return typeof cause === 'object'
      && cause !== null
      && 'response' in cause
      && (cause as { response?: { status?: number } }).response?.status === 409
  }

  async function fetchItinerary() {
    loading.value = !hasSnapshot
    error.value = null
    try {
      const itinerary = await itineraryApi.getItinerary(tripId)
      if (hasSnapshot && itinerary.itineraryVersion < itineraryVersion.value) return
      hasSnapshot = true
      itineraryVersion.value = itinerary.itineraryVersion
      days.value = itinerary.days
      routes.value = itinerary.routes
      mapDrawings.value = itinerary.mapDrawings
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '일정을 불러오지 못했습니다.'
      throw cause
    } finally {
      loading.value = false
    }
  }

  async function createDay(input: CreateItineraryDayInput) {
    return runMutation(async () => {
      const response = await itineraryApi.createDay(tripId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      if (!response.day) throw new Error('Created itinerary day is missing.')
      upsertDay(response.day)
      applyMutation(response)
      return response.day
    })
  }

  async function ensureUnscheduledDay() {
    if (unscheduledDay.value) return unscheduledDay.value
    if (unscheduledDayCreation) return unscheduledDayCreation

    const nextSortOrder = days.value.reduce((maximum, day) => Math.max(maximum, day.sortOrder), -1) + 1
    unscheduledDayCreation = createDay({
      groupType: 'UNSCHEDULED',
      dayNumber: null,
      date: null,
      sortOrder: nextSortOrder,
    })
    try {
      return await unscheduledDayCreation
    } finally {
      unscheduledDayCreation = null
    }
  }

  async function updateDay(dayId: string, input: UpdateItineraryDayInput) {
    return runMutation(async () => {
      const response = await itineraryApi.updateDay(tripId, dayId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      if (!response.day) throw new Error('Updated itinerary day is missing.')
      upsertDay(response.day)
      applyMutation(response)
      return response.day
    })
  }

  async function deleteDay(dayId: string) {
    return runMutation(async () => {
      const response = await itineraryApi.deleteDay(tripId, dayId, itineraryVersion.value)
      applyMutation(response)
      days.value = days.value.filter((day) => day.id !== dayId)
    })
  }

  async function createItem(input: CreateItineraryItemInput) {
    return runMutation(async () => {
      const response = await itineraryApi.createItem(tripId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      if (!response.item) throw new Error('Created itinerary item is missing.')
      upsertItem(response.item)
      applyMutation(response)
      return response.item
    })
  }

  async function updateItem(itemId: string, input: UpdateItineraryItemInput) {
    return runMutation(async () => {
      const response = await itineraryApi.updateItem(tripId, itemId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      if (!response.item) throw new Error('Updated itinerary item is missing.')
      upsertItem(response.item)
      applyMutation(response)
      return response.item
    })
  }

  async function deleteItem(itemId: string) {
    return runMutation(async () => {
      const response = await itineraryApi.deleteItem(tripId, itemId, itineraryVersion.value)
      applyMutation(response)
      for (const day of days.value) {
        day.items = day.items.filter((item) => item.id !== itemId)
      }
    })
  }

  async function reorder(input: ReorderItineraryInput) {
    return runMutation(async () => {
      const daysById = new Map(days.value.map((day) => [day.id, day]))
      const itemsById = new Map(days.value.flatMap((day) => day.items).map((item) => [item.id, item]))
      const reorderedDays = [...input.days]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((dayOrder) => {
          const day = daysById.get(dayOrder.dayId)
          if (!day) throw new Error('Itinerary day not found for reorder.')
          return {
            ...day,
            sortOrder: dayOrder.sortOrder,
            items: [...dayOrder.itemOrders]
              .sort((left, right) => left.sortOrder - right.sortOrder)
              .map((itemOrder) => {
                const item = itemsById.get(itemOrder.itemId)
                if (!item) throw new Error('Itinerary item not found for reorder.')
                return {
                  ...item,
                  itineraryDayId: dayOrder.dayId,
                  sortOrder: itemOrder.sortOrder,
                }
            }),
          }
        })

      const response = await itineraryApi.reorder(tripId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      days.value = reorderedDays
      applyMutation(response)
    })
  }

  async function submitMapMatchRoute(input: MapMatchRouteInput) {
    const response = await itineraryApi.mapMatchRoute(tripId, {
      ...input,
      baseVersion: itineraryVersion.value,
    })
    if (!response.route) throw new Error('Matched route is missing.')
    applyMutation(response)
    routes.value = [...routes.value.filter((route) => route.id !== response.route!.id), response.route]
    return response.route
  }

  async function mapMatchRoute(input: MapMatchRouteInput) {
    return runMutation(async () => {
      try {
        return await submitMapMatchRoute(input)
      } catch (cause) {
        if (!isVersionConflict(cause)) throw cause
        await fetchItinerary()
        return submitMapMatchRoute(input)
      }
    })
  }

  async function updateRouteMode(routeId: string, mode: RouteMode) {
    return runMutation(async () => {
      const response = await itineraryApi.updateRouteMode(tripId, routeId, itineraryVersion.value, mode)
      if (!response.route) throw new Error('Updated route is missing.')
      applyMutation(response)
      routes.value = [...routes.value.filter((route) => route.id !== routeId), response.route]
      return response.route
    })
  }

  async function deleteRoute(routeId: string) {
    return runMutation(async () => {
      const response = await itineraryApi.deleteRoute(tripId, routeId, itineraryVersion.value)
      routes.value = routes.value.filter((route) => route.id !== routeId)
      applyMutation(response)
    })
  }

  async function createDrawing(input: CreateMapDrawingInput) {
    return runMutation(async () => {
      const response = await itineraryApi.createDrawing(tripId, {
        ...input,
        baseVersion: itineraryVersion.value,
      })
      if (!response.drawing) throw new Error('Created map drawing is missing.')
      mapDrawings.value = [...mapDrawings.value, response.drawing]
      applyMutation(response)
      return response.drawing
    })
  }

  async function updateDrawing(drawingId: string, input: UpdateMapDrawingInput) {
    return runMutation(async () => {
      const current = mapDrawings.value.find((drawing) => drawing.id === drawingId)
      if (!current) throw new Error('Map object not found.')
      const submit = () => itineraryApi.updateDrawing(tripId, drawingId, {
        ...input,
        baseVersion: itineraryVersion.value,
        drawingVersion: current.version,
      })
      let response: ItineraryMutationResponse
      try {
        response = await submit()
      } catch (cause) {
        if (!isVersionConflict(cause)) throw cause
        await fetchItinerary()
        const refreshed = mapDrawings.value.find((drawing) => drawing.id === drawingId)
        if (!refreshed) throw new Error('Map object not found after resync.')
        if (current.style?.kind === 'sticky-note' && refreshed.version !== current.version) throw cause
        response = await itineraryApi.updateDrawing(tripId, drawingId, {
          ...input,
          baseVersion: itineraryVersion.value,
          drawingVersion: refreshed.version,
        })
      }
      if (!response.drawing) throw new Error('Updated map object is missing.')
      mapDrawings.value = mapDrawings.value.map((drawing) => drawing.id === drawingId ? response.drawing! : drawing)
      applyMutation(response)
      return response.drawing
    })
  }

  async function deleteDrawing(drawingId: string) {
    return runMutation(async () => {
      const response = await itineraryApi.deleteDrawing(tripId, drawingId, itineraryVersion.value)
      mapDrawings.value = mapDrawings.value.filter((drawing) => drawing.id !== drawingId)
      applyMutation(response)
    })
  }

  async function deleteDrawings(drawingIds: string[]) {
    const uniqueIds = [...new Set(drawingIds)]
    if (uniqueIds.length === 0) return
    return runMutation(async () => {
      const response = await itineraryApi.deleteDrawings(tripId, uniqueIds, itineraryVersion.value)
      const deletedIds = new Set(uniqueIds)
      mapDrawings.value = mapDrawings.value.filter((drawing) => !deletedIds.has(drawing.id))
      applyMutation(response)
    })
  }

  return {
    itineraryVersion,
    days,
    routes,
    mapDrawings,
    loading,
    mutating,
    error,
    allItems,
    unscheduledDay,
    getItemsByDay,
    fetchItinerary,
    createDay,
    ensureUnscheduledDay,
    updateDay,
    deleteDay,
    createItem,
    updateItem,
    deleteItem,
    reorder,
    mapMatchRoute,
    updateRouteMode,
    deleteRoute,
    createDrawing,
    updateDrawing,
    deleteDrawing,
    deleteDrawings,
  }
}
