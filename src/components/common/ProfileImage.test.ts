import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import ProfileImage from './ProfileImage.vue'

it('사진이 없으면 이름 첫 글자를 보여준다', () => {
  const wrapper = mount(ProfileImage, { props: { name: '민지' } })
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.text()).toBe('민')
})

it('사진을 불러오지 못하면 첫 글자로 바꾸고, 새 사진이 오면 다시 시도한다', async () => {
  const wrapper = mount(ProfileImage, { props: { name: '민지', src: '/a.png', alt: '민지 프로필 사진' } })
  await wrapper.get('img').trigger('error')
  expect(wrapper.text()).toBe('민')
  expect(wrapper.attributes('aria-label')).toBe('민지 프로필 사진')
  await wrapper.setProps({ src: '/b.png' })
  expect(wrapper.get('img').attributes('src')).toBe('/b.png')
})
