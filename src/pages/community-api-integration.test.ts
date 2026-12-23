import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  back: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  communityApi: {
    getPosts: vi.fn(), getPost: vi.fn(), getComments: vi.fn(), createComment: vi.fn(),
    createPost: vi.fn(), updatePost: vi.fn(), deletePost: vi.fn(), deleteComment: vi.fn(),
    likePost: vi.fn(), unlikePost: vi.fn(), retrip: vi.fn(), rotateShareToken: vi.fn(),
    getReportReasons: vi.fn(), createReport: vi.fn(),
  },
  userApi: { getUserProfile: vi.fn() },
  mediaApi: { getRecordPhotos: vi.fn(), uploadFile: vi.fn(), delete: vi.fn() },
  tripApi: { getTrips: vi.fn() },
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push, back: mocks.back }),
  useRoute: () => ({ path: '/community', query: {}, params: {} }),
}))
vi.mock('@/api/community.api', () => ({ communityApi: mocks.communityApi }))
vi.mock('@/api/user.api', () => ({ userApi: mocks.userApi }))
vi.mock('@/api/media.api', () => ({ mediaApi: mocks.mediaApi }))
vi.mock('@/api/trip.api', () => ({ tripApi: mocks.tripApi }))
vi.mock('@/composables/useToast', () => ({ useToast: () => mocks.toast }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ user: null }) }))

import CommunityPage from './CommunityPage.vue'
import StoriesPage from './StoriesPage.vue'
vi.mock('@/api/http', () => ({ default: { get: async () => ({ data: await mocks.tripApi.getTrips() }) } }))
import StoryWriteModal from '@/components/community/StoryWriteModal.vue'
import StoryWritePage from './StoryWritePage.vue'

const page = {
  items: [{
    id: 'post-1', sourceTripId: 'trip-1', publishedBy: { id: 'user-1', displayName: '소윤', profileImageUrl: null },
    coverMedia: { id: 'media-1', servingUrl: 'https://cdn.example/story.jpg', publicUrl: null },
    visibility: 'PUBLIC', title: '서울 골목 여행', summary: '지하철로 다녀온 여행', hashtags: ['서울'],
    likeCount: 3, retripCount: 1, commentCount: 0, mediaCount: 1, likedByMe: false,
    moderationStatus: 'VISIBLE', publishedAt: '2026-06-22T00:00:00Z',
  }],
  page: { page: 0, size: 20, totalElements: 1, totalPages: 1, sort: [] },
}

const stubs = {
  teleport: true,
  AppShell: { template: '<div><slot /></div>' },
  AppHeader: true,
  StoryWriteModal: true,
}

