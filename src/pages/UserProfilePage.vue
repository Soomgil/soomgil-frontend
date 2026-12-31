<script setup lang="ts">
import StoryReactions from '@/components/mypage/StoryReactions.vue'
import TravelFootprints from '@/components/mypage/TravelFootprints.vue'
import TravelCompanion from '@/components/layout/TravelCompanion.vue'
import { companionNames } from '@/composables/useTravelType'
import StoryCover from '@/components/mypage/StoryCover.vue'
import type { PublicUserProfile } from '@/types/user'
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import { userApi } from '@/api/user.api'
import { communityApi } from '@/api/community.api'
import { communityPostToStory } from '@/utils/community'
import type { UserSummary } from '@/types/auth'
import type { Story } from '@/types/community'
import { useModal } from '@/composables/useModal'
import { useAuthStore } from '@/stores/auth.store'
import LikedPlacesModal from '@/components/mypage/LikedPlacesModal.vue'
import MyStoriesModal from '@/components/mypage/MyStoriesModal.vue'
import FollowListModal from '@/components/common/FollowListModal.vue'
import StoryDetailOverlay from '@/components/community/StoryDetailOverlay.vue'
import type { Place } from '@/types/place'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()

const userId = computed(() => route.params.userId as string)
const user = ref<PublicUserProfile | null>(null)
const avatarFailed = ref(false)
const userLoading = ref(true)

const userStories = ref<Story[]>([])

const isPrivateProfile = computed(() => user.value?.profileVisibility === 'PRIVATE')
const isOwnProfile = computed(() => auth.user?.id === userId.value)
const canViewProfileDetails = computed(() =>
  !isPrivateProfile.value || isOwnProfile.value || user.value?.followedByMe === true || user.value?.followStatus === 'ACTIVE',
)
const travelCode = computed(() => canViewProfileDetails.value ? user.value?.travelType ?? undefined : undefined)
const followRequested = computed(() => user.value?.followStatus === 'PENDING')
const followButtonLabel = computed(() => {
  if (isFollowing.value) return '팔로잉'
  if (followRequested.value) return '요청됨'
  return isPrivateProfile.value ? '팔로우 요청' : '팔로우'
})

const likedPlaces = ref<Place[]>([])
const travelPreferences = computed(() => {
  const preferences = user.value?.preferences
  if (!preferences?.topCategories?.length) return null
  return {
    tags: preferences.preferredTags ?? [],
    styles: [...preferences.topCategories]
      .sort((a, b) => b.percentage - a.percentage)
      .map(category => ({ label: category.category, percent: category.percentage })),
    insight: preferences.travelStyle,
  }
})

// Follow state
const isFollowing = ref(false)
const followingBusy = ref(false)
async function toggleFollow() {
  if (!user.value || followingBusy.value) return
  const profile = user.value
  followingBusy.value = true
  try {
    if (isFollowing.value || followRequested.value) {
      await userApi.unfollow(userId.value)
      if (profile !== user.value) return
      const wasFollowing = isFollowing.value
      isFollowing.value = false
      user.value.followedByMe = false
      user.value.followStatus = null
      if (wasFollowing && user.value.followerCount) user.value.followerCount--
    } else {
      await userApi.follow(userId.value)
      if (profile !== user.value) return
      if (isPrivateProfile.value) {
        user.value.followStatus = 'PENDING'
        user.value.followedByMe = false
      } else {
        isFollowing.value = true
        user.value.followStatus = 'ACTIVE'
        user.value.followedByMe = true
        if (typeof user.value.followerCount === 'number') user.value.followerCount++
      }
    }
  } catch (err) {
    toast.error('팔로우 상태를 변경하지 못했어요.')
  } finally {
    followingBusy.value = false
  }
}

