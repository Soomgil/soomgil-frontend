<script setup lang="ts">
import { computed, ref } from 'vue'
import { defaultMapObjectTransform, projectMapObject, type ScreenPoint } from './mapObjectGeometry'
import { isSticky, paperColor } from './stickyNotes'
import { stickerHref } from './mapStickerCatalog'
import type { LngLat } from '@/types/geo'
import type { MapDrawing, MapObjectTransform } from '@/types/itinerary'

export interface MapObjectLockView {
  drawingId: string
  userId: string
  clientId: string
  expiresAt: string
}

export interface MapCursorView {
  clientId: string
  userId: string
  displayName: string
  color: string
  coordinate: LngLat
}

type EditMode = 'drag' | 'resize' | 'rotate'

const props = defineProps<{
  objects: MapDrawing[]
  imageUrls: Record<string, string>
  previewTransforms: Record<string, MapObjectTransform>
  locks: Record<string, MapObjectLockView>
  cursors: MapCursorView[]
  currentClientId: string | null
  selectedId: string | null
  selectedStroke?: LngLat[]
  canDelete?: boolean
  deleting?: boolean
  placementMode: boolean
  projectionRevision: number
  project: (coordinate: LngLat) => ScreenPoint | null
  unproject: (point: ScreenPoint) => LngLat | null
}>()

const emit = defineEmits<{
  readNote: [id: string]
  select: [drawingId: string | null]
  remove: []
  place: [transform: MapObjectTransform]
  editStart: [drawingId: string]
  editEnd: [drawingId: string]
  preview: [drawingId: string, transform: MapObjectTransform]
  change: [drawingId: string, transform: MapObjectTransform]
}>()

const surface = ref<SVGSVGElement | null>(null)
const draftTransforms = ref<Record<string, MapObjectTransform>>({})
let active: {
  pointerId: number
  drawingId: string
  mode: EditMode
  moved: boolean
  startPoint: ScreenPoint
  startTransform: MapObjectTransform
  startAngle: number
  startDistance: number
} | null = null

function validTransform(drawing: MapDrawing): MapObjectTransform | null {
  const value = draftTransforms.value[drawing.id] ?? props.previewTransforms[drawing.id] ?? drawing.transform
  if (!value
    || !Number.isFinite(value.centerLng) || !Number.isFinite(value.centerLat)
    || !Number.isFinite(value.widthMeters) || value.widthMeters <= 0
    || !Number.isFinite(value.heightMeters) || value.heightMeters <= 0
    || !Number.isFinite(value.rotationDeg)) return null
  return value
}

const projectedObjects = computed(() => {
  void props.projectionRevision
  return props.objects.flatMap((drawing) => {
    const transform = validTransform(drawing)
    if (!transform) return []
    const projected = projectMapObject(transform, props.project)
    if (!projected) return []
    return [{ drawing, transform, projected }]
  })
})

const selectedSticky = computed(() => props.objects.some(item => item.id === props.selectedId && isSticky(item)))
const deletePosition = computed(() => {
  void props.projectionRevision
  if (!props.canDelete || !props.selectedId || isLockedByOther(props.selectedId)) return null
  const object = projectedObjects.value.find(item => item.drawing.id === props.selectedId)
  const points = object?.projected.corners ?? props.selectedStroke?.map(props.project).filter((p): p is ScreenPoint => !!p)
  if (!points?.length) return null
  let top = Infinity, left = Infinity, right = -Infinity
  for (const point of points) {
    top = Math.min(top, point.y)
    left = Math.min(left, point.x)
    right = Math.max(right, point.x)
  }
  const handle = object?.projected.rotationHandle
  const x = (left + right) / 2
  const y = Math.min(top - 10, handle ? handle.y - 11 : top)
  const bounds = surface.value
  if (bounds?.clientHeight && (points.every(point => point.y < 0) || top > bounds.clientHeight
    || right < 0 || left > bounds.clientWidth)) return null
  return {
    left: `clamp(24px, ${x}px, 100% - 24px)`,
    top: `max(6px, ${y - 40}px)`,
  }
})

