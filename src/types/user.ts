import type { User } from './auth'
import type { Place } from './place'

/** auth.User와 동일하지만 마이페이지용 확장 필드 포함 */
export interface UserProfile extends User {
  bio: string | null
  followerCount: number
  followingCount: number
  tripCount: number
}

export interface PublicUserProfile {
  travelType: import('@/composables/useTravelType').TravelCode | null
  footprints: string[]
  id: string
  displayName: string
  profileImageUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  followedByMe: boolean | null
  followStatus: string | null
  profileVisibility: 'PUBLIC' | 'PRIVATE'
  superLikedPlaces: Place[]
  preferences: UserPreferenceAnalysis | null
}

export interface UserStats {
  tripsCount: number
  placesLiked: number
  postsCount: number
  routesSaved: number
}

export interface UserPreferenceAnalysis {
  topCategories: { category: string; groupCode: string; percentage: number }[]
  travelStyle: string
  preferredTags: string[]
}
