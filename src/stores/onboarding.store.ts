import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { onboardingApi } from '@/api/onboarding.api'
import type { OnboardingPreferencePlace, OnboardingPreferenceSurvey, OnboardingReaction } from '@/types/onboarding'

const REACTIONS = ['LIKE', 'NOPE', 'SUPER_LIKE']
const keyOf = (place: OnboardingPreferencePlace) => `${place.provider}:${place.externalPlaceId}`

/** 여행방 지도에서 이어 하는 취향 평가. 고르는 중인 답은 이 기기에 저장한다. */
export const useOnboardingStore = defineStore('onboarding', () => {
  const survey = ref<OnboardingPreferenceSurvey | null>(null)
  const answers = ref<Record<string, OnboardingReaction>>({})
  const submitting = ref(false)
  const submitFailed = ref(false)
  let userId: string | null = null

  const completed = computed(() => survey.value?.completed === true)
  const answered = computed(() => (survey.value?.places ?? []).filter(place => answers.value[keyOf(place)]))
  const answeredCount = computed(() => answered.value.length)
  const currentPlace = computed(() => survey.value?.places.find(place => !answers.value[keyOf(place)]) ?? null)

  const draftKey = () => `soomgil:onboarding-preferences:${userId}:${survey.value?.surveyVersionId}`

  function restoreDraft() {
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey()) ?? '{}') as Record<string, OnboardingReaction>
      answers.value = Object.fromEntries(Object.entries(stored ?? {}).filter(([, reaction]) => REACTIONS.includes(reaction)))
    } catch { answers.value = {} }
  }

  function saveDraft() {
    try { localStorage.setItem(draftKey(), JSON.stringify(answers.value)) }
    catch { /* 저장이 막혀 있으면 이번 방문에서만 이어진다. */ }
  }

  /** 설문을 불러온다. 선택 기능이라 실패하면 카드를 숨기고 다음 방문에 다시 시도한다. */
  async function load(nextUserId: string) {
    if (userId === nextUserId && survey.value) return
    reset()
    userId = nextUserId
    try {
      const loaded = await onboardingApi.getPreferenceSurvey()
      if (userId !== nextUserId) return
      survey.value = loaded
      if (!loaded.completed) restoreDraft()
    } catch { /* survey가 없으면 화면에서 권하지 않는다. */ }
  }

  async function answer(reaction: OnboardingReaction) {
    const place = currentPlace.value
    if (!place || submitting.value) return
    answers.value = { ...answers.value, [keyOf(place)]: reaction }
    saveDraft()
    if (!currentPlace.value) await submit()
  }

  function undo() {
    const last = answered.value.at(-1)
    if (!last || submitting.value) return
    const next = { ...answers.value }
    delete next[keyOf(last)]
    answers.value = next
    submitFailed.value = false
    saveDraft()
  }

  async function submit() {
    const current = survey.value
    if (!current || currentPlace.value || submitting.value) return
    submitting.value = true
    submitFailed.value = false
    try {
      const result = await onboardingApi.completePreferenceSurvey(current.surveyVersionId, current.places.map(place => ({
        provider: place.provider,
        externalPlaceId: place.externalPlaceId,
        reaction: answers.value[keyOf(place)]!,
      })))
      if (survey.value !== current) return
      localStorage.removeItem(draftKey())
      survey.value = { ...current, completed: true, completedAt: result.completedAt }
    } catch {
      if (survey.value === current) submitFailed.value = true
    } finally {
      submitting.value = false
    }
  }

  function reset() {
    userId = null
    survey.value = null
    answers.value = {}
    submitFailed.value = false
  }

  return { survey, completed, answeredCount, currentPlace, submitting, submitFailed, load, answer, undo, submit, reset }
})
