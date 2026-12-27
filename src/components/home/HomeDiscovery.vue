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
  () => placeApi.getPopularPlaces(6),
)
const { items: posts, status: postStatus, load: loadPosts } = useSection<CommunityPostSummary>(async () => {
  const page = await communityApi.getPosts({ visibility: 'PUBLIC', page: 0, size: 3 })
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
  <div class="discovery">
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
          type="button" class="home-place-card" :title="[place.placeName, place.address || place.category].filter(Boolean).join(' · ')" @click="$emit('search', place.placeName)">
          <span class="cover">
            <span class="material-symbols-rounded" aria-hidden="true">landscape</span>
            <img v-if="place.thumbnailUrl" loading="lazy" :src="place.thumbnailUrl" alt="" @error="hideBrokenImage" />
          </span>
          <strong>{{ place.placeName }}</strong>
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
          <span class="avatar" aria-hidden="true">
            {{ post.publishedBy?.displayName?.slice(0,1) || '숨' }}
            <img v-if="post.publishedBy?.profileImageUrl" :src="post.publishedBy.profileImageUrl"
              loading="lazy" alt="" @error="hideBrokenImage" />
          </span>
          <span class="story-info">
            <strong>{{ post.title }}</strong>
            <small>{{ post.publishedBy?.displayName || '숨길 여행자' }} · 좋아요 {{ post.likeCount }} · 댓글 {{ post.commentCount }}</small>
          </span>
        </button>
      </div>
    </section>
  </div>
  <StoryDetailOverlay v-if="selectedStoryId" :stories="stories" :initial-story-id="selectedStoryId"
    @close="selectedStoryId = null" @changed="loadPosts" />
</template>

<style scoped>
.discovery { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(20px,3vw,44px); padding-bottom:24px }
.discovery section { min-width:0 }
.section-heading { min-height:36px }
.places { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px }
.home-place-card { position:relative; aspect-ratio:1.6; min-width:0; overflow:hidden; border-radius:12px; background:#daeaf7; color:white; text-align:left }
.cover { position:absolute; inset:0; display:grid; place-items:center; color:#6688aa }
.cover img,.avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover }
.home-place-card strong { position:absolute; inset:auto 0 0; padding:26px 10px 10px; background:linear-gradient(transparent,#061d36de); font-size:15px }
.stories { display:grid; grid-auto-rows:1fr }
.home-story-card { display:flex; gap:14px; align-items:center; padding:13px 0; min-width:0; text-align:left }
.home-story-card + .home-story-card { border-top:1px solid #e5ebf1 }
.avatar { position:relative; flex:none; display:grid; place-items:center; width:44px; height:44px; border-radius:50%; overflow:hidden; background:#e6f3ff; color:#285586; font-weight:700 }
.story-info { min-width:0 }
strong,small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
strong { font-size:16px }
small { margin-top:5px; font-size:13px; color:#546c85 }
.home-story-card:hover strong,.retry { color:#075dbf }
.home-place-card:hover img { filter:brightness(.9) }
.status { padding:30px 14px; border-radius:14px; background:#eaf4ff; text-align:center }
@media(max-width:880px) {
  .discovery { grid-template-columns:minmax(0,1fr) }
}
@media(max-width:540px) {
  .places { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
</style>
