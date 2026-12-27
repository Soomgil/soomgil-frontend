<script setup lang="ts">
import { nextTick, ref, computed, onMounted, onUnmounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { communityApi } from "@/api/community.api";
import type {
  CommunityPostDetail,
  CommunityPostSummary,
} from "@/types/community";
import AppShell from "@/components/layout/AppShell.vue";
import EmptyState from "@/components/common/EmptyState.vue";
import ErrorState from "@/components/common/ErrorState.vue";
import LoadingState from "@/components/common/LoadingState.vue";
import StoryReactionIcon from "@/components/community/StoryReactionIcon.vue";
import PopularStoryCarousel from "@/components/community/PopularStoryCarousel.vue";
import StoryWriteModal from "@/components/community/StoryWriteModal.vue";
import { useModal } from "@/composables/useModal";
import { useToast } from "@/composables/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { useLocale } from "@/i18n";

const router = useRouter();
const route = useRoute();
const toast = useToast();
const { tr } = useLocale();
const auth = useAuthStore();
import { FALLBACK_IMAGE, printDate, toStoryView, useStoryAuthors, type StoryView } from '@/composables/useStoryView'
import StoryDetailOverlay from '@/components/community/StoryDetailOverlay.vue'
const { enrichPostAuthors } = useStoryAuthors()
const selectedStoryId = ref<string | null>(null)
function openStory(story: StoryView) { selectedStoryId.value = story.id }
function updateStory(post: CommunityPostDetail) {
  const index = posts.value.findIndex(item => item.id === post.id)
  if (index >= 0) posts.value[index] = post
}
function removeStory(id: string) {
  posts.value = posts.value.filter(item => item.id !== id)
}
const posts = ref<CommunityPostSummary[]>([]);
const loading = ref(true);
const loadError = ref("");

const searchQuery = ref("");
const currentPage = ref(1);
const sortBy = ref<'latest' | 'likes' | 'comments'>('latest');
const latestView = ref<"grid" | "list">("grid");
const brokenStoryImages = ref(new Set<string>());
function markStoryImageBroken(id: string) { brokenStoryImages.value = new Set(brokenStoryImages.value).add(id); }
const storyWriteModal = useModal();
function openUserProfile(userId: string | null) {
  if (userId) router.push(`/mypage/${userId}`);
}

const PER_PAGE = 8;
const stories = computed(() => posts.value.map(toStoryView))
const topic = ref('');
const topics = computed(() => {
  const counts = new Map<string, number>();
  for (const story of stories.value) {
    for (const tag of story.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].sort((a,b) => b[1] - a[1]).slice(0, 6).map(([tag]) => tag);
});
watch(topics, tags => { if (!tags.includes(topic.value)) topic.value = '' });
const filteredStories = computed(() => {
  const matches = topic.value ? stories.value.filter(s => s.tags.includes(topic.value)) : stories.value;
  const q = searchQuery.value.trim().toLowerCase();
  const results = !q ? matches : matches.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.author.toLowerCase().includes(q) ||
      s.tags.some((t) => ('#' + t).toLowerCase().includes(q)),
  );
  const field = sortBy.value;
  return [...results].sort((a, b) => {
    if (field !== 'latest') return b[field] - a[field];
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  });
});

const popularStories = computed(() =>
  [...stories.value].sort((a, b) => b.likes - a.likes).slice(0, 3),
);

function openPopularStory(id: string) {
  const story = popularStories.value.find((item) => item.id === id);
  if (story) void openStory(story);
}

const totalPages = computed(() => Math.ceil(filteredStories.value.length / PER_PAGE));

const pagedStories = computed(() => {
  const start = (currentPage.value - 1) * PER_PAGE;
  return filteredStories.value.slice(start, start + PER_PAGE);
});

async function loadPosts() {
  loading.value = true;
  loadError.value = "";
  try {
    const response = await communityApi.getPosts({ page: 0, size: 100 });
    await enrichPostAuthors(response.items);
    posts.value = response.items;
    const requestedStoryId = typeof route.query.story === "string" ? route.query.story : null;
    const requestedStory = requestedStoryId
      ? stories.value.find((story) => story.id === requestedStoryId)
      : null;
    if (requestedStory) openStory(requestedStory);
  } catch {
    loadError.value = "커뮤니티 게시글을 불러오지 못했습니다.";
  } finally {
    loading.value = false;
  }
}

function goPage(page: number) {
  if (page < 1 || page > totalPages.value) return;
  currentPage.value = page;
}



function openWriter() {
  if (!auth.isAuthenticated) {
    void router.push({ name: "Login", query: { redirect: "/community" } });
    return;
  }
  storyWriteModal.open();
}

const likingPostIds = ref(new Set<string>());
const likeAnimatingPostIds = ref(new Set<string>());
const likeAnimationTimers = new Map<string, ReturnType<typeof setTimeout>>();

function playCardLikeAnimation(postId: string) {
  const previousTimer = likeAnimationTimers.get(postId);
  if (previousTimer) clearTimeout(previousTimer);
  likeAnimatingPostIds.value = new Set(likeAnimatingPostIds.value).add(postId);
  likeAnimationTimers.set(postId, setTimeout(() => {
    const next = new Set(likeAnimatingPostIds.value);
    next.delete(postId);
    likeAnimatingPostIds.value = next;
    likeAnimationTimers.delete(postId);
  }, 700));
}

onUnmounted(() => {
  likeAnimationTimers.forEach(clearTimeout);
  likeAnimationTimers.clear();
});

async function toggleStoryLike(story: StoryView) {
  if (likingPostIds.value.has(story.id)) return;
  likingPostIds.value = new Set(likingPostIds.value).add(story.id);
  try {
    const summary = posts.value.find((post) => post.id === story.id);
    const liked = summary?.likedByMe ?? story.likedByMe;
    const result = liked
      ? await communityApi.unlikePost(story.id)
      : await communityApi.likePost(story.id);
    if (summary) {
      summary.likedByMe = result.liked;
      summary.likeCount = result.likeCount;
    }
    if (result.liked) playCardLikeAnimation(story.id);
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } }).response?.status;
    toast.error(
      status === 401 ? "좋아요를 누르려면 로그인이 필요합니다." : "좋아요를 반영하지 못했습니다.",
    );
  } finally {
    const next = new Set(likingPostIds.value);
    next.delete(story.id);
    likingPostIds.value = next;
  }
}

