<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, computed } from 'vue'
import type { Map as MapboxMap, Marker as MapboxMarker } from 'mapbox-gl'
import MapDrawingOverlay from './MapDrawingOverlay.vue'
import MapObjectOverlay from './MapObjectOverlay.vue'
import type { MapCursorView, MapObjectLockView } from './MapObjectOverlay.vue'
import type { MapDrawingDraft, MapDrawingStroke, MapDrawingTool } from './MapDrawingOverlay.vue'
import type { DrawingPreviewEvent } from '@/types/collaboration'
import type { LngLat, Viewport } from '@/types/geo'
import type { MapDrawing, MapObjectTransform, RouteMode } from '@/types/itinerary'
import type { AccessibilityFlag, PlaceAccessibility } from '@/types/place'
import { cachedMapStyle } from '@/utils/mapStyleCache'
import { MAP_THEMES, type MapTheme } from '@/types/map-theme'

export interface ItineraryMapNearbyPlace {
  id: string
  provider: string
  externalPlaceId: string
  title: string
  category: string | null
  lat: number
  lng: number
  dayIndex?: number
  taste?: 'favorite' | 'star' | 'both'
  image?: string | null
  reactions?: Array<{
    userId: string
    displayName: string
    profileImageUrl: string | null
    reaction: 'LIKE' | 'SUPER_LIKE'
  }>
  accessibility?: PlaceAccessibility
}

export interface ItineraryMapStop {
  id: string
  placeProvider?: string
  placeId?: string
  title: string
  dayIndex: number
  index: number
  lat: number
  lng: number
  image?: string | null
  accessibility?: PlaceAccessibility
}

export interface ItineraryMapRoute {
  id: string
  provider?: string
  mode?: RouteMode
  geometry: Record<string, unknown>
  originItineraryItemId?: string | null
  destinationItineraryItemId?: string | null
}

const props = withDefaults(defineProps<{
  stops: ItineraryMapStop[]
  routes?: ItineraryMapRoute[]
  routeDisplay?: 'route' | 'dashed' | 'hidden'
  panelOffset?: number
  hoveredStopId?: string | null
  cardDisplay?: 'full' | 'min' | 'hidden'
  nearbyPlaces?: ItineraryMapNearbyPlace[]
  tastePlaces?: ItineraryMapNearbyPlace[]
  /** 지도 위를 덮는 좌우 패널의 폭(px). */
  panelInsets?: { left: number; right: number }
  previewPlace?: ItineraryMapNearbyPlace | null
  highlightPlace?: ItineraryMapNearbyPlace | null
  drawings?: MapDrawingStroke[]
  drawingTool?: MapDrawingTool
  drawingColor?: string
  drawingWidth?: number
  drawingsVisible?: boolean
  navigationMode?: boolean
  standardView?: boolean
  mapTheme?: MapTheme
  routeWaypoints?: LngLat[]
  mapObjects?: MapDrawing[]
  mapObjectImageUrls?: Record<string, string>
  mapObjectPreviewTransforms?: Record<string, MapObjectTransform>
  mapObjectLocks?: Record<string, MapObjectLockView>
  mapCursors?: MapCursorView[]
  currentClientId?: string | null
  selectedMapObjectId?: string | null
  deletingMapObject?: boolean
  mapObjectPlacement?: boolean
  mapObjectEpoch?: number
}>(), {
  drawings: () => [],
  routes: () => [],
  nearbyPlaces: () => [],
  tastePlaces: () => [],
  panelInsets: () => ({ left: 0, right: 0 }),
  previewPlace: null,
  highlightPlace: null,
  routeDisplay: 'route',
  cardDisplay: 'full',
  drawingTool: 'cursor',
  drawingColor: '#1f2937',
  drawingWidth: 6,
  drawingsVisible: true,
  navigationMode: false,
  standardView: false,
  mapTheme: 'standard',
  routeWaypoints: () => [],
  mapObjects: () => [],
  mapObjectImageUrls: () => ({}),
  mapObjectPreviewTransforms: () => ({}),
  mapObjectLocks: () => ({}),
  mapCursors: () => [],
  currentClientId: null,
  selectedMapObjectId: null,
  mapObjectPlacement: false,
  mapObjectEpoch: 0,
})
const emit = defineEmits<{
  readNote: [id: string]
  selectPlace: [placeProvider: string | undefined, placeId: string | undefined, stopId: string]
  selectNearbyPlace: [placeProvider: string, placeId: string]
  viewportChange: [viewport: Viewport]
  orientationChange: [orientation: { pitch: number; bearing: number }]
  drawingCreate: [drawing: MapDrawingDraft]
  drawingErase: [drawingIds: string[]]
  drawingPreview: [event: DrawingPreviewEvent]
  routePoint: [coordinate: LngLat]
  mapObjectPlace: [transform: MapObjectTransform]
  mapObjectSelect: [drawingId: string | null]
  mapObjectDelete: []
  mapObjectEditStart: [drawingId: string]
  mapObjectEditEnd: [drawingId: string]
  mapObjectPreview: [drawingId: string, transform: MapObjectTransform]
  mapObjectChange: [drawingId: string, transform: MapObjectTransform]
  cursorMove: [coordinate: LngLat]
  cursorLeave: []
  mapDragStart: []
}>()

// 여행 장소도 추천 장소도 없을 때만 쓰는 최후 기본값. 특정 도시(대전)가 아니라 전국이 보이게 한다.
const DEFAULT_CENTER: [number, number] = [127.7669, 36.2]
const DEFAULT_ZOOM = 6.4
const container = ref<HTMLElement | null>(null)
const mapError = ref('')
const canRetry = ref(false)
const projectionRevision = ref(0)
let mapboxgl: typeof import('mapbox-gl').default | null = null
let map: MapboxMap | null = null
let markers = new Map<string, MapboxMarker>()
let lastRouteStopsKey = ''
let lastPointerType = ''
let lastPreviewKey = ''
let routeModeMarkers: MapboxMarker[] = []
let resizeObserver: ResizeObserver | null = null
let lineLayerIds: string[] = []
let styleReady = false
let appliedMapStyle = ''
let initializationSequence = 0
let lastEmittedViewport = ''
let lastFittedStopsKey = ''
let wasConnectingRoute = false
let preserveCameraForNextStopsChange = false
let pendingFocusBounds: { minLng: number; minLat: number; maxLng: number; maxLat: number } | null = null

const STANDARD_VIEW_CAMERA = { pitch: 60, bearing: -20 }
const DAY_ROUTE_COLORS = ['#0066ff', '#3b82f6', '#10b981', '#f97316', '#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f59e0b', '#64748b']
const ROUTE_MODE_META: Record<RouteMode, { icon: string; label: string; color: string; bg: string }> = {
  WALKING: { icon: 'directions_walk', label: '도보', color: '#2563eb', bg: '#eff6ff' },
  CYCLING: { icon: 'directions_bike', label: '자전거', color: '#059669', bg: '#ecfdf5' },
  DRIVING: { icon: 'directions_car', label: '자동차', color: '#ea580c', bg: '#fff7ed' },
}

const mapStyle = computed(() => MAP_THEMES.find(theme => theme.value === props.mapTheme)!.style)

function applyMapStyle(style: string) {
  if (!map || appliedMapStyle === style) return
  styleReady = false
  appliedMapStyle = style
  map.setStyle(cachedMapStyle(style, import.meta.env.VITE_MAPBOX_ACCESS_TOKEN ?? '') ?? style)
}

