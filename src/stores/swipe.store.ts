import { defineStore } from 'pinia'
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import { swipeApi } from '@/api/swipe.api'
import type { SwipeFeedParams } from '@/api/swipe.api'
import type { PlaceProvider } from '@/types/place'
import type {
  SwipeAction,
  SwipeFeed,
  SwipeFeedItem,
  SwipeReactionResult,
  SwipeTagStatus,
} from '@/types/swipe'

const QUEUE_CAPACITY = 10
const TAG_POLL_INTERVAL_MS = 750

export interface SwipeFeedGateway {
  getFeed(params?: SwipeFeedParams): Promise<SwipeFeed>
  react(provider: PlaceProvider, externalPlaceId: string, reaction: SwipeAction): Promise<SwipeReactionResult>
  removeReaction?(provider: PlaceProvider, externalPlaceId: string): Promise<void>
  markViewed?(provider: PlaceProvider, externalPlaceId: string): Promise<void>
  getTagStatuses?(externalPlaceIds: string[]): Promise<SwipeTagStatus[]>
}

export function createSwipeFeedQueue(gateway: SwipeFeedGateway) {
  const items = ref<SwipeFeedItem[]>([])
  const currentIndex = ref(0)
  const nextSeed = ref<string | null>(null)
  const loading = ref(false)
  const warming = ref(false)
  const initialized = ref(false)
  const prefetching = ref(false)
  const submitting = ref(false)
  const error = ref<string | null>(null)
  const lastParams = ref<SwipeFeedParams>({ limit: QUEUE_CAPACITY, excludeRecent: true })
  let tagPollTimer: ReturnType<typeof setTimeout> | null = null
  let activeLoad: Promise<void> | null = null
  let sessionVersion = 0

  const activeQueue = computed(() => items.value.slice(0, QUEUE_CAPACITY))
  const queueDepth = computed(() => activeQueue.value.length)
  /** 이번에 지나온 여행지. 마지막이 바로 이전에 본 곳이다. */
  const passed = ref<SwipeFeedItem[]>([])
  const marked = new Set<string>()
  const choices = ref<{ item: SwipeFeedItem; action: SwipeAction }[]>([])
  const currentItem = computed(() => items.value[0] ?? null)
  const previousItem = computed(() => passed.value.at(-1) ?? null)

  function reactionOf(item: SwipeFeedItem) {
    return choices.value.find(entry => keyOf(entry.item) === keyOf(item))?.action ?? item.myReaction
  }

  /** 지금 여행지에 남긴 반응을 지우고 그대로 머문다. */
  async function cancelReaction(): Promise<boolean> {
    const item = currentItem.value
    if (!item || !gateway.removeReaction || submitting.value) return false
    const version = sessionVersion
    submitting.value = true
    error.value = null
    try {
      await gateway.removeReaction(item.place.provider, item.place.externalPlaceId)
      if (version !== sessionVersion) return false
      choices.value = choices.value.filter(entry => keyOf(entry.item) !== keyOf(item))
      item.myReaction = null
      return true
    } catch {
      if (version === sessionVersion) error.value = '선택을 취소하지 못했습니다. 다시 시도해 주세요.'
      return false
    } finally {
      if (version === sessionVersion) submitting.value = false
    }
  }
  const completedCount = computed(() => currentIndex.value)
  const finished = computed(() => (
    initialized.value
    && !loading.value
    && !warming.value
    && !prefetching.value
    && items.value.length === 0
    && !nextSeed.value
  ))

  function load(params: SwipeFeedParams = lastParams.value, silent = false): Promise<void> {
    if (activeLoad) return activeLoad
    const pending = runLoad(params, silent)
    activeLoad = pending
    return pending.finally(() => {
      if (activeLoad === pending) activeLoad = null
    })
  }

  async function runLoad(params: SwipeFeedParams, silent: boolean) {
    const requestVersion = sessionVersion
    lastParams.value = { ...params, limit: QUEUE_CAPACITY, excludeRecent: params.excludeRecent ?? true }
    if (silent) warming.value = true
    else loading.value = true
    error.value = null
    currentIndex.value = 0
    items.value = []
    passed.value = []
    nextSeed.value = null
    try {
      const response = await gateway.getFeed(lastParams.value)
      if (requestVersion !== sessionVersion) return
      append(response)
      initialized.value = true
      scheduleTagRefresh()
      await maintainBuffer()
    } catch {
      if (requestVersion !== sessionVersion) return
      items.value = []
      initialized.value = !silent
      if (!silent) error.value = '장소를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
    } finally {
      if (requestVersion === sessionVersion) {
        loading.value = false
        warming.value = false
      }
    }
  }

  async function warm() {
    if (initialized.value || items.value.length > 0) return
    if (activeLoad) return activeLoad
    await load(lastParams.value, true)
  }

  async function ensureLoaded() {
    if (initialized.value || items.value.length > 0) return
    if (activeLoad) return activeLoad
    await load()
  }

  function append(response: SwipeFeed) {
    const known = new Set([...passed.value, ...items.value].map(keyOf))
    const additions = response.items
      .filter((item) => !known.has(keyOf(item)))
      .sort((left, right) => tagPriority(left) - tagPriority(right))
    const availableSpace = Math.max(QUEUE_CAPACITY - items.value.length, 0)
    items.value.push(...additions.slice(0, availableSpace))
    nextSeed.value = response.nextSeed
  }

  async function maintainBuffer(attempt = 0) {
    const requestVersion = sessionVersion
    const missingCount = QUEUE_CAPACITY - items.value.length
    if (missingCount <= 0 || !nextSeed.value || prefetching.value) return
    prefetching.value = true
    const seed = nextSeed.value
    try {
      const response = await gateway.getFeed({ ...lastParams.value, limit: missingCount, seed })
      if (requestVersion !== sessionVersion) return
      append(response)
      scheduleTagRefresh()
    } catch {
      // 현재 큐는 그대로 사용하고 다음 swipe 때 다시 보충한다.
    } finally {
      if (requestVersion === sessionVersion) {
        prefetching.value = false
        if (items.value.length < QUEUE_CAPACITY && nextSeed.value && attempt < 2) {
          await maintainBuffer(attempt + 1)
        }
      }
    }
  }

  async function reviseChoice(item: SwipeFeedItem, action: SwipeAction) {
    const entry = choices.value.find(choice => choice.item === item)
    if (!entry || entry.action === action) return false
    return persistReaction(action, item, true)
  }

  async function persistReaction(action: SwipeAction, item = currentItem.value, editing = false): Promise<boolean> {
    const version = sessionVersion
    if (!item || submitting.value) return false
    submitting.value = true
    error.value = null
    try {
      await gateway.react(item.place.provider, item.place.externalPlaceId, action)
      if (version !== sessionVersion) return false
      choices.value = [...choices.value.filter(entry => keyOf(entry.item) !== keyOf(item)), { item, action }]
      return true
    } catch {
      if (version !== sessionVersion) return false
      if (!editing) error.value = '반응을 저장하지 못했습니다. 다시 시도해 주세요.'
      return false
    } finally {
      if (version === sessionVersion) submitting.value = false
    }
  }

  /** 다음 여행지로 넘긴다. 반응을 남기지 않은 곳은 본 곳으로만 기록한다. */
  function advance(target = currentItem.value) {
    if (!target) return
    const index = items.value.findIndex(item => keyOf(item) === keyOf(target))
    if (index < 0) return
    const [item] = items.value.splice(index, 1)
    passed.value.push(item!)
    currentIndex.value += 1
    markViewed(item!)
    void maintainBuffer()
    scheduleTagRefresh()
  }

  function markViewed(item: SwipeFeedItem) {
    const key = keyOf(item)
    if (reactionOf(item) || marked.has(key)) return
    marked.add(key)
    // 기록하지 못하면 나중에 다시 나올 뿐이라 화면에 알리지 않는다.
    gateway.markViewed?.(item.place.provider, item.place.externalPlaceId).catch(() => marked.delete(key))
  }

  /** 바로 이전에 본 여행지로 돌아간다. */
  function back() {
    const item = passed.value.pop()
    if (!item) return
    items.value.unshift(item)
    currentIndex.value -= 1
    scheduleTagRefresh()
  }

  async function react(action: SwipeAction): Promise<boolean> {
    const saved = await persistReaction(action)
    if (saved) advance()
    return saved
  }

  function scheduleTagRefresh() {
    if (!gateway.getTagStatuses || tagPollTimer) return
    const pending = items.value.filter((item) => item.place.tagStatus && item.place.tagStatus !== 'READY')
    if (pending.length === 0) return
    tagPollTimer = setTimeout(() => {
      tagPollTimer = null
      void refreshTags()
    }, TAG_POLL_INTERVAL_MS)
  }

  async function refreshTags() {
    if (!gateway.getTagStatuses) return
    const ids = items.value
      .filter((item) => item.place.tagStatus && item.place.tagStatus !== 'READY')
      .slice(0, 50)
      .map((item) => item.place.externalPlaceId)
    if (ids.length === 0) return
    try {
      const statuses = await gateway.getTagStatuses(ids)
      const byId = new Map(statuses.map((status) => [status.externalPlaceId, status]))
      items.value = items.value.map((item) => {
        const status = byId.get(item.place.externalPlaceId)
        if (!status) return item
        return { ...item, place: { ...item.place, tags: status.tags, tagStatus: status.status } }
      })
    } catch {
      // 태그 갱신 실패는 현재 큐 사용을 막지 않는다.
    } finally {
      scheduleTagRefresh()
    }
  }

  function applyExternalReaction(provider: PlaceProvider, externalPlaceId: string, reaction: SwipeAction) {
    const isSame = (item: SwipeFeedItem) => item.place.provider === provider && item.place.externalPlaceId === externalPlaceId
    choices.value = choices.value.filter(({ item }) => !isSame(item))
    const seen = passed.value.find(isSame)
    if (seen) seen.myReaction = reaction
    const matching=items.value.findIndex(isSame)
    if(matching<0) return
    const item=items.value[matching]
    if(item) item.myReaction=reaction
    if(lastParams.value.excludeRecent!==false) {
      items.value.splice(matching,1)
      if(matching<currentIndex.value) currentIndex.value=Math.max(0,currentIndex.value-1)
    }
  }

  function reset() {
    passed.value = []
    marked.clear()
    choices.value = []
    sessionVersion += 1
    activeLoad = null
    if (tagPollTimer) clearTimeout(tagPollTimer)
    tagPollTimer = null
    items.value = []
    currentIndex.value = 0
    nextSeed.value = null
    loading.value = false
    warming.value = false
    initialized.value = false
    prefetching.value = false
    submitting.value = false
    error.value = null
    lastParams.value = { limit: QUEUE_CAPACITY, excludeRecent: true }
  }

  function keyOf(item: SwipeFeedItem) {
    return `${item.place.provider}:${item.place.externalPlaceId}`
  }

  function tagPriority(item: SwipeFeedItem) {
    if (!item.place.tagStatus || item.place.tagStatus === 'READY') return 0
    if (item.place.tagStatus === 'REFRESHING') return 1
    return 2
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (tagPollTimer) clearTimeout(tagPollTimer)
    })
  }

  return {
    items,
    currentIndex,
    nextSeed,
    loading,
    warming,
    initialized,
    prefetching,
    submitting,
    error,
    lastParams,
    activeQueue,
    choices,
    previousItem,
    reactionOf,
    cancelReaction,
    reviseChoice,
    queueDepth,
    currentItem,
    completedCount,
    finished,
    load,
    warm,
    ensureLoaded,
    persistReaction,
    advance,
    back,
    react,
    refreshTags,
    reset,
    applyExternalReaction,
  }
}

export const useSwipeStore = defineStore('swipe', () => createSwipeFeedQueue(swipeApi))
