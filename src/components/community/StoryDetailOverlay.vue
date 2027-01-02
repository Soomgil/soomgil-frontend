<script setup lang="ts">
import ProfileImage from '@/components/common/ProfileImage.vue'
import { createFeedWheelGate } from "@/utils/feedWheelGate";
import { formatUiText } from '@/i18n/ui-localizer'
import { translateUiText } from '@/i18n/ui-localizer'
import { nextTick, ref, computed, onMounted, onUnmounted, watch } from "vue";
import { useRouter } from "vue-router";
import { communityApi } from "@/api/community.api";
import type {
  CommunityComment,
  CommunityPostDetail,
  ReportReason,
  ReportReasonCode,
} from "@/types/community";
import ConfirmDialog from "@/components/common/ConfirmDialog.vue";
import StoryReactionIcon from "@/components/community/StoryReactionIcon.vue";
import StoryWriteModal from "@/components/community/StoryWriteModal.vue";
import { useModal } from "@/composables/useModal";
import { useToast } from "@/composables/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { FALLBACK_IMAGE, printDate, toStoryView, useStoryAuthors, type StoryView } from '@/composables/useStoryView'
const router = useRouter();
const toast = useToast();
const auth = useAuthStore();

const props = defineProps<{
  initialStoryId: string
  /** 링크 공개 여행기를 공유받아 열 때만 필요하다. */
  shareToken?: string | null
  stories: Pick<StoryView, 'id' | 'title' | 'image' | 'author' | 'location' | 'summary'>[]
}>()
const emit = defineEmits<{
  close: []
  changed: []
  updated: [post: CommunityPostDetail]
  deleted: [id: string]
}>()
const { enrichPostAuthors, enrichCommentAuthors } = useStoryAuthors()
const stories = computed(() => props.stories)
let changed = false
function notifyUpdate(post: CommunityPostDetail) {
  changed = true
  emit('updated', post)
}
const selectedPost = ref<CommunityPostDetail | null>(null);
const storyWriteModal = useModal();
const editingPost = ref<CommunityPostDetail | null>(null);
const pendingDeleteStory = ref<StoryView | null>(null);
const deletingStory = ref(false);

function openUserProfile(userId: string | null) {
  if (userId) router.push(`/mypage/${userId}`);
}

const selectedStory = computed(() => (selectedPost.value ? toStoryView(selectedPost.value) : null));
const photoDirection = ref(1);
const photoTransitioning = ref(false);
const storyPhotoIndexes = ref<Record<string, number>>({});

function currentStoryPhoto(story: StoryView): string {
  const index = storyPhotoIndexes.value[story.id] ?? 0;
  return story.photos[index] ?? story.image;
}

function moveStoryPhoto(story: StoryView, direction: -1 | 1) {
  if (story.photos.length < 2 || photoTransitioning.value || isTransitioning.value) return;
  photoTransitioning.value = true;
  photoDirection.value = direction;
  const current = storyPhotoIndexes.value[story.id] ?? 0;
  storyPhotoIndexes.value = {
    ...storyPhotoIndexes.value,
    [story.id]: (current + direction + story.photos.length) % story.photos.length,
  };
}

let visibleStoryRequest = 0;
const loadingStory = ref(false);
const closeButton = ref<HTMLButtonElement>();
const composer = ref<HTMLTextAreaElement>();
const commentList = ref<HTMLElement>();
let opener: HTMLElement | null = null;

async function openStory(story: Pick<StoryView, "id">, direction?: -1 | 1) {
  const request = ++visibleStoryRequest;
  loadingStory.value = true;
  try {
    const [post, commentPage] = await Promise.all([
      props.shareToken && story.id === props.initialStoryId
        ? communityApi.getPost(story.id, props.shareToken)
        : communityApi.getPost(story.id),
      communityApi.getComments(story.id),
    ]);
    await Promise.all([enrichPostAuthors([post]), enrichCommentAuthors(commentPage.items)]);
    if (request !== visibleStoryRequest) return;
    if (!selectedPost.value) opener = document.activeElement as HTMLElement;
    if (direction) isTransitioning.value = true;
    replyTarget.value = null;
    overlayComment.value = "";
    selectedPost.value = post;
    apiComments.value = commentPage.items;
    transitionName.value = direction === -1 ? "slide-down" : "slide-up";
    await nextTick();
    if (commentList.value) commentList.value.scrollTop = 0;
    if (!direction) closeButton.value?.focus({ preventScroll: true });
    const layout = closeButton.value?.closest('.story-detail-panel')?.querySelector('.feed-layout');
    if (layout) layout.scrollTop = 0;
  } catch {
    if (request === visibleStoryRequest) {
      toast.error("여행기 상세를 불러오지 못했습니다.");
      if (!selectedPost.value) emit("close")
    }
  } finally {
    if (request === visibleStoryRequest) loadingStory.value = false;
  }
}

function closeModal() {
  visibleStoryRequest++;
  loadingStory.value = false;
  photoTransitioning.value = false;
  if (changed) emit("changed")
  emit("close")
  opener?.focus({ preventScroll: true });
  selectedPost.value = null;
  apiComments.value = [];
  isTransitioning.value = false;
}