function handlePostPublished(_post: CommunityPostDetail) {
  storyWriteModal.close();
  currentPage.value = 1;
  void loadPosts();
}

watch([searchQuery, topic, sortBy], () => {
  currentPage.value = 1;
});
onMounted(async () => {
  const q = typeof route.query.q === "string" ? route.query.q.trim() : "";
  if (q) searchQuery.value = q;
  await loadPosts();
});
watch(
  () => route.fullPath,
  (next, prev) => {
    if (next === "/community" && prev !== "/community") {
      currentPage.value = 1;
      void loadPosts();
    }
  },
);
</script>

<template>
  <AppShell paper>
    <main class="community-paper">
      <section class="story-hero editorial-banner" aria-labelledby="stories-title">
        <img class="story-scene" src="@/assets/backgrounds/community-scene-journal.jpg" alt="" fetchpriority="high" />
        <div class="story-intro">
          <div class="story-copy">
            <h1 id="stories-title">{{ tr('여행 이야기', 'Travel stories') }}</h1>
            <p>{{ tr('다녀온 곳의 추억을 나누고, 다음 여행의 힌트를 찾아보세요.', 'Share your memories and find ideas for your next trip.') }}</p>
          </div>
        </div>
      </section>
      <section class="section community-page">
        <LoadingState v-if="loading" />
        <ErrorState v-else-if="loadError" :message="loadError" @retry="loadPosts" />
        <EmptyState
          v-else-if="stories.length === 0"
          icon="auto_stories"
          title="아직 공개된 여행기가 없어요"
          description="다녀온 여행을 기록하고 다른 여행자들과 나눠보세요."
          action-label="첫 여행기 작성하기"
          @action="openWriter"
        />

        <div v-if="!loading && !loadError && stories.length" class="community-content-container">
          <section v-if="popularStories.length" class="today-pick-section" aria-label="인기 여행기">
            <PopularStoryCarousel :stories="popularStories" :fallback-image="FALLBACK_IMAGE" @open="openPopularStory" />
          </section>

          <section class="latest-stories-section" id="latest-stories">
            <div class="latest-stories-header">
              <div class="latest-stories-title">
                <h2>{{ tr('여행기 둘러보기', 'Explore stories') }}</h2>
              </div>
              <div class="story-results">
                <label class="story-sort">
                  <span class="material-symbols-rounded" aria-hidden="true">sort</span>
                  <select v-model="sortBy" aria-label="여행기 정렬">
                    <option value="latest">{{ tr('최신순', 'Newest') }}</option>
                    <option value="likes">{{ tr('좋아요순', 'Most liked') }}</option>
                    <option value="comments">{{ tr('댓글순', 'Most discussed') }}</option>
                  </select>
                  <span class="material-symbols-rounded" aria-hidden="true">expand_more</span>
                </label>
                <div class="story-view-toggle" role="group" aria-label="최근 게시물 보기 방식">
                  <button type="button" aria-label="그리드 보기" :aria-pressed="latestView === 'grid'" @click="latestView = 'grid'"><span class="material-symbols-rounded" aria-hidden="true">grid_view</span><span>그리드</span></button>
                  <button type="button" aria-label="리스트 보기" :aria-pressed="latestView === 'list'" @click="latestView = 'list'"><span class="material-symbols-rounded" aria-hidden="true">view_agenda</span><span>리스트</span></button>
                </div>
              </div>
            </div>
            <div class="story-toolbar">
              <div v-if="topics.length" class="story-topics" role="group" aria-label="여행기 태그">
                <button type="button" :aria-pressed="!topic" @click="topic = ''">{{ tr('전체', 'All') }}</button>
                <button v-for="tag in topics" :key="tag" type="button" :aria-pressed="topic === tag"
                  @click="topic = topic === tag ? '' : tag" data-no-translate>#{{ tag }}</button>
              </div>
              <div class="story-search-controls">
                <button type="button" class="story-compose" @click="openWriter">
                  <span class="material-symbols-rounded" aria-hidden="true">edit</span>
                  {{ tr('여행기 쓰기', 'Write a story') }}
                </button>
                <label class="story-search-field" :class="{ filled:searchQuery }">
                  <span class="material-symbols-rounded" aria-hidden="true">search</span>
                  <input
                    v-model="searchQuery"
                    type="search"
                    placeholder="제목, 작성자, 태그 검색"
                    aria-label="여행기 검색"
                  />
                </label>
              </div>
            </div>
            <div v-if="!filteredStories.length" class="community-empty" role="status">
              <span class="material-symbols-rounded" aria-hidden="true">travel_explore</span>
              {{ tr('조건에 맞는 여행기가 없어요.', 'No matching stories.') }}
              <button type="button" @click="topic = ''; searchQuery = ''">{{ tr('모든 여행기 보기', 'Show all stories') }}</button>
            </div>
            <div class="story-card-grid" :class="{ 'story-card-grid--list': latestView === 'list' }" :data-view="latestView" data-stories-list>
              <article
                v-for="story in pagedStories"
                :key="story.id"
                class="story-tile"
                tabindex="0"
                role="button"
                @keydown.enter.self="openStory(story)"
                @keydown.space.self.prevent="openStory(story)"
                @click.prevent="openStory(story)"
              >
                <div class="story-tile-image-wrap" :class="{ 'story-tile-image-wrap--empty': story.image === FALLBACK_IMAGE || brokenStoryImages.has(story.id) }">
                  <img v-if="story.image !== FALLBACK_IMAGE && !brokenStoryImages.has(story.id)" class="story-tile-image" :src="story.image" :alt="story.title" loading="lazy" @error="markStoryImageBroken(story.id)" />
                  <div v-else class="story-photo-placeholder"><span class="material-symbols-rounded" aria-hidden="true">photo_camera</span><span>글로 남긴 여행의 한 장면</span></div>
                  <button
                    type="button"
                    class="story-tile-like"
                    :class="{ active: story.likedByMe, 'heart-animate': likeAnimatingPostIds.has(story.id) }"
                    :disabled="likingPostIds.has(story.id)"
                    :aria-pressed="story.likedByMe"
                    aria-label="좋아요"
                    @click.stop="toggleStoryLike(story)"
                  >
                    <StoryReactionIcon kind="like" />
                  </button>
                </div>
                <div class="story-tile-body">
                  <button
                    type="button"
                    class="story-tile-author"
                    @click.stop="openUserProfile(story.authorUserId)"
                  >
                    <span class="story-tile-avatar">
                      <img
                        v-if="story.authorProfileImageUrl"
                        :src="story.authorProfileImageUrl"
                        :alt="`${story.author} 프로필 사진`"
                      />
                      <span v-else>{{ story.avatar }}</span>
                    </span>
                    <span class="story-tile-author-name">
                      <strong data-no-translate>{{ story.author }}</strong>
                      <span data-no-translate class="muted small">{{ story.location }}</span>
                    </span>
                  </button>
                  <time v-if="printDate(story.publishedAt)" :datetime="story.publishedAt">{{ printDate(story.publishedAt) }}</time>
                  <h3 data-no-translate class="story-tile-title">{{ story.title }}</h3>
                  <p data-no-translate v-if="story.summary" class="story-tile-summary">{{ story.summary }}</p>
                  <div v-if="story.tags.length" class="story-tile-tags" data-no-translate>
                    <span
                      v-for="tag in story.tags.slice(0, 3)"
                      :key="tag"
                      class="story-tag"
                      :title="'#' + tag"
                    >#{{ tag }}</span>
                  </div>
                  <div class="story-tile-footer">
                    <span class="story-tile-stat">
                      <StoryReactionIcon kind="like" />
                      <span class="stat-label">{{ tr('좋아요', 'Likes') }}</span>{{ story.likes }}
                    </span>
                    <span class="story-tile-stat">
                      <StoryReactionIcon kind="comment" />
                      <span class="stat-label">{{ tr('댓글', 'Comments') }}</span>{{ story.comments }}
                    </span>
                  </div>
                </div>
              </article>
            </div>

            <div v-if="totalPages > 1" class="community-pagination">
              <button
                type="button"
                class="pg-btn pg-arrow"
                :disabled="currentPage === 1"
                aria-label="이전 페이지"
                @click="goPage(currentPage - 1)"
              >
                <span class="material-symbols-rounded">chevron_left</span>
              </button>
              <button
                v-for="page in totalPages"
                :key="page"
                type="button"
                class="pg-btn pg-num"
                :class="{ active: page === currentPage }"
                :aria-label="`${page} 페이지`"
                :aria-current="page === currentPage ? 'page' : undefined"
                @click="goPage(page)"
              >
                {{ page }}
              </button>
              <button
                type="button"
                class="pg-btn pg-arrow"
                :disabled="currentPage === totalPages"
                aria-label="다음 페이지"
                @click="goPage(currentPage + 1)"
              >
                <span class="material-symbols-rounded">chevron_right</span>
              </button>
            </div>
          </section>
        </div>
      </section>
    </main>


    <StoryDetailOverlay v-if="selectedStoryId" :stories="stories" :initial-story-id="selectedStoryId"
      @close="selectedStoryId = null" @updated="updateStory" @deleted="removeStory" />
    <StoryWriteModal v-if="storyWriteModal.isOpen.value" @close="storyWriteModal.close()" @published="handlePostPublished" />
  </AppShell>
