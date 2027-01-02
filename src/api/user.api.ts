import { readOnce } from './readCache'
import http from './http'
import type {
  BackendUser,
  UpdateMeRequest,
  UpdateUserSettingsRequest,
  User,
  UserSettings,
  UserSummary,
} from '@/types/auth'
import type { PagedItems } from '@/types/api'
import { mapBackendUser } from '@/types/auth'
import type { Place } from '@/types/place'
import type { PublicUserProfile, UserPreferenceAnalysis } from '@/types/user'
import { mapPlace } from './place.api'

export const userApi = {
  resetProfileImage: async (): Promise<void> => {
    await http.delete('/me/profile-image')
  },
  /** 현재 사용자 조회 (GET /me) */
  getMe: async (): Promise<User> => {
    const res = await http.get<BackendUser>('/me')
    return mapBackendUser(res.data)
  },

  /** 내 프로필 수정 (PATCH /me) */
  updateMe: async (data: UpdateMeRequest): Promise<User> => {
    const res = await http.patch<BackendUser>('/me', data)
    return mapBackendUser(res.data)
  },

  /** 계정 즉시 탈퇴 (DELETE /me, 204 NO CONTENT) */
  deleteMe: async (): Promise<void> => {
    await http.delete('/me')
  },

  /** 내 설정 조회 (GET /me/settings) */
  getSettings: async (): Promise<UserSettings> => {
    const res = await http.get<UserSettings>('/me/settings')
    return res.data
  },

  /** 내 설정 수정 (PATCH /me/settings) */
  updateSettings: async (data: UpdateUserSettingsRequest): Promise<UserSettings> => {
    const res = await http.patch<UserSettings>('/me/settings', data)
    return res.data
  },

  searchUsers: async (query = '', page = 0, size = 20): Promise<PagedItems<UserSummary>> => {
    const res = await http.get<PagedItems<UserSummary>>('/users', { params: { q: query || undefined, page, size } })
    return res.data
  },

  /** 사용자 팔로우 */
  follow: async (userId: string): Promise<any> => {
    const res = await http.put(`/users/${userId}/follow`)
    return res.data
  },

  /** 팔로우 취소 */
  unfollow: async (userId: string): Promise<void> => {
    await http.delete(`/users/${userId}/follow`)
  },

  async getFollowCount(userId: string, kind: 'followers' | 'following'): Promise<number> {
    return readOnce('social', ['count', userId, kind], 120, async () => {
      const res = await http.get<PagedItems<UserSummary>>('/users/' + userId + '/' + kind, {
        params: { page: 0, size: 1 },
      })
      return res.data.page.totalElements
    })
  },

  /** 팔로워 목록 조회 */
  getFollowers: async (userId: string): Promise<UserSummary[]> => {
    return readOnce('social', ['followers', userId], 120, async () => {
      const res = await http.get<PagedItems<UserSummary>>(`/users/${userId}/followers`, {
        params: { page: 0, size: 100 },
      })
      return res.data.items
    })
  },

  /** 팔로잉 목록 조회 */
  getFollowing: async (userId: string): Promise<UserSummary[]> => {
    return readOnce('social', ['following', userId], 120, async () => {
      const res = await http.get<PagedItems<UserSummary>>(`/users/${userId}/following`, {
        params: { page: 0, size: 100 },
      })
      return res.data.items
    })
  },

  /** 내 저장 장소 조회 */
  getSavedPlaces: async (size = 100): Promise<Place[]> => {
    return readOnce('taste', ['saved', size], 90, async () => {
      const res = await http.get<PagedItems<{ place: Parameters<typeof mapPlace>[0] }>>('/me/saved-places', {
        params: { page: 0, size },
      })
      return res.data.items.map((saved) => mapPlace(saved.place))
    })
  },

  /** 내 여행 취향 분석 조회 (GET /me/preferences) */
  getPreferences: async (): Promise<UserPreferenceAnalysis> => {
    return readOnce('taste', 'preferences', 90, async () => {
      const res = await http.get<UserPreferenceAnalysis>('/me/preferences')
      return res.data
    })
  },
  /** 특정 사용자 프로필 조회 (GET /users/{userId}) */
  getUserProfile: async (userId: string): Promise<PublicUserProfile> => {
    type BackendPublicUserProfile = Omit<PublicUserProfile, 'superLikedPlaces'> & {
      superLikedPlaces: Array<{ place: Parameters<typeof mapPlace>[0] }>
    }
    const res = await http.get<BackendPublicUserProfile>(`/users/${userId}`)
    return {
      ...res.data,
      superLikedPlaces: (res.data.superLikedPlaces ?? []).map(saved => mapPlace(saved.place)),
    }
  },
}