// 지도 라벨을 한국어로 표시한다. 스타일이 로드될 때마다(테마 전환 포함) 다시 적용해야 한다.
// mapbox-gl v3의 setLanguage는 Standard/클래식 스타일 모두 라벨을 현지화한다.
function applyMapLanguage(instance: MapboxMap) {
  try {
    ;(instance as unknown as { setLanguage?: (lang: string) => void }).setLanguage?.('ko')
  } catch {
    // 스타일에 따라 지원되지 않을 수 있으나 지도 동작에는 영향 없음.
  }
}

watch(mapStyle, applyMapStyle)

function syncStandardViewCamera(isStandardView: boolean) {
  if (!map) return
  map.easeTo({
    pitch: isStandardView ? STANDARD_VIEW_CAMERA.pitch : 0,
    bearing: isStandardView ? STANDARD_VIEW_CAMERA.bearing : 0,
    duration: 500,
  })
}

watch(() => props.standardView, syncStandardViewCamera)

function resetOrientation() {
  if (!map) return
  map.easeTo({ pitch: 0, bearing: 0, duration: 450 })
}

function preserveCameraOnNextStopsChange() {
  preserveCameraForNextStopsChange = true
}

// 여행지역 범위로 지도를 옮긴다. 담은 장소가 없는 여행방에서 처음 이 지역을 보여주기 위한 것.
// 지도가 아직 준비되지 않았으면 준비된 뒤(style.load) 적용한다.
function focusBounds(bounds: { minLng: number; minLat: number; maxLng: number; maxLat: number }) {
  if (![bounds.minLng, bounds.minLat, bounds.maxLng, bounds.maxLat].every((value) => Number.isFinite(value))) return
  if (!map || !mapboxgl || !styleReady) {
    pendingFocusBounds = bounds
    return
  }
  pendingFocusBounds = null
  const box = new mapboxgl.LngLatBounds([bounds.minLng, bounds.minLat], [bounds.maxLng, bounds.maxLat])
  const camera = map.cameraForBounds(box, { padding: 64, maxZoom: 12 })
  if (camera) {
    map.easeTo({ ...camera, duration: 600 })
  } else {
    map.easeTo({ center: [(bounds.minLng + bounds.maxLng) / 2, (bounds.minLat + bounds.maxLat) / 2], zoom: 10, duration: 600 })
  }
}

defineExpose({
  closeTasteSelection, resetOrientation, preserveCameraOnNextStopsChange, focusBounds })

function dayClass(dayIndex: number) {
  return dayIndex <= 0 ? `day-color-${DAY_ROUTE_COLORS.length}` : `day-color-${((dayIndex - 1) % DAY_ROUTE_COLORS.length) + 1}`
}

function dayRouteColor(dayIndex: number) {
  if (dayIndex <= 0) return DAY_ROUTE_COLORS[DAY_ROUTE_COLORS.length - 1]
  return DAY_ROUTE_COLORS[(dayIndex - 1) % DAY_ROUTE_COLORS.length]
}

function routeLineColor(route: ItineraryMapRoute) {
  const origin = props.stops.find((stop) => stop.id === route.originItineraryItemId)
  const destination = props.stops.find((stop) => stop.id === route.destinationItineraryItemId)
  return dayRouteColor(origin?.dayIndex ?? destination?.dayIndex ?? 1)
}

function routeModeMeta(mode: RouteMode | undefined) {
  return ROUTE_MODE_META[mode ?? 'WALKING']
}

const ACCESSIBILITY_MARKERS: Partial<Record<AccessibilityFlag, { icon: string; label: string }>> = {
  WHEELCHAIR: { icon: 'accessible', label: '휠체어' },
  PET: { icon: 'pets', label: '반려동물' },
  STROLLER: { icon: 'stroller', label: '유모차' },
}

function createAccessibilityElement(accessibilityInfo: PlaceAccessibility | undefined) {
  const supportedFlags = accessibilityInfo?.flags.filter((flag) => ACCESSIBILITY_MARKERS[flag]) ?? []
  if (supportedFlags.length === 0) return null
  const accessibility = document.createElement('span')
  accessibility.className = 'map-pin-accessibility'
  accessibility.setAttribute(
    'aria-label',
    `접근성: ${supportedFlags.map((flag) => ACCESSIBILITY_MARKERS[flag]!.label).join(', ')}`,
  )
  supportedFlags.forEach((flag) => {
    const markerInfo = ACCESSIBILITY_MARKERS[flag]!
    const icon = document.createElement('span')
    icon.className = 'material-symbols-rounded'
    icon.textContent = markerInfo.icon
    icon.title = markerInfo.label
    accessibility.appendChild(icon)
  })
  return accessibility
}

watch(() => props.hoveredStopId, (id) => {
  container.value?.querySelectorAll<HTMLElement>('.map-pin-card').forEach((pin) => {
    pin.classList.toggle('is-previewed', pin.dataset.stopId === id)
  })
})

// Mapbox owns the marker transform. A separate preview keeps the hit area stationary.
function createMarkerElement(stop: ItineraryMapStop) {
  const marker = document.createElement('button')
  marker.type = 'button'
  // Mapbox positions the marker itself with translate(x, y). Keeping the
  // element out of normal document flow is essential for that projection.
  marker.style.position = 'absolute'
  marker.dataset.stopId = stop.id
  marker.className = `map-pin-card map-pin-card--${props.cardDisplay} ${dayClass(stop.dayIndex)}`
  marker.classList.toggle('is-previewed', props.hoveredStopId === stop.id)
  marker.setAttribute('aria-label', `${stop.title} 지도 위치`)

  const imageWrapper = document.createElement('span')
  imageWrapper.className = 'map-pin-img-wrapper'
  imageWrapper.style.display = 'block'
  if (stop.image) {
    const image = document.createElement('img')
    image.className = 'map-pin-img'
    image.src = stop.image
    image.alt = ''
    imageWrapper.appendChild(image)
  } else {
    const placeholder = document.createElement('span')
    placeholder.className = 'map-pin-icon-placeholder'
    const icon = document.createElement('span')
    icon.className = 'material-symbols-rounded'
    icon.textContent = 'location_on'
    placeholder.appendChild(icon)
    imageWrapper.appendChild(placeholder)
  }

  const info = document.createElement('span')
  info.className = 'map-pin-info'
  info.style.display = 'block'
  const title = document.createElement('span')
  title.className = 'map-pin-title'
  title.textContent = stop.title
  info.appendChild(title)

  const supportedFlags = stop.accessibility?.flags.filter((flag) => ACCESSIBILITY_MARKERS[flag]) ?? []
  if (supportedFlags.length > 0) {
    const accessibility = document.createElement('span')
    accessibility.className = 'map-pin-accessibility'
    accessibility.setAttribute(
      'aria-label',
      `접근성: ${supportedFlags.map((flag) => ACCESSIBILITY_MARKERS[flag]!.label).join(', ')}`,
    )
    supportedFlags.forEach((flag) => {
      const markerInfo = ACCESSIBILITY_MARKERS[flag]!
      const icon = document.createElement('span')
      icon.className = 'material-symbols-rounded'
      icon.textContent = markerInfo.icon
      icon.title = markerInfo.label
      accessibility.appendChild(icon)
    })
    info.appendChild(accessibility)
  }

  const badge = document.createElement('span')
  badge.className = 'map-pin-badge'
  badge.textContent = String(stop.index)
  const pointer = document.createElement('span')
  pointer.className = 'map-pin-pointer'
  marker.append(imageWrapper, info, badge, pointer)
  marker.addEventListener('click', () => emit('selectPlace', stop.placeProvider, stop.placeId, stop.id))
  return marker
}