</template>

<style scoped>
/* ===== Page layout ===== */
.community-page {
  padding-top: 32px;
}
.section-title.compact-title {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
}

/* ===== Hero (text-only, 다른 페이지 레이아웃과 일관) ===== */
.community-hero-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 32px;
  margin-bottom: var(--page-hero-bottom-space);
  flex-wrap: wrap;
  padding: 0 4px;
}
.community-hero-text {
  flex: 1 1 480px;
  min-width: 0;
}
.community-hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 14px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(0, 102, 255, 0.08);
  color: var(--violet);
  font-size: 12px;
  letter-spacing: 0.12em;
}
.community-hero-eyebrow .material-symbols-rounded {
  font-size: 16px;
}
.community-hero-title {
  margin: 0 0 18px;
  font-size: clamp(32px, 4.2vw, 52px);
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-weight: 900;
  color: var(--ink);
  word-break: keep-all;
}
.community-hero-gradient {
  background: linear-gradient(135deg, var(--violet) 0%, var(--blue) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  color: transparent;
}
.community-hero-lead {
  margin: 0;
  max-width: none;
  font-size: clamp(15px, 1.2vw, 18px);
  line-height: 1.75;
  color: var(--muted);
  white-space: nowrap;
  word-break: keep-all;
}
.community-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 20px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: -0.01em;
  cursor: pointer;
  border: 1px solid transparent;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
  white-space: nowrap;
}
.community-pill .material-symbols-rounded {
  font-size: 18px;
}
.community-pill-primary {
  background: linear-gradient(135deg, var(--violet), var(--blue));
  color: #fff;
  box-shadow: 0 10px 24px rgba(0, 102, 255, 0.22);
}
.community-pill-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 32px rgba(0, 102, 255, 0.28);
}
.story-write-pill {
  height: 40px;
  min-height: 40px;
  padding-top: 0;
  padding-bottom: 0;
  white-space: nowrap;
}

