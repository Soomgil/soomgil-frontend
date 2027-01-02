import {validQuiz, type Quiz} from '@/components/home/travelQuiz'
import { computed, shallowRef } from 'vue'
import { useAuthStore } from '@/stores/auth.store'
import http from '@/api/http'

const travelCodes = ['REST', 'SNAP', 'TREK', 'BITE'] as const
export type TravelCode = typeof travelCodes[number]
export const companionNames: Record<TravelCode, string> = {
  REST:'쉼표 물범', SNAP:'찰칵 햄스터', TREK:'탐험 수달', BITE:'한입 토끼',
}
const current = shallowRef<{ owner: string; code?: TravelCode; quiz?: Quiz }>()
let revision = 0
let saving = false

export function useTravelType() {
  const auth = useAuthStore()
  const owner = computed(() => auth.isAuthenticated ? auth.user?.id : undefined)
  const code = computed(() => current.value?.owner === owner.value ? current.value?.code : undefined)

  const quiz = computed(() => current.value?.owner === owner.value ? current.value?.quiz : undefined)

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
      const { data } = await http.get<{ code: string | null; quiz?: Quiz }>('/me/travel-type')
      if (version === revision && owner.value === id) {
        current.value = { owner: id, quiz: validQuiz(data.quiz) && data.quiz.primary===data.code ? data.quiz : undefined, code: travelCodes.find(value => value === data.code) }
      }
    } catch { /* 일시적인 연결 오류에는 기존 결과를 유지한다. */ }
  }

  async function save(value: TravelCode, detail?: Quiz) {
    const id = owner.value
    if (!id) throw Error("Login required")
    const version = ++revision
    saving = true
    try {
      const quiz = detail && {version:detail.version, mbti:detail.mbti, answers:detail.answers}
      await http.patch('/me/travel-type', quiz ? {code:value, quiz} : {code:value})
      if (version === revision && owner.value === id) current.value = { owner: id, code: value, quiz: detail }
    } finally {
      if (version === revision) saving = false
    }
  }
  const loaded = computed(() => !!owner.value && current.value?.owner === owner.value)
  return { code, quiz, owner, save, refresh, loaded }
}
