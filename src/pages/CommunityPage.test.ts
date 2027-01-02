import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ getPosts: vi.fn(), getPost: vi.fn(), getComments: vi.fn(), createComment: vi.fn(), rotateShareToken: vi.fn(), push: vi.fn(), query: {} as Record<string, string> }))
vi.mock('@/api/community.api', () => ({ communityApi: mocks }))
vi.mock('@/api/user.api', () => ({ userApi: { getUserProfile: vi.fn() } }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: mocks.query, fullPath: '/community' }), useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ user: null, isAuthenticated: false }) }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn() }) }))
import CommunityPage from './CommunityPage.vue'
const stubs = { Teleport: true, AppShell: { template: '<main><slot /></main>' }, PopularStoryCarousel: true, StoryWriteModal: true }
describe('최근 여행기 보기 전환', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.query = {}
    mocks.getPosts.mockResolvedValue({ items: ['부산의 파도', '제주의 바람'].map((title, i) => ({ id: `${i}`, title, summary: '천천히 걷는 여행', publishedAt: '2026-09-17T00:00:00Z', publishedBy: null, hashtags: [], likeCount: 2, commentCount: 1 })) })
  })
  it('상세에서 답글을 등록하면 대화와 목록의 댓글 수를 함께 갱신한다', async () => {
    const original = { id:'a', depth:0, content:'추천해요', createdAt:'2026-09-17T00:00:00Z', author:null }
    mocks.getPost.mockResolvedValueOnce({ id:'0', title:'부산의 파도', commentCount:1, snapshot:{ days:[] }, media:[], hashtags:['#부산여행'] })
    mocks.getComments.mockResolvedValueOnce({ items:[original] })
    mocks.createComment.mockResolvedValueOnce({ ...original, id:'b', depth:1, parentCommentId:'a', content:'고마워요' })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.get('.story-tile').trigger('click')
    await flushPromises()
    expect(wrapper.get('.reader-tags').text()).toBe('#부산여행')
    await wrapper.get('.note-meta button').trigger('click')
    await wrapper.get('[aria-label="답글 작성"]').setValue('고마워요')
    await wrapper.get('.write-note').trigger('submit')
    await flushPromises()
    expect(mocks.createComment).toHaveBeenCalledWith('0','고마워요','a')
    expect(wrapper.get('.reader-note.nested').text()).toContain('고마워요')
    expect(wrapper.get('.notes h3 b').text()).toBe('2')
    await wrapper.get('.reader-bar [aria-label="닫기"]').trigger('click')
    expect(wrapper.get('.story-tile-footer').text()).toContain('댓글2')
    wrapper.unmount()
  })

  it('공유받은 여행기가 최근 목록에 없어도 링크로 연다', async () => {
    mocks.query = { story: 'old-story', share: 'raw-token' }
    mocks.getPost.mockResolvedValueOnce({ id:'old-story', title:'오래된 여행기', visibility:'UNLISTED', commentCount:0, snapshot:{ days:[] }, media:[], hashtags:[] })
    mocks.getComments.mockResolvedValueOnce({ items:[] })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    expect(mocks.getPost).toHaveBeenCalledWith('old-story', 'raw-token')
    expect(wrapper.get('.story-detail-panel').text()).toContain('오래된 여행기')
    expect(wrapper.get('.story-detail-panel').text()).not.toMatch(/\d+ \/ \d+/)
    wrapper.unmount()
  })

  it('공개 여행기는 작성자가 아니어도 바로 열리는 링크를 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    mocks.query = { story: '0' }
    mocks.getPost.mockResolvedValueOnce({ id:'0', title:'부산의 파도', visibility:'PUBLIC', commentCount:0, snapshot:{ days:[] }, media:[], hashtags:[] })
    mocks.getComments.mockResolvedValueOnce({ items:[] })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.findAll('.story-like-button').find(b => b.text().includes('공유'))!.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/community?story=0`)
    expect(mocks.rotateShareToken).not.toHaveBeenCalled()
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  it('검색창 왼쪽에서 여행기 작성을 시작하고 로그인 후 돌아온다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    expect(wrapper.find('.story-hero').exists()).toBe(false)
    expect(wrapper.get('#latest-stories .story-search-controls input').attributes('type')).toBe('search')
    await wrapper.get('.story-search-controls .story-compose').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({ name: 'Login', query: { redirect: '/community' } })
    wrapper.unmount()
  })

  it('실제 해시태그를 검색과 함께 적용하고 전체로 해제한다', async () => {
    mocks.getPosts.mockResolvedValueOnce({ items: ['부산', '제주', '서울'].map((title,i) => ({
      id:String(i), title, hashtags:[['#바다','바다','도시'][i]], publishedAt:'2026-09-17T00:00:00Z',
    })) })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    expect(wrapper.find('.story-topics + .story-search-controls').exists()).toBe(true)
    const filters = wrapper.findAll('.story-topics button')
    expect(filters.map(b => b.text())).toEqual(['전체','#바다','#도시'])
    await filters[1]!.trigger('click')
    expect(wrapper.findAll('.story-tile')).toHaveLength(2)
    await wrapper.get('[aria-label="여행기 검색"]').setValue('서울')
    expect(wrapper.findAll('.story-tile')).toHaveLength(0)
    await filters[0]!.trigger('click')
    expect(wrapper.findAll('.story-tile')).toHaveLength(1)
    await filters[1]!.trigger('click')
    await wrapper.get('.community-empty button').trigger('click')
    expect(wrapper.findAll('.story-tile')).toHaveLength(3)
    expect(wrapper.get('.story-tile time').attributes('datetime')).toBe('2026-09-17T00:00:00Z')
    wrapper.unmount()
  })
  it('검색 범위 안에서만 좋아요와 댓글 순으로 정렬한다', async () => {
    mocks.getPosts.mockResolvedValueOnce({ items: ['부산 바다', '부산 카페', '제주'].map((title, i) => ({
      id: String(i), title, hashtags: [], publishedAt: '2026-09-17T00:00:00Z',
      likeCount: i, commentCount: i === 0 ? 2 : i,
    })) })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.get('[aria-label="여행기 검색"]').setValue('부산')
    const sort = wrapper.get('[aria-label="여행기 정렬"]')
    await sort.setValue('likes')
    expect(wrapper.findAll('.story-tile')).toHaveLength(2)
    expect(wrapper.find('.story-results b').exists()).toBe(false)
    expect(wrapper.get('.story-tile-title').text()).toBe('부산 카페')
    await sort.setValue('comments')
    expect(wrapper.get('.story-tile-title').text()).toBe('부산 바다')
    expect(mocks.getPosts).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('그리드에서 서버 재요청 없이 검색 결과를 표시한다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    expect(wrapper.find('.story-view-toggle').exists()).toBe(false)
    await wrapper.get('[aria-label="여행기 검색"]').setValue('부산')


    expect(wrapper.findAll('[data-stories-list] .story-tile')).toHaveLength(1)
    expect(wrapper.get('[data-stories-list]').text()).toContain('부산의 파도')
    expect(mocks.getPosts).toHaveBeenCalledTimes(1)


    wrapper.unmount()
  })
  it('keeps eight posts per page at every breakpoint', async () => {
    mocks.getPosts.mockResolvedValue({items:Array.from({length:12},(_,i)=>({id:String(i),title:'여행 '+i,hashtags:[],likeCount:0,commentCount:0,publishedAt:'2026-09-17T00:00:00Z'}))})
    const oldWidth=window.innerWidth
    Object.defineProperty(window,'innerWidth',{value:1440,writable:true,configurable:true})
    const wrapper=mount(CommunityPage,{global:{stubs}})
    await flushPromises()
    expect(wrapper.findAll('[data-stories-list] .story-tile')).toHaveLength(8)
    window.innerWidth=900;window.dispatchEvent(new Event('resize'));await flushPromises()
    expect(wrapper.findAll('[data-stories-list] .story-tile')).toHaveLength(8)
    window.innerWidth=390;window.dispatchEvent(new Event('resize'));await flushPromises()
    expect(wrapper.findAll('[data-stories-list] .story-tile')).toHaveLength(8)

    expect(wrapper.findAll('[data-stories-list] .story-tile')).toHaveLength(8)
    wrapper.unmount();window.innerWidth=oldWidth
  })

})
