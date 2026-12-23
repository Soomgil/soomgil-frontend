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
let markers: MapboxMarker[] = []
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

defineExpose({ resetOrientation, preserveCameraOnNextStopsChange, focusBounds })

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

function createNearbyMarkerElement(place: ItineraryMapNearbyPlace): HTMLElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = place.taste ? `map-taste-marker is-${place.taste}` : `map-nearby-place-marker ${dayClass(place.dayIndex ?? 1)}`
  el.setAttribute('aria-label', place.taste ? `${place.title} 취향 장소 자세히 보기` : `${place.title} 주변 관광지`)

  const icon = document.createElement('span')
  icon.className = 'material-symbols-rounded'
  icon.textContent = place.taste === 'star' || place.taste === 'both' ? 'star' : place.taste ?? 'explore'
  el.appendChild(icon)
  if (place.taste === 'both') {
    const likeIcon = document.createElement('span')
    likeIcon.className = 'material-symbols-rounded map-taste-secondary-icon'
    likeIcon.textContent = 'favorite'
    likeIcon.setAttribute('aria-hidden', 'true')
    el.appendChild(likeIcon)
  }

  const label = document.createElement('span')
  label.className = 'map-nearby-place-label'
  label.textContent = place.title
  if (place.image) {
    const thumbnail = document.createElement('img')
    thumbnail.className = 'nearby-thumbnail'
    thumbnail.alt = ''
    thumbnail.loading = 'lazy'
    thumbnail.src = place.image
    thumbnail.onerror = () => thumbnail.remove()
    el.appendChild(thumbnail)
  }
  el.appendChild(label)
  const accessibility = createAccessibilityElement(place.accessibility)
  if (accessibility) {
    el.appendChild(accessibility)
  }
  if (place.taste) {
    const preview = createTastePreviewElement(place)
    const key = `${place.provider}:${place.externalPlaceId}`
    el.setAttribute('aria-expanded', String(activeTastePlaceKey === key))
    preview.hidden = activeTastePlaceKey !== key
    el.appendChild(preview)
    tastePreviewElements.push({ key, marker: el, preview })
  }

  el.addEventListener('click', (event) => {
    event.stopPropagation()
    if (place.taste) {
      const key = `${place.provider}:${place.externalPlaceId}`
      activeTastePlaceKey = activeTastePlaceKey === key ? null : key
      syncTastePreviews()
    }
    emit('selectNearbyPlace', place.provider, place.externalPlaceId)
  })

  return el
}