const apiComments = ref<CommunityComment[]>([]);
const comments = computed(() => {
  const commentsById = new Map(apiComments.value.map((comment) => [comment.id, comment]));
  const roots: typeof apiComments.value = [];
  const childrenMap = new Map<string, typeof apiComments.value>();
  apiComments.value.forEach(comment => {
    if (comment.parentCommentId) {
      if (!childrenMap.has(comment.parentCommentId)) {
        childrenMap.set(comment.parentCommentId, []);
      }
      childrenMap.get(comment.parentCommentId)!.push(comment);
    } else {
      roots.push(comment);
    }
  });
  const sortedComments: typeof apiComments.value = [];
  roots.forEach(root => {
    sortedComments.push(root);
    if (childrenMap.has(root.id)) {
      sortedComments.push(...childrenMap.get(root.id)!);
    }
  });
  return sortedComments.map((comment, i) => {
    const isReply = comment.depth === 1;
    const isLastReply = isReply && (i === sortedComments.length - 1 || sortedComments[i + 1].depth === 0);
    const hasReplies = comment.depth === 0 && i < sortedComments.length - 1 && sortedComments[i + 1].depth === 1;

    return {
      id: comment.id,
      authorUserId: comment.author?.id ?? null,
      profileImageUrl: comment.author?.profileImageUrl ?? null,
      avatar: (comment.author?.displayName ?? "?").slice(0, 1),
      name: comment.author?.displayName ?? "사용자",
      color: "var(--violet)",
      time: new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" }).format(
        new Date(comment.createdAt),
      ),
      text: comment.content ?? "삭제된 댓글입니다.",
      featured: false,
      depth: comment.depth,
      isReply,
      isLastReply,
      hasReplies,
      parentName: comment.parentCommentId
        ? commentsById.get(comment.parentCommentId)?.author?.displayName ?? "댓글 작성자"
        : null,
    };
  });
});

function closeWriter() {
  if (!selectedPost.value) selectedPost.value = editingPost.value
  storyWriteModal.close();
  editingPost.value = null;
}

const overlayComment = ref("");
const replyTarget = ref<{ id: string; name: string } | null>(null);
const sending = ref(false);
async function replyTo(id: string, name: string) {
  replyTarget.value = { id, name };
  await nextTick();
  composer.value?.focus({ preventScroll:true });
  composer.value?.closest("form")?.scrollIntoView?.({ block:"nearest" });
}
function updateCount(delta: number) {
  const post = selectedPost.value;
  if (!post) return;
  post.commentCount = Math.max(0, (post.commentCount ?? 0) + delta);
  notifyUpdate(post)
}
const reportModal = ref(false);
const reportReason = ref<ReportReasonCode | "">("");
const reportDetail = ref("");
const reportReasons = ref<ReportReason[]>([]);

async function openReport() {
  reportReason.value = "";
  reportDetail.value = "";
  reportModal.value = true;
  try {
    reportReasons.value = await communityApi.getReportReasons();
  } catch {
    reportModal.value = false;
    toast.error("신고 사유를 불러오지 못했습니다.");
  }
}

async function submitReport() {
  if (!selectedPost.value || !reportReason.value) return;
  try {
    await communityApi.createReport({
      targetType: "POST",
      targetId: selectedPost.value.id,
      reasonCode: reportReason.value,
      detail: reportDetail.value.trim() || null,
    });
    reportModal.value = false;
    toast.success("신고가 접수되었습니다.");
  } catch {
    toast.error("신고를 접수하지 못했습니다.");
  }
}

async function submitComment() {
  const content = overlayComment.value.trim();
  const post = selectedPost.value;
  if (!post || !content || sending.value || loadingStory.value) return;
  sending.value = true;
  try {
    const comment = await communityApi.createComment(
      post.id,
      content,
      replyTarget.value?.id,
    );
    if (post !== selectedPost.value) return;
    apiComments.value.push(comment);
    updateCount(1);
    overlayComment.value = "";
    replyTarget.value = null;
    await nextTick();
    commentList.value?.querySelectorAll<HTMLElement>('.note')[comments.value.findIndex(item => item.id === comment.id)]?.scrollIntoView?.({ block:'nearest' });
  } catch {
    toast.error("댓글을 등록하지 못했습니다.");
  } finally {
    sending.value = false;
  }
}

async function deleteComment(commentId: string) {
  if (!selectedPost.value || !window.confirm(translateUiText("댓글을 삭제할까요?"))) return;
  try {
    const post = selectedPost.value;
    await communityApi.deleteComment(post.id, commentId);
    if (post !== selectedPost.value) return;
    if (replyTarget.value?.id === commentId) replyTarget.value = null;
    apiComments.value = apiComments.value.filter((comment) => comment.id !== commentId);
    updateCount(-1);
  } catch {
    toast.error("댓글을 삭제하지 못했습니다.");
  }
}

async function editStory(story: StoryView) {
  try {
    editingPost.value = selectedPost.value?.id === story.id
      ? selectedPost.value
      : await communityApi.getPost(story.id);
    selectedPost.value = null;
    storyWriteModal.open();
  } catch {
    toast.error("수정할 여행기를 불러오지 못했습니다.");
  }
}

function deleteStory(story: StoryView) {
  pendingDeleteStory.value = story;
}

async function confirmDeleteStory() {
  const story = pendingDeleteStory.value;
  if (!story || deletingStory.value) return;
  deletingStory.value = true;
  try {
    await communityApi.deletePost(story.id);
    changed = true
    emit("deleted", story.id)
    pendingDeleteStory.value = null;
    closeModal();
    toast.success("여행기를 삭제했습니다.");
  } catch {
    toast.error("여행기를 삭제하지 못했습니다.");
  } finally {
    deletingStory.value = false;
  }
}

