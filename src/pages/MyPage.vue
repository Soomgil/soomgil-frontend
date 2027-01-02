<script setup lang="ts">
import StoryReactions from '@/components/mypage/StoryReactions.vue'
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import TravelTest from '@/components/home/TravelTest.vue'
import TravelFootprints from '@/components/mypage/TravelFootprints.vue'
import AppShell from '@/components/layout/AppShell.vue'
import { useModal } from '@/composables/useModal'
import { useAuthStore } from '@/stores/auth.store'
import TravelCompanion from '@/components/layout/TravelCompanion.vue'
import { cards } from '@/components/home/travelQuiz'
import { companionNames, useTravelType } from '@/composables/useTravelType'
import { userApi } from '@/api/user.api'
import { mediaApi } from '@/api/media.api'
import { IMAGE_UPLOAD_ACCEPT, prepareImageUpload } from '@/utils/imageUpload'
import { communityApi } from '@/api/community.api'
import { tripApi } from '@/api/trip.api'
import { swipeApi } from '@/api/swipe.api'
import { useToast } from '@/composables/useToast'
import { communityPostToStory } from '@/utils/community'
import type { UpdateMeRequest, UserSummary } from '@/types/auth'
import type { Place } from '@/types/place'
import type { Story } from '@/types/community'
import LikedPlacesModal from '@/components/mypage/LikedPlacesModal.vue'
import StoryCover from '@/components/mypage/StoryCover.vue'
import MyStoriesModal from '@/components/mypage/MyStoriesModal.vue'
import StoryDetailOverlay from '@/components/community/StoryDetailOverlay.vue'
import FollowListModal from '@/components/common/FollowListModal.vue'

const router = useRouter()
const auth = useAuthStore()
const toast = useToast()

// store.user가 있으면 우선
const displayUser = computed(() => auth.user ?? {} as any)
const { code: travelCode, quiz: myQuiz } = useTravelType()
const failedPhotoUrl = ref<string>()
const profilePhoto = computed(() => {
  const url = auth.user?.profileImageUrl
  return url && url !== failedPhotoUrl.value ? url : undefined
})
function handlePhotoError(event: Event) {
  failedPhotoUrl.value = (event.currentTarget as HTMLImageElement).getAttribute('src') ?? undefined
}
const displayName = computed(() => displayUser.value.displayName || '사용자')
// bio가 없으면 빈 문자열 (빈 경우 템플릿에서 v-if로 숨김)
const displayBio = computed(() => displayUser.value.bio ?? '')

// 데이터 로딩 상태
const isLoading = ref(true)
const myTripCount = ref(0)

async function loadMyTripCount() {
  try {
    const res = await tripApi.getTrips({ page: 0, size: 1 })
    myTripCount.value = res.page.totalElements ?? res.items.length
  } catch {
    myTripCount.value = 0
  }
}

// onMounted에서 최신 /me로 동기화 (토큰 있을 때만)
onMounted(async () => {
  if (!auth.isAuthenticated) {
    router.replace('/login')
    return
  }
  try {
    const hadProfile = !!auth.user?.id
    if (!hadProfile) await auth.fetchUser()
    await Promise.allSettled([hadProfile && auth.fetchUser(), loadFollowCounts(), loadMyStories(), loadLikedPlaces(), loadMyTripCount(), loadPreferences()])
  } catch {
    // fetch 실패해도 페이지는 노출
  } finally {
    isLoading.value = false
  }
})

// 슈퍼라이크한 장소. 저장 장소는 백엔드 정책상 SUPER_LIKE만 등록할 수 있다.
const likedPlacesSource = ref<Place[]>([])
const failedPlaceImages = ref(new Set<string>())
const removingPlaceKeys = ref(new Set<string>())
const locallyUnsuperLikedKeys = ref(new Set<string>())

function placeKey(place: Place) {
  return `${place.provider}:${place.externalPlaceId}`
}

function markPlaceImageFailed(place: Place) {
  failedPlaceImages.value = new Set(failedPlaceImages.value).add(placeKey(place))
}