const projectedCursors = computed(() => {
  void props.projectionRevision
  return props.cursors.flatMap((cursor) => {
    const point = props.project(cursor.coordinate)
    return point ? [{ ...cursor, point }] : []
  })
})

function matrix(value: [number, number, number, number, number, number]) {
  return `matrix(${value.join(' ')})`
}

function localPoint(event: Pick<PointerEvent, 'clientX' | 'clientY'>): ScreenPoint | null {
  if (!surface.value) return null
  const bounds = surface.value.getBoundingClientRect()
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
}

function isLockedByOther(drawingId: string) {
  const lock = props.locks[drawingId]
  return Boolean(lock && lock.clientId !== props.currentClientId)
}

function placeObject(event: PointerEvent) {
  if (!props.placementMode || event.button !== 0 || event.target !== surface.value) return
  const point = localPoint(event)
  const transform = point ? defaultMapObjectTransform(point, props.unproject) : null
  if (!transform) return
  event.preventDefault()
  emit('place', transform)
}

function startEdit(event: PointerEvent, drawingId: string, mode: EditMode) {
  if (event.button !== 0 || isLockedByOther(drawingId)) return
  const point = localPoint(event)
  const object = projectedObjects.value.find((candidate) => candidate.drawing.id === drawingId)
  if (!point || !object) return
  event.preventDefault()
  event.stopPropagation()
  const center = object.projected.center
  active = {
    pointerId: event.pointerId,
    drawingId,
    mode,
    moved: false,
    startPoint: point,
    startTransform: { ...object.transform },
    startAngle: Math.atan2(point.y - center.y, point.x - center.x),
    startDistance: Math.max(1, Math.hypot(point.x - center.x, point.y - center.y)),
  }
  surface.value?.setPointerCapture?.(event.pointerId)
  emit('select', drawingId)
}

function moveEdit(event: PointerEvent) {
  if (!active || event.pointerId !== active.pointerId) return
  const point = localPoint(event)
  if (!point) return
  if (!active.moved) {
    if (Math.hypot(point.x - active.startPoint.x, point.y - active.startPoint.y) < 3) return
    active.moved = true
    emit('editStart', active.drawingId)
  }
  const current = { ...active.startTransform }
  const projected = projectedObjects.value.find((candidate) => candidate.drawing.id === active!.drawingId)?.projected
  if (!projected) return
  if (active.mode === 'drag') {
    const startCoordinate = props.unproject(active.startPoint)
    const currentCoordinate = props.unproject(point)
    if (!startCoordinate || !currentCoordinate) return
    current.centerLng += currentCoordinate.lng - startCoordinate.lng
    current.centerLat += currentCoordinate.lat - startCoordinate.lat
  } else if (active.mode === 'resize') {
    const ratio = Math.max(0.0001, Math.hypot(point.x - projected.center.x, point.y - projected.center.y) / active.startDistance)
    current.widthMeters *= ratio
    current.heightMeters *= ratio
  } else {
    const angle = Math.atan2(point.y - projected.center.y, point.x - projected.center.x)
    current.rotationDeg += (angle - active.startAngle) * 180 / Math.PI
  }
  draftTransforms.value = { ...draftTransforms.value, [active.drawingId]: current }
  emit('preview', active.drawingId, current)
}

function finishEdit(event: PointerEvent) {
  if (!active || event.pointerId !== active.pointerId) return
  moveEdit(event)
  const editing = active
  const transform = draftTransforms.value[editing.drawingId] ?? editing.startTransform
  active = null
  if (surface.value?.hasPointerCapture?.(event.pointerId)) surface.value.releasePointerCapture(event.pointerId)
  if (editing.moved) emit('change', editing.drawingId, transform)
}