/** 한 곳이든 여러 곳이 겹쳤든 같은 별·하트 모양을 쓴다. 겹친 마커는 뒤에 장소 수만 붙인다. */
function createMarkerIcons(taste: ItineraryMapNearbyPlace['taste']): HTMLElement[] {
  const symbols = taste === 'both' ? ['star', 'favorite'] : [taste ?? 'explore']
  return symbols.map((symbol, index) => {
    const icon = document.createElement('span')
    icon.className = `material-symbols-rounded${index ? ' map-taste-secondary-icon' : ''}`
    icon.textContent = symbol
    icon.setAttribute('aria-hidden', 'true')
    return icon
  })
}

/** 주변 여행지 이름 아래에 종류와 접근성을 한 줄로 보여 준다. */
function createNearbyMetaElement(place: ItineraryMapNearbyPlace): HTMLElement {
  const meta = document.createElement('span')
  meta.className = 'map-nearby-meta'
  const category = document.createElement('span')
  category.textContent = place.category || '주변 여행지'
  meta.appendChild(category)
  const accessibility = createAccessibilityElement(place.accessibility)
  if (accessibility) meta.appendChild(accessibility)
  return meta
}

/** 펼친 카드의 한 줄. 한 곳짜리 마커와 여러 곳이 겹친 마커가 같은 항목을 쓴다. */
function createPlaceItemElement(place: ItineraryMapNearbyPlace): HTMLElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'map-place-item'
  const reactionSummary = ([['SUPER_LIKE', '슈퍼라이크'], ['LIKE', '좋아요']] as const).flatMap(([reaction, label]) => {
    const total = place.reactions?.filter(member => member.reaction === reaction).length ?? 0
    return total ? [`${label} ${total}명`] : []
  }).join(', ')
  el.setAttribute('aria-label', place.taste ? `${place.title}${reactionSummary && `, ${reactionSummary}`}, 취향 장소 자세히 보기` : `${place.title} 주변 관광지`)

  const label = document.createElement('span')
  label.className = 'map-nearby-place-label'
  label.textContent = place.title
  const info = document.createElement('span')
  info.className = 'map-place-info'
  info.append(label, place.taste ? createTasteReactionsElement(place) : createNearbyMetaElement(place))
  el.appendChild(info)
  // 사진은 오른쪽에 두어, 사진이 없는 곳도 글의 위치와 높이가 같게 한다.
  if (place.image) {
    const thumbnail = document.createElement('img')
    thumbnail.className = 'nearby-thumbnail'
    thumbnail.alt = ''
    thumbnail.loading = 'lazy'
    thumbnail.src = place.image
    thumbnail.onerror = () => thumbnail.remove()
    el.appendChild(thumbnail)
  }
  if (place.taste) {
    const key = `${place.provider}:${place.externalPlaceId}`
    el.setAttribute('aria-expanded', String(activeTastePlaceKey === key))
    tasteMarkerElements.push({ key, marker: el })
  }

  el.addEventListener('click', (event) => {
    event.stopPropagation()
    if (place.taste) {
      activeTastePlaceKey = `${place.provider}:${place.externalPlaceId}`
      syncTasteSelection()
    }
    collapseOtherClusters(el.closest('details'))
    emit('selectNearbyPlace', place.provider, place.externalPlaceId)
  })

  return el
}