const likingPostIds = ref(new Set<string>());
async function toggleStoryLike(story: StoryView) {
  if (likingPostIds.value.has(story.id)) return;
  likingPostIds.value = new Set(likingPostIds.value).add(story.id);
  try {
    const liked = story.likedByMe;
    const result = liked
      ? await communityApi.unlikePost(story.id)
      : await communityApi.likePost(story.id);
    if (selectedPost.value?.id === result.postId) {
      selectedPost.value.likedByMe = result.liked;
      selectedPost.value.likeCount = result.likeCount;
      notifyUpdate(selectedPost.value)
    }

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

async function retripStory(story: StoryView) {
  try {
    const trip = await communityApi.retrip(story.id);
    toast.success("새 여행방으로 가져왔습니다.");
    closeModal();
    await router.push(`/trips/${trip.id}/route`);
  } catch (error: unknown) {
    const detail = (error as { response?: { data?: { detail?: string } } }).response?.data?.detail;
    toast.error(detail || "여행기를 가져오지 못했습니다.");
  }
}

async function shareStory(story: StoryView) {
  try {
    // 링크 공개 여행기만 비밀 토큰이 필요하고, 전체 공개 여행기는 누구나 주소로 열 수 있다.
    const url = selectedPost.value?.visibility === "UNLISTED"
      ? (await communityApi.rotateShareToken(story.id)).shareUrl
      : `${window.location.origin}/community?story=${encodeURIComponent(story.id)}`;
    await navigator.clipboard.writeText(url);
    toast.success("공유 링크를 복사했습니다.");
  } catch (error: unknown) {
    const detail = (error as { response?: { data?: { detail?: string } } }).response?.data?.detail;
    toast.error(detail || "공유 링크를 복사하지 못했습니다.");
  }
}

function handlePostUpdated(post: CommunityPostDetail) {
  notifyUpdate(post)
  selectedPost.value = post;
  closeWriter();
}
/** 공유 링크로 연 여행기가 목록에 없으면 -1이다. */
const visibleStoryIdx = computed(() => stories.value.findIndex((item) => item.id === selectedPost.value?.id));
const hasOtherStories = computed(() => stories.value.some((item) => item.id !== selectedPost.value?.id));

const visibleStory = selectedStory
const transitionName = ref<"slide-up" | "slide-down">("slide-up");
const isTransitioning = ref(false);

function finishFeedTransition() {
  feedReleaseY.value = 0;
  feedDragY.value = 0;
  isTransitioning.value = false;
}
function goToStory(direction: -1 | 1) {
  if (isTransitioning.value || photoTransitioning.value) return;
  const next = visibleStoryIdx.value + direction;
  if (next < 0 || next >= stories.value.length) return;
  if (loadingStory.value || sending.value) return;
  void openStory(stories.value[next]!, direction);
}

const feedReleaseY = ref(0);
const feedDragY = ref(0);
const feedDragging = ref(false);
const adjacentDragStory = computed(() => {
  if (!feedDragging.value || !feedDragY.value) return null;
  return stories.value[visibleStoryIdx.value + (feedDragY.value < 0 ? 1 : -1)] ?? null;
});
watch(() => [visibleStoryIdx.value, stories.value], () => {
  for (const index of [visibleStoryIdx.value - 1, visibleStoryIdx.value + 1]) {
    const story = stories.value[index];
    if (story?.image) { const image = new Image(); image.src = story.image; }
  }
}, { immediate: true });

let feedStartY = 0;
let feedPointerId: number | null = null;
const wheelGate = createFeedWheelGate();
function onWheel(e: WheelEvent) {
  if (window.innerWidth <= 760) return;
  const target = e.target as HTMLElement;
  const post = target.closest('.story-post');
  if (post && post.scrollHeight > post.clientHeight + 1) return;
  const body = post?.querySelector<HTMLElement>('.story-body');
  if (body && body.scrollHeight > body.clientHeight + 1) {
    // Keep wheel momentum inside long stories, including at either boundary.
    if (!body.contains(target)) {
      e.preventDefault();
      body.scrollTop += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? body.clientHeight : 1);
    }
    return;
  }
  e.preventDefault();
  const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 600 : 1);
  const direction = wheelGate(delta, performance.now(), isTransitioning.value || feedDragging.value || photoTransitioning.value);
  if (direction) goToStory(direction);
}

function onFeedPointerDown(e: PointerEvent) {
  if (window.innerWidth <= 760 || !(e.target as HTMLElement).closest('.story-post-photo-frame')) return;
  if (!e.isPrimary || e.button !== 0 || isTransitioning.value || (e.target as HTMLElement).closest('button,a,input,textarea')) return;
  feedPointerId = e.pointerId;
  feedStartY = e.clientY;
  feedDragging.value = true;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function onFeedPointerMove(e: PointerEvent) {
  if (feedPointerId !== e.pointerId) return;
  const distance = e.clientY - feedStartY;
  const atEdge = distance > 0 ? visibleStoryIdx.value <= 0 : visibleStoryIdx.value >= stories.value.length - 1;
  feedDragY.value = distance * (atEdge ? .22 : .85);
}
function onFeedPointerUp(e: PointerEvent) {
  if (feedPointerId !== e.pointerId) return;
  const distance = feedDragY.value;
  if (Math.abs(distance) > 65) goToStory(distance < 0 ? 1 : -1);
  cancelFeedDrag();
}
function cancelFeedDrag() {
  feedPointerId = null;
  feedDragging.value = false;
  feedDragY.value = 0;
}
function onKeydown(e: KeyboardEvent) {
  if ((e.target as HTMLElement).closest("button,.story-body") || window.innerWidth <= 760) return;
  const body = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.story-body');
  if (body && body.scrollHeight > body.clientHeight + 1) {
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " "].includes(e.key)) {
      e.preventDefault();
      const up = e.key.endsWith("Up") || (e.key === " " && e.shiftKey);
      body.scrollTop += (up ? -1 : 1) * (e.key.startsWith("Arrow") ? 40 : body.clientHeight * .9);
    }
    return;
  }
  if (e.repeat) { e.preventDefault(); return; }
  if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
    e.preventDefault();
    goToStory(1);
  } else if (e.key === "ArrowUp" || e.key === "PageUp") {
    e.preventDefault();
    goToStory(-1);
  }
}