async function shareProfile() {
  if (!user.value) return
  const url = `${window.location.origin}/mypage/${userId.value}`
  try {
    await navigator.clipboard.writeText(url)
    toast.success('프로필 링크를 복사했습니다.')
  } catch {
    toast.error('프로필 링크를 복사하지 못했습니다.')
  }
}

// Stats
const profileStats = computed(() => [
  { icon: 'auto_stories', value: String(userStories.value.length), label: '여행기' },
  { icon: 'group', value: String(user.value?.followerCount ?? 0), label: '팔로워' },
  { icon: 'person_add', value: String(user.value?.followingCount ?? 0), label: '팔로잉' },
])

// Modals
const likedPlacesModal = useModal()
const myStoriesModal = useModal()
const followersModal = useModal()
const followingModal = useModal()

// Follow lists for this user
const userFollowers = ref<UserSummary[]>([])
const userFollowing = ref<UserSummary[]>([])
const followingIds = ref<Set<string>>(new Set())

let revision = 0
async function loadUserProfile() {
  const request = ++revision
  avatarFailed.value = false
  userLoading.value = true
  try {
    const fetched = await userApi.getUserProfile(userId.value)
    if (request !== revision) return
    user.value = fetched
    isFollowing.value = fetched.followedByMe || fetched.followStatus === 'ACTIVE'

    if (!canViewProfileDetails.value) {
      likedPlaces.value = []
      userStories.value = []
      userFollowers.value = []
      userFollowing.value = []
      followingIds.value = new Set()
      return
    }

    likedPlaces.value = fetched.superLikedPlaces ?? []

    const postPage = await communityApi.getPosts({ page: 0, size: 100 })
    if (request !== revision) return
    userStories.value = postPage.items
      .filter((post) => post.publishedBy?.id === userId.value)
      .map(communityPostToStory)

    try {
      const [followerList, followingList] = await Promise.all([
        userApi.getFollowers(userId.value),
        userApi.getFollowing(userId.value),
      ])
      if (request !== revision) return
      userFollowers.value = followerList
      userFollowing.value = followingList
      followingIds.value = new Set(followingList.map(f => f.id))
    } catch (followErr) {
      if (request !== revision) return
      console.error('Failed to load followers/following lists:', followErr)
      userFollowers.value = []
      userFollowing.value = []
      followingIds.value = new Set()
    }
  } catch (err) {
    if (request !== revision) return
    console.error('Failed to load user profile:', err)
    user.value = null
    userStories.value = []
    likedPlaces.value = []
  } finally {
    if (request === revision) userLoading.value = false
  }
}

onMounted(loadUserProfile)
watch(userId, () => {
  selectedStoryId.value = null
  for (const modal of [myStoriesModal, likedPlacesModal, followersModal, followingModal]) modal.close()
  loadUserProfile()
})

