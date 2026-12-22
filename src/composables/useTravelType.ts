import { computed, shallowRef } from 'vue'
import { useAuthStore } from '@/stores/auth.store'
import http from '@/api/http'

const travelCodes = ['REST', 'SNAP', 'TREK', 'BITE'] as const
export type TravelCode = typeof travelCodes[number]
export const companionNames: Record<TravelCode, string> = {
  REST:'쉼표 물범', SNAP:'찰칵 햄스터', TREK:'탐험 공룡', BITE:'한입 토끼',
}
const current = shallowRef<{ owner: string; code?: TravelCode }>()
let revision = 0
let saving = false

export function useTravelType() {
  const auth = useAuthStore()
  const owner = computed(() => auth.isAuthenticated ? auth.user?.id : undefined)
  const code = computed(() => current.value?.owner === owner.value ? current.value?.code : undefined)

  async function refresh(reset = false) {
    const id = owner.value
    if (reset) {
      revision++
      saving = false
      current.value = undefined
    }
    if (!id || saving) return
    const version = ++revision
    try {
      const { data } = await http.get<{ code: string | null }>('/me/travel-type')
      if (version === revision && owner.value === id) {
        current.value = { owner: id, code: travelCodes.find(value => value === data.code) }
      }
    } catch { /* 일시적인 연결 오류에는 기존 결과를 유지한다. */ }
  }

  async function save(value: TravelCode) {
    const id = owner.value
    if (!id) return
    const version = ++revision
    saving = true
    try {
      await http.patch('/me/travel-type', { code: value })
      if (version === revision && owner.value === id) current.value = { owner: id, code: value }
    } finally {
      if (version === revision) saving = false
    }
  }
  return { code, save, refresh }
}