/* ===== Content container ===== */
.community-content-container {
  padding: clamp(24px, 2.6vw, 36px);
  border-radius: 24px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.95), rgba(246, 249, 255, 0.85));
  border: 1px solid rgba(227, 234, 244, 0.8);
  box-shadow:
    0 24px 48px rgba(0, 50, 150, 0.06),
    0 6px 16px rgba(0, 102, 255, 0.03);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
}

/* ===== Today Pick ===== */
.today-pick-section {
  padding-bottom: 28px;
  margin-bottom: clamp(32px, 4vw, 56px);
  border-bottom: 1px dashed rgba(0, 102, 255, 0.18);
}
.today-pick-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: clamp(28px, 4vw, 56px);
  align-items: center;
}
.today-pick-visual {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
.polaroid-wrap {
  display: flex;
  justify-content: center;
  perspective: 1600px;
  padding: 28px 8px 28px;
}
.polaroid-card {
  position: relative;
  display: block;
  width: 100%;
  max-width: 360px;
  padding: 16px 16px 24px;
  background: #fff;
  border-radius: 4px;
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.08),
    0 22px 40px rgba(0, 30, 90, 0.18),
    0 10px 20px rgba(0, 30, 90, 0.1);
  transform: rotate(-4deg);
  transition: transform 0.45s cubic-bezier(0.2, 0.7, 0.2, 1), box-shadow 0.45s ease;
  cursor: pointer;
  text-align: left;
  border: 0;
}
.polaroid-card:hover {
  transform: rotate(-1.5deg) translateY(-6px);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.08),
    0 30px 56px rgba(0, 30, 90, 0.22),
    0 14px 26px rgba(0, 30, 90, 0.12);
}
.polaroid-tape {
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%) rotate(-4deg);
  width: 92px;
  height: 24px;
  background: linear-gradient(
    180deg,
    rgba(255, 200, 87, 0.72),
    rgba(255, 200, 87, 0.5)
  );
  border-radius: 2px;
  box-shadow:
    0 4px 8px rgba(0, 0, 0, 0.1),
    inset 0 0 0 1px rgba(255, 255, 255, 0.3);
}
.polaroid-image {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 2px;
  overflow: hidden;
  background: #eef3fb;
}
.polaroid-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s ease;
  filter: saturate(0.92) contrast(1.02);
}
.polaroid-card:hover .polaroid-image img {
  transform: scale(1.04);
}
.polaroid-caption {
  padding: 16px 6px 2px;
  text-align: center;
}
.polaroid-title {
  margin: 0 0 8px;
  font-family: "Cafe24Rounded", "Pretendard Variable", Pretendard, sans-serif;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.polaroid-author {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--muted);
  font-weight: 700;
}
.polaroid-author .material-symbols-rounded {
  font-size: 14px;
  color: var(--violet);
}
.polaroid-stats {
  display: flex;
  justify-content: center;
  gap: 14px;
  padding-top: 10px;
  border-top: 1px dashed rgba(0, 102, 255, 0.18);
}
.polaroid-stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
}
.polaroid-stat .material-symbols-rounded {
  font-size: 14px;
  color: var(--rose);
}
.polaroid-stat:last-child .material-symbols-rounded {
  color: var(--violet);
}

.today-pick-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}
.today-pick-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #fff;
  background: linear-gradient(135deg, var(--rose), #ff8a5c);
  box-shadow: 0 8px 18px rgba(255, 92, 141, 0.28);
}
.today-pick-label .material-symbols-rounded {
  font-size: 14px;
}
.today-pick-title {
  margin: 0;
  font-size: clamp(24px, 2.6vw, 34px);
  font-weight: 900;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--ink);
  word-break: keep-all;
}
.today-pick-summary {
  margin: 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.today-pick-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tag-soft {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 800;
  color: var(--violet);
  background: rgba(0, 102, 255, 0.08);
  border: 1px solid rgba(0, 102, 255, 0.12);
}
.today-pick-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 8px;
  flex-wrap: wrap;
}
.today-pick-cta {
  padding: 12px 22px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 800;
  box-shadow: 0 12px 28px rgba(0, 102, 255, 0.22);
}
.today-pick-cta .material-symbols-rounded {
  font-size: 18px;
}
.today-pick-nav {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: min(100%, 360px);
  margin-top: 0;
}
.today-pick-nav .carousel-btn {
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 50, 150, 0.06);
  transition: all 0.2s ease;
}
.today-pick-nav .carousel-btn:hover {
  border-color: rgba(0, 102, 255, 0.4);
  color: var(--violet);
  transform: translateY(-2px);
  box-shadow: 0 8px 18px rgba(0, 102, 255, 0.12);
}
.today-pick-nav .carousel-btn .material-symbols-rounded {
  font-size: 20px;
}
.today-pick-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 38px;
  padding: 0 2px;
}
.today-pick-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(0, 102, 255, 0.2);
  cursor: pointer;
  transition: all 0.25s ease;
}
.today-pick-dot.active {
  width: 26px;
  background: linear-gradient(135deg, var(--violet), var(--blue));
}
.today-pick-dot:hover:not(.active) {
  background: rgba(0, 102, 255, 0.4);
}