let tasteMarkers = new Map<string, { marker: MapboxMarker; elements: TasteMarkerElement[] }>()
let activeTastePlaceKey: string | null = null
type TasteMarkerElement = { key: string; marker: HTMLElement }
let tasteMarkerElements: TasteMarkerElement[] = []
function syncTasteSelection() {
  tasteMarkerElements.forEach(({ key, marker }) => marker.setAttribute('aria-expanded', String(key === activeTastePlaceKey)))
}
/** 펼친 카드를 마커로 접는다. 줌처럼 마커가 바로 움직일 때는 애니메이션 없이 닫는다. */
function closeTasteSelection(animate = true) {
  activeTastePlaceKey = null
  syncTasteSelection()
  container.value?.querySelectorAll<HTMLDetailsElement>('.map-taste-cluster[open]').forEach(details => {
    if (animate) collapseCluster.get(details)?.()
    else details.open = false
  })
}
function clearTasteMarkers() { tasteMarkers.forEach(({ marker }) => marker.remove()); tasteMarkers = new Map(); tasteMarkerElements = [] }
/** 이름 아래 한 줄에 반응 아이콘·인원·프로필을 보여 준다. 호버한 카드와 겹침 목록이 같은 모양을 쓴다. */
function createTasteReactionsElement(place: ItineraryMapNearbyPlace): HTMLElement {
  const reactions = document.createElement('span')
  reactions.className = 'map-taste-reactions'
  for (const [reaction, iconName, label] of [
    ['SUPER_LIKE', 'star', '슈퍼라이크'],
    ['LIKE', 'favorite', '좋아요'],
  ] as const) {
    const members = place.reactions?.filter(member => member.reaction === reaction) ?? []
    if (!members.length) continue
    const row = document.createElement('span')
    row.className = `map-taste-reaction is-${reaction.toLowerCase()}`
    const icon = document.createElement('span')
    icon.className = 'material-symbols-rounded'
    icon.textContent = iconName
    icon.setAttribute('aria-hidden', 'true')
    const text = document.createElement('span')
    text.textContent = String(members.length)
    row.title = `${label} ${members.length}명`
    const avatars = document.createElement('span')
    avatars.className = 'map-taste-avatars'
    for (const member of members.slice(0, 3)) {
      const avatar = document.createElement('span')
      avatar.className = 'map-taste-avatar'
      avatar.title = `${member.displayName} · ${label}`
      if (member.profileImageUrl) {
        const image = document.createElement('img')
        image.src = member.profileImageUrl
        image.alt = member.displayName
        image.onerror = () => { avatar.textContent = member.displayName.slice(0, 1) || '?' }
        avatar.appendChild(image)
      } else {
        avatar.textContent = member.displayName.slice(0, 1) || '?'
        avatar.setAttribute('aria-label', member.displayName)
      }
      avatars.appendChild(avatar)
    }
    row.append(icon, text, avatars)
    reactions.appendChild(row)
  }
  return reactions
}
/** 패널 가장자리의 접기 손잡이까지 피하는 간격(px). */
const CLUSTER_EDGE_GAP = 38
/** 겹친 마커의 목록이 양쪽 패널이나 아래 도구 모음에 가려지지 않게 놓는다. */
function placeTasteList(details: HTMLElement) {
  const list = details.querySelector<HTMLElement>('.map-taste-cluster-list')
  const marker = details.querySelector('summary')?.getBoundingClientRect()
  const bounds = container.value?.getBoundingClientRect()
  // 커지거나 줄어드는 도중에는 실제 카드 크기를 잴 수 없다.
  if (!list || !marker || !bounds || list.getAnimations?.().length) return
  // 마커 자리에서 아래로 커지고, 아래 도구 모음에 가려질 때만 위로 커진다.
  const below = bounds.bottom - marker.top - 90
  details.classList.toggle('opens-up', below < list.offsetHeight && marker.bottom - bounds.top - 72 > below)
  const min = bounds.left + props.panelInsets.left + CLUSTER_EDGE_GAP + list.offsetWidth / 2
  const max = bounds.right - props.panelInsets.right - CLUSTER_EDGE_GAP - list.offsetWidth / 2
  const center = marker.left + marker.width / 2
  const shift = Math.max(min, Math.min(max, center)) - center
  list.style.setProperty('--cluster-shift', `${Math.round(shift)}px`)
}
const CLUSTER_MORPH_MS = 240
const collapseCluster = new WeakMap<Element, () => void>()
/** 선택한 장소가 없는데 펼쳐져 있는 다른 카드를 접는다. */
function collapseOtherClusters(current: Element | null) {
  container.value?.querySelectorAll('.map-taste-cluster[open]').forEach(details => {
    if (details !== current && !details.querySelector('[aria-expanded=true]')) collapseCluster.get(details)?.()
  })
}
/** 장소 마커는 한 곳이든 여러 곳이든 마우스를 올리면 카드로 커지고, 누르면 다시 누를 때까지 열어 둔다. */
function bindTasteClusterHover(details: HTMLDetailsElement, summary: HTMLElement, list: HTMLElement) {
  const items = list.firstElementChild as HTMLElement
  const onlyItem = items.childElementCount === 1 ? items.firstElementChild as HTMLElement : null
  let pinned = false
  let expanded = false
  let morph: Animation[] = []
  const settle = () => {
    morph.forEach(animation => animation.cancel())
    morph = []
    items.style.width = ''
  }
  /** 지금 보이는 크기에서 카드(또는 마커) 크기로 바꾼다. 열 때와 닫을 때의 속도가 같다. */
  const play = (toCard: boolean) => {
    if (typeof list.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    const running = morph.length > 0
    const style = getComputedStyle(list)
    const now = { width: style.width, height: style.height, borderRadius: style.borderRadius, transform: style.transform }
    const nowOpacity = style.opacity
    const nowItemsOpacity = getComputedStyle(items).opacity
    settle()
    const shift = parseFloat(list.style.getPropertyValue('--cluster-shift')) || 0
    // offsetWidth는 소수점을 버려 이름이 잠깐 말줄임되므로 실제 폭을 쓴다.
    const frame = (el: HTMLElement, radius: string, x: number) => {
      const { width, height } = el.getBoundingClientRect()
      return { width: `${width}px`, height: `${height}px`, borderRadius: radius, transform: `translateX(${x - width / 2}px)` }
    }
    const card = frame(list, '16px', shift)
    const marker = frame(summary, '19px', 0)
    // 크기가 바뀌는 동안 글과 사진이 다시 배치되지 않게 항목 폭을 최종 크기로 고정한다.
    items.style.width = `${items.getBoundingClientRect().width}px`
    const options: KeyframeAnimationOptions = { duration: CLUSTER_MORPH_MS, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }
    const from = running ? now : toCard ? marker : card
    morph = [
      list.animate([{ ...from, overflow: 'hidden' }, { ...(toCard ? card : marker), overflow: 'hidden' }], options),
      list.animate(toCard
        ? [{ opacity: running ? nowOpacity : 0 }, { opacity: 1, offset: .3 }, { opacity: 1 }]
        : [{ opacity: running ? nowOpacity : 1 }, { opacity: running ? nowOpacity : 1, offset: .7 }, { opacity: 0 }], options),
      items.animate(toCard
        ? [{ opacity: running ? nowItemsOpacity : 0 }, { opacity: 1 }]
        : [{ opacity: running ? nowItemsOpacity : 1 }, { opacity: 0, offset: .7 }, { opacity: 0 }], options),
    ]
    morph[0].onfinish = () => {
      if (!toCard) details.open = false
      settle()
    }
    return true
  }
  const open = (animate = true) => {
    if (expanded && details.open) return
    expanded = true
    if (!details.open) {
      settle()
      details.open = true
      placeTasteList(details)
    }
    if (animate) play(true)
    else settle()
  }
  const close = () => {
    if (!expanded) return
    expanded = false
    if (!play(false)) details.open = false
  }
  collapseCluster.set(details, () => { pinned = false; close() })
  // 줌하는 동안 커서 아래로 들어온 묶음은 마우스를 다시 움직일 때 펼친다.
  let waiting = false
  const openOnHover = () => {
    waiting = Boolean(container.value?.hasAttribute('data-zooming'))
    if (!waiting) open()
  }
  // 터치는 탭 한 번에 열리므로 뒤따르는 가상 마우스 이벤트로 먼저 열지 않는다.
  details.addEventListener('mouseenter', () => { if (lastPointerType !== 'touch') openOnHover() })
  details.addEventListener('mousemove', () => { if (waiting) openOnHover() })
  details.addEventListener('toggle', () => {
    if (details.open) return
    pinned = false
    expanded = false
    settle()
  })
  details.addEventListener('mouseleave', () => {
    if (!pinned && !list.querySelector('[aria-expanded=true]')) close()
  })
  summary.addEventListener('click', (event) => {
    event.preventDefault()
    if (onlyItem) {
      // 한 곳뿐이면 고를 것이 없으므로 펼치면서 바로 상세를 연다.
      pinned = true
      open()
      onlyItem.click()
      return
    }
    pinned = !pinned
    if (pinned) {
      open()
      collapseOtherClusters(details)
    } else close()
  })
  return open
}
/** 장소 마커: 접힌 아이콘(summary)과 펼친 카드(list)로 이루어진다. */
function createPlaceMarkerElement(places: ItineraryMapNearbyPlace[]) {
  const [first] = places
  const stars = places.filter(place => place.taste === 'star' || place.taste === 'both').length
  const favorites = places.filter(place => place.taste === 'favorite' || place.taste === 'both').length
  const taste = stars && favorites ? 'both' : stars ? 'star' : favorites ? 'favorite' : undefined
  const details = document.createElement('details')
  details.className = `map-taste-cluster ${taste ? `is-${taste}` : `is-nearby ${dayClass(first.dayIndex ?? 1)}`}`
  details.classList.toggle('is-single', places.length === 1)
  const summary = document.createElement('summary')
  summary.append(...createMarkerIcons(taste))
  const list = document.createElement('div')
  list.className = 'map-taste-cluster-list'
  const items = document.createElement('div')
  items.className = 'map-taste-cluster-items'
  items.append(...places.map(createPlaceItemElement))
  list.appendChild(items)
  if (places.length > 1) {
    const count = document.createElement('span')
    count.className = 'map-taste-cluster-count'
    count.textContent = String(places.length)
    summary.appendChild(count)
    summary.setAttribute('aria-label', `장소 ${places.length}곳 펼치기: 좋아요 ${favorites}곳, 슈퍼라이크 ${stars}곳`)
    // 목록 위의 휠과 끌기는 목록만 움직이고 지도로 넘기지 않는다.
    for (const type of ['wheel', 'mousedown', 'touchstart', 'touchmove', 'dblclick']) {
      list.addEventListener(type, event => event.stopPropagation(), { passive: true })
    }
  } else summary.setAttribute('aria-label', items.firstElementChild!.getAttribute('aria-label')!)
  details.append(summary, list)
  details.addEventListener('click', event => event.stopPropagation())
  return { element: details, list, open: bindTasteClusterHover(details, summary, list) }
}
function renderTasteMarkers() {
  if (!map || !mapboxgl || !styleReady) { clearTasteMarkers(); return }
  if (activeTastePlaceKey && !props.tastePlaces.some(place => `${place.provider}:${place.externalPlaceId}` === activeTastePlaceKey)) activeTastePlaceKey = null
  const groups: { x: number; y: number; places: ItineraryMapNearbyPlace[] }[] = []
  for (const place of props.tastePlaces) {
    const point = map.project([place.lng, place.lat])
    const group = groups.find(g => Math.hypot(g.x - point.x, g.y - point.y) < 48)
    if (group) group.places.push(place)
    else groups.push({ x: point.x, y: point.y, places: [place] })
  }
  const hadOpenPlace = activeTastePlaceKey
  const listScroll = container.value?.querySelector('.map-taste-cluster[open] .map-taste-cluster-list')?.scrollTop ?? 0
  // 묶음이 그대로인 마커는 남겨 두어 지도를 움직여도 깜빡이거나 펼친 카드가 닫히지 않게 한다.
  // 상세 사진으로 바뀌는 image 값은 이미 사진이 있으면 다시 그릴 이유가 아니다.
  const wanted = new Map(groups.map(group => [
    JSON.stringify(group.places.map(place => ({ ...place, image: Boolean(place.image) }))), group,
  ]))
  tasteMarkers.forEach(({ marker }, key) => {
    if (wanted.has(key)) return
    marker.remove()
    tasteMarkers.delete(key)
  })
  for (const [groupKey, group] of wanted) {
    if (tasteMarkers.has(groupKey)) continue
    tasteMarkerElements = []
    const first = group.places[0]
    const { element, list, open } = createPlaceMarkerElement(group.places)
    tasteMarkers.set(groupKey, {
      marker: new mapboxgl.Marker({ element, anchor: 'bottom', offset: [0, -6] })
        .setLngLat([first.lng, first.lat]).addTo(map),
      elements: tasteMarkerElements,
    })
    if (hadOpenPlace && group.places.some(place => `${place.provider}:${place.externalPlaceId}` === hadOpenPlace)) {
      open(false)
      list.scrollTop = listScroll
    }
  }
  tasteMarkerElements = [...tasteMarkers.values()].flatMap(({ elements }) => elements)
  syncTasteSelection()
}

function createPreviewPlaceMarkerElement(place: ItineraryMapNearbyPlace, selected = false): HTMLElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = `map-preview-place-card ${dayClass(place.dayIndex ?? 1)}`
  el.classList.toggle('is-selected', selected)
  el.setAttribute('aria-label', `${place.title} 상세 보기`)

  const media = document.createElement('span')
  media.className = 'map-preview-place-media'
  const placeholder = document.createElement('span')
  placeholder.className = 'material-symbols-rounded'
  placeholder.textContent = 'location_on'
  if (place.image) {
    const image = document.createElement('img')
    image.alt = ''
    image.onerror = () => media.replaceChildren(placeholder)
    image.src = place.image
    media.appendChild(image)
  } else {
    media.appendChild(placeholder)
  }

  const info = document.createElement('span')
  info.className = 'map-preview-place-info'
  const title = document.createElement('span')
  title.className = 'map-preview-place-title'
  title.textContent = place.title
  info.appendChild(title)
  if (place.category) {
    const category = document.createElement('span')
    category.className = 'map-preview-place-category'
    category.textContent = place.category
    info.appendChild(category)
  }

  const pointer = document.createElement('span')
  pointer.className = 'map-preview-place-pointer'
  el.append(media, info, pointer)
  el.addEventListener('click', (event) => {
    event.stopPropagation()
    emit('selectNearbyPlace', place.provider, place.externalPlaceId)
  })
  return el
}

