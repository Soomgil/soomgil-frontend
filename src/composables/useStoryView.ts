import { userApi } from "@/api/user.api";
import type {
  CommunityComment,
  CommunityPostDetail,
  CommunityPostSummary,
} from "@/types/community";
export interface StoryView {
  id: string;
  author: string;
  authorUserId: string | null;
  authorProfileImageUrl: string | null;
  avatar: string;
  location: string;
  title: string;
  image: string;
  photos: string[];
  likes: number;
  likedByMe: boolean;
  comments: number;
  tags: string[];
  summary: string;
  content: string;
  publishedAt: string;
}

export const FALLBACK_IMAGE = "/images/랜딩페이지/korea_hero.png";
const dateStamp = new Intl.DateTimeFormat('ko-KR', { timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit' });
export function printDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateStamp.format(date) : '';
}

export function toStoryView(post: CommunityPostSummary | CommunityPostDetail): StoryView {
  const detail = "snapshot" in post ? post : null;
  const firstPlace = detail?.snapshot?.days?.flatMap((day) => day.items ?? [])[0];
  const photos =
    detail?.media?.flatMap((media) => {
      const url = media.servingUrl ?? media.publicUrl;
      return url ? [url] : [];
    }) ?? [];
  const image =
    post.coverMedia?.servingUrl ??
    post.coverMedia?.publicUrl ??
    photos[0] ??
    firstPlace?.thumbnailUrl ??
    FALLBACK_IMAGE;
  return {
    id: post.id,
    publishedAt: post.publishedAt,
    author: post.publishedBy?.displayName ?? "숨길 여행자",
    authorUserId: post.publishedBy?.id ?? null,
    authorProfileImageUrl: post.publishedBy?.profileImageUrl ?? null,
    avatar: (post.publishedBy?.displayName ?? "?").slice(0, 1),
    location: firstPlace?.address ?? firstPlace?.placeName ?? "여행 기록",
    title: post.title,
    image,
    photos: photos.length > 0 ? photos : [image],
    likes: post.likeCount ?? 0,
    likedByMe: post.likedByMe === true,
    comments: post.commentCount ?? 0,
    tags: [...new Set((post.hashtags ?? []).map(tag => tag.trim().replace(/^#+/, '').trim()).filter(Boolean))],
    summary: post.summary ?? "",
    content: post.summary ?? "",
  };
}

export function useStoryAuthors() {
  const profileImageRequests = new Map<string, Promise<string | null>>();
  function getProfileImage(userId: string): Promise<string | null> {
    const cached = profileImageRequests.get(userId);
    if (cached) return cached;
    const request = userApi
      .getUserProfile(userId)
      .then((profile) => profile.profileImageUrl ?? null)
      .catch(() => null);
    profileImageRequests.set(userId, request);
    return request;
  }

  async function enrichPostAuthors(items: Array<CommunityPostSummary | CommunityPostDetail>) {
    await Promise.all(
      items.map(async (post) => {
        if (!post.publishedBy || post.publishedBy.profileImageUrl !== undefined) return;
        post.publishedBy.profileImageUrl = await getProfileImage(post.publishedBy.id);
      }),
    );
  }

  async function enrichCommentAuthors(items: CommunityComment[]) {
    await Promise.all(
      items.map(async (comment) => {
        if (!comment.author || comment.author.profileImageUrl !== undefined) return;
        comment.author.profileImageUrl = await getProfileImage(comment.author.id);
      }),
    );
  }

  return { enrichPostAuthors, enrichCommentAuthors }
}