function cancelEdit(event: PointerEvent) {
  if (!active || event.pointerId !== active.pointerId) return
  const editing = active
  const next = { ...draftTransforms.value }
  delete next[editing.drawingId]
  draftTransforms.value = next
  active = null
  if (editing.moved) emit('editEnd', editing.drawingId)
}
</script>

<template>
  <svg
    ref="surface"
    class="map-object-overlay"
    :class="{ 'is-placing': placementMode }"
    aria-label="지도 스티커와 이미지 레이어"
    @pointerdown="placeObject"
    @pointermove="moveEdit"
    @pointerup="finishEdit"
    @pointercancel="cancelEdit"
  >
    <g
      v-for="item in projectedObjects"
      :key="item.drawing.id"
      class="map-object"
      :class="{
        'is-selected': selectedId === item.drawing.id,
        'is-locked': isLockedByOther(item.drawing.id),
      }"
    >
      <g :transform="matrix(item.projected.matrix)" @pointerdown="startEdit($event, item.drawing.id, 'drag')">
        <rect class="map-object-hitbox" x="-.5" y="-.5" width="1" height="1" rx=".08" />
        <g v-if="isSticky(item.drawing)" pointer-events="none" transform="scale(.005)">
          <rect x="-100" y="-100" width="200" height="200" rx="10" :fill="paperColor(item.drawing.style?.paper)" />
          <rect x="-34" y="-107" width="68" height="19" rx="2" fill="#fff" opacity=".75" />
          <foreignObject x="-86" y="-77" width="172" height="165">
            <div class="pin-note-text" :class="{ dense: (item.drawing.label?.length ?? 0) > 60 }">{{ item.drawing.label }}</div>
          </foreignObject>
        </g>
        <image
          v-else-if="item.drawing.drawingType === 'STICKER' && item.drawing.stickerCode"
          class="map-object-sticker"
          x="-.5"
          y="-.5"
          width="1"
          height="1"
          preserveAspectRatio="xMidYMid meet"
          :href="stickerHref(item.drawing.stickerCode, item.drawing.style?.travelStickerVersion !== 2) ?? undefined"
        />
        <image
          v-else-if="item.drawing.drawingType === 'IMAGE' && item.drawing.mediaFileId && imageUrls[item.drawing.mediaFileId]"
          class="map-object-image"
          x="-.5"
          y="-.5"
          width="1"
          height="1"
          preserveAspectRatio="xMidYMid slice"
          :href="imageUrls[item.drawing.mediaFileId]"
        />
        <rect v-else class="map-object-placeholder" x="-.5" y="-.5" width="1" height="1" />
        <rect v-if="isLockedByOther(item.drawing.id)" class="map-object-lock-mask" x="-.5" y="-.5" width="1" height="1" />
      </g>

      <template v-if="selectedId === item.drawing.id && !isLockedByOther(item.drawing.id)">
        <polygon class="map-object-selection" :points="item.projected.corners.map(point => `${point.x},${point.y}`).join(' ')" />
        <circle
          v-for="(corner, index) in item.projected.corners"
          :key="index"
          class="map-object-handle"
          :cx="corner.x"
          :cy="corner.y"
          r="7"
          @pointerdown="startEdit($event, item.drawing.id, 'resize')"
        />
        <line
          class="map-object-rotation-line"
          :x1="item.projected.center.x"
          :y1="item.projected.center.y"
          :x2="item.projected.rotationHandle.x"
          :y2="item.projected.rotationHandle.y"
        />
        <circle
          class="map-object-rotation-handle"
          :cx="item.projected.rotationHandle.x"
          :cy="item.projected.rotationHandle.y"
          r="8"
          @pointerdown="startEdit($event, item.drawing.id, 'rotate')"
        />
      </template>
    </g>

    <g v-for="cursor in projectedCursors" :key="cursor.clientId" class="map-remote-cursor" :transform="`translate(${cursor.point.x} ${cursor.point.y})`">
      <path :fill="cursor.color" d="M0 0 2 24 8 17 14 27 19 24 13 14 22 12Z" />
      <text :x="12" :y="-6" :fill="cursor.color">{{ cursor.displayName }}</text>
    </g>
  </svg>
  <button v-if="selectedSticky && selectedId && deletePosition" class="map-selection-delete read-note"
    type="button" :style="deletePosition" aria-label="메모 전문 보기" @pointerdown.stop @click.stop="emit('readNote', selectedId)">
    <span class="material-symbols-rounded" aria-hidden="true">menu_book</span>
  </button>
  <button
    v-if="deletePosition"
    class="map-selection-delete"
    :style="deletePosition"
    type="button"
    :aria-label="selectedSticky ? '지도에서 메모 떼기' : '선택한 지도 그림 삭제'"
    :title="selectedSticky ? '지도에서 떼기' : '삭제'"
    :disabled="deleting"
    @pointerdown.stop
    @click.stop="emit('remove')"
  >
    <span class="material-symbols-rounded" aria-hidden="true">{{ selectedSticky ? 'location_off' : 'delete' }}</span>
  </button>
