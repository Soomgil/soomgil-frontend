<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import SwipeIcon from '@/pages/SwipeIcon.vue'
import { useOnboardingStore } from '@/stores/onboarding.store'
import type { OnboardingReaction } from '@/types/onboarding'
import { useLocale } from '@/i18n'

/** 여행방 지도 위에서 취향을 알려 주는 카드. 미루거나 중간에 멈췄다가 이어 할 수 있다. */
const props = defineProps<{ userId: string | null }>()
const emit = defineEmits<{ completed: [] }>()

const taste = useOnboardingStore()
const { tr } = useLocale()
const view = ref<'intro' | 'chip' | 'places' | 'done'>('intro')
const imageFailed = ref(false)
let doneTimer: ReturnType<typeof setTimeout> | undefined

const laterKey = computed(() => `soomgil:trip-taste-later:${props.userId}`)
const total = computed(() => taste.survey?.places.length ?? 0)
const progress = computed(() => `${taste.answeredCount}/${total.value}`)
const visible = computed(() => view.value === 'done' || (total.value > 0 && !taste.completed))
const reactions = computed(() => [
  { value: 'NOPE', kind: 'nope', label: tr('다음에', 'Not now') },
  { value: 'SUPER_LIKE', kind: 'superlike', label: tr('꼭 가고 싶어요', 'Must visit') },
  { value: 'LIKE', kind: 'like', label: tr('좋아요', 'Like') },
] as const)

watch(() => props.userId, (userId) => {
  view.value = 'intro'
  if (!userId) return
  try { if (localStorage.getItem(laterKey.value)) view.value = 'chip' } catch { /* 처음 방문으로 본다. */ }
  void taste.load(userId)
}, { immediate: true })
watch(() => taste.currentPlace, () => { imageFailed.value = false })
watch(() => taste.completed, (completed) => {
  if (!completed || view.value !== 'places') return
  view.value = 'done'
  emit('completed')
  doneTimer = setTimeout(() => { view.value = 'chip' }, 4000)
})
onBeforeUnmount(() => clearTimeout(doneTimer))

function start() {
  if (total.value > 0 && !taste.completed) view.value = 'places'
}
function later() {
  view.value = 'chip'
  try { localStorage.setItem(laterKey.value, '1') } catch { /* 이번 방문에서만 접어 둔다. */ }
}
const choose = (reaction: OnboardingReaction) => void taste.answer(reaction)

defineExpose({ start })
</script>

<template>
  <button v-if="visible && view === 'chip'" type="button" class="taste-chip" data-testid="taste-resume" @click="start">
    <span class="material-symbols-rounded" aria-hidden="true">favorite</span>
    {{ tr('내 취향', 'My taste') }} <b>{{ progress }}</b>
  </button>

  <section v-else-if="visible" class="taste-card" :class="`is-${view}`" :aria-label="tr('내 취향 알려주기', 'Share your taste')" @keydown.esc.stop="later">
    <p v-if="view === 'done'" class="taste-done" role="status">
      <span class="material-symbols-rounded" aria-hidden="true">check_circle</span>
      {{ tr('취향을 저장했어요', 'Saved your taste') }}
    </p>

    <template v-else>
      <header>
        <strong>{{ tr('내 취향 알려주기', 'Share your taste') }}</strong>
        <span role="status">{{ progress }}</span>
        <button v-if="view !== 'intro'" type="button" class="dialog-close" data-testid="taste-later" :aria-label="tr('나중에', 'Later')" @click="later"><span class="material-symbols-rounded" aria-hidden="true">close</span></button>
      </header>

      <template v-if="view === 'intro'">
        <div class="taste-actions">
          <button type="button" class="dialog-button" data-testid="taste-later" @click="later">{{ tr('나중에', 'Later') }}</button>
          <button type="button" class="dialog-button is-primary" data-testid="taste-start" @click="start">
            {{ taste.answeredCount ? tr('이어서 하기', 'Continue') : tr('시작하기', 'Start') }}
          </button>
        </div>
      </template>

      <template v-else-if="taste.currentPlace">
        <div class="taste-photo">
          <img v-if="taste.currentPlace.thumbnailUrl && !imageFailed" :key="taste.currentPlace.thumbnailUrl"
            :src="taste.currentPlace.thumbnailUrl" alt="" @error="imageFailed = true">
          <span v-else class="material-symbols-rounded" aria-hidden="true">landscape</span>
        </div>
        <div class="taste-place" aria-live="polite">
          <strong>{{ taste.currentPlace.name }}</strong>
          <small v-if="taste.currentPlace.address">{{ taste.currentPlace.address }}</small>
        </div>
        <div class="taste-reactions">
          <button v-for="reaction in reactions" :key="reaction.value" type="button" :data-reaction="reaction.value" @click="choose(reaction.value)">
            <span class="taste-icon"><SwipeIcon :kind="reaction.kind" flat /></span>{{ reaction.label }}
          </button>
        </div>
        <button v-if="taste.answeredCount" type="button" class="taste-undo" @click="taste.undo()">{{ tr('이전 선택 되돌리기', 'Undo last choice') }}</button>
      </template>

      <template v-else>
        <p v-if="taste.submitFailed" role="alert">{{ tr('저장하지 못했어요. 고른 내용은 그대로 있어요.', 'Could not save. Your choices are still here.') }}</p>
        <button type="button" class="dialog-button is-primary" :disabled="taste.submitting" @click="taste.submit()">
          {{ taste.submitting ? tr('저장하는 중…', 'Saving…') : tr('저장하기', 'Save') }}
        </button>
      </template>
    </template>
  </section>