async function toggleSuperLikedPlace(place: Place) {
  const key = placeKey(place)
  if (removingPlaceKeys.value.has(key)) return
  removingPlaceKeys.value = new Set(removingPlaceKeys.value).add(key)
  try {
    if (locallyUnsuperLikedKeys.value.has(key)) {
      await swipeApi.react(place.provider, place.externalPlaceId, 'SUPER_LIKE')
      try {
        await swipeApi.savePlace(place.provider, place.externalPlaceId)
      } catch (error) {
        await swipeApi.react(place.provider, place.externalPlaceId, 'LIKE')
        throw error
      }
      const next = new Set(locallyUnsuperLikedKeys.value)
      next.delete(key)
      locallyUnsuperLikedKeys.value = next
      toast.success('가고 싶은 장소에 다시 추가했어요.')
    } else {
      await swipeApi.react(place.provider, place.externalPlaceId, 'LIKE')
      try {
        await swipeApi.unsavePlace(place.provider, place.externalPlaceId)
      } catch (error) {
        await swipeApi.react(place.provider, place.externalPlaceId, 'SUPER_LIKE')
        throw error
      }
      locallyUnsuperLikedKeys.value = new Set(locallyUnsuperLikedKeys.value).add(key)
      toast.success('슈퍼라이크를 취소했어요.')
    }
  } catch {
    toast.error('요청을 처리하지 못했습니다.')
  } finally {
    const next = new Set(removingPlaceKeys.value)
    next.delete(key)
    removingPlaceKeys.value = next
  }
}

async function loadLikedPlaces() {
  if (!auth.user?.id) return
  try {
    likedPlacesSource.value = await userApi.getSavedPlaces(4)
  } catch (err) {
    console.error('Failed to load super-liked places', err)
  }
}

const likedPlaces = computed(() => likedPlacesSource.value)

const myStories = ref<Story[]>([])

const storyCount = ref(0)
const expanding = ref(false)
async function openCollection(kind: 'places' | 'stories' | 'followers' | 'following') {
  if (expanding.value || !auth.user?.id) return
  expanding.value = true
  try {
    if (kind === 'stories') {
      if (myStories.value.length < storyCount.value) {
        const response = await communityApi.getPosts({ page: 0, size: 100, authorId: auth.user.id })
        myStories.value = response.items.map(communityPostToStory)
      }
      myStoriesModal.open()
    } else if (kind === 'places') {
      if (likedPlacesSource.value.length >= 4) {
        const all = await userApi.getSavedPlaces()
        const ids = new Set(all.map(placeKey))
        const unsaved = likedPlacesSource.value.filter(p => locallyUnsuperLikedKeys.value.has(placeKey(p)) && !ids.has(placeKey(p)))
        likedPlacesSource.value = [...all, ...unsaved]
      }
      likedPlacesModal.open()
    } else {
      await loadFollowData()
      const modal = kind === 'followers' ? followersModal : followingModal
      modal.open()
    }
  } catch {
    toast.error('목록을 불러오지 못했어요. 다시 시도해 주세요.')
  } finally {
    expanding.value = false
  }
}

async function loadMyStories() {
  if (!auth.user?.id) return
  try {
    const response = await communityApi.getPosts({ page: 0, size: 2, authorId: auth.user.id })
    storyCount.value = response.page?.totalElements ?? response.items.length
    myStories.value = response.items.map(communityPostToStory)
  } catch (err) {
    console.error('Failed to load my stories', err)
  }
}

const selectedStoryId = ref<string | null>(null)
function openCommunityStory(storyId: string) {
  myStoriesModal.close()
  selectedStoryId.value = storyId
}

// Modals
const likedPlacesModal = useModal()
const myStoriesModal = useModal()
const followersModal = useModal()
const followingModal = useModal()

const followers = ref<UserSummary[]>([])
const following = ref<UserSummary[]>([])
const followingIds = ref<Set<string>>(new Set())