const previousOverflow = document.body.style.overflow
onMounted(() => {
  void openStory({ id: props.initialStoryId })
})
onUnmounted(() => {
  visibleStoryRequest++
  document.body.style.overflow = previousOverflow
})
watch(
  () => !!selectedStory.value,
  (open) => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = open ? "hidden" : previousOverflow;
  },
);
</script>

<template>
  <Teleport to="body">
    <!-- Story detail overlay -->
    <div
      v-if="visibleStory"
      class="story-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="여행기 상세"
      @keydown.esc.stop="!reportModal && closeModal()"
    >
      <div class="story-overlay-backdrop" @click="closeModal"></div>
      <div class="story-overlay-panel story-detail-panel">
        <header class="reader-bar" :aria-busy="loadingStory">
          <span class="material-symbols-rounded" aria-hidden="true">auto_stories</span>
          <strong>여행 이야기</strong>
          <nav v-if="hasOtherStories" aria-label="여행기 이동">
            <button type="button" aria-label="이전 여행기" :disabled="visibleStoryIdx <= 0 || loadingStory || sending" @click="goToStory(-1)"><span class="material-symbols-rounded">chevron_left</span></button>
            <span v-if="visibleStoryIdx >= 0">{{ visibleStoryIdx + 1 }} / {{ stories.length }}</span>
            <button type="button" aria-label="다음 여행기" :disabled="visibleStoryIdx >= stories.length - 1 || loadingStory || sending" @click="goToStory(1)"><span class="material-symbols-rounded">chevron_right</span></button>
          </nav>
          <button ref="closeButton" type="button" aria-label="닫기" @click="closeModal"><span class="material-symbols-rounded">close</span></button>
        </header>
        <div class="feed-layout" id="overlay-feed-layout">
          <section class="story-feed" aria-label="여행기 피드">
            <div
              class="story-feed-window" :class="{ 'is-dragging': feedDragging }" :style="{ '--feed-drag-y': `${feedDragY}px`, '--feed-release-y': `${feedReleaseY}px` }"
              aria-label="여행기 피드"
              id="overlay-feed-stories"
              tabindex="0"


              @wheel="onWheel" @pointerdown="onFeedPointerDown" @pointermove="onFeedPointerMove" @pointerup="onFeedPointerUp" @pointercancel="cancelFeedDrag" @lostpointercapture="cancelFeedDrag"
              @keydown="onKeydown"
            >
              <article v-if="adjacentDragStory" class="feed-drag-preview" aria-hidden="true"
                :style="{ transform: `translateY(calc(${feedDragY < 0 ? '100%' : '-100%'} + ${feedDragY}px))` }">
                <div class="story-post-head"><strong>{{ adjacentDragStory.author }}</strong><span>{{ adjacentDragStory.location }}</span></div>
                <div v-if="adjacentDragStory.image && adjacentDragStory.image !== FALLBACK_IMAGE" class="story-post-photo-frame"><img class="story-post-photo-img" :src="adjacentDragStory.image" alt="" /></div>
                <div class="story-body"><h3>{{ adjacentDragStory.title }}</h3><p>{{ adjacentDragStory.summary }}</p></div>
              </article>
              <Transition :name="transitionName" @after-enter="finishFeedTransition">
                <article
                  :key="visibleStory.id"
                  :data-story-id="visibleStory.id"
                  class="story-post"
                >
                  <div class="story-post-head">
                    <button type="button" class="reader-author" @click="openUserProfile(visibleStory.authorUserId)">
                      <span class="note-avatar"><ProfileImage :src="visibleStory.authorProfileImageUrl" :name="visibleStory.author" /></span>
                      <span data-no-translate><strong>{{ visibleStory.author }}</strong><small>{{ printDate(visibleStory.publishedAt) }} · {{ visibleStory.location }}</small></span>
                    </button>
                    <button class="report-link" type="button" aria-label="게시글 신고" title="신고" @click.stop="openReport"><span class="material-symbols-rounded">flag</span></button>
                  </div>
                  <div v-if="currentStoryPhoto(visibleStory) !== FALLBACK_IMAGE" class="story-post-photo-frame">
                    <button
                      v-if="visibleStory.photos.length > 1"
                      type="button"
                      class="feed-photo-nav carousel-btn prev-btn prev"
                      aria-label="이전 사진"
                      @click="moveStoryPhoto(visibleStory, -1)"
                    >
                      <span class="material-symbols-rounded">chevron_left</span>
                    </button>
                    <Transition :name="photoDirection > 0 ? 'photo-next' : 'photo-prev'" @after-enter="photoTransitioning = false" @enter-cancelled="photoTransitioning = false"><img :key="currentStoryPhoto(visibleStory)" :alt="visibleStory.title" :src="currentStoryPhoto(visibleStory)" class="story-post-photo-img" draggable="false" /></Transition>
                    <button
                      v-if="visibleStory.photos.length > 1"
                      type="button"
                      class="feed-photo-nav carousel-btn next-btn next"
                      aria-label="다음 사진"
                      @click="moveStoryPhoto(visibleStory, 1)"
                    >
                      <span class="material-symbols-rounded">chevron_right</span>
                    </button>
                    <span v-if="visibleStory.photos.length > 1" class="feed-photo-count"
                      >{{ (storyPhotoIndexes[visibleStory.id] ?? 0) + 1 }} / {{ visibleStory.photos.length }}</span
                    >
                  </div>
                  <div class="story-body" tabindex="0" role="region" aria-label="여행기 본문">
                    <h3 data-no-translate>{{ visibleStory.title }}</h3>
                    <div v-if="visibleStory.tags.length" class="reader-tags">
                      <span data-no-translate v-for="tag in visibleStory.tags" :key="tag" class="story-tag">#{{ tag }}</span>
                    </div>
                    <p data-no-translate v-if="visibleStory.summary">{{ visibleStory.summary }}</p>
                  </div>
                  <div class="story-action-bar">
                    <button
                      type="button"
                      class="story-like-button story-heart-button"
                      aria-label="좋아요"
                      :class="{ active: visibleStory.likedByMe }"
                      :disabled="likingPostIds.has(visibleStory.id)"
                      :aria-pressed="visibleStory.likedByMe"
                      @click="toggleStoryLike(visibleStory)"
                    >
                      <StoryReactionIcon kind="like" />
                      {{ visibleStory.likes }}
                    </button>
                    <button type="button" class="story-like-button" @click="retripStory(visibleStory)">
                      <span class="material-symbols-rounded" style="font-size: 20px"
                        >content_copy</span
                      >
                      일정 가져오기
                    </button>
                    <button type="button" class="story-like-button" @click="shareStory(visibleStory)">
                      <span class="material-symbols-rounded" style="font-size: 20px">share</span>
                      공유
                    </button>
                    <template v-if="visibleStory.authorUserId === auth.user?.id">
                      <button type="button" class="story-like-button" @click="editStory(visibleStory)">
                        <span class="material-symbols-rounded" style="font-size: 20px">edit</span>
                        수정
                      </button>
                      <button type="button" class="story-like-button" @click="deleteStory(visibleStory)">
                        <span class="material-symbols-rounded" style="font-size: 20px">delete</span>
                        삭제
                      </button>
                    </template>
                  </div>
                </article>
              </Transition>
            </div>

          </section>

          <aside class="notes" aria-label="여행기 댓글">
            <h3><StoryReactionIcon kind="comment" /> 댓글 <b>{{ visibleStory.comments }}</b></h3>
            <div class="note-list" ref="commentList">
              <div v-if="!comments.length" class="no-notes">
                <span class="material-symbols-rounded" aria-hidden="true">markunread_mailbox</span>
                <strong>첫 댓글을 남겨보세요</strong>
                <span>여행에서 궁금한 점을 물어보세요.</span>
              </div>
              <article v-for="comment in comments" :key="comment.id" class="reader-note" :class="{ nested:comment.isReply }">
                <button class="note-avatar" type="button" :aria-label="comment.name + ' 프로필 보기'" @click="openUserProfile(comment.authorUserId)">
                  <ProfileImage :src="comment.profileImageUrl" :name="comment.name" />
                </button>
                <div>
                  <div class="note-by">
                    <button type="button" data-no-translate @click="openUserProfile(comment.authorUserId)">{{ comment.name }}</button>
                    <small v-if="comment.authorUserId && comment.authorUserId === visibleStory.authorUserId">작성자</small>
                    <button v-if="comment.authorUserId && comment.authorUserId === auth.user?.id" class="remove-note" type="button" aria-label="댓글 삭제" @click="deleteComment(comment.id)"><span class="material-symbols-rounded">delete</span></button>
                  </div>
                  <p data-no-translate><b v-if="comment.isReply && comment.parentName">@{{ comment.parentName }} </b>{{ comment.text }}</p>
                  <div class="note-meta">{{ comment.time }}
                    <button v-if="!comment.isReply" type="button" :disabled="sending" :aria-pressed="replyTarget?.id === comment.id" @click="replyTo(comment.id,comment.name)">답글</button>
                  </div>
                </div>
              </article>
            </div>
            <form class="write-note" @submit.prevent="submitComment">
              <div v-if="replyTarget" class="replying">
                <span>{{ formatUiText("{0}님에게 답글", "Reply to {0}", [replyTarget.name]) }}</span>
                <button type="button" :disabled="sending" @click="replyTarget = null">취소</button>
              </div>
              <div class="note-field">
                <textarea ref="composer" v-model="overlayComment" rows="1" :readonly="sending" :aria-label="replyTarget ? '답글 작성' : '댓글 작성'" :placeholder="replyTarget ? '답글을 남겨보세요' : '댓글을 남겨보세요'" @keydown.ctrl.enter.prevent="submitComment" @keydown.meta.enter.prevent="submitComment"></textarea>
                <button type="submit" :disabled="!overlayComment.trim() || sending || loadingStory" :aria-label="replyTarget ? '답글 등록' : '댓글 등록'">
                  <span class="material-symbols-rounded" aria-hidden="true">send</span>{{ sending ? '등록 중' : '등록' }}
                </button>
              </div>
            </form>
          </aside>
        </div>
      </div>
    </div>

    <!-- Report Modal -->
    <div
      v-if="reportModal"
      class="story-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="게시글 신고"
    >
      <div class="story-overlay-backdrop" @click="reportModal = false"></div>
      <div class="story-overlay-panel" style="width: min(96vw, 520px); max-height: 92vh">
        <button
          class="story-overlay-close"
          type="button"
          aria-label="닫기"
          @click="reportModal = false"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
        <div style="padding: 36px 32px; overflow-y: auto; max-height: calc(92vh - 20px)">
          <h2
            style="
              font-size: 20px;
              font-weight: 850;
              color: var(--ink);
              margin: 0 0 8px;
              display: flex;
              align-items: center;
              gap: 8px;
            "
          >
            <span class="material-symbols-rounded" style="font-size: 24px; color: var(--rose)"
              >campaign</span
            >게시글 신고
          </h2>
          <p style="font-size: 13px; color: var(--muted); margin: 0 0 24px; line-height: 1.5">
            신고 사유를 선택해주세요. 검토 후 조치됩니다.
          </p>

          <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 24px">
            <label
              v-for="reason in reportReasons"
              :key="reason.code"
              class="report-reason-option"
              :class="{ active: reportReason === reason.code }"
            >
              <input
                type="radio"
                v-model="reportReason"
                :value="reason.code"
                style="accent-color: var(--violet); width: 16px; height: 16px"
              />
              <span>{{ reason.displayName }}</span>
            </label>
          </div>

          <div style="margin-bottom: 28px">
            <label
              style="
                display: block;
                font-size: 13px;
                font-weight: 800;
                color: var(--ink);
                margin-bottom: 8px;
              "
              >상세 내용 (선택)</label
            >
            <textarea
              v-model="reportDetail"
              rows="4"
              placeholder="구체적인 사유를 적어주시면 더 빠르게 처리할 수 있습니다."
              style="
                width: 100%;
                border: 1px solid var(--line);
                border-radius: 14px;
                padding: 12px 16px;
                font-size: 14px;
                outline: none;
                resize: vertical;
                font-family: inherit;
                line-height: 1.6;
                box-sizing: border-box;
                transition: border-color 0.2s;
              "
              onfocus="this.style.borderColor = 'var(--violet)'"
              onblur="this.style.borderColor = 'var(--line)'"
            ></textarea>
          </div>

          <div style="display: flex; gap: 12px; justify-content: flex-end">
            <button
              type="button"
              style="
                padding: 12px 24px;
                border-radius: 999px;
                border: 1px solid var(--line);
                background: #fff;
                font-size: 14px;
                font-weight: 700;
                cursor: pointer;
                color: var(--ink);
                transition: all 0.2s;
              "
              @click="reportModal = false"
            >
              취소
            </button>
            <button
              type="button"
              :disabled="!reportReason"
              :style="{
                padding: '12px 28px',
                borderRadius: '999px',
                border: 'none',
                background: reportReason ? 'var(--rose)' : 'var(--line)',
                color: reportReason ? '#fff' : 'var(--muted)',
                fontSize: '14px',
                fontWeight: 800,
                cursor: reportReason ? 'pointer' : 'not-allowed',
                transition: 'all 0.2s',
                boxShadow: reportReason ? '0 6px 18px rgba(255, 92, 141, 0.3)' : 'none',
              }"
              @click="submitReport"
            >
              신고하기
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Story write modal -->
    <StoryWriteModal
      v-if="storyWriteModal.isOpen.value"
      :post="editingPost"
      @close="closeWriter"
      @updated="handlePostUpdated"
    />
    <ConfirmDialog
      v-if="pendingDeleteStory"
      title="여행기를 삭제할까요?"
      message="삭제한 여행기는 다시 복구할 수 없습니다. 그래도 삭제하시겠어요?"
      confirm-label="삭제하기"
      cancel-label="취소"
      tone="danger"
      :busy="deletingStory"
      @cancel="pendingDeleteStory = null"
      @confirm="confirmDeleteStory"
    />
  </Teleport>