function clearMapContent() {
  markers.forEach((marker) => marker.remove())
  markers = new Map()
  lastRouteStopsKey = ''
  lastPreviewKey = ''
}

function clearRouteLayers() {
  if (!map || !styleReady) {
    lineLayerIds = []
    return
  }
  lineLayerIds.forEach((id) => {
    if (map?.getLayer(id)) map.removeLayer(id)
    if (map?.getSource(id)) map.removeSource(id)
  })
  lineLayerIds = []
  routeModeMarkers.forEach((marker) => marker.remove())
  routeModeMarkers = []
}

function routeAnchorCoordinate(itemId?: string | null): [number, number] | null {
  if (!itemId) return null
  const stop = props.stops.find((candidate) => candidate.id === itemId)
  return stop ? [stop.lng, stop.lat] : null
}

function coordinateDistance(left: [number, number], right: [number, number]) {
  return Math.hypot(left[0] - right[0], left[1] - right[1])
}

function sameRouteCoordinate(left: [number, number], right: [number, number]) {
  return coordinateDistance(left, right) < 0.000001
}

function anchorRouteLine(route: ItineraryMapRoute, coordinates: [number, number][]) {
  const origin = routeAnchorCoordinate(route.originItineraryItemId)
  const destination = routeAnchorCoordinate(route.destinationItineraryItemId)
  if (!origin && !destination) return coordinates

  let anchored = [...coordinates]
  if (
    origin && destination && anchored.length >= 2
    && coordinateDistance(anchored[0], destination) < coordinateDistance(anchored[0], origin)
    && coordinateDistance(anchored[anchored.length - 1], origin) < coordinateDistance(anchored[anchored.length - 1], destination)
  ) {
    anchored = anchored.reverse()
  }

  if (origin && !sameRouteCoordinate(anchored[0], origin)) {
    anchored.unshift(origin)
  }
  if (destination && !sameRouteCoordinate(anchored[anchored.length - 1], destination)) {
    anchored.push(destination)
  }
  return anchored
}

function routeLineString(route: ItineraryMapRoute): { type: 'LineString'; coordinates: [number, number][] } | null {
  const geometry = route.geometry as { type?: unknown; geometry?: unknown; coordinates?: unknown }
  const candidate = (
    geometry.type === 'Feature' && typeof geometry.geometry === 'object' && geometry.geometry !== null
      ? geometry.geometry as { type?: unknown; coordinates?: unknown }
      : geometry
  )
  if (candidate.type !== 'LineString' || !Array.isArray(candidate.coordinates)) return null

  const coordinates = candidate.coordinates.flatMap((coordinate) => {
    if (Array.isArray(coordinate) && typeof coordinate[0] === 'number' && typeof coordinate[1] === 'number') {
      return [[coordinate[0], coordinate[1]] as [number, number]]
    }
    if (
      typeof coordinate === 'object' && coordinate !== null
      && typeof (coordinate as { lng?: unknown }).lng === 'number'
      && typeof (coordinate as { lat?: unknown }).lat === 'number'
    ) {
      return [[(coordinate as { lng: number }).lng, (coordinate as { lat: number }).lat] as [number, number]]
    }
    return []
  })

  if (coordinates.length < 2) return null
  const anchoredCoordinates = anchorRouteLine(route, coordinates)
  return anchoredCoordinates.length >= 2 ? { type: 'LineString', coordinates: anchoredCoordinates } : null
}

function routeMidpointCoordinate(coordinates: [number, number][]) {
  if (coordinates.length === 0) return null
  return coordinates[Math.floor((coordinates.length - 1) / 2)] ?? null
}