let tasteMarkers: MapboxMarker[] = []
let activeTastePlaceKey: string | null = null
let tastePreviewElements: Array<{ key: string; marker: HTMLElement; preview: HTMLElement }> = []
function syncTastePreviews() {
  tastePreviewElements.forEach(({ key, marker, preview }) => {
    const open = key === activeTastePlaceKey
    preview.hidden = !open
    marker.setAttribute('aria-expanded', String(open))
  })
}
function closeTastePreviews() { activeTastePlaceKey = null; syncTastePreviews() }
function clearTasteMarkers() { tasteMarkers.forEach(marker => marker.remove()); tasteMarkers = []; tastePreviewElements = [] }
function createTastePreviewElement(place: ItineraryMapNearbyPlace): HTMLElement {
  const preview = document.createElement('span')
  preview.className = 'map-taste-preview'
  const photo = document.createElement('span')
  photo.className = 'map-taste-preview-photo'
  if (place.image) {
    const image = document.createElement('img')
    image.src = place.image
    image.alt = `${place.title} 사진`
    photo.appendChild(image)
  } else {
    const placeholder = document.createElement('span')
    placeholder.className = 'material-symbols-rounded'
    placeholder.textContent = 'photo_camera'
    photo.appendChild(placeholder)
  }
  const title = document.createElement('strong')
  title.className = 'map-taste-preview-title'
  title.textContent = place.title
  preview.append(photo, title)
  for (const [reaction, iconName, label] of [
    ['SUPER_LIKE', 'star', '슈퍼라이크'],
    ['LIKE', 'favorite', '좋아요'],
  ] as const) {
    const members = place.reactions?.filter(member => member.reaction === reaction) ?? []
    if (!members.length) continue
    const row = document.createElement('span')
    row.className = `map-taste-preview-reaction is-${reaction.toLowerCase()}`
    const icon = document.createElement('span')
    icon.className = 'material-symbols-rounded'
    icon.textContent = iconName
    icon.setAttribute('aria-hidden', 'true')
    const text = document.createElement('span')
    text.textContent = `${label} ${members.length}명`
    const avatars = document.createElement('span')
    avatars.className = 'map-taste-preview-avatars'
    for (const member of members) {
      const avatar = document.createElement('span')
      avatar.className = 'map-taste-preview-avatar'
      avatar.title = `${member.displayName} · ${label}`
      if (member.profileImageUrl) {
        const image = document.createElement('img')
        image.src = member.profileImageUrl
        image.alt = member.displayName
        avatar.appendChild(image)
      } else {
        avatar.textContent = member.displayName.slice(0, 1) || '?'
        avatar.setAttribute('aria-label', member.displayName)
      }
      avatars.appendChild(avatar)
    }
    row.append(icon, text, avatars)
    preview.appendChild(row)
  }
  return preview
}
function renderTasteMarkers() {
  clearTasteMarkers()
  if (!map || !mapboxgl || !styleReady) return
  if (activeTastePlaceKey && !props.tastePlaces.some(place => `${place.provider}:${place.externalPlaceId}` === activeTastePlaceKey)) activeTastePlaceKey = null
  const groups: { x: number; y: number; places: ItineraryMapNearbyPlace[] }[] = []
  for (const place of props.tastePlaces) {
    const point = map.project([place.lng, place.lat])
    const group = groups.find(g => Math.hypot(g.x - point.x, g.y - point.y) < 48)
    if (group) group.places.push(place)
    else groups.push({ x: point.x, y: point.y, places: [place] })
  }
  for (const group of groups) {
    const first = group.places[0]
    let element: HTMLElement
    if (group.places.length === 1) element = createNearbyMarkerElement(first)
    else {
      const details = document.createElement('details')
      details.className = 'map-taste-cluster'
      const summary = document.createElement('summary')
      const stars = group.places.filter(place => place.taste === 'star' || place.taste === 'both').length
      const favorites = group.places.filter(place => place.taste === 'favorite' || place.taste === 'both').length
      for (const [symbol, total] of [['favorite', favorites], ['star', stars]] as const) {
        if (!total) continue
        const badge = document.createElement('span')
        badge.className = `map-taste-cluster-count is-${symbol}`
        const icon = document.createElement('span')
        icon.className = 'material-symbols-rounded'
        icon.textContent = symbol
        icon.setAttribute('aria-hidden', 'true')
        const count = document.createElement('span')
        count.textContent = String(total)
        badge.append(icon, count)
        summary.appendChild(badge)
      }
      summary.setAttribute('aria-label', `좋아요 ${favorites}개, 슈퍼라이크 ${stars}개 장소`)
      const list = document.createElement('div')
      list.className = 'map-taste-cluster-list'
      group.places.forEach(place => list.appendChild(createNearbyMarkerElement(place)))
      details.append(summary, list)
      details.addEventListener('click', e => e.stopPropagation())
      element = details
    }
    tasteMarkers.push(new mapboxgl.Marker({ element, anchor: 'bottom', offset: [0, -6] })
      .setLngLat([first.lng, first.lat]).addTo(map))
  }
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
  markers = []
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

function renderStops() {
  if (!map || !mapboxgl || !styleReady) return
  const mapbox = mapboxgl
  clearMapContent()

  if (props.cardDisplay !== 'hidden') {
    props.stops.forEach((stop) => {
      markers.push(new mapbox.Marker({ element: createMarkerElement(stop), anchor: 'bottom', offset: [0, -10] })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map!))
    })
  }

  // 추천 마커가 서로 겹치지 않도록, 이미 놓인 마커와 화면상 가까우면(라벨 pill 폭 고려) 건너뛴다.
  const placedNearbyPoints: { x: number; y: number }[] = []
  props.nearbyPlaces.forEach((place) => {
    if (!Number.isFinite(place.lng) || !Number.isFinite(place.lat)) return
    const point = map!.project([place.lng, place.lat])
    if (placedNearbyPoints.some((placed) => Math.hypot(placed.x - point.x, placed.y - point.y) < 104)) return
    placedNearbyPoints.push({ x: point.x, y: point.y })
    markers.push(new mapbox.Marker({ element: createNearbyMarkerElement(place), anchor: 'bottom', offset: [0, -6] })
      .setLngLat([place.lng, place.lat])
      .addTo(map!))
  })

  if (props.previewPlace) {
    markers.push(new mapbox.Marker({
      element: createPreviewPlaceMarkerElement(props.previewPlace, true),
      anchor: 'bottom',
      offset: [0, -18],
    })
      .setLngLat([props.previewPlace.lng, props.previewPlace.lat])
      .addTo(map!))
  }

  // 리스트에서 마우스를 올린 추천 장소를 지도에서 강조한다. 지도를 이동시키지 않는다(hover마다 튀지 않도록).
  const samePlace = props.previewPlace && props.highlightPlace
    && props.previewPlace.provider === props.highlightPlace.provider
    && props.previewPlace.externalPlaceId === props.highlightPlace.externalPlaceId
  if (!samePlace && props.highlightPlace && Number.isFinite(props.highlightPlace.lng) && Number.isFinite(props.highlightPlace.lat)) {
    markers.push(new mapbox.Marker({
      element: createPreviewPlaceMarkerElement(props.highlightPlace),
      anchor: 'bottom',
      offset: [0, -18],
    })
      .setLngLat([props.highlightPlace.lng, props.highlightPlace.lat])
      .addTo(map!))
  }

  renderRoutes()
  fitToStopsIfNeeded(mapbox)
  focusPreviewPlace()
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
    createdMap.on('move', updateDrawingProjection)
    createdMap.on('dragstart', () => emit('mapDragStart'))
    createdMap.on('resize', updateDrawingProjection)
    createdMap.on('mousemove', (event) => emit('cursorMove', { lng: event.lngLat.lng, lat: event.lngLat.lat }))
    createdMap.on('mouseleave', () => emit('cursorLeave'))
    createdMap.on('click', () => {
      closeTastePreviews()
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

/* Keep selected artwork and its controls above nearby photo pins. */
.itinerary-map :deep(.map-pin-card:hover) { z-index: 21 !important; }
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
.itinerary-map :deep(.mapboxgl-marker.map-taste-cluster[open]) { z-index:9; }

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