</template>

<style scoped>
.map-selection-delete {
  position: absolute;
  z-index: 30;
  transform: translateX(-50%);
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid #f8d6de;
  border-radius: 13px;
  background: #fff;
  box-shadow: 0 4px 14px #17355330;
  color: #db3154;
  cursor: pointer;
  pointer-events: auto;
}
.map-selection-delete span { font-size: 21px; font-variation-settings: 'FILL' 1; }
.map-selection-delete:is(:hover,:focus-visible) { background: #d82c50; color: white; }
.map-selection-delete:disabled { opacity: .6; cursor: wait; }

.map-object-overlay {
  height: 100%;
  inset: 0;
  pointer-events: none;
  position: absolute;
  touch-action: none;
  width: 100%;
  z-index: 4;
}

.map-object-overlay.is-placing {
  cursor: copy;
  pointer-events: auto;
}

.map-object,
.map-object-handle,
.map-object-rotation-handle {
  pointer-events: auto;
}

.map-object:not(.is-locked) {
  cursor: move;
}

.map-object.is-locked {
  cursor: not-allowed;
}

.map-object-hitbox {
  fill: transparent;
  pointer-events: all;
  stroke: transparent;
  stroke-width: 16;
  vector-effect: non-scaling-stroke;
}

.map-object-image {
  pointer-events: none;
}

.map-object-placeholder {
  fill: rgba(148, 163, 184, .45);
  stroke: #64748b;
  stroke-dasharray: 5 4;
  vector-effect: non-scaling-stroke;
}

.map-object-lock-mask {
  fill: rgba(15, 23, 42, .25);
  pointer-events: none;
}

.map-object-selection {
  fill: none;
  pointer-events: none;
  stroke: #2563eb;
  stroke-dasharray: 5 4;
  stroke-width: 2;
}

.map-object-handle,
.map-object-rotation-handle {
  fill: #fff;
  stroke: #2563eb;
  stroke-width: 2;
}

.map-object-handle { cursor: nwse-resize; }
.map-object-rotation-handle { cursor: grab; }
.map-object-rotation-line { pointer-events: none; stroke: #2563eb; stroke-width: 2; }

.map-remote-cursor {
  pointer-events: none;
}

.map-remote-cursor path {
  stroke: #fff;
  stroke-linejoin: round;
  stroke-width: 2;
}

.map-remote-cursor text {
  font-size: 12px;
  font-weight: 800;
  paint-order: stroke;
  stroke: #fff;
  stroke-width: 4px;
}

.pin-note-text{font:700 18px/1.3 system-ui;color:#263747;white-space:pre-line;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden}
.pin-note-text.dense{font-size:14px;-webkit-line-clamp:9}

.map-selection-delete.read-note { margin-left:-46px; color:#1668bd; border-color:#d8ebfe }
.map-selection-delete.read-note:hover { background:#e6f4ff }
</style>
