import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import LandingPage from './LandingPage.vue'

vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ isAuthenticated: false }) }))

afterEach(() => { vi.unstubAllGlobals() })

it('opens the film album as the guest landing screen', () => {
  vi.stubGlobal('Image', function () { return Object.assign(document.createElement('img'), { decode: async () => {} }) })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const wrapper = mount(LandingPage, {
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  expect(wrapper.find('.film').exists()).toBe(true)
  // 첫 장면에는 친구들이 지도에서 함께 고르는 실제 여행방 화면이 있고, 사진처럼 눌러 크게 볼 수 있다.
  const screens = wrapper.findAll('.film-print.screen')
  expect(screens).toHaveLength(1)
  const screen = wrapper.findAll('.film')[0]!.get('.film-print.screen')
  expect(screen.attributes('aria-label')).toBe('친구들과 지도에서 여행지를 고르는 화면 크게 보기')
  expect(screen.get('img').attributes('src')).toContain('room-map')
  expect(screen.get('source').attributes('srcset')).toContain('room-map-phone')
  // 마지막 필름 띠에는 사진만 감는다.
  expect(wrapper.find('.reel img').exists()).toBe(false)
  expect(wrapper.get('.start-trip').text()).toContain('숨길 시작하기')
  expect(wrapper.get('.start-trip').attributes('href')).toBe('/login')
  wrapper.unmount()
})

it('enlarges the trip room screen like the other prints', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const showModal = vi.fn()
  HTMLDialogElement.prototype.showModal = showModal
  const wrapper = mount(LandingPage, {
    global: { stubs: { Teleport: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  await wrapper.get('.film-print.screen').trigger('click')
  expect(showModal).toHaveBeenCalledOnce()
  expect(wrapper.get('.negative .exposure.screen img').attributes('src')).toContain('room-map')
  await wrapper.get('.film-print:not(.screen)').trigger('click')
  expect(wrapper.find('.negative .exposure.screen').exists()).toBe(false)
  wrapper.unmount()
})