function createRouteModeMarkerElement(route: ItineraryMapRoute) {
  const meta = routeModeMeta(route.mode)
  const el = document.createElement('span')
  el.className = 'map-route-mode-marker'
  el.style.setProperty('--route-mode-color', meta.color)
  el.style.setProperty('--route-mode-bg', meta.bg)
  el.setAttribute('aria-label', `${meta.label} 경로`)

  const icon = document.createElement('span')
  icon.className = 'material-symbols-rounded'
  icon.textContent = meta.icon

  const label = document.createElement('span')
  label.textContent = meta.label

  el.append(icon, label)
  return el
}

function renderRoutes() {
  if (!map || !styleReady) return
  clearRouteLayers()
  if (props.routeDisplay === 'hidden') return

  props.routes.forEach((route, index) => {
    const geometry = routeLineString(route)
    if (!geometry) return
    const id = `itinerary-route-${route.id}`
    map!.addSource(id, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: { routeIndex: index },
        geometry,
      },
    })
    map!.addLayer({
      id,
      type: 'line',
      source: id,
      paint: {
        'line-color': routeLineColor(route),
        'line-width': 5,
        'line-opacity': 0.95,
        'line-dasharray': route.provider === 'USER_TRACE' ? [2, 2] : [1, 0],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })
    lineLayerIds.push(id)

    const midpoint = routeMidpointCoordinate(geometry.coordinates)
    if (midpoint && mapboxgl) {
      routeModeMarkers.push(new mapboxgl.Marker({
        element: createRouteModeMarkerElement(route),
        anchor: 'center',
      })
        .setLngLat(midpoint)
        .addTo(map!))
    }
  })
}

/** 내용이 그대로인 마커는 남겨 두고 달라진 것만 바꾼다. 전부 다시 만들면 지도를 움직일 때마다 깜빡인다. */
function renderStops() {
  if (!map || !mapboxgl || !styleReady) return
  const mapbox = mapboxgl
  const currentMap = map
  const previous = markers
  const next = new Map<string, MapboxMarker>()
  const place = (key: string, point: { lng: number; lat: number }, offsetY: number, create: () => HTMLElement) => {
    if (next.has(key)) return
    next.set(key, previous.get(key) ?? new mapbox.Marker({ element: create(), anchor: 'bottom', offset: [0, offsetY] })
      .setLngLat([point.lng, point.lat])
      .addTo(currentMap))
  }

  if (props.cardDisplay !== 'hidden') {
    props.stops.forEach((stop) => {
      place(`stop:${props.cardDisplay}:${JSON.stringify(stop)}`, stop, -10, () => createMarkerElement(stop))
    })
  }

  // 추천 마커가 서로 겹치지 않도록, 이미 놓인 마커와 화면상 가까우면(라벨 pill 폭 고려) 건너뛴다.
  const placedNearbyPoints: { x: number; y: number }[] = []
  props.nearbyPlaces.forEach((nearby) => {
    if (!Number.isFinite(nearby.lng) || !Number.isFinite(nearby.lat)) return
    const point = currentMap.project([nearby.lng, nearby.lat])
    if (placedNearbyPoints.some((placed) => Math.hypot(placed.x - point.x, placed.y - point.y) < 104)) return
    placedNearbyPoints.push({ x: point.x, y: point.y })
    place(`nearby:${JSON.stringify(nearby)}`, nearby, -6, () => createPlaceMarkerElement([nearby]).element)
  })

  const preview = props.previewPlace
  if (preview) {
    place(`preview:${JSON.stringify(preview)}`, preview, -18, () => createPreviewPlaceMarkerElement(preview, true))
  }

  // 리스트에서 마우스를 올린 추천 장소를 지도에서 강조한다. 지도를 이동시키지 않는다(hover마다 튀지 않도록).
  const highlight = props.highlightPlace
  const samePlace = preview && highlight
    && preview.provider === highlight.provider
    && preview.externalPlaceId === highlight.externalPlaceId
  if (!samePlace && highlight && Number.isFinite(highlight.lng) && Number.isFinite(highlight.lat)) {
    place(`highlight:${JSON.stringify(highlight)}`, highlight, -18, () => createPreviewPlaceMarkerElement(highlight))
  }

  previous.forEach((marker, key) => { if (!next.has(key)) marker.remove() })
  markers = next

  // 경로 선은 일정이 바뀐 때만 다시 그린다. 경로 자체의 변경은 별도 watch가 처리한다.
  const routeStopsKey = JSON.stringify([props.navigationMode, props.stops])
  if (routeStopsKey !== lastRouteStopsKey) {
    lastRouteStopsKey = routeStopsKey
    renderRoutes()
  }
  fitToStopsIfNeeded(mapbox)
  // 고른 장소로는 처음 한 번만 이동한다. 줌한 뒤 주변 장소가 갱신돼도 지도를 되돌리지 않는다.
  const previewKey = preview ? `${preview.provider}:${preview.externalPlaceId}:${preview.lng}:${preview.lat}` : ''
  if (previewKey !== lastPreviewKey) {
    lastPreviewKey = previewKey
    focusPreviewPlace()
  }
}

function fitToStopsIfNeeded(mapbox: typeof import('mapbox-gl').default) {
  if (!map) return
  const stopsKey = props.stops.map((stop) => `${stop.id}:${stop.lng}:${stop.lat}`).sort().join('|')
  if (preserveCameraForNextStopsChange) {
    preserveCameraForNextStopsChange = false
    lastFittedStopsKey = stopsKey
    return
  }
  const preserveCamera = props.navigationMode || wasConnectingRoute
  wasConnectingRoute = props.navigationMode
  if (preserveCamera) {
    lastFittedStopsKey = stopsKey
    return
  }
  // 여행 장소가 없으면 지도를 건드리지 않는다. 초기 중심은 여행지역 뷰포트(focusBounds)가 잡고,
  // 추천 장소(취향/주변)는 전국에 흩어져 있을 수 있어 거기에 맞추면 오히려 전국으로 줌아웃된다.
  if (props.stops.length === 0) {
    return
  }
  if (stopsKey === lastFittedStopsKey) return
  lastFittedStopsKey = stopsKey
  const panelCamera = props.panelOffset ? { offset: [props.panelOffset, 0] as [number, number] } : {}
  if (props.stops.length === 1) {
    map.easeTo({ center: [props.stops[0].lng, props.stops[0].lat], zoom: 11, ...panelCamera })
  } else {
    const bounds = new mapbox.LngLatBounds()
    props.stops.forEach((stop) => bounds.extend([stop.lng, stop.lat]))
    const camera = map.cameraForBounds(bounds, { padding: 80, maxZoom: 14 })
    if (camera) {
      map.easeTo({
        ...camera,
        ...panelCamera,
        zoom: Math.max((camera.zoom ?? map.getZoom()) - 2, 0),
        duration: 500,
      })
    }
  }
}

function focusPreviewPlace() {
  if (!map || !props.previewPlace) return
  map.easeTo({
    center: [props.previewPlace.lng, props.previewPlace.lat],
    duration: 350,
  })
}

function emitViewport() {
  if (!map || !styleReady) return
  const bounds = map.getBounds()
  if (!bounds) return
  const viewport = {
    minLng: bounds.getWest(),
    minLat: bounds.getSouth(),
    maxLng: bounds.getEast(),
    maxLat: bounds.getNorth(),
  }
  const viewportKey = `${viewport.minLng},${viewport.minLat},${viewport.maxLng},${viewport.maxLat}`
  if (viewportKey === lastEmittedViewport) return
  lastEmittedViewport = viewportKey
  emit('viewportChange', viewport)
}

