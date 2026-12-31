import type { CommunityPostSummary, Story } from '@/types/community'

export function communityPostToStory(post: CommunityPostSummary): Story {
  return {
    id: post.id,
    type: 'story',
    author: post.publishedBy?.displayName ?? '숨길 여행자',
    authorUserId: post.publishedBy?.id,
    avatar: (post.publishedBy?.displayName ?? '?').slice(0, 1),
    authorProfileImageUrl: post.publishedBy?.profileImageUrl ?? null,
    location: post.hashtags?.[0] ?? '여행 기록',
    title: post.title,
    image: post.coverMedia?.servingUrl?.trim() || post.coverMedia?.publicUrl?.trim() || '',
    likes: post.likeCount ?? 0,
    comments: post.commentCount ?? 0,
    publishedAt: post.publishedAt,
    tags: post.hashtags ?? [],
    summary: post.summary ?? '',
    content: post.summary ?? '',
    tip: '',
    photos: [],
  }
}