</template>

<style scoped>
/* ===== Story overlay (preserved) ===== */
.story-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}
.story-overlay-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(6px);
}
.story-overlay-panel {
  position: relative;
  width: min(98vw, 1200px);
  max-height: 94vh;
  background: #fff;
  border-radius: 28px;
  overflow: hidden;
  box-shadow: 0 32px 64px rgba(0, 50, 150, 0.15);
  z-index: 1;
}
.story-detail-panel {
  display: flex;
  width: min(98vw, 1200px, 125.333vh);
  height: min(94vh, 900px, 73.5vw);
  max-height: 900px;
  aspect-ratio: 4 / 3;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background: rgba(255, 255, 255, 0.96);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 32px 64px rgba(0, 50, 150, 0.15);
}
.story-overlay-panel .feed-layout {
  --overlay-feed-height: calc(100% - 80px);
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  border-radius: 0;
  border: none;
  box-shadow: none;
  padding: 0;
  background: transparent;
}
.story-overlay-close {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
  transition:
    background 0.2s,
    box-shadow 0.2s;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
}
.story-overlay-close:hover {
  background: var(--surface-2);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
}
.story-overlay .story-post {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: none;
  margin-bottom: 0;
  border: 1px solid var(--line);
  border-radius: 28px;
  overflow-y: auto;
  overflow-x: hidden;
  background: #fff;
  box-shadow: var(--soft-shadow);
  box-sizing: border-box;
  scrollbar-width: none;
  -ms-overflow-style: none;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}