/* ===== Latest stories section ===== */
.latest-stories-section {
  scroll-margin-top: 96px;
}
.latest-stories-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 28px;
  flex-wrap: nowrap;
}
.latest-stories-title {
  display: flex;
  align-items: center;
  gap: 14px;
}
.latest-stories-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  font-size: 24px;
  color: #fff;
  background: linear-gradient(135deg, var(--violet), var(--blue));
  box-shadow: 0 10px 22px rgba(0, 102, 255, 0.22);
}
.latest-stories-eyebrow {
  margin: 0 0 4px;
  color: var(--violet);
  font-size: 11px;
  letter-spacing: 0.14em;
}
.latest-stories-title h2 {
  margin: 0;
  font-size: clamp(22px, 2.4vw, 28px);
  font-weight: 900;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.latest-stories-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex: 0 0 auto;
  min-width: max-content;
  flex-wrap: nowrap;
}
.community-story-search {
  width: 220px;
  flex: 0 0 220px;
  min-width: 0;
}
.community-story-search input {
  min-height: 40px;
  border-radius: 999px;
  padding: 0 50px 0 16px;
  font-size: 13px;
  font-weight: 700;
}
.community-story-search .search-box__button {
  top: 4px;
  width: 32px;
  height: 32px;
  min-height: 32px;
  border-radius: 50%;
}
.filter-pill {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 10px rgba(0, 50, 150, 0.06);
  transition: all 0.2s ease;
}
.filter-pill:hover {
  border-color: rgba(0, 102, 255, 0.4);
  color: var(--violet);
  transform: translateY(-2px);
}
.filter-pill .material-symbols-rounded {
  font-size: 20px;
}

/* ===== Story card grid (폴라로이드 컨셉 - 각진 직사각형 + 미세 흩뜨림) ===== */
.story-card-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}
.story-tile {
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition:
    transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1),
    box-shadow 0.25s ease,
    border-color 0.25s ease;
  box-shadow: 0 4px 10px rgba(0, 50, 150, 0.04);
}
.story-tile:nth-child(4n + 1) {
  transform: rotate(-0.6deg) translateY(3px);
}
.story-tile:nth-child(4n + 2) {
  transform: rotate(0.5deg) translateY(-2px);
}
.story-tile:nth-child(4n + 3) {
  transform: rotate(-0.4deg) translateY(2px);
}
.story-tile:nth-child(4n + 4) {
  transform: rotate(0.7deg) translateY(-3px);
}
.story-tile:hover {
  transform: rotate(0deg) translateY(-8px);
  border-color: rgba(0, 102, 255, 0.22);
  z-index: 2;
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.05),
    0 22px 44px rgba(0, 30, 90, 0.14),
    0 8px 18px rgba(0, 102, 255, 0.07);
}
.story-tile-image-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  background: #eef3fb;
  overflow: hidden;
}
.story-tile-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.5s ease;
}
.story-tile:hover .story-tile-image {
  transform: scale(1.05);
}
.story-tile-like {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
  transition: all 0.2s ease;
}
.story-tile-like, .story-heart-button { --heart-color:#93a8be; }
.story-tile-like.active, .story-heart-button.active { --heart-color:#ef4776; }
.story-tile-like .reaction-icon, .story-heart-button .reaction-icon { font-size:20px; }
.story-tile-like:hover {
  transform: scale(1.08);
  color: var(--rose);
}
.story-tile-like.active {
  color: var(--rose);
}

.story-tile-like.heart-animate .reaction-icon {
  animation: community-card-heart-pop 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}
.story-tile-like.heart-animate::after {
  content: "♥";
  position: absolute;
  top: 1px;
  left: 50%;
  margin-left: -5px;
  color: #f16c8b;
  pointer-events: none;
  animation: community-card-heart-float 0.65s ease-out forwards;
}
@keyframes community-card-heart-pop {
  0% { transform: scale(0.65); }
  45% { transform: scale(1.4) rotate(-12deg); }
  75% { transform: scale(0.92); }
  100% { transform: scale(1); }
}
@keyframes community-card-heart-float {
  from { opacity: 0.9; transform: translateY(0) scale(0.7); }
  to { opacity: 0; transform: translateY(-28px) scale(1.25); }
}
.story-tile-like:disabled {
  opacity: 0.6;
  cursor: progress;
}
.story-tile-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px 18px;
}
.story-tile-author {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: left;
  max-width: 100%;
}
.story-tile-avatar {
  width: 28px;
  height: 28px;
  min-width: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--violet), var(--blue));
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 900;
  overflow: hidden;
  box-shadow: 0 4px 8px rgba(0, 102, 255, 0.18);
}
.story-tile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.story-tile-author-name {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.story-tile-author-name strong {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.story-tile-author-name .muted {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.story-tile-author:hover .story-tile-author-name strong {
  color: var(--violet);
}
.story-tile-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--ink);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.story-tile-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.story-tile-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.story-tile-footer {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 14px;
  color: #71889c;
  font-size: 12px;
}
.story-tile-stat {
  display: flex;
  align-items: center;
  gap: 6px;
}
.story-tile-stat .material-symbols-rounded {
  font-size: 16px;
  color: inherit;
}

/* ===== Pagination (평범한 숫자 방식) ===== */
.community-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  margin-top: 40px;
  flex-wrap: wrap;
}
.pg-btn {
  min-width: 38px;
  height: 38px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}
.pg-btn:hover:not(:disabled):not(.active) {
  border-color: rgba(0, 102, 255, 0.4);
  color: var(--violet);
  background: rgba(0, 102, 255, 0.04);
  transform: translateY(-1px);
}
.pg-num.active {
  background: linear-gradient(135deg, var(--violet), var(--blue));
  border-color: transparent;
  color: #fff;
  box-shadow: 0 8px 18px rgba(0, 102, 255, 0.22);
  cursor: default;
}
.pg-arrow .material-symbols-rounded {
  font-size: 20px;
}
.pg-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* ===== Responsive ===== */
@media (max-width: 1200px) {
  .story-card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1024px) {
  .community-hero-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
  }
  .today-pick-grid {
    grid-template-columns: 1fr;
    gap: 36px;
  }
  .polaroid-wrap {
    padding: 24px 0 28px;
  }
  .polaroid-card {
    max-width: 380px;
  }
  .today-pick-nav {
    width: min(100%, 380px);
  }
  .story-card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .latest-stories-tools {
    min-width: max-content;
  }
  .community-story-search {
    flex: 0 0 220px;
  }
}
@media (max-width: 768px) {
  .community-page {
    padding: 24px 16px;
  }
  .community-content-container {
    padding: 20px 16px;
    border-radius: 18px;
  }
  .today-pick-grid {
    gap: 28px;
  }
  .polaroid-card {
    transform: rotate(-3deg);
    padding: 14px 14px 20px;
  }
  .story-card-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .story-tile:nth-child(4n + 1),
  .story-tile:nth-child(4n + 2),
  .story-tile:nth-child(4n + 3),
  .story-tile:nth-child(4n + 4) {
    transform: none;
  }
  .latest-stories-header {
    align-items: flex-start;
    flex-direction: column;
    flex-wrap: wrap;
  }
  .latest-stories-tools {
    width: 100%;
    min-width: 0;
    justify-content: flex-start;
  }
  .community-story-search {
    flex: 1 1 auto;
    width: auto;
    max-width: none;
  }
}
@media (max-width: 480px) {
  .community-hero-title {
    font-size: clamp(26px, 7vw, 34px);
  }
  .community-hero-lead {
    white-space: normal;
  }
  .community-pill {
    padding: 10px 14px;
    font-size: 13px;
    flex: 1 1 calc(50% - 8px);
  }
  .today-pick-actions {
    gap: 10px;
  }
  .today-pick-cta {
    flex: 1;
  }
  .today-pick-nav {
    width: 100%;
    justify-content: center;
  }
  .filter-pill {
    display: none;
  }
}