function emitOrientation() {
  if (!map) return
  emit('orientationChange', { pitch: map.getPitch(), bearing: map.getBearing() })
}

function updateDrawingProjection() {
  projectionRevision.value += 1
}

function projectDrawingCoordinate(coordinate: LngLat) {
  if (!map) return null
  const point = map.project([coordinate.lng, coordinate.lat])
  return { x: point.x, y: point.y }
}

function unprojectDrawingPoint(point: { x: number; y: number }) {
  if (!map) return null
  const coordinate = map.unproject([point.x, point.y])
  return { lng: coordinate.lng, lat: coordinate.lat }
}

function panMapByOverlayDelta(delta: { x: number; y: number }) {
  map?.panBy([-delta.x, -delta.y], { duration: 0 })
}

function zoomMapByOverlayWheel(payload: { point: { x: number; y: number }; deltaY: number }) {
  if (!map) return
  void payload.point
  const zoomDelta = Math.max(-1, Math.min(1, -payload.deltaY / 300))
  map.zoomTo(map.getZoom() + zoomDelta, { duration: 0 })
}

function cleanupMapResources() {
  clearTasteMarkers()
  resizeObserver?.disconnect()
  resizeObserver = null
  clearMapContent()
  clearRouteLayers()
  map?.remove()
  map = null
  styleReady = false
  appliedMapStyle = ''
  lastEmittedViewport = ''
  lastFittedStopsKey = ''
  wasConnectingRoute = false
  updateDrawingProjection()
}

async function initializeMap() {
  if (!container.value) return
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim()
  if (!accessToken) {
    mapError.value = 'Mapbox access token이 설정되지 않았습니다.'
    canRetry.value = false
    return
  }

  const sequence = ++initializationSequence
  mapError.value = ''
  canRetry.value = false
  try {
    const module = await import('mapbox-gl')
    if (sequence !== initializationSequence || !container.value) return
    mapboxgl = module.default
    mapboxgl.accessToken = accessToken
    const createdMap = new mapboxgl.Map({
      container: container.value,
      style: mapStyle.value,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: props.standardView ? STANDARD_VIEW_CAMERA.pitch : 0,
      bearing: props.standardView ? STANDARD_VIEW_CAMERA.bearing : 0,
    })
    map = createdMap
    appliedMapStyle = mapStyle.value
    createdMap.on('style.load', () => {
      if (sequence !== initializationSequence || map !== createdMap) return
      if (appliedMapStyle !== mapStyle.value) {
        applyMapStyle(mapStyle.value)
        return
      }
      styleReady = true
      mapError.value = ''
      canRetry.value = false
      applyMapLanguage(createdMap)
      lineLayerIds = []
      lastRouteStopsKey = ''
      renderStops()
      renderTasteMarkers()
      updateDrawingProjection()
      if (pendingFocusBounds) focusBounds(pendingFocusBounds)
    })
    createdMap.once('idle', () => { emitViewport(); emitOrientation() })
    createdMap.on('error', () => {
      if (sequence !== initializationSequence || map !== createdMap || styleReady) return
      mapError.value = '지도를 불러오지 못했습니다.'
      canRetry.value = true
    })
    createdMap.on('moveend', () => { emitViewport(); emitOrientation(); renderTasteMarkers() })
    // 확대·축소하면 묶음이 달라지므로 지도 위 카드는 닫는다. 우측 상세는 그대로 둔다.
    createdMap.on('zoomstart', () => closeTasteSelection(false))
    // 휠로 줌하는 동안 커서 아래를 지나는 마커가 펼쳐지지 않게 하고, 마우스를 다시 움직이면 푼다.
    let wheelPoint = { x: 0, y: 0 }
    container.value.addEventListener('wheel', (event) => {
      if ((event.target as Element).closest('.map-taste-cluster-list')) return
      wheelPoint = { x: event.clientX, y: event.clientY }
      container.value?.setAttribute('data-zooming', '')
      // 눌러서 포커스가 남은 마커도 펼쳐진 채로 두지 않는다.
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.closest('.mapboxgl-marker') && container.value?.contains(focused)) focused.blur()
    }, { capture: true, passive: true })
    container.value.addEventListener('pointerdown', (event) => {
      lastPointerType = event.pointerType
      container.value?.removeAttribute('data-zooming')
    }, { capture: true })
    container.value.addEventListener('pointermove', (event) => {
      lastPointerType = event.pointerType
      // 화면이 바뀌며 브라우저가 보내는 제자리 이동은 무시한다.
      if (Math.hypot(event.clientX - wheelPoint.x, event.clientY - wheelPoint.y) > 4) container.value?.removeAttribute('data-zooming')
    })
    createdMap.on('move', updateDrawingProjection)
    createdMap.on('dragstart', () => emit('mapDragStart'))
    createdMap.on('resize', updateDrawingProjection)
    createdMap.on('mousemove', (event) => emit('cursorMove', { lng: event.lngLat.lng, lat: event.lngLat.lat }))
    createdMap.on('mouseleave', () => emit('cursorLeave'))
    createdMap.on('click', () => {
      closeTasteSelection()
      if (!props.mapObjectPlacement) emit('mapObjectSelect', null)
    })
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => map?.resize())
      resizeObserver.observe(container.value)
    }
  } catch {
    if (sequence !== initializationSequence) return
    cleanupMapResources()
    mapError.value = '지도를 초기화하지 못했습니다.'
    canRetry.value = true
  }
}

function retry() {
  initializationSequence++
  cleanupMapResources()
  void initializeMap()
}

watch(() => [props.stops, props.nearbyPlaces, props.previewPlace, props.highlightPlace, props.cardDisplay, props.navigationMode], renderStops, { deep: true })
watch(() => [props.routes, props.routeDisplay], renderRoutes, { deep: true })
watch(() => props.tastePlaces, renderTasteMarkers, { deep: true })
watch([() => props.panelInsets.left, () => props.panelInsets.right], () => {
  container.value?.querySelectorAll<HTMLElement>('.map-taste-cluster[open]').forEach(placeTasteList)
}, { flush: 'post' })
onMounted(initializeMap)
onBeforeUnmount(() => {
  initializationSequence++
  cleanupMapResources()
})
</script>

