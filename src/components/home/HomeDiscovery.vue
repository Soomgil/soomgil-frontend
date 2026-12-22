<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import StoryDetailOverlay from '@/components/community/StoryDetailOverlay.vue'
import { communityPostToStory } from '@/utils/community'
import { communityApi } from '@/api/community.api'
import { placeApi } from '@/api/place.api'
import type { CommunityPostSummary } from '@/types/community'
import type { Place } from '@/types/place'

defineEmits<{ search: [query: string] }>()
const router = useRouter()

function useSection<T>(request: () => Promise<T[]>) {
  const items = ref<T[]>([])
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  async function load() {
    status.value = 'loading'
    try {
      items.value = await request()
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }
  onMounted(load)
  return { items, status, load }
}

const { items: places, status: placeStatus, load: loadPlaces } = useSection<Place>(
  () => placeApi.getPopularPlaces(4),
)
const { items: posts, status: postStatus, load: loadPosts } = useSection<CommunityPostSummary>(async () => {
  const page = await communityApi.getPosts({ visibility: 'PUBLIC', page: 0, size: 4 })
  return page.items.filter(post => post.visibility === 'PUBLIC' && post.moderationStatus === 'VISIBLE')
})

const selectedStoryId = ref<string | null>(null)
const stories = computed(() => posts.value.map(communityPostToStory))

function hideBrokenImage(event: Event) {
  const image = event.target as HTMLImageElement
  image.hidden = true
}
</script>

<template>
  <section aria-labelledby="home-places-title">
    <div class="section-heading">
      <h2 id="home-places-title">추천 여행지</h2>
    </div>
    <div v-if="placeStatus === 'error'" class="status" role="status">
      추천 여행지를 불러오지 못했어요.
      <button type="button" class="retry" @click="loadPlaces">다시 불러오기</button>
    </div>
    <p v-else-if="!places.length" class="status" role="status">
      {{ placeStatus === 'loading' ? '여행지를 불러오는 중…' : '추천 여행지를 준비하고 있어요.' }}
    </p>
    <div v-else class="places">
      <button v-for="place in places" :key="place.provider + ':' + place.externalPlaceId"
        type="button" class="home-place-card" @click="$emit('search', place.placeName)">
        <span class="cover">
          <span class="material-symbols-rounded" aria-hidden="true">landscape</span>
          <img v-if="place.thumbnailUrl" loading="lazy" :src="place.thumbnailUrl" alt="" @error="hideBrokenImage" />
        </span>
        <strong>{{ place.placeName }}</strong>
        <small>{{ place.address || place.category }}</small>
      </button>
    </div>
  </section>
  <section class="home-stories" aria-labelledby="home-stories-title">
    <div class="section-heading">
      <h2 id="home-stories-title">여행자들의 이야기</h2>
      <button type="button" @click="router.push('/community')">커뮤니티 →</button>
    </div>
    <div v-if="postStatus === 'error'" class="status" role="status">
      게시물을 불러오지 못했어요.
      <button type="button" class="retry" @click="loadPosts">다시 불러오기</button>
    </div>
    <p v-else-if="!posts.length" class="status" role="status">
      {{ postStatus === 'loading' ? '게시물을 불러오는 중…' : '아직 공개된 게시물이 없어요.' }}
    </p>
    <div v-else class="stories">
      <button v-for="post in posts" :key="post.id" type="button" class="home-story-card"
        @click="selectedStoryId = post.id">
        <span class="cover">
          <span class="material-symbols-rounded" aria-hidden="true">auto_stories</span>
          <img v-if="post.coverMedia?.servingUrl || post.coverMedia?.publicUrl" loading="lazy"
            :src="post.coverMedia.servingUrl || post.coverMedia.publicUrl || undefined" alt="" @error="hideBrokenImage" />
        </span>
        <span class="story-info">
          <small>{{ post.publishedBy?.displayName || '숨길 여행자' }}</small>
          <strong>{{ post.title }}</strong>
          <span v-if="post.summary" class="summary">{{ post.summary }}</span>
          <small>좋아요 {{ post.likeCount }}　댓글 {{ post.commentCount }}</small>
        </span>
      </button>
    </div>
  </section>
  <StoryDetailOverlay v-if="selectedStoryId" :stories="stories" :initial-story-id="selectedStoryId"
    @close="selectedStoryId = null" @changed="loadPosts" />
</template>

<style scoped>
.places, .stories { display:grid; gap:18px; grid-template-columns:repeat(4,minmax(0,1fr)); }
.stories { grid-template-columns:repeat(2,minmax(0,1fr)); }
.home-place-card, .home-story-card { text-align:left; min-width:0; }
.home-story-card { display:flex; align-items:center; gap:18px; padding:16px; background:white; border:1px solid #dce9f7; border-radius:20px; }
.cover { position:relative; display:grid; place-items:center; aspect-ratio:1.5; overflow:hidden; border-radius:16px; color:#6395c7; background:linear-gradient(135deg,#e6f6ff,#cfdef5); }
.cover span { font-size:32px; }
.cover img:not([hidden]) { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
.home-story-card .cover { width:28%; max-width:128px; aspect-ratio:1; flex:none; }
.story-info { min-width:0; }
strong,small,.summary { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
strong { font-size:18px; margin-top:8px; }
small,.summary { font-size:13px; margin-top:5px; color:#546c85; }
.summary { font-size:14px; }
button:hover strong,.retry { color:#075dbf; }
.status { padding:30px 14px; border-radius:18px; background:#eaf4ff; text-align:center; font-size:14px; }
.retry { padding:8px; text-decoration:underline; }
@media(max-width:800px) {
  .places { grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px 12px; }
  .stories { grid-template-columns:1fr; gap:10px; }
  strong { font-size:16px; }
  .home-story-card { gap:12px; padding:12px; }
  .cover { border-radius:12px; aspect-ratio:1.2; }
}
</style>