function onStatClick(label: string) {
  if (!canViewProfileDetails.value) return
  if (label === '팔로워') followersModal.open()
  else if (label === '팔로잉') followingModal.open()
  else if (label === '여행기') {
    document.getElementById('section-my-stories-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function handleUserClick(userId: string) {
  followersModal.close()
  followingModal.close()
  router.push(`/mypage/${userId}`)
}

const selectedStoryId = ref<string | null>(null)
function openCommunityStory(storyId: string) { myStoriesModal.close(); selectedStoryId.value = storyId }
</script>

<template>
  <AppShell paper>
    <main v-if="userLoading" style="display: flex; align-items: center; justify-content: center; min-height: 50vh;">
      <span class="material-symbols-rounded" style="font-size: 40px; color: var(--violet);">progress_activity</span>
    </main>
    <div v-else-if="user" class="passport visitor">
      <header data-mypage-hero class="cover" :data-type="travelCode || 'DEFAULT'">
        <div class="profile-pass">
          <div class="identity">
            <div class="photo-button">
              <img v-if="user.profileImageUrl && !avatarFailed" :src="user.profileImageUrl" alt="" @error="avatarFailed = true">
              <TravelCompanion v-else-if="travelCode" :code="travelCode" />
              <span v-else data-no-translate>{{ Array.from(user.displayName)[0] }}</span>
            </div>
            <div class="copy">
              <small>SOOMGIL　 /　 TRAVEL PASSPORT</small>
              <h1 data-no-translate>{{ user.displayName }}</h1>
              <strong>{{ travelCode ? companionNames[travelCode] : isPrivateProfile ? '비공개 프로필' : '여행자 프로필' }}</strong>
              <p v-if="user.bio && canViewProfileDetails" data-no-translate>{{ user.bio }}</p>
            </div>
          </div>
          <div class="actions">
            <button v-if="isOwnProfile" @click="router.push('/mypage')">마이페이지</button>
            <button v-else class="follow" :disabled="followingBusy" @click="toggleFollow">
              <span class="material-symbols-rounded" aria-hidden="true">{{ isFollowing ? 'person_remove' : followRequested ? 'hourglass_top' : 'person_add' }}</span>
              {{ followButtonLabel }}
            </button>
            <button @click="shareProfile"><span class="material-symbols-rounded" aria-hidden="true">share</span>공유하기</button>
            <button class="profile-back" aria-label="돌아가기" @click="router.back()"><span class="material-symbols-rounded" aria-hidden="true">arrow_back</span></button>
          </div>
          <nav v-if="canViewProfileDetails" aria-label="여행자 활동">
            <button v-for="stat in profileStats" :key="stat.label" @click="onStatClick(stat.label)">
              <span class="activity-label"><span class="material-symbols-rounded" aria-hidden="true">{{ stat.icon }}</span>{{ stat.label }}</span>
              <b>{{ stat.value }}</b>
            </button>
          </nav>
        </div>
      </header>
      <div class="pages">
        <section v-if="!canViewProfileDetails" class="empty locked" aria-label="비공개 프로필 안내">
          <span class="material-symbols-rounded" aria-hidden="true">lock</span>
          <h2>비공개 프로필입니다</h2>
          <p>{{ followRequested ? '팔로우 요청이 승인되면 여행기와 관심 장소를 볼 수 있습니다.' : '승인된 팔로워만 여행 취향과 기록을 볼 수 있어요.' }}</p>
        </section>
        <template v-else>
          <TravelFootprints :key="userId" read-only :footprints="user.footprints" />
          <section>
            <div class="heading"><h2>여행 취향</h2></div>
            <div v-if="travelPreferences" class="taste">
              <div class="signature" :data-type="travelCode || 'DEFAULT'">
                <div>
                  <small>TRAVEL STYLE</small>
                  <h3 data-no-translate>{{ travelPreferences.styles[0]?.label }}</h3>
                  <div class="taste-tags">
                    <span v-for="tag in travelPreferences.tags" :key="tag" data-no-translate :title="tag">#{{ tag }}</span>
                  </div>
                  <p data-no-translate>{{ travelPreferences.insight }}</p>
                </div>
              </div>
              <div class="bars">
                <div v-for="(style,i) in travelPreferences.styles" :key="style.label">
                  <span data-no-translate>{{ style.label }}</span>
                  <i><span :style="{width: Math.min(100,Math.max(0,style.percent))+'%',background:['#f8a328','#f25699','#3988ff','#9967ee','#39bd94'][i%5]}"/></i>
                  <b>{{ style.percent }}%</b>
                </div>
              </div>
            </div>
            <p v-else class="empty">아직 분석된 취향이 없어요</p>
          </section>
          <section>
            <div class="heading"><h2>슈퍼라이크한 장소</h2>
              <button v-if="likedPlaces.length" @click="likedPlacesModal.open()">모두 보기 ›</button>
            </div>
            <div v-if="likedPlaces.length" class="photos">
              <article v-for="place in likedPlaces.slice(0,4)" :key="place.externalPlaceId">
                <img v-if="place.thumbnailUrl" :src="place.thumbnailUrl" alt="" @error="($event.target as HTMLImageElement).hidden=true">
                <div data-no-translate><h3>{{ place.placeName }}</h3><span>{{ place.address }}</span></div>
              </article>
            </div>
            <p v-else class="empty">공개된 슈퍼라이크 장소가 없어요</p>
          </section>
          <section>
            <div class="heading"><h2 id="section-my-stories-title">여행기</h2>
              <button v-if="userStories.length" @click="myStoriesModal.open()">모두 보기 ›</button>
            </div>
            <div v-if="userStories.length" class="stories">
              <button v-for="story in userStories.slice(0,2)" :key="story.id" class="mypage-story-magazine-item" @click="openCommunityStory(story.id)">
                <StoryCover :story="story" />
                <strong data-no-translate>{{ story.title }}</strong>
                <p class="story-meta">
                  <span v-if="story.location">{{ story.location }}</span>
                  <StoryReactions :likes="story.likes" :comments="story.comments" />
                </p>
              </button>
            </div>
            <p v-else class="empty">아직 공개된 여행기가 없어요</p>
          </section>
        </template>
      </div>
    </div>
    <!-- Not found -->
    <main v-else-if="!userLoading">
      <section class="section" style="text-align: center; padding: 120px 24px;">
        <span class="material-symbols-rounded" style="font-size: 64px; color: var(--muted); opacity: 0.3;">person_off</span>
        <h2 style="margin-top: 16px; font-weight: 850;">사용자를 찾을 수 없습니다</h2>
        <p style="color: var(--muted); margin-top: 8px;">잘못된 사용자 ID이거나 존재하지 않는 프로필입니다.</p>
        <button class="btn primary" style="margin-top: 24px; border-radius: 999px;" @click="router.push('/community')">커뮤니티로 돌아가기</button>
      </section>
    </main>

    <!-- Modals -->
    <LikedPlacesModal v-if="likedPlacesModal.isOpen.value" :places="likedPlaces" @close="likedPlacesModal.close()" />
    <MyStoriesModal v-if="myStoriesModal.isOpen.value" :stories="userStories" @close="myStoriesModal.close()" @story-click="openCommunityStory" />
    <StoryDetailOverlay
      v-if="selectedStoryId"
      :stories="userStories"
      :initial-story-id="selectedStoryId"
      @close="selectedStoryId = null"
      @changed="loadUserProfile"
    />
    <FollowListModal v-if="followersModal.isOpen.value" title="팔로워" :users="userFollowers" :followingIds="followingIds" @close="followersModal.close()" @user-click="handleUserClick" />
    <FollowListModal v-if="followingModal.isOpen.value" title="팔로잉" :users="userFollowing" :followingIds="followingIds" @close="followingModal.close()" @user-click="handleUserClick" />
  </AppShell>
</template>

<style scoped src="@/styles/passport.css"></style>
<style scoped>
.visitor .photo-button { display:grid; place-items:center; background:#f6f2ff; color:#55448c; font-size:32px; font-weight:800 }
.visitor .photo-button img { min-height:0; min-width:0 }
.visitor .actions button { display:flex; justify-content:center; align-items:center; gap:6px; padding:0 6px }
.visitor .actions .profile-back { flex:0 0 44px; padding:0 }
.visitor .actions .follow { background:var(--action-blue); color:white }
.visitor .actions .follow:hover { background:var(--action-blue-hover) }
.visitor .profile-pass nav { grid-template-columns:repeat(3,minmax(0,1fr)) }
.visitor .signature p { display:block }
.visitor .photos img[hidden] { display:none }
.locked { padding:48px 20px; word-break:keep-all }
.locked h2 { font-size:21px; margin:10px 0; font-weight:800 }
.locked p { font-size:14px; color:#62758b }
@media(max-width:380px){ .visitor .actions button { font-size:13px; gap:3px } }
</style>