</template>

<style scoped>
.taste-card { width:min(300px,100%); box-sizing:border-box; padding:16px; border:1px solid #dbe4ed; border-radius:var(--dialog-radius); background:#fff; box-shadow:0 10px 28px rgb(38 71 98 / 16%); color:#2f4a60; font-size:14px; line-height:1.5 }
.taste-card header { display:flex; align-items:center; gap:8px }
.taste-card header { min-height:24px }
.taste-card header strong { font-size:16px }
.taste-card header .dialog-close { margin:-8px -8px -8px auto }
.taste-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:14px }
.taste-card header > span { color:#296c9a; font-weight:700; font-variant-numeric:tabular-nums }
.taste-card p { margin:6px 0 12px; color:#506275; word-break:keep-all }
.taste-card button { font:inherit; cursor:pointer }
.taste-card button:focus-visible,.taste-chip:focus-visible { outline:2px solid #2877ad; outline-offset:2px }
.taste-photo { display:grid; place-items:center; height:148px; margin-top:12px; overflow:hidden; border-radius:12px; background:#e9f2f8; color:#7b9ab2 }
.taste-photo img { width:100%; height:100%; object-fit:cover }
.taste-place { display:grid; margin:10px 0; min-width:0 }
.taste-place strong { font-size:16px; word-break:keep-all }
.taste-place small { overflow:hidden; color:#586f83; font-size:13px; text-overflow:ellipsis; white-space:nowrap }
.taste-reactions { display:grid; grid-template-columns:repeat(3,1fr); gap:8px }
.taste-reactions button { display:grid; justify-items:center; align-content:center; gap:4px; min-height:68px; padding:6px 2px; border:1px solid #d5e4ef; border-radius:12px; background:#fff; color:#2f4a60; font-size:12px; font-weight:600; word-break:keep-all }
.taste-reactions button:hover { background:#f1f7fc; border-color:#8bbbe0 }
.taste-icon { display:grid; place-items:center; width:26px; height:26px }
.taste-undo { display:block; margin:6px auto 0; padding:6px; border:0; background:none; color:#506275; font-size:13px; text-decoration:underline; text-underline-offset:3px }
.taste-card .taste-done { display:flex; gap:8px; margin:0; color:#2f4a60 }
.taste-done .material-symbols-rounded { color:#3f8f63 }
.taste-chip { display:inline-flex; align-items:center; gap:6px; min-height:40px; padding:0 14px; border:1px solid #d5e4ef; border-radius:20px; background:#fff; box-shadow:0 6px 16px rgb(38 71 98 / 14%); color:#2f4a60; font:inherit; font-size:13px; font-weight:600; cursor:pointer }
.taste-chip .material-symbols-rounded { color:#c8526b; font-size:18px }
.taste-chip b { color:#296c9a; font-variant-numeric:tabular-nums }
</style>