describe('커뮤니티 API 화면 연동', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.communityApi.getPosts.mockResolvedValue(page)
    mocks.communityApi.getComments.mockResolvedValue({ items: [], page: page.page })
    mocks.communityApi.getPost.mockResolvedValue({
      ...page.items[0], snapshotVersion: 7, snapshot: { days: [], routes: [], authorDisplay: page.items[0].publishedBy },
      media: [page.items[0].coverMedia], shareToken: null, shareUrl: null, shareTokenCreatedAt: null, shareTokenRotatedAt: null,
    })
    mocks.userApi.getUserProfile.mockResolvedValue({ id: 'user-1', displayName: '소윤' })
    mocks.tripApi.getTrips.mockResolvedValue({
      items: [{ id: 'trip-1', title: '서울 여행', displayDestination: '서울', itineraryVersion: 7 }],
      page: page.page,
    })
    mocks.mediaApi.getRecordPhotos.mockResolvedValue({
      items: [{
        id: 'photo-1', tripId: 'trip-1', capturedAt: '2026-06-22T00:00:00Z',
        media: { id: 'media-1', servingUrl: 'https://cdn.example/photo.jpg', publicUrl: null },
      }],
      page: page.page,
    })
    mocks.communityApi.createPost.mockResolvedValue({ ...page.items[0], snapshotVersion: 7 })
    mocks.communityApi.likePost.mockResolvedValue({ postId: 'post-1', liked: true, likeCount: 4 })
    mocks.communityApi.unlikePost.mockResolvedValue({ postId: 'post-1', liked: false, likeCount: 3 })
  })

  it.each([
    ['CommunityPage', CommunityPage],
    ['StoriesPage', StoriesPage],
  ])('%s가 실제 목록 client 응답을 렌더링한다', async (_name, component) => {
    const wrapper = mount(component, { global: { stubs } })
    await flushPromises()

    expect(mocks.communityApi.getPosts).toHaveBeenCalledWith({ page: 0, size: 100 })
    expect(wrapper.text()).toContain('서울 골목 여행')
  })

  it('최신 여행기 통계를 인기 여행기와 같은 아이콘 및 문구로 표시한다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()

    const stats = wrapper.findAll('.story-tile-footer .story-tile-stat')
    expect(stats).toHaveLength(2)
    expect(stats[0].get('svg').attributes('data-kind')).toBe('like')
    expect(stats[0].text()).toMatch(/좋아요\s*3/)
    expect(stats[1].get('svg').attributes('data-kind')).toBe('comment')
    expect(stats[1].text()).toMatch(/댓글\s*0/)
  })

  it('CommunityPage에서 여행기 상세와 댓글을 API로 조회한다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.get('.story-tile').trigger('click')
    await flushPromises()

    expect(mocks.communityApi.getPost).toHaveBeenCalledWith('post-1')
    expect(mocks.communityApi.getComments).toHaveBeenCalledWith('post-1')
    expect(wrapper.find('.story-comment-button').exists()).toBe(false)
  })

  it('CommunityPage 상세 모달의 좋아요를 API에 반영한다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.get('.story-tile').trigger('click')
    await flushPromises()

    const likeButton = wrapper.get('.story-action-bar [aria-label="좋아요"]')
    expect(likeButton).toBeDefined()
    await likeButton!.trigger('click')
    await flushPromises()

    expect(mocks.communityApi.likePost).toHaveBeenCalledWith('post-1')
    expect(wrapper.get('.story-action-bar [aria-label="좋아요"]').text()).toContain('4')
  })

  it('publicUrl이 없는 미디어도 실제 servingUrl로 목록과 상세 사진을 보여준다', async () => {
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    expect(wrapper.findAll('.story-tile img').some((img) => img.attributes('src') === 'https://cdn.example/story.jpg')).toBe(true)
    await wrapper.get('.story-tile').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.story-overlay img').some((img) => img.attributes('src') === 'https://cdn.example/story.jpg')).toBe(true)
  })

  it('대댓글을 부모 댓글과 구분해 들여쓰기와 대상 이름으로 표시한다', async () => {
    mocks.communityApi.getComments.mockResolvedValueOnce({
      items: [
        { id: 'comment-1', postId: 'post-1', parentCommentId: null, depth: 0, author: { id: 'user-2', displayName: '민지', profileImageUrl: null }, content: '좋은 여행기예요', moderationStatus: 'VISIBLE', createdAt: '2026-06-22T00:00:00Z' },
        { id: 'reply-1', postId: 'post-1', parentCommentId: 'comment-1', depth: 1, author: { id: 'user-3', displayName: '준호', profileImageUrl: null }, content: '저도 동의해요', moderationStatus: 'VISIBLE', createdAt: '2026-06-22T01:00:00Z' },
      ],
      page: page.page,
    })
    const wrapper = mount(CommunityPage, { global: { stubs } })
    await flushPromises()
    await wrapper.get('.story-tile').trigger('click')
    await flushPromises()

    const reply = wrapper.get('.reader-note.nested')
    expect(reply.text()).toContain('@민지')
    expect(reply.text()).toContain('저도 동의해요')
  })

  it('여행기 쓰기 모달의 미리보기와 게시 요청에 선택한 사진, 여행, 태그를 반영한다', async () => {
    mocks.mediaApi.uploadFile.mockResolvedValueOnce(page.items[0].coverMedia)
    const wrapper = mount(StoryWriteModal)
    try {
      await flushPromises()
      expect(wrapper.get('.write-publish-button').attributes('disabled')).toBeDefined()
      await wrapper.get('#modal-story-trip-select').setValue('trip-1')
      await wrapper.get('#modal-story-title').setValue('서울 산책')
      await wrapper.get('#modal-story-content').setValue('한강에서 보낸 오후')
      await wrapper.get('#modal-story-tags').setValue('#한강')
      await wrapper.get('#modal-story-tags').trigger('keydown', { key: 'Enter' })
      const input = wrapper.get('input[type=file]')
      Object.defineProperty(input.element, 'files', { value: [new File([''], 'photo.jpg')] })
      await input.trigger('change')
      await flushPromises()
      expect(wrapper.get('.journal-copy').text()).toContain('#한강')
      expect(wrapper.get('.journal-photo img').attributes('src')).toBe(page.items[0].coverMedia.servingUrl)
      expect(wrapper.get('.write-publish-button').attributes('disabled')).toBeUndefined()
      await wrapper.get('#story-write-form').trigger('submit')
      await flushPromises()
      expect(mocks.communityApi.createPost).toHaveBeenCalledWith(expect.objectContaining({
        sourceTripId:'trip-1', title:'서울 산책', summary:'한강에서 보낸 오후', hashtags:['한강'], coverMediaFileId:'media-1',
      }))
      expect(wrapper.emitted('published')).toHaveLength(1)
    } finally { wrapper.unmount() }
  })

  it('작성 화면에 더미 본문을 채우지 않고 직접 올린 사진으로 게시물을 등록한다', async () => {
    const wrapper = mount(StoryWritePage, { global: { stubs } })
    await flushPromises()

    expect((wrapper.get('#story-title').element as HTMLInputElement).value).toBe('')
    expect((wrapper.get('#story-content').element as HTMLTextAreaElement).value).toBe('')

    await wrapper.get('#story-title').setValue('서울의 하루')
    await wrapper.get('#story-content').setValue('골목을 천천히 걸었다.')
    await wrapper.get('#story-tags').setValue('#서울 #골목')
    await wrapper.get('#story-trip-select').setValue('trip-1')
    await flushPromises()
    expect(mocks.mediaApi.getRecordPhotos).not.toHaveBeenCalled()
    const file = new File(['photo'], 'trip.jpg', { type: 'image/jpeg' })
    mocks.mediaApi.uploadFile.mockResolvedValue({ id: 'media-1', servingUrl: 'https://cdn.example/photo.jpg' })
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await flushPromises()
    expect(mocks.mediaApi.uploadFile).toHaveBeenCalledWith(file, 'COMMUNITY_POST')
    await wrapper.findAll('button').find((button) => button.text().includes('게시하기'))!.trigger('click')
    await flushPromises()

    expect(mocks.communityApi.createPost).toHaveBeenCalledWith(expect.objectContaining({
      sourceTripId: 'trip-1', baseVersion: 7, title: '서울의 하루',
      mediaFileIds: ['media-1'], coverMediaFileId: 'media-1', hashtags: ['서울', '골목'],
    }))
    expect(mocks.push).toHaveBeenCalledWith('/community')
  })
})
