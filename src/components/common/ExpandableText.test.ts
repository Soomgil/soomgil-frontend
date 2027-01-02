import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ExpandableText from './ExpandableText.vue'

function sizes(full: number, shown: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(full)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(shown)
}
afterEach(() => vi.restoreAllMocks())

describe('ExpandableText', () => {
  it('잘린 글은 더보기로 펼치고 접기로 되돌린다', async () => {
    sizes(400, 135)
    const wrapper = mount(ExpandableText, { props: { text: '긴 이야기' } })
    await nextTick()
    const button = wrapper.get('button')
    expect(button.text()).toContain('더보기')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('p').classes()).toContain('clamped')

    await button.trigger('click')
    expect(button.text()).toContain('접기')
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('p').classes()).not.toContain('clamped')

    await button.trigger('click')
    expect(wrapper.get('p').classes()).toContain('clamped')
  })

  it('다 보이는 짧은 글에는 버튼을 두지 않는다', async () => {
    sizes(54, 54)
    const wrapper = mount(ExpandableText, { props: { text: '짧은 이야기' } })
    await nextTick()
    expect(wrapper.find('button').exists()).toBe(false)
  })
})