const followerCount = ref(0)
const followingCount = ref(0)
async function loadFollowCounts() {
  const id = auth.user?.id
  if (!id) return
  const counts = await Promise.all([userApi.getFollowCount(id, 'followers'), userApi.getFollowCount(id, 'following')])
  followerCount.value = counts[0]
  followingCount.value = counts[1]
}

async function loadFollowData() {
  if (!auth.user?.id) return
  const [followerList, followingList] = await Promise.all([
    userApi.getFollowers(auth.user.id),
    userApi.getFollowing(auth.user.id),
  ])
  followers.value = followerList
  following.value = followingList
  followingIds.value = new Set(followingList.map(f => f.id))
}

async function toggleFollow(userId: string) {
  try {
    if (followingIds.value.has(userId)) {
      await userApi.unfollow(userId)
      followingIds.value.delete(userId)
    } else {
      await userApi.follow(userId)
      followingIds.value.add(userId)
    }
    await Promise.all([loadFollowData(), loadFollowCounts()])
  } catch (err) {
    console.error('Failed to toggle follow status:', err)
  }
}
const profileEditModal = useModal()
// 알림 토글은 제거 — DB user_settings에는 marketing_email_opt_in / trip_invite_email_opt_in 만 있고
// 푸시 알림 컬럼은 아예 없음. 실제 알림 설정은 SettingsPage에서 /me/settings 로 관리.
const profileForm = ref({
  displayName: '',
  intro: '',
  visibility: 'public' as 'public' | 'followers',
})

// 사진 변경 — signed URL로 storage에 직접 업로드한 뒤 media metadata를 등록한다.
const photoInput = ref<HTMLInputElement | null>(null)
const photoNotice = ref<string | null>(null)
const pendingProfilePhoto = ref<File | null>(null)
const pendingProfilePhotoUrl = ref<string | null>(null)
const photoPreparing = ref(false)
const useDefaultPhoto = ref(false)
const previewPhoto = computed(() => {
  if (useDefaultPhoto.value) return
  const url = pendingProfilePhotoUrl.value ?? profilePhoto.value
  return url !== failedPhotoUrl.value ? url : undefined
})
function chooseDefaultPhoto() {
  photoSelectionId++
  if (pendingProfilePhotoUrl.value) URL.revokeObjectURL(pendingProfilePhotoUrl.value)
  pendingProfilePhoto.value = null
  pendingProfilePhotoUrl.value = null
  useDefaultPhoto.value = true
  photoNotice.value = '저장하면 기본 프로필로 변경돼요.'
}
let photoSelectionId = 0
function triggerPhotoPicker() {
  photoNotice.value = null
  photoInput.value?.click()
}
async function onPhotoSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  input.value = ''
  const selectionId = ++photoSelectionId
  photoPreparing.value = true
  photoNotice.value = '이미지를 준비하고 있습니다.'
  if (pendingProfilePhotoUrl.value) URL.revokeObjectURL(pendingProfilePhotoUrl.value)
  pendingProfilePhoto.value = null
  pendingProfilePhotoUrl.value = null
  try {
    const prepared = await prepareImageUpload(file, 'PROFILE_IMAGE')
    if (selectionId !== photoSelectionId) return
    pendingProfilePhoto.value = prepared
    useDefaultPhoto.value = false
    pendingProfilePhotoUrl.value = URL.createObjectURL(prepared)
    photoNotice.value = '저장 버튼을 누르면 사진이 변경됩니다.'
  } catch (error) {
    if (selectionId === photoSelectionId) photoNotice.value = error instanceof Error ? error.message : '이미지를 준비하지 못했습니다.'
  } finally {
    if (selectionId === photoSelectionId) photoPreparing.value = false
  }
}

function syncProfileForm() {
  profileForm.value.displayName = displayUser.value.displayName
  profileForm.value.intro = displayBio.value
  profileForm.value.visibility = displayUser.value.profileVisibility === 'PRIVATE' ? 'followers' : 'public'
}

