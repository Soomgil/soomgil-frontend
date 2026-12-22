import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import MapDrawingOverlay from './MapDrawingOverlay.vue'

const project = ({ lng, lat }: { lng: number; lat: number }) => ({ x: lng, y: lat })
const unproject = ({ x, y }: { x: number; y: number }) => ({ lng: x, lat: y })

async function dispatchPointer(
  element: Element,
  type: string,
  options: MouseEventInit & {
    pointerId: number
    coalescedEvents?: Array<Pick<MouseEvent, 'clientX' | 'clientY'>>
  },
) {
  const event = new MouseEvent(type, options)
  Object.defineProperty(event, 'pointerId', { value: options.pointerId })
  if (options.coalescedEvents) {
    Object.defineProperty(event, 'getCoalescedEvents', { value: () => options.coalescedEvents })
  }
  element.dispatchEvent(event)
  await nextTick()
}

describe('MapDrawingOverlay', () => {
  it('selects a saved stroke only in cursor mode', async () => {
    const wrapper = mount(MapDrawingOverlay, { props: {
      drawings: [{ id: 'line', coordinates: [{ lng: 10, lat: 40 }, { lng: 45, lat: 90 }], color: '#000', width: 3 }],
      tool: 'cursor', color: '#000', width: 4, enabled: true, projectionRevision: 0, project, unproject,
    } })
    await wrapper.get('.stroke-hit').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['line']])
    await wrapper.setProps({ tool: 'pen' })
    expect(wrapper.find('.stroke-hit').exists()).toBe(false)
  })

  it('그리기 레이어가 포인터 위치와 이탈을 지도 커서 이벤트로 전달한다', async () => {
    const wrapper = mount(MapDrawingOverlay, { props: {
      drawings: [], tool: 'pen', color: '#000', width: 4, enabled: true,
      projectionRevision: 0, project, unproject,
    } })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 5, top: 10, right: 405, bottom: 310, width: 400, height: 300, x: 5, y: 10,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, clientX: 25, clientY: 40 })
    await dispatchPointer(surface.element, 'pointerleave', { pointerId: 1, clientX: 25, clientY: 40 })

    expect(wrapper.emitted('cursorMove')).toEqual([[{ lng: 20, lat: 30 }]])
    expect(wrapper.emitted('cursorLeave')).toHaveLength(1)
  })

  it('긴 획을 계속 그려도 확정한 앞부분의 SVG 노드와 경로를 변경하지 않는다', async () => {
    const wrapper = mount(MapDrawingOverlay, { props: {
      drawings: [], tool: 'pen', color: '#000', width: 4, enabled: true,
      projectionRevision: 0, project, unproject,
    } })
    const surface = wrapper.get('svg').element
    const samples = Array.from({ length: 4001 }, (_, index) => ({
      clientX: 300 + Math.cos(index / 17) * 200,
      clientY: 300 + Math.sin(index / 23) * 200,
    }))
    await dispatchPointer(surface, 'pointerdown', { pointerId: 1, ...samples[0]! })
    await dispatchPointer(surface, 'pointermove', {
      pointerId: 1, ...samples[1000]!, coalescedEvents: samples.slice(1, 1001),
    })
    const firstPaths = wrapper.findAll('.is-current').slice(0, -1)
      .map(path => ({ element: path.element, d: path.attributes('d') }))
    expect(firstPaths.length).toBeGreaterThan(0)
    await dispatchPointer(surface, 'pointermove', {
      pointerId: 1, ...samples.at(-1)!, coalescedEvents: samples.slice(1001),
    })
    firstPaths.forEach(({ element, d }, index) => {
      expect(wrapper.findAll('.is-current')[index]!.element).toBe(element)
      expect(element.getAttribute('d')).toBe(d)
    })
    await dispatchPointer(surface, 'pointercancel', { pointerId: 1 })
    expect(wrapper.findAll('.is-current')).toHaveLength(0)
    await dispatchPointer(surface, 'pointerdown', { pointerId: 2, clientX: 10, clientY: 20 })
    await dispatchPointer(surface, 'pointermove', { pointerId: 2, clientX: 20, clientY: 30 })
    expect(wrapper.findAll('.is-current')).toHaveLength(1)
    expect(wrapper.get('.is-current').attributes('d')).toMatch(/^M 10 20 /)
  })

  it('raw update 뒤 같은 coalesced 이동이 와도 이전 좌표로 되돌아가지 않는다', async () => {
    const wrapper = mount(MapDrawingOverlay, { props: {
      drawings: [], tool: 'pen', color: '#000', width: 4, enabled: true,
      projectionRevision: 0, project, unproject,
    } })
    const surface = wrapper.get('svg').element
    await dispatchPointer(surface, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 0 })
    const samples = [{ clientX: 10, clientY: 20 }, { clientX: 20, clientY: 0 }]
    for (const sample of samples) {
      await dispatchPointer(surface, 'pointerrawupdate', { pointerId: 1, ...sample })
    }
    await dispatchPointer(surface, 'pointermove', {
      pointerId: 1, clientX: 20, clientY: 0, coalescedEvents: samples,
    })
    await dispatchPointer(surface, 'pointerup', { pointerId: 1, clientX: 20, clientY: 0 })
    expect(wrapper.emitted('create')?.[0]?.[0]).toMatchObject({
      coordinates: [{ lng: 0, lat: 0 }, { lng: 10, lat: 20 }, { lng: 20, lat: 0 }],
    })
  })

  it('수천 개의 굴곡이 있는 긴 선을 저장해도 굴곡을 버리지 않는다', async () => {
    const wrapper = mount(MapDrawingOverlay, { props: {
      drawings: [], tool: 'pen', color: '#000', width: 4, enabled: true,
      projectionRevision: 0, project, unproject,
    } })
    const surface = wrapper.get('svg').element
    const samples = Array.from({ length: 2001 }, (_, index) => ({
      clientX: index * 2, clientY: index % 2 === 0 ? 0 : 20,
    }))
    await dispatchPointer(surface, 'pointerdown', { pointerId: 1, ...samples[0]! })
    await dispatchPointer(surface, 'pointermove', {
      pointerId: 1, ...samples.at(-1)!, coalescedEvents: samples.slice(1),
    })
    const livePaths = wrapper.findAll('.is-current').map(path => path.attributes('d'))
    await dispatchPointer(surface, 'pointerup', { pointerId: 1, ...samples.at(-1)! })
    const drawing = wrapper.emitted('create')![0]![0] as {
      coordinates: Array<{ lng: number; lat: number }>; color: string; width: number
    }
    expect(drawing.coordinates).toEqual(samples.map(p => ({ lng: p.clientX, lat: p.clientY })))
    await wrapper.setProps({ drawings: [{ id: 'saved', ...drawing }] })
    expect(wrapper.findAll('.map-drawing-stroke').map(path => path.attributes('d'))).toEqual(livePaths)
  })

  it('포인터 이동을 지도 좌표 stroke로 변환한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#ef4444',
        width: 6,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, clientX: 20, clientY: 30 })
    expect(wrapper.get('.is-current').element.tagName.toLowerCase()).toBe('path')
    expect(wrapper.get('.is-current').attributes('d')).toContain('C ')
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 30, clientY: 40 })

    expect(wrapper.emitted('create')).toEqual([{
      coordinates: [
        { lng: 10, lat: 20 },
        { lng: 20, lat: 30 },
        { lng: 30, lat: 40 },
      ],
      color: '#ef4444',
      width: 6,
    }].map((drawing) => [drawing]))
    const previews = wrapper.emitted('preview')?.map(([event]) => event as { previewId: string; sequence: number; phase: string }) ?? []
    expect(previews.map(({ phase }) => phase)).toEqual(['UPDATE', 'UPDATE', 'END'])
    expect(previews.map(({ sequence }) => sequence)).toEqual([1, 2, 3])
    expect(new Set(previews.map(({ previewId }) => previewId)).size).toBe(1)
  })

  it('지우개 드래그 경로에 닿은 stroke와 지도 오브젝트를 한 묶음으로 전달한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [
          {
            id: 'drawing-1',
            coordinates: [{ lng: 10, lat: 20 }, { lng: 30, lat: 40 }],
            color: '#1f2937',
            width: 4,
          },
          {
            id: 'drawing-2',
            coordinates: [{ lng: 50, lat: 60 }, { lng: 90, lat: 100 }],
            color: '#1f2937',
            width: 4,
          },
        ],
        objects: [{
          id: 'sticker-1',
          itineraryDayId: null,
          drawingType: 'STICKER',
          geometryFormat: 'GEOJSON',
          geometry: { type: 'Point', coordinates: [70, 80] },
          style: null,
          label: null,
          mediaFileId: null,
          stickerCode: 'HEART',
          transform: { centerLng: 70, centerLat: 80, widthMeters: 100, heightMeters: 100, rotationDeg: 0 },
          sortOrder: 0,
          version: 0,
        }],
        tool: 'eraser',
        color: '#1f2937',
        width: 4,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })

    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })
    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 5, clientY: 15 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, clientX: 55, clientY: 65 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 95, clientY: 105 })

    expect(wrapper.emitted('erase')).toEqual([[['drawing-1', 'drawing-2', 'sticker-1']]])
  })

  it('경로 연결 펜은 클릭한 지도 좌표를 routePoint로 전달한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'route-pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 12, clientY: 22 })

    expect(wrapper.emitted('routePoint')).toEqual([[{ lng: 12, lat: 22 }]])
    expect(wrapper.emitted('create')).toBeUndefined()
  })

  it('경로 연결 펜에서 드래그는 중간점으로 처리하지 않는다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'route-pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, clientX: 30, clientY: 40 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 30, clientY: 40 })

    expect(wrapper.emitted('routePoint')).toBeUndefined()
    expect(wrapper.emitted('create')).toBeUndefined()
  })

  it('그림 표시가 꺼진 경로 연결 펜에서는 저장된 그림을 숨기고 중간점 표시는 유지한다', () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [{
          id: 'drawing-1',
          coordinates: [{ lng: 10, lat: 20 }, { lng: 30, lat: 40 }],
          color: '#1f2937',
          width: 4,
        }],
        tool: 'route-pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        drawingsVisible: false,
        projectionRevision: 0,
        routeWaypoints: [{ lng: 12, lat: 22 }, { lng: 32, lat: 42 }],
        project,
        unproject,
      },
    })

    expect(wrapper.find('.map-drawing-stroke').exists()).toBe(false)
    expect(wrapper.find('.map-route-waypoint-line').exists()).toBe(true)
    expect(wrapper.findAll('.map-route-waypoint')).toHaveLength(2)
  })

  it('그리기 도구에서 우클릭 드래그는 stroke 대신 지도 이동 delta로 전달한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#ef4444',
        width: 6,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 2, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, button: 2, clientX: 25, clientY: 35 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, button: 2, clientX: 25, clientY: 35 })

    expect(wrapper.emitted('pan')).toEqual([[{ x: 15, y: 15 }]])
    expect(wrapper.emitted('create')).toBeUndefined()
    expect(wrapper.emitted('routePoint')).toBeUndefined()
  })

  it('경로 연결 펜에서도 우클릭 드래그는 중간점 대신 지도 이동 delta로 전달한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'route-pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 2, clientX: 30, clientY: 40 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, button: 2, clientX: 20, clientY: 50 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, button: 2, clientX: 20, clientY: 50 })

    expect(wrapper.emitted('pan')).toEqual([[{ x: -10, y: 10 }]])
    expect(wrapper.emitted('routePoint')).toBeUndefined()
    expect(wrapper.emitted('create')).toBeUndefined()
  })

  it('그리기 도구에서는 우클릭 컨텍스트 메뉴를 막는다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#ef4444',
        width: 6,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const event = new MouseEvent('contextmenu', { cancelable: true })

    wrapper.get('svg').element.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
  })

  it('자유 그리기는 빠른 포인터 이동의 coalesced sample까지 stroke에 반영한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointermove', {
      pointerId: 1,
      clientX: 50,
      clientY: 60,
      coalescedEvents: [
        { clientX: 20, clientY: 30 },
        { clientX: 35, clientY: 45 },
        { clientX: 50, clientY: 60 },
      ],
    })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 70, clientY: 80 })

    expect(wrapper.emitted('create')?.[0]?.[0]).toEqual(expect.objectContaining({
      coordinates: [
        { lng: 10, lat: 20 },
        { lng: 20, lat: 30 },
        { lng: 35, lat: 45 },
        { lng: 50, lat: 60 },
        { lng: 70, lat: 80 },
      ],
    }))
  })

  it('긴 자유곡선은 굴곡을 보존하며 저장 좌표 수를 제한한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#6d4aff',
        width: 5,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })
    const samples = Array.from({ length: 199 }, (_, index) => {
      const angle = Math.PI * (index + 1) / 200
      return { clientX: 200 + Math.cos(angle) * 100, clientY: 150 - Math.sin(angle) * 100 }
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 300, clientY: 150 })
    await dispatchPointer(surface.element, 'pointermove', {
      pointerId: 1,
      clientX: 100,
      clientY: 150,
      coalescedEvents: samples,
    })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 100, clientY: 150 })

    const created = wrapper.emitted('create')?.[0]?.[0] as { coordinates: Array<{ lng: number; lat: number }> }
    expect(created.coordinates.length).toBeLessThanOrEqual(100)
    expect(Math.min(...created.coordinates.map(point => point.lat))).toBeLessThan(51)
    expect(created.coordinates[0]).toEqual({ lng: 300, lat: 150 })
    expect(created.coordinates.at(-1)).toEqual({ lng: 100, lat: 150 })
    expect(wrapper.emitted('preview')?.at(-1)?.[0]).toEqual(expect.objectContaining({
      phase: 'END',
    }))
    const preview = wrapper.emitted('preview')!.at(-1)![0] as { coordinates: unknown[] }
    expect(preview.coordinates.length).toBeGreaterThan(created.coordinates.length)
  })

  it('포인터 캡처를 이미 잃은 경우에도 stroke를 정상 완료한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#ef4444',
        width: 6,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })
    const releasePointerCapture = vi.fn()
    Object.defineProperties(surface.element, {
      hasPointerCapture: { value: vi.fn(() => false), configurable: true },
      releasePointerCapture: { value: releasePointerCapture, configurable: true },
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 30, clientY: 40 })

    expect(releasePointerCapture).not.toHaveBeenCalled()
    expect(wrapper.emitted('create')).toHaveLength(1)
  })

  it('포인터 캡처가 사라져도 진행 중인 stroke를 완료한다', async () => {
    const wrapper = mount(MapDrawingOverlay, {
      props: {
        drawings: [],
        tool: 'pen',
        color: '#ef4444',
        width: 6,
        enabled: true,
        projectionRevision: 0,
        project,
        unproject,
      },
    })
    const surface = wrapper.get('svg')
    vi.spyOn(surface.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      toJSON: () => ({}),
    })

    await dispatchPointer(surface.element, 'pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    await dispatchPointer(surface.element, 'pointermove', { pointerId: 1, clientX: 20, clientY: 30 })
    expect(wrapper.find('.is-current').exists()).toBe(true)

    await dispatchPointer(surface.element, 'lostpointercapture', { pointerId: 1 })
    await dispatchPointer(surface.element, 'pointerup', { pointerId: 1, clientX: 30, clientY: 40 })

    expect(wrapper.find('.is-current').exists()).toBe(false)
    expect(wrapper.emitted('create')).toEqual([[
      {
        coordinates: [
          { lng: 10, lat: 20 },
          { lng: 20, lat: 30 },
        ],
        color: '#ef4444',
        width: 6,
      },
    ]])
    expect(wrapper.emitted('preview')?.at(-1)?.[0]).toEqual(expect.objectContaining({ phase: 'END' }))
  })
})
