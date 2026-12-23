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
  const refreshing = ref(false)
  const submitting = ref(false)
  const error = ref<string | null>(null)
  const lastParams = ref<SwipeFeedParams>({ limit: QUEUE_CAPACITY, excludeRecent: true })
  let tagPollTimer: ReturnType<typeof setTimeout> | null = null
  let activeLoad: Promise<void> | null = null
  let sessionVersion = 0

  const activeQueue = computed(() => items.value.slice(0, QUEUE_CAPACITY))
  const queueDepth = computed(() => activeQueue.value.length)
  const selectedKey = ref('')
  const history = ref<{ item: SwipeFeedItem; action: SwipeAction }[]>([])
  const choices = computed(() => {
    const latest = new Map<string, (typeof history.value)[number]>()
    for (const entry of history.value) {
      const id = keyOf(entry.item)
      latest.delete(id)
      latest.set(id, entry)
    }
    return [...latest.values()]
  })
  const currentItem = computed(() =>
    activeQueue.value.find(item => keyOf(item) === selectedKey.value) ?? activeQueue.value[0] ?? null,
  )
  function selectItem(item: SwipeFeedItem) {
    if (!submitting.value && activeQueue.value.includes(item)) selectedKey.value = keyOf(item)
  }

  async function undoLast() {
    const previous = history.value.at(-1)
    if (!previous || !gateway.removeReaction || submitting.value) return
    const version = sessionVersion
    const { item } = previous
    const { provider, externalPlaceId } = item.place
    submitting.value = true
    error.value = null
    try {
      const earlier = history.value.slice(0, -1).reverse().find(entry => keyOf(entry.item) === keyOf(item))
      const restore = earlier?.action ?? item.myReaction
      if (restore) await gateway.react(provider, externalPlaceId, restore)
      else await gateway.removeReaction(provider, externalPlaceId)
      if (version !== sessionVersion) return
      history.value.pop()
      if (earlier) return
      selectedKey.value = keyOf(item)
      items.value = [item, ...items.value.filter(other => keyOf(other) !== selectedKey.value)]
      currentIndex.value = Math.max(0, currentIndex.value - 1)
      scheduleTagRefresh()
    } catch {
      if (version === sessionVersion) error.value = '선택을 되돌리지 못했습니다. 다시 시도해 주세요.'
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
    selectedKey.value = ''
    currentIndex.value = 0
    items.value = []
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

  async function nextBatch() {
    if (refreshing.value || prefetching.value || loading.value || warming.value || submitting.value) return 0
    const version = sessionVersion
    const known = new Set([...items.value, ...choices.value.map(entry => entry.item)].map(keyOf))
    const batch: SwipeFeedItem[] = []
    let seed = nextSeed.value ?? undefined
    refreshing.value = true
    error.value = null
    try {
      for (let attempt = 0; attempt < 3 && batch.length < QUEUE_CAPACITY; attempt++) {
        const response = await gateway.getFeed({ ...lastParams.value, limit: QUEUE_CAPACITY, seed })
        if (version !== sessionVersion) return 0
        for (const item of response.items) {
          const key = keyOf(item)
          if (known.has(key)) continue
          known.add(key)
          batch.push(item)
          if (batch.length === QUEUE_CAPACITY) break
        }
        if (!response.nextSeed || response.nextSeed === seed) {
          seed = undefined
          break
        }
        seed = response.nextSeed
      }
      if (!batch.length) return 0
      selectedKey.value = ''
      items.value = batch.sort((a,b) => tagPriority(a) - tagPriority(b))
      nextSeed.value = seed ?? null
      scheduleTagRefresh()
      return batch.length
    } catch {
      if (version === sessionVersion) error.value = '새 여행지를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
      return 0
    } finally {
      if (version === sessionVersion) refreshing.value = false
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
    const known = new Set(items.value.map((item) => keyOf(item)))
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
      if (gateway.removeReaction) history.value.push({ item, action })
      return true
    } catch {
      if (version !== sessionVersion) return false
      if (!editing) error.value = '반응을 저장하지 못했습니다. 다시 시도해 주세요.'
      return false
    } finally {
      if (version === sessionVersion) submitting.value = false
    }
  }

  function advance(target = currentItem.value) {
    if (!target) return
    const index = items.value.findIndex(item => keyOf(item) === keyOf(target))
    if (index < 0) return
    items.value.splice(index, 1)
    selectedKey.value = ''
    currentIndex.value += 1
    void maintainBuffer()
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
    history.value = history.value.filter(({ item }) =>
      item.place.provider !== provider || item.place.externalPlaceId !== externalPlaceId)
    const matching=items.value.findIndex(item=>item.place.provider===provider && item.place.externalPlaceId===externalPlaceId)
    if(matching<0) return
    const item=items.value[matching]
    if(item) item.myReaction=reaction
    if(lastParams.value.excludeRecent!==false) {
      items.value.splice(matching,1)
      if(matching<currentIndex.value) currentIndex.value=Math.max(0,currentIndex.value-1)
    }
  }

  function reset() {
    selectedKey.value = ''
    history.value = []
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
    refreshing.value = false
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
    refreshing,
    nextBatch,
    submitting,
    error,
    lastParams,
    activeQueue,
    choices,
    selectItem,
    undoLast,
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
    react,
    refreshTags,
    reset,
    applyExternalReaction,
  }
}

export const useSwipeStore = defineStore('swipe', () => createSwipeFeedQueue(swipeApi))