.story-overlay .story-post::-webkit-scrollbar {
  display: none;
}
.story-post-photo-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: #eef3fb;
  flex-shrink: 0;
}
.story-post-photo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.5s ease;
}
.story-overlay .story-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  padding: 24px;
}
.story-action-bar {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-top: auto;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  color: #111827;
  font-size: 14px;
}

.story-overlay .tag-row .tag {
  min-height: 24px;
  padding: 0 11px;
  border: 1px solid #d7e6f0;
  border-radius: 999px;
  background: #edf5fa;
  color: #4f718a;
}

.story-overlay .tag-row .tag:hover {
  background: #e3eff6;
  color: #365f7d;
}
.story-overlay .story-feed-window {
  position: relative;
  width: calc(100% - 64px);
  height: calc(100% - 80px);
  min-height: 0;
  padding: 0;
  margin: 40px 24px 40px 40px;
  overflow: visible;
  outline: none;
}
.story-overlay #overlay-feed-stories .story-post:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow);
}
.story-overlay #overlay-feed-stories .story-post:hover img {
  transform: none;
}
.story-overlay #overlay-feed-stories .feed-photo-nav:hover {
  background: rgba(15, 23, 42, 0.6);
  transform: translateY(-50%);
}
.story-overlay .story-feed {
  position: relative;
  display: block;
  aspect-ratio: 10 / 16;
  width: auto;
  max-width: 100%;
  height: var(--overlay-feed-height);
  min-height: 0;
  justify-self: end;
  align-self: center;
  margin: 0;
  box-sizing: border-box;
}
.story-overlay .story-feed::before {
  display: none;
}
.slide-up-enter-active,
.slide-up-leave-active,
.slide-down-enter-active,
.slide-down-leave-active {
  transition: transform 0.32s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.slide-up-enter-from {
  transform: translateY(100%);
}
.slide-up-leave-to {
  transform: translateY(-100%);
}
.slide-down-enter-from {
  transform: translateY(-100%);
}
.slide-down-leave-to {
  transform: translateY(100%);
}
.story-overlay .story-feed-window::-webkit-scrollbar {
  display: none;
}
.story-overlay .feed-sidebar {
  aspect-ratio: 10 / 16;
  width: auto;
  max-width: 100%;
  height: var(--overlay-feed-height);
  min-height: 0;
  justify-self: start;
  align-self: center;
  padding-top: 0;
  margin: 0;
  box-sizing: border-box;
}
.story-overlay .feed-comment-widget.widget-card {
  width: calc(100% - 64px);
  height: calc(100% - 80px);
  min-height: 0;
  padding: 0;
  margin: 40px 40px 40px 24px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border-radius: 28px;
  box-shadow: var(--soft-shadow);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

.story-overlay .feed-comment-widget.widget-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow);
}