// 모달이 열릴 때만 폼 초기값 동기화.
// watchEffect를 쓰면 fetchUser() 지연 해결 시 사용자가 입력한 값을 덮어쓴다.
watch(() => !isLoading.value && router.currentRoute?.value.query.edit === 'photo', requested => {
  if (!requested) return
  openProfileEdit()
  void router.replace('/mypage')
}, { flush: 'post' })

function openProfileEdit() {
  useDefaultPhoto.value = false
  photoSelectionId++
  photoPreparing.value = false
  if (pendingProfilePhotoUrl.value) URL.revokeObjectURL(pendingProfilePhotoUrl.value)
  pendingProfilePhoto.value = null
  pendingProfilePhotoUrl.value = null
  syncProfileForm()
  profileError.value = null
  profileEditModal.open()
}

function closeProfileEdit() {
  photoSelectionId++
  photoPreparing.value = false
  if (pendingProfilePhotoUrl.value) URL.revokeObjectURL(pendingProfilePhotoUrl.value)
  pendingProfilePhoto.value = null
  pendingProfilePhotoUrl.value = null
  photoNotice.value = null
  profileEditModal.close()
}

const profileSaving = ref(false)
const profileError = ref<string | null>(null)

async function saveProfile() {
  if (photoPreparing.value || profileSaving.value) return
  profileSaving.value = true
  profileError.value = null
  let savingPhoto = false
  try {
    const payload: UpdateMeRequest = {
      displayName: profileForm.value.displayName,
      bio: profileForm.value.intro,
      profileVisibility: profileForm.value.visibility === 'followers' ? 'PRIVATE' : 'PUBLIC',
    }
    if (pendingProfilePhoto.value) {
      savingPhoto = true
      const mediaFile = await mediaApi.uploadFile(pendingProfilePhoto.value, 'PROFILE_IMAGE')
      payload.profileMediaFileId = mediaFile.id
    }
    const updatedUser = await userApi.updateMe(payload)
    auth.user = updatedUser
    if (useDefaultPhoto.value && updatedUser.profileImageUrl) {
      await userApi.resetProfileImage()
      auth.user = { ...updatedUser, profileImageUrl: null, profileMediaFileId: null }
    }
    if (pendingProfilePhotoUrl.value) URL.revokeObjectURL(pendingProfilePhotoUrl.value)
    pendingProfilePhoto.value = null
    pendingProfilePhotoUrl.value = null
    profileEditModal.close()
  } catch (e: unknown) {
    // 인터셉터가 콘솔엔 찍어주지만 사용자에게도 피드백 필요
    const response = (e as { response?: { status?: number; data?: { code?: string } } })?.response
    if (response?.status === 401) {
      profileError.value = '로그인이 만료되었습니다. 다시 로그인해주세요.'
    } else if (savingPhoto && response?.data?.code === 'MEDIA_SIZE_LIMIT_EXCEEDED') {
      profileError.value = '사진 크기가 너무 큽니다. 5MB 이하의 사진을 선택해 주세요.'
    } else if (savingPhoto && response?.data?.code === 'UNSUPPORTED_MEDIA_TYPE') {
      profileError.value = '지원하지 않는 사진 형식입니다. JPG 또는 PNG 사진을 선택해 주세요.'
    } else if (savingPhoto) {
      profileError.value = '사진 저장에 실패했습니다. 다시 시도해주세요.'
    } else if (response?.status === 400 || response?.status === 422) {
      profileError.value = '입력값이 올바르지 않습니다.'
    } else {
      profileError.value = '저장에 실패했습니다. 잠시 후 다시 시도해주세요.'
    }
    console.error('[saveProfile] failed:', e)
  } finally {
    profileSaving.value = false
  }
}

async function shareProfile() {
  const url = `${window.location.origin}/mypage/${auth.user?.id ?? ''}`
  try {
    await navigator.clipboard.writeText(url)
    toast.success('프로필 링크를 복사했습니다.')
  } catch {
    toast.error('프로필 링크를 복사하지 못했습니다.')
  }
}