/* 화이트 여행 매거진: 인기 폴라로이드와 최신 피드를 구분한다. */
:global(body:has(.community-paper)) { background: #F8FBFF; }
.community-paper { background: #F8FBFF; color: #35465A; }
.community-paper .community-page { max-width: 1200px; padding: 48px 32px 64px; margin: auto; }
.community-paper .community-hero-header { margin-bottom: 44px; padding: 0; }
.community-paper .community-hero-eyebrow { padding: 0; background: none; color: #647C92; font-size: 11px; }
.community-paper .community-hero-eyebrow .material-symbols-rounded { display: none; }
.community-paper .community-hero-title { font-family: 'Noto Serif KR', Batang, serif; font-size: 40px; font-weight: 500; line-height: 1.4; color: #35465A; }
.community-paper .community-hero-lead { color: #647C92; font-size: 14px; margin-top: 12px; }
.community-paper .community-content-container { background: transparent; box-shadow: none; border: 0; padding: 0; border-radius: 0; }
.community-paper .today-pick-section { background: transparent; border: 0; padding: 0 0 44px; margin: 0 0 36px; box-shadow: none; border-bottom: 1px solid #EAF4FF; border-radius: 0; }
.popular-heading { margin-bottom: 24px; }
.popular-heading .eyebrow { color: #647C92; font-size: 10px; letter-spacing: .12em; }
.popular-heading h2, .community-paper .latest-stories-title h2 { font-family: 'Noto Serif KR', Batang, serif; color: #427EAD; font-size: 26px; font-weight: 500; margin: 6px 0; }
.popular-heading > p:last-child { color: #647C92; font-size: 12px; margin: 8px 0; }
.popular-gallery { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 28px; padding: 12px 8px 20px; }
.community-paper .polaroid-card { width: 100%; min-width: 0; padding: 12px 12px 18px; background: #FFFFFF; border: 1px solid #EAF4FF; border-radius: 2px; box-shadow: 0 8px 20px rgb(51 89 125 / 8%); transform: rotate(var(--tilt)); text-align: left; transition: transform .2s, box-shadow .2s; }
.community-paper .polaroid-card:hover { transform: translateY(-5px) rotate(0); box-shadow: 0 12px 26px rgb(51 89 125 / 12%); }
.community-paper .polaroid-image { width: 100%; aspect-ratio: 4/3; height: auto; border-radius: 0; background: #EAF4FF; display: grid; place-items: center; }
.popular-no-photo { font-size: 40px; color: #647C92; }
.community-paper .polaroid-image img { width: 100%; height: 100%; object-fit: cover; }
.community-paper .polaroid-caption { padding: 16px 6px 0; }
.community-paper .polaroid-title { font-family: 'Noto Serif KR', Batang, serif; color: #35465A; font-size: 21px; font-weight: 500; line-height: 1.5; }
.community-paper .polaroid-author { color: #647C92; font-size: 12px; gap: 8px; }
.community-paper .polaroid-stats { justify-content: flex-end; gap: 14px; margin-top: 12px; }
.community-paper .polaroid-stat, .community-paper .polaroid-stat .material-symbols-rounded { color: #647C92; font-size: 12px; }
.community-paper .latest-stories-header { gap: 20px; margin-bottom: 28px; flex-wrap: wrap; }
.community-paper .latest-stories-icon { display: none; }
.community-paper .latest-stories-eyebrow { color: #647C92; }
.community-paper .latest-stories-tools { gap: 12px; }
.community-paper .community-story-search { order: 0; background: #fff; box-shadow: none; border: 1px solid #DFEAF5; }
.community-paper .story-write-pill { order: 1; }
.community-paper .story-card-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 36px 28px; }
.community-paper .story-tile { align-self: start; background: transparent; border: 0; box-shadow: none; border-radius: 0; overflow: visible; transform: none; }
.community-paper .story-tile:hover { background: #EAF4FF; box-shadow: none; transform: none; }
.community-paper .story-tile:focus-visible, .community-paper .polaroid-card:focus-visible { outline: 2px solid #647C92; outline-offset: 5px; }
.community-paper .story-tile-image-wrap { aspect-ratio: 4/3; height: auto; border-radius: 14px; overflow: hidden; }
.community-paper .story-tile-image-wrap--empty { aspect-ratio: auto; height: 44px; background: #EAF4FF; }
.community-paper .story-tile-body { padding: 18px 4px 0; }
.community-paper .story-tile-title { color: #35465A; font-size: 19px; font-weight: 600; line-height: 1.5; }
.community-paper .story-tile-summary { color: #647C92; font-size: 13px; line-height: 1.75; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.community-paper .story-tile-avatar { background: #EAF4FF; color: #647C92; }
.community-paper .story-tile-footer { border-top: 0; color: #71889C; }
.community-paper .tag-soft { min-height:24px; padding:0 10px; border:1px solid #d7e6f0; border-radius:999px; background:#edf5fa; color:#4f718a; font-weight:650; }
.community-paper .tag-soft:hover { background:#e3eff6; color:#365f7d; }
.community-paper .pg-btn { background: transparent; border-color: transparent; color: #647C92; box-shadow: none; }
.community-paper .pg-btn.active { background: #EAF4FF; color: #427EAD; }
.community-empty { padding: 32px 0; color: #647C92; }
@media(max-width:1000px) { .community-paper .story-card-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } .popular-gallery { gap: 18px; } .community-paper .polaroid-title { font-size: 18px; } }
@media(max-width:600px) { .community-paper .community-page { padding: 28px 20px 40px; } .community-paper .community-hero-title { font-size: 32px; } .popular-gallery { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; padding: 12px 8px 24px; } .community-paper .polaroid-card { flex: 0 0 84%; scroll-snap-align: center; } .community-paper .story-card-grid { grid-template-columns: 1fr; } .community-paper .latest-stories-tools { width: 100%; } .community-paper .community-story-search { min-width: 0; flex: 1; width: auto; } .community-paper .story-write-pill { padding: 10px 14px; white-space: nowrap; } .community-paper .latest-stories-title h2 { font-size: 23px; } }
@media(prefers-reduced-motion:reduce) { .community-paper .polaroid-card { transition: none; } }

/* 최근 여행기: 사진을 담은 흰 종이 카드와 빠르게 훑는 목록 보기 */
.story-view-toggle { display:flex; gap:3px; padding:4px; border:1px solid #dfeaf5; border-radius:13px; background:#f0f6fc; flex-shrink:0; }
.story-view-toggle button { display:flex; align-items:center; justify-content:center; gap:5px; min-height:34px; padding:6px 10px; border:1px solid transparent; border-radius:9px; background:transparent; color:#71869a; font-size:11px; font-weight:650; cursor:pointer; transition:background .18s, color .18s; }
.story-view-toggle button[aria-pressed=true] { background:#fff; color:#427ead; border-color:#e3edf6; box-shadow:0 2px 6px #35465a0a; }
.story-view-toggle button:hover { color:#427ead; }
.story-view-toggle button:focus-visible { outline:2px solid #427ead; outline-offset:2px; }
.story-view-toggle .material-symbols-rounded { font-size:17px; }
.community-paper .latest-stories-tools { flex-wrap:wrap; justify-content:flex-end; }
.community-paper .story-card-grid { gap:32px 26px; align-items:stretch; padding:6px 3px 12px; }
.community-paper .story-tile { align-self:stretch; padding:11px 11px 0; border:1px solid #e3eaf0; border-radius:3px; background:white; box-shadow:0 3px 7px #35465a08,0 12px 26px #35465a09; transform:rotate(-.45deg); transition:transform .2s ease,box-shadow .2s ease; }
.community-paper .story-tile:nth-child(2n) { transform:rotate(.45deg); }
.community-paper .story-tile:hover { background:#fff; transform:translateY(-4px) rotate(0); box-shadow:0 12px 30px #35465a16; }
.community-paper .story-tile-image-wrap { aspect-ratio:1; height:auto; border-radius:1px; background:#f0f6fc; flex-shrink:0; }
.community-paper .story-tile-image { transform:none; }
.community-paper .story-tile:hover .story-tile-image { transform:none; }
.story-photo-placeholder { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; height:100%; min-height:100%; color:#8ea7ba; font-size:11px; background:linear-gradient(135deg,#f0f6fb,#fafcfe); }
.story-photo-placeholder .material-symbols-rounded { font-size:32px; color:#a3bdd1; }
.community-paper .story-tile-body { padding:20px 10px 18px; gap:12px; min-width:0; }
.community-paper .story-tile-title { order:0; margin:0; font-family:'Noto Serif KR',Batang,serif; font-size:19px; font-weight:600; line-height:1.55; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.community-paper .story-tile-summary { order:1; margin:0; font-size:12px; }
.community-paper .story-tile-tags { order:2; }
.community-paper .story-tile-author { order:3; margin-top:auto; padding-top:6px; }
.community-paper .story-tile-avatar { width:26px; height:26px; font-size:11px; flex-shrink:0; }
.community-paper .story-tile-author-name { min-width:0; }
.community-paper .story-tile-author-name strong { font-size:11px; }
.community-paper .story-tile-author-name .small { display:none; }
.community-paper .story-tile-footer { order:4; }
.community-paper .story-tile-like { width:32px; height:32px; top:10px; right:10px; box-shadow:0 2px 8px #35465a14; }
.community-paper .story-card-grid--list { grid-template-columns:1fr; gap:16px; padding:0; }
.community-paper .story-card-grid--list .story-tile { display:grid; grid-template-columns:180px minmax(0,1fr); padding:10px; transform:none; border-radius:4px; box-shadow:0 4px 16px #35465a08; }
.community-paper .story-card-grid--list .story-tile:hover { transform:translateY(-2px); }
.community-paper .story-card-grid--list .story-tile-image-wrap { width:100%; height:100%; min-height:176px; aspect-ratio:1; }
.community-paper .story-card-grid--list .story-tile-body { padding:8px 16px; gap:8px; }
.community-paper .story-card-grid--list .story-tile-title { font-size:19px; }
.community-paper .story-card-grid--list .story-tile-tags { display:flex; }
.community-paper .story-card-grid--list .story-tile-author { padding-top:2px; }
@media(max-width:1000px) { .community-paper .story-card-grid--list { grid-template-columns:1fr; } }
@media(max-width:600px) {
  .community-paper .latest-stories-tools { justify-content:flex-start; gap:10px; }
  .community-paper .story-view-toggle { order:2; }
  .community-paper .story-write-pill { order:3; margin-left:auto; }
  .community-paper .community-story-search { order:0; flex:1 0 100%; width:100%; }
  .community-paper .story-card-grid { gap:24px; padding-inline:1px; }
  .community-paper .story-tile,.community-paper .story-tile:nth-child(2n) { transform:none; }
  .community-paper .story-card-grid--list { gap:12px; }
  .community-paper .story-card-grid--list .story-tile { grid-template-columns:104px minmax(0,1fr); gap:12px; padding:8px; }
  .community-paper .story-card-grid--list .story-tile-image-wrap { min-height:138px; aspect-ratio:auto; }
  .community-paper .story-card-grid--list .story-tile-body { padding:3px 2px 3px 0; gap:8px; }
  .community-paper .story-card-grid--list .story-tile-title { font-size:15px; }
  .community-paper .story-card-grid--list .story-tile-summary { display:none; }
  .community-paper .story-card-grid--list .story-photo-placeholder { font-size:9px; text-align:center; padding:6px; }
  .community-paper .story-card-grid--list .story-tile-like { top:6px; right:6px; width:28px; height:28px; }
}
@media(prefers-reduced-motion:reduce) {
  .community-paper .story-tile,
  .story-view-toggle button { transition:none; }
  .story-tile-like.heart-animate .reaction-icon { animation:none; }
  .story-tile-like.heart-animate::after { display:none; }
}

/* Share the featured polaroid paper surface in both card layouts. */
.community-paper { --community-card-paper:#fff; --community-card-opacity:1; }
.community-paper .story-tile,
.community-paper .story-tile:hover,
.community-paper .story-tile-body { background:var(--community-card-paper); }
.community-paper .story-tile, .community-paper .story-tile:hover { opacity:var(--community-card-opacity); }

/* Compact photo collection and a bounded, scan-friendly reading list. */
.community-paper .story-card-grid { grid-template-columns:repeat(4,minmax(0,1fr)); gap:22px; }
.community-paper .story-tile { min-width:0; padding:8px 8px 0; }
.community-paper .story-tile-body { padding:12px 6px 14px; gap:7px; }
.community-paper .story-tile-title { font-size:16px; line-height:1.45; }
.community-paper .story-tile-summary { -webkit-line-clamp:1; }

.community-paper .story-card-grid--list { grid-template-columns:1fr; max-width:900px; margin-inline:auto; gap:12px; }
.community-paper .story-card-grid--list .story-tile { grid-template-columns:144px minmax(0,1fr); gap:18px; padding:10px; border-radius:14px; transform:none; }
.community-paper .story-card-grid--list .story-tile-image-wrap { height:144px; min-height:0; aspect-ratio:1; border-radius:5px; }
.community-paper .story-card-grid--list .story-tile-body { display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:auto auto auto 1fr; gap:8px 16px; padding:8px 8px 4px 0; }
.community-paper .story-card-grid--list .story-tile-title { grid-column:1 / -1; font-size:17px; -webkit-line-clamp:1; }
.community-paper .story-card-grid--list .story-tile-summary { grid-column:1 / -1; -webkit-line-clamp:2; }
.community-paper .story-card-grid--list .story-tile-tags { grid-column:1 / -1; min-width:0; }
.community-paper .story-card-grid--list .story-tile-author { align-self:end; margin:0; padding:0; }
.community-paper .story-card-grid--list .story-tile-footer { align-self:end; flex-wrap:nowrap; }
@media(max-width:1100px) { .community-paper .story-card-grid:not(.story-card-grid--list) { grid-template-columns:repeat(3,minmax(0,1fr)); } }
@media(max-width:760px) {
 .community-paper .story-card-grid:not(.story-card-grid--list) { grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
 .community-paper .story-card-grid--list .story-tile { grid-template-columns:112px minmax(0,1fr); gap:12px; }
 .community-paper .story-card-grid--list .story-tile-image-wrap { height:126px; }
 .community-paper .story-card-grid--list .story-tile-body { display:flex; padding:2px 0; gap:5px; }
 .community-paper .story-card-grid--list .story-tile-title { font-size:15px; -webkit-line-clamp:2; }
 .community-paper .story-card-grid--list .story-tile-author { align-self:start; margin-top:auto; }
 .community-paper .story-card-grid--list .story-tile-footer { align-self:stretch; }
}
@media(max-width:480px) {
 .community-paper .story-card-grid:not(.story-card-grid--list) { gap:14px 10px; }
 .community-paper .story-tile { padding:6px 6px 0; }
 .community-paper .story-tile-body { padding:10px 3px; gap:6px; }
 .community-paper .story-tile-title { font-size:14px; }
 .community-paper .story-card-grid:not(.story-card-grid--list) .story-tile-summary { display:none; }
 .community-paper .story-card-grid--list .story-tile { grid-template-columns:96px minmax(0,1fr); padding:8px; gap:10px; }
 .community-paper .story-card-grid--list .story-tile-image-wrap { height:118px; }
}
</style>

<style scoped src="../styles/travel-page-actions.css"></style>
<style scoped src="../styles/community-discovery.css"></style>
