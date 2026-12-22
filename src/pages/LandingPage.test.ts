import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LandingPage from './LandingPage.vue'

const push = vi.hoisted(() => vi.fn())

vi.mock('vue-router', () => ({
  useRouter: () => ({ push, currentRoute: {value:{query:{}}} }),
}))

vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({isAuthenticated:false}) }))
vi.mock('@/components/layout/AppFooter.vue', () => ({
  default: { template: '<footer />' },
}))

describe('LandingPage', () => {
  beforeEach(() => {
    push.mockReset()
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      disconnect() {}
    })
  })

  it('shows a guest result before login and carries it into the login redirect', async () => {
    const wrapper = mount(LandingPage)
    const dialog = wrapper.get('dialog').element as HTMLDialogElement
    dialog.showModal = vi.fn()
    await wrapper.get('.intro .pill').trigger('click')
    expect(dialog.showModal).toHaveBeenCalled()
    const photos = wrapper.findAll('.travel-choice')
    for (const i of [3, 7, 10, 12]) await photos[i]!.trigger('click')
    await wrapper.get('.travel-result').trigger('click')
    expect(wrapper.get('dialog h2').text()).toBe('한입 토끼')
    expect(push).not.toHaveBeenCalled()
    await wrapper.get('dialog .pill').trigger('click')
    expect(push).toHaveBeenCalledWith({path:'/login',query:{redirect:'/?travelResult=BITE'}})
    await wrapper.get('button.landing-button--light').trigger('click')
    expect(push).toHaveBeenLastCalledWith('/login')
    wrapper.unmount()
  })
})
