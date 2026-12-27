import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SheetHandle from './SheetHandle.vue'

function drag(expanded: boolean, from: number, to: number) {
  const wrapper = mount(SheetHandle, { props: { expanded, label: '일정 패널' } })
  const fire = (type: string, clientY: number) =>
    wrapper.element.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }))
  fire('pointerdown', from)
  fire('pointermove', to)
  fire('pointerup', to)
  fire('click', to)
  return wrapper
}

describe('SheetHandle', () => {
  it('누르면 넓히고, 넓은 상태에서는 줄인다', async () => {
    const wrapper = mount(SheetHandle, { props: { expanded: false, label: '일정 패널' } })
    expect(wrapper.attributes('aria-label')).toBe('일정 패널 넓히기')
    await wrapper.trigger('click')
    expect(wrapper.emitted('update:expanded')).toEqual([[true]])
    await wrapper.setProps({ expanded: true })
    expect(wrapper.attributes('aria-label')).toBe('일정 패널 줄이기')
    await wrapper.trigger('click')
    expect(wrapper.emitted('update:expanded')).toEqual([[true], [false]])
  })

  it('위로 끌면 한 번만 넓힌다', () => {
    expect(drag(false, 400, 300).emitted('update:expanded')).toEqual([[true]])
  })

  it('아래로 끌면 넓은 패널은 줄이고 기본 패널은 닫는다', () => {
    const wide = drag(true, 100, 200)
    expect(wide.emitted('update:expanded')).toEqual([[false]])
    expect(wide.emitted('close')).toBeUndefined()
    const normal = drag(false, 400, 500)
    expect(normal.emitted('close')).toHaveLength(1)
    expect(normal.emitted('update:expanded')).toBeUndefined()
  })

  it('조금만 움직이면 높이를 바꾸지 않는다', () => {
    const wrapper = drag(false, 400, 385)
    expect(wrapper.emitted('update:expanded')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
  })
})