/* ===== Comment widget (preserved) ===== */
.feed-comment-header {
  padding: 18px 20px 14px;
  background: #f8fbff;
  border-bottom: 1px solid var(--line);
}
.feed-comment-header h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 800;
  margin: 0;
  color: var(--ink);
}
.feed-comment-header .comment-count-badge {
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 22px;
  background: linear-gradient(135deg, var(--violet), var(--rose));
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  padding: 0 8px;
  border-radius: 999px;
  box-shadow: 0 8px 18px rgba(255, 92, 141, 0.2);
}
.feed-comment-input-area {
  padding: 14px 16px;
  border-top: 1px solid var(--line);
  background: #ffffff;
}
.feed-comment-composer {
  display: block;
}
.feed-comment-input-wrap {
  position: relative;
}
.feed-comment-input-area input {
  width: 100%;
  min-height: 42px;
  border: 1px solid rgba(227, 234, 244, 0.95);
  border-radius: 999px;
  padding: 11px 52px 11px 14px;
  font-size: 13px;
  outline: none;
  transition: all 0.25s ease;
  background: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
}
.feed-comment-input-area input:focus {
  border-color: var(--violet);
  box-shadow: 0 0 0 4px rgba(0, 102, 255, 0.08);
}
.feed-comment-input-area .comment-submit-btn {
  position: absolute;
  top: 50%;
  right: 5px;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  min-height: 34px;
  background: linear-gradient(135deg, var(--violet), var(--blue));
  color: #fff;
  border: none;
  border-radius: 50%;
  padding: 0;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.feed-comment-input-area .comment-submit-btn .submit-label {
  display: none;
}
.feed-comment-input-area .comment-submit-btn:hover {
  transform: translateY(-50%) scale(1.04);
  box-shadow: 0 8px 18px rgba(0, 102, 255, 0.2);
}
.feed-comment-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  margin: 20px;
  background: #fbfdff;
  box-sizing: border-box;
  scrollbar-width: none;
}
.feed-comment-scroll::-webkit-scrollbar {
  display: none;
}
.feed-comment-scroll::-webkit-scrollbar-track {
  background: transparent;
}
.feed-comment-scroll::-webkit-scrollbar-thumb {
  background: rgba(0, 102, 255, 0.16);
  border-radius: 10px;
}
.feed-comment-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 102, 255, 0.3);
}
.fc-item {
  display: flex;
  gap: 12px;
  padding: 0;
  border: none;
  background: transparent;
  box-shadow: none;
  transition: transform 0.2s ease;
  position: relative;
}
.fc-item + .fc-item {
  margin-top: 16px;
}
.fc-item.is-featured {
  background: #fff8fb;
  padding: 8px;
  border-radius: 8px;
}
.fc-item.has-replies::after {
  content: "";
  position: absolute;
  top: 36px;
  left: 17px;
  width: 2px;
  height: calc(100% - 36px + 17px);
  background: var(--line);
  z-index: 0;
}
.fc-item.is-reply {
  margin-left: 48px;
  background: transparent;
  border: none;
}
.fc-item.is-reply::before {
  content: "";
  position: absolute;
  top: -16px;
  left: -31px;
  width: 31px;
  height: 29px;
  border-left: 2px solid var(--line);
  border-bottom: 2px solid var(--line);
  border-bottom-left-radius: 20px;
  z-index: 0;
}
.fc-item.is-reply:not(.is-last-reply)::after {
  content: "";
  position: absolute;
  top: 12px;
  left: -31px;
  width: 2px;
  height: calc(100% - 12px + 17px);
  background: var(--line);
  z-index: 0;
}
.fc-avatar {
  width: 36px;
  height: 36px;
  min-width: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  border: none;
  box-shadow: none;
  overflow: hidden;
  padding: 0;
  background: #e5e5e5;
}
.fc-item.is-reply .fc-avatar {
  width: 26px;
  height: 26px;
  min-width: 26px;
  font-size: 10px;
}
.fc-reply-context {
  margin: 0 0 3px;
  color: var(--muted);
  font-size: 11px;
}
.fc-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.fc-dropdown-menu {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 4px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  border: 1px solid var(--line);
  padding: 4px 0;
  min-width: 100px;
  z-index: 10;
}
.fc-dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: none;
  font-size: 13px;
  color: var(--rose);
  cursor: pointer;
  text-align: left;
}
.fc-dropdown-item:hover {
  background: rgba(0,0,0,0.04);
}
.fc-avatar-button {
  cursor: pointer;
}
.fc-name-button {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  color: #0f0f0f;
}
.fc-name-button:hover {
  color: var(--violet);
}
.fc-body {
  flex: 1;
  min-width: 0;
}
.fc-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.fc-more-btn {
  margin-left: auto;
  background: transparent;
  border: none;
  color: #0f0f0f;
  cursor: pointer;
  padding: 4px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  transition: background 0.2s;
}
.fc-more-btn:hover {
  background: rgba(0, 0, 0, 0.05);
}
.fc-more-btn .material-symbols-rounded {
  font-size: 20px;
}
.fc-author-badge {
  display: inline-flex;
  align-items: center;
  min-height: 16px;
  padding: 0 6px;
  border-radius: 999px;
  color: var(--rose);
  background: rgba(255, 92, 141, 0.1);
  font-size: 10px;
  font-weight: 900;
}
.fc-time {
  font-size: 12px;
  color: #606060;
  white-space: nowrap;
}
.fc-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #0f0f0f;
  word-break: break-word;
}
.fc-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
}
.fc-action-btn {
  background: transparent;
  border: none;
  color: #0f0f0f;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px;
  border-radius: 50%;
  transition: background 0.2s;
}
.fc-action-btn:hover {
  background: rgba(0, 0, 0, 0.05);
}
.fc-action-btn .material-symbols-rounded {
  font-size: 18px;
  font-variation-settings: 'FILL' 0;
}
.fc-reply-btn {
  border-radius: 16px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
}
.fc-reply {
  margin-top: 10px;
  padding: 10px 12px;
  border-left: 3px solid rgba(0, 102, 255, 0.18);
  border-radius: 0 12px 12px 0;
  background: rgba(235, 244, 255, 0.62);
  color: #4b5570;
  font-size: 12px;
  line-height: 1.55;
}
.fc-reply strong {
  color: var(--violet);
  font-weight: 900;
}