// Stats for profile card
const profileStats = computed(() => [
  { icon: 'luggage', value: String(myTripCount.value), label: '내 여행' },
  { icon: 'auto_stories', value: String(storyCount.value), label: '여행기' },
  { icon: 'group', value: String(followerCount.value), label: '팔로워' },
  { icon: 'person_add', value: String(followingCount.value), label: '팔로잉' },
])

function onStatClick(label: string) {
  if (label === '팔로워') void openCollection('followers')
  else if (label === '팔로잉') void openCollection('following')
  else if (label === '여행기') {
    document.getElementById('section-my-stories-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } else if (label === '내 여행') {
    router.push('/my-trips')
  }
}

// 여행 취향 — 실제 preference 도메인 데이터만 표시한다.
const GROUP_COLORS: Record<string, string> = {
  nature_scene: '#10b981',
  history_culture: '#7c3aed',
  activity: '#0066ff',
  mood: '#ec4899',
  space_context: '#f59e0b',
}
const DEFAULT_COLOR = '#6b7280'

type PreferenceStatus = 'loading' | 'ready' | 'pending'

const preferenceStatus = ref<PreferenceStatus>('pending')
const travelPreferences = ref<{
  tags: string[]
  styles: { label: string; percent: number; color: string }[]
  insight: string
}>({
  tags: [],
  styles: [],
  insight: '',
})

async function loadPreferences() {
  preferenceStatus.value = 'loading'
  try {
    const data = await userApi.getPreferences()
    if (data.topCategories.length === 0) {
      travelPreferences.value = { tags: [], styles: [], insight: '' }
      preferenceStatus.value = 'pending'
      return
    }
    travelPreferences.value = {
      tags: data.preferredTags,
      styles: [...data.topCategories].sort((a, b) => b.percentage - a.percentage).map((c) => ({
        label: c.category,
        percent: c.percentage,
        color: GROUP_COLORS[c.groupCode] ?? DEFAULT_COLOR,
      })),
      insight: data.travelStyle,
    }
    preferenceStatus.value = 'ready'
  } catch (err) {
    console.error('Failed to load preferences', err)
    travelPreferences.value = { tags: [], styles: [], insight: '' }
    preferenceStatus.value = 'pending'
  }
}

function handleUserClick(userId: string) {
  followersModal.close()
  followingModal.close()
  router.push(`/mypage/${userId}`)
}
const companionName = computed(() => myQuiz.value ? cards.get(myQuiz.value.mbti+'-'+myQuiz.value.primary)?.name : travelCode.value
  ? companionNames[travelCode.value]
  : '여행 MBTI 미검사')
</script>

<template>
  <AppShell>
    <div class="passport">
      <header class="cover" :data-type="travelCode || 'DEFAULT'" data-mypage-hero>
        <div class="profile-pass">
          <div class="identity">
            <button class="photo-button" aria-label="프로필 사진 수정" @click="openProfileEdit">
              <img v-if="profilePhoto" :key="profilePhoto" :src="profilePhoto" alt="" @error="handlePhotoError">
              <TravelCompanion v-else :code="travelCode"/>
            </button>
            <div class="copy">
              <small>SOOMGIL　 /　 TRAVEL PASSPORT</small>
              <h1 data-no-translate>{{ displayName }} 님</h1>
              <strong>{{ companionName }}</strong>
              <p v-if="displayBio" data-no-translate>{{ displayBio }}</p>
            </div>
          </div>
          <div class="actions">
            <button @click="openProfileEdit">프로필 수정</button>
            <button class="glass" aria-label="공유하기" title="공유하기" @click="shareProfile"><span class="material-symbols-rounded" aria-hidden="true">ios_share</span></button>
            <RouterLink class="glass" to="/settings" title="환경 설정" aria-label="환경 설정"><span class="material-symbols-rounded">settings</span></RouterLink>
          </div>
          <nav aria-label="나의 활동">
            <button v-for="stat in profileStats" :key="stat.label" @click="onStatClick(stat.label)">
              <span class="activity-label">
                <span class="material-symbols-rounded" aria-hidden="true">{{ stat.icon }}</span>
                {{ stat.label }}
              </span>
              <b>{{ isLoading ? '…' : stat.value }}</b>
            </button>
          </nav>
      </div>
      </header>
      <div class="pages">
        <TravelFootprints v-if="displayUser.id" :key="displayUser.id"/>
        <section>
          <div class="heading"><h2>나의 여행 취향</h2><RouterLink to="/swipe">취향 수집 ›</RouterLink></div>
          <div class="taste">
            <div class="signature" :data-type="travelCode || 'DEFAULT'">
              <div>
                <small>TRAVEL MBTI</small>
                <h3>{{ companionName }}</h3>
                <div v-if="travelPreferences.tags.length" class="taste-tags">
                  <span v-for="tag in travelPreferences.tags.slice(0,3)" :key="tag" :title="tag">#{{ tag }}</span>
                </div>
                <p v-else>{{ travelPreferences.insight || '나와 닮은 여행 친구를 만나보세요.' }}</p>
                <TravelTest compact @search="q => router.push({path:'/search',query:{q,tab:'전체'}})" />
              </div>
            </div>
            <div class="bars">
              <p v-if="preferenceStatus!=='ready'">{{ preferenceStatus==='loading' ? '취향을 불러오고 있어요.' : '여행지를 고르면 선호하는 여행 테마가 여기에 표시돼요.' }}</p>
              <div v-for="style in travelPreferences.styles" :key="style.label">
                <span>{{ style.label }}</span><i><span :style="{width:Math.min(100,Math.max(0,style.percent))+'%',background:style.color}"/></i><b>{{ style.percent }}%</b>
              </div>
            </div>
          </div>
        </section>
        <section>
          <div class="heading"><h2 id="section-liked-places-title">꼭 가고 싶은 장소</h2>
            <button v-if="likedPlaces.length" :disabled="expanding" @click="openCollection('places')">모두 보기 ›</button>
          </div>
          <div v-if="likedPlaces.length" class="photos">
            <article v-for="place in likedPlaces.slice(0,4)" :key="placeKey(place)">
              <img loading="lazy" decoding="async" v-if="place.thumbnailUrl && !failedPlaceImages.has(placeKey(place))" :src="place.thumbnailUrl" alt="" @error="markPlaceImageFailed(place)">
              <button class="star material-symbols-rounded" :class="{'is-unsaved':locallyUnsuperLikedKeys.has(placeKey(place))}"
                :disabled="removingPlaceKeys.has(placeKey(place))" :aria-label="locallyUnsuperLikedKeys.has(placeKey(place))?'슈퍼라이크 다시 추가':'슈퍼라이크 취소'" @click="toggleSuperLikedPlace(place)">star</button>
              <div><h3>{{ place.placeName }}</h3><span>{{ place.address }}</span></div>
            </article>
          </div>
          <RouterLink v-else class="empty" to="/swipe">별을 눌러 꼭 가고 싶은 장소를 모아보세요　›</RouterLink>
        </section>
        <section class="profile-bottom-col">
          <div class="heading"><h2 id="section-my-stories-title">내 여행기</h2>
            <button v-if="myStories.length" class="mypage-more-link" :disabled="expanding" @click="openCollection('stories')">모두 보기 ›</button>
          </div>
          <div v-if="myStories.length" class="stories" data-mypage-stories-list>
            <button v-for="story in myStories.slice(0,2)" :key="story.id" class="mypage-story-magazine-item" @click="openCommunityStory(story.id)">
              <StoryCover :story="story" />
              <strong class="story-magazine-title" data-no-translate>{{ story.title }}</strong>
              <p class="story-meta">
                <span v-if="story.location">{{ story.location }}</span>
                <StoryReactions :likes="story.likes" :comments="story.comments" />
              </p>
            </button>
          </div>
          <RouterLink v-else class="empty" to="/community">여행에서 만난 순간을 첫 여행기로 남겨보세요　›</RouterLink>
        </section>
      </div>
    </div>
    <!-- Modals -->
    <LikedPlacesModal v-if="likedPlacesModal.isOpen.value" :places="likedPlacesSource" :unsaved-keys="locallyUnsuperLikedKeys" @toggle="toggleSuperLikedPlace" @close="likedPlacesModal.close()" />
    <MyStoriesModal v-if="myStoriesModal.isOpen.value" :stories="myStories" @close="myStoriesModal.close()" @story-click="openCommunityStory" />
    <StoryDetailOverlay
      v-if="selectedStoryId"
      :stories="myStories"
      :initial-story-id="selectedStoryId"
      @close="selectedStoryId = null"
      @changed="loadMyStories"
    />
    <FollowListModal v-if="followersModal.isOpen.value" title="팔로워" :users="followers" :followingIds="followingIds" @close="followersModal.close()" @toggle-follow="toggleFollow" @user-click="handleUserClick" />
    <FollowListModal v-if="followingModal.isOpen.value" title="팔로잉" :users="following" :followingIds="followingIds" @close="followingModal.close()" @toggle-follow="toggleFollow" @user-click="handleUserClick" />

    <!-- 프로필 수정 모달 -->
    <div v-if="profileEditModal.isOpen.value" class="story-overlay" role="dialog" aria-modal="true" aria-label="프로필 수정">
      <div class="story-overlay-backdrop" @click="closeProfileEdit"></div>
      <div class="story-overlay-panel" style="width: min(96vw, 580px); max-height: 92vh;">
        <button class="story-overlay-close" type="button" aria-label="닫기" @click="closeProfileEdit">
          <span class="material-symbols-rounded">close</span>
        </button>
        <div style="padding: 40px 32px; overflow-y: auto; max-height: calc(92vh - 20px);">
          <h2 style="font-size: 22px; font-weight: 850; color: var(--ink); margin: 0 0 28px; display: flex; align-items: center; gap: 10px;">
            <span class="material-symbols-rounded" style="font-size: 26px; color: var(--violet);">person_edit</span>프로필 수정
          </h2>

          <!-- 아바타 변경 -->
          <div style="display: flex; align-items: center; gap: 16px; margin-bottom: 28px;">
            <div style="width: 72px; height: 72px; border-radius: 50%; background: var(--violet); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 28px; font-weight: 800; flex-shrink: 0; overflow: hidden;">
              <img v-if="previewPhoto" :key="previewPhoto" :src="previewPhoto" alt="프로필 이미지 미리보기" style="width: 100%; height: 100%; object-fit: cover;" @error="handlePhotoError">
              <TravelCompanion v-else :code="travelCode" />
            </div>
            <div>
              <button type="button" style="padding: 8px 16px; border-radius: 999px; border: 1px solid var(--line); background: #fff; font-size: 13px; font-weight: 700; cursor: pointer; color: var(--ink); transition: all 0.2s;" @click="triggerPhotoPicker">
                <span class="material-symbols-rounded" style="font-size: 16px; vertical-align: middle; margin-right: 4px;">photo_camera</span>사진 변경
              </button>
              <input ref="photoInput" type="file" :accept="IMAGE_UPLOAD_ACCEPT" style="display: none;" @change="onPhotoSelected" />
              <button v-if="!useDefaultPhoto && (displayUser.profileImageUrl || pendingProfilePhotoUrl)" type="button"
                :disabled="photoPreparing || profileSaving" class="default-photo" @click="chooseDefaultPhoto">기본 프로필로 변경</button>
              <p v-if="photoNotice" style="margin: 8px 0 0; font-size: 12px; color: var(--muted); font-weight: 600;">{{ photoNotice }}</p>
            </div>
          </div>

          <!-- 이름 -->
          <div style="margin-bottom: 20px;">
            <label style="display: block; font-size: 13px; font-weight: 800; color: var(--ink); margin-bottom: 8px;">이름</label>
            <input v-model="profileForm.displayName" type="text" style="width: 100%; height: 44px; border: 1px solid var(--line); border-radius: 14px; padding: 0 16px; font-size: 14px; outline: none; transition: border-color 0.2s; box-sizing: border-box;" onfocus="this.style.borderColor='var(--violet)'" onblur="this.style.borderColor='var(--line)'" />
          </div>

          <!-- 소개 -->
          <div style="margin-bottom: 20px;">
            <label style="display: block; font-size: 13px; font-weight: 800; color: var(--ink); margin-bottom: 8px;">소개</label>
            <textarea v-model="profileForm.intro" rows="3" style="width: 100%; border: 1px solid var(--line); border-radius: 14px; padding: 12px 16px; font-size: 14px; outline: none; resize: vertical; transition: border-color 0.2s; font-family: inherit; line-height: 1.6; box-sizing: border-box;" onfocus="this.style.borderColor='var(--violet)'" onblur="this.style.borderColor='var(--line)'"></textarea>
          </div>

          <!-- 게시글 공개 범위 -->
          <div style="margin-bottom: 20px;">
            <label style="display: block; font-size: 13px; font-weight: 800; color: var(--ink); margin-bottom: 10px;">
              <span class="material-symbols-rounded" style="font-size: 16px; vertical-align: middle; margin-right: 4px;">visibility</span>게시글 공개 범위
            </label>
            <div style="display: flex; gap: 10px;">
              <label style="flex: 1; display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-radius: 14px; border: 2px solid; cursor: pointer; transition: all 0.2s;"
                :style="{
                  borderColor: profileForm.visibility === 'public' ? 'var(--violet)' : 'var(--line)',
                  background: profileForm.visibility === 'public' ? 'rgba(0, 102, 255, 0.04)' : '#fff',
                }">
                <input type="radio" v-model="profileForm.visibility" value="public" style="accent-color: var(--violet);" />
                <div>
                  <strong style="font-size: 14px; display: block;">전체 공개</strong>
                  <span style="font-size: 12px; color: var(--muted);">모든 사용자가 볼 수 있습니다</span>
                </div>
              </label>
              <label style="flex: 1; display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-radius: 14px; border: 2px solid; cursor: pointer; transition: all 0.2s;"
                :style="{
                  borderColor: profileForm.visibility === 'followers' ? 'var(--violet)' : 'var(--line)',
                  background: profileForm.visibility === 'followers' ? 'rgba(0, 102, 255, 0.04)' : '#fff',
                }">
                <input type="radio" v-model="profileForm.visibility" value="followers" style="accent-color: var(--violet);" />
                <div>
                  <strong style="font-size: 14px; display: block;">팔로워만</strong>
                  <span style="font-size: 12px; color: var(--muted);">팔로워만 볼 수 있습니다</span>
                </div>
              </label>
            </div>
          </div>

          <!-- 에러 메시지 -->
          <div v-if="profileError" role="alert" style="margin: 16px 0; padding: 10px 14px; border-radius: 10px; background: rgba(220, 38, 38, 0.08); border: 1px solid rgba(220, 38, 38, 0.2); color: #dc2626; font-size: 13px; font-weight: 600;">
            {{ profileError }}
          </div>

          <!-- 저장 버튼 -->
          <div :style="{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: profileError ? '0' : '16px' }">
            <button type="button" style="padding: 12px 24px; border-radius: 14px; border: 1px solid var(--line); background: #fff; font-size: 14px; font-weight: 700; cursor: pointer; color: var(--ink); transition: all 0.2s;" @click="closeProfileEdit">취소</button>
            <button type="button" :disabled="profileSaving || photoPreparing" style="padding: 12px 28px; border-radius: 14px; border: none; background: var(--action-blue); color: #fff; font-size: 14px; font-weight: 800; cursor: pointer; transition: all 0.2s; opacity: 1;" @click="saveProfile">
              <span class="material-symbols-rounded" style="font-size: 16px; vertical-align: middle; margin-right: 4px;">save</span>{{ photoPreparing ? '이미지 준비 중...' : profileSaving ? '저장 중...' : '저장' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style scoped src="@/styles/passport.css"></style>