<template>
  <div class="itinerary-map">
    <div ref="container" class="itinerary-map__canvas" aria-label="여행 일정 지도"></div>
    <MapDrawingOverlay
      :drawings="drawings"
      :selected-id="selectedMapObjectId"
      @select="emit('mapObjectSelect', $event)"
      :tool="drawingTool"
      :color="drawingColor"
      :width="drawingWidth"
      :enabled="(drawingsVisible || drawingTool === 'route-pen') && !mapError"
      :drawings-visible="drawingsVisible"
      :projection-revision="projectionRevision"
      :route-waypoints="routeWaypoints"
      :objects="mapObjects"
      :project="projectDrawingCoordinate"
      :unproject="unprojectDrawingPoint"
      @create="emit('drawingCreate', $event)"
      @erase="emit('drawingErase', $event)"
      @preview="emit('drawingPreview', $event)"
      @route-point="emit('routePoint', $event)"
      @pan="panMapByOverlayDelta"
      @wheel-zoom="zoomMapByOverlayWheel"
      @cursor-move="emit('cursorMove', $event)"
      @cursor-leave="emit('cursorLeave')"
    />
    <MapObjectOverlay
      :key="mapObjectEpoch"
      :objects="mapObjects"
      :image-urls="mapObjectImageUrls"
      :preview-transforms="mapObjectPreviewTransforms"
      :locks="mapObjectLocks"
      :cursors="mapCursors"
      :current-client-id="currentClientId"
      :selected-id="selectedMapObjectId"
      :placement-mode="mapObjectPlacement"
      :selected-stroke="drawingsVisible && selectedMapObjectId ? drawings.find(d => d.id === selectedMapObjectId)?.coordinates : undefined"
      :can-delete="drawingTool === 'cursor'"
      :deleting="deletingMapObject"
      @read-note="emit('readNote', $event)"
      @remove="emit('mapObjectDelete')"
      :projection-revision="projectionRevision"
      :project="projectDrawingCoordinate"
      :unproject="unprojectDrawingPoint"
      @place="emit('mapObjectPlace', $event)"
      @select="emit('mapObjectSelect', $event)"
      @edit-start="emit('mapObjectEditStart', $event)"
      @edit-end="emit('mapObjectEditEnd', $event)"
      @preview="(drawingId, transform) => emit('mapObjectPreview', drawingId, transform)"
      @change="(drawingId, transform) => emit('mapObjectChange', drawingId, transform)"
    />
    <div v-if="mapError" class="itinerary-map__error" role="alert">
      <span>{{ mapError }}</span>
      <button v-if="canRetry" type="button" class="btn ghost" @click="retry">다시 시도</button>
    </div>
  </div>
</template>

<style scoped>
.itinerary-map,
.itinerary-map__canvas {
  width: 100%;
  height: 100%;
}

.itinerary-map {
  isolation: isolate;
  position: relative;
}

.itinerary-map :deep(.map-object-overlay:has(.map-object.is-selected)),
.itinerary-map :deep(.map-drawing-overlay:has(.map-drawing-stroke.selected)) {
  z-index: 25;
}

.itinerary-map :deep(.mapboxgl-marker) {
  z-index: 2;
}

.itinerary-map :deep(.mapboxgl-marker.map-pin-card),
.itinerary-map :deep(.mapboxgl-marker.map-preview-place-card) {
  z-index: 6;
}

.itinerary-map :deep(.mapboxgl-marker.map-taste-marker),
.itinerary-map :deep(.mapboxgl-marker.map-taste-cluster) { z-index:8; }
/* Keep the active marker above selected drawings (25) and their delete control (30). */
.itinerary-map :deep(.mapboxgl-marker.map-taste-cluster[open]),
.itinerary-map :deep(.mapboxgl-marker.map-pin-card:is(:hover,:focus-visible,.is-previewed)),
.itinerary-map :deep(.mapboxgl-marker.map-preview-place-card:is(:hover,:focus-visible)) {
  z-index:31;
}

.itinerary-map :deep(.map-route-mode-marker) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border: 1px solid color-mix(in srgb, var(--route-mode-color) 34%, #ffffff);
  border-radius: 999px;
  background: var(--route-mode-bg);
  color: var(--route-mode-color);
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.18);
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  pointer-events: none;
  white-space: nowrap;
}

.itinerary-map :deep(.map-route-mode-marker .material-symbols-rounded) {
  font-size: 15px;
}

.itinerary-map :deep(.day-color-6) {
  --day-color: #8b5cf6;
  --day-color-bg: rgba(139, 92, 246, 0.08);
  --day-color-border: rgba(139, 92, 246, 0.22);
}

.itinerary-map :deep(.day-color-7) {
  --day-color: #06b6d4;
  --day-color-bg: rgba(6, 182, 212, 0.08);
  --day-color-border: rgba(6, 182, 212, 0.22);
}

.itinerary-map :deep(.day-color-8) {
  --day-color: #84cc16;
  --day-color-bg: rgba(132, 204, 22, 0.08);
  --day-color-border: rgba(132, 204, 22, 0.22);
}

.itinerary-map :deep(.day-color-9) {
  --day-color: #f59e0b;
  --day-color-bg: rgba(245, 158, 11, 0.08);
  --day-color-border: rgba(245, 158, 11, 0.22);
}

.itinerary-map :deep(.day-color-10) {
  --day-color: #64748b;
  --day-color-bg: rgba(100, 116, 139, 0.08);
  --day-color-border: rgba(100, 116, 139, 0.22);
}

.itinerary-map :deep(.map-preview-place-card) {
  --pin-accent: var(--day-color, #2174d2);
  position:absolute;
  display:grid;
  grid-template-columns:minmax(0,1fr);
  width:min(204px,55vw);
  padding:4px;
  box-sizing:border-box;
  border:2px solid var(--pin-accent);
  border-radius:18px;
  background:white;
  color:#163a58;
  box-shadow:0 6px 20px #19345344;
  font:inherit;
  cursor:pointer;
  text-align:left;
}
.itinerary-map :deep(.mapboxgl-marker.map-preview-place-card) { z-index:22 }
.itinerary-map :deep(.map-preview-place-card.is-selected) { z-index:23; box-shadow:0 0 0 4px #ffffffbf,0 8px 22px #19345344 }
.itinerary-map :deep(.map-preview-place-card:focus-visible) { outline:3px solid #337fd6; outline-offset:3px }
.itinerary-map :deep(.map-preview-place-media) {
  display:grid;
  place-items:center;
  width:100%;
  aspect-ratio:1.7;
  border-radius:13px;
  overflow:hidden;
  background:linear-gradient(135deg,#eaf6ff,#d5ebff);
  color:var(--pin-accent);
}
.itinerary-map :deep(.map-preview-place-media img) {
  display:block;
  width:100%;
  height:100%;
  min-height:0;
  object-fit:cover;
}
.itinerary-map :deep(.map-preview-place-info) { display:block; min-width:0; padding:8px 5px 5px }
.itinerary-map :deep(.map-preview-place-title) {
  display:-webkit-box;
  -webkit-box-orient:vertical;
  -webkit-line-clamp:2;
  overflow:hidden;
  overflow-wrap:anywhere;
  white-space:normal;
  font-size:14px;
  font-weight:800;
  line-height:1.35;
  letter-spacing:-.025em;
  text-align:center;
}
.itinerary-map :deep(.map-preview-place-category) {
  position:absolute;
  top:11px;
  left:11px;
  max-width:calc(100% - 38px);
  border-radius:20px;
  background:#fffffff0;
  color:#1b568b;
  padding:4px 8px;
  font-size:11px;
  font-weight:700;
  line-height:1.3;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
  box-shadow:0 2px 6px #15345621;
}
.itinerary-map :deep(.map-preview-place-pointer) {
  position:absolute;
  left:50%;
  bottom:-8px;
  width:12px;
  height:12px;
  border-right:2px solid var(--pin-accent);
  border-bottom:2px solid var(--pin-accent);
  background:white;
  transform:translateX(-50%) rotate(45deg);
}
@media(prefers-reduced-motion:no-preference) {
  .itinerary-map :deep(.map-preview-place-media img) { transition:scale .2s ease }
  .itinerary-map :deep(.map-preview-place-card:hover img) { scale:1.05 }
}

.itinerary-map__error {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: 12px;
  padding: 24px;
  text-align: center;
  background: #f8fafc;
  color: #475569;
}

</style>