/* Story report button (overlay) */
.story-report-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.2s,
    color 0.2s;
  flex-shrink: 0;
}
.story-report-btn:hover {
  background: rgba(255, 92, 141, 0.08);
  color: var(--rose);
}
.story-report-btn .material-symbols-rounded {
  font-size: 20px;
  color: #c95f62;
}
.story-like-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #111827;
  cursor: pointer;
}
.story-action-bar .story-like-button .material-symbols-rounded {
  color: #111827;
}
.story-like-button:hover,
.story-like-button.active {
  color: #111827;
}


/* Report reason options */
.report-reason-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #fff;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  transition: all 0.2s ease;
}
.report-reason-option:hover {
  border-color: rgba(0, 102, 255, 0.25);
  background: rgba(0, 102, 255, 0.02);
}
.report-reason-option.active {
  border-color: var(--violet);
  background: rgba(0, 102, 255, 0.04);
  color: var(--violet);
}

@media (max-width: 1024px) {
  .story-overlay-panel .feed-layout {
    --overlay-feed-height: min(640px, calc(94vh - 48px));
    grid-template-columns: 1fr;
    padding: 0;
    gap: 20px;
    overflow-y: auto;
  }
  .story-overlay .story-feed,
  .story-overlay .feed-sidebar {
    height: var(--overlay-feed-height);
    margin: 0;
  }
  .story-overlay .story-feed-window,
  .story-overlay .feed-comment-widget.widget-card {
    width: calc(100% - 48px);
    height: calc(100% - 48px);
    margin: 24px;
  }
}
</style>
<style scoped src="@/styles/story-detail-theme.css"></style>
<style scoped src="@/styles/community-reader.css"></style>
