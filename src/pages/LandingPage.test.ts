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
  expect(wrapper.get('.start-trip').text()).toContain('숨길 시작하기')
  expect(wrapper.get('.start-trip').attributes('href')).toBe('/login')
  wrapper.unmount()
})
