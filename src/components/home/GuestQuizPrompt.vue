<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTravelType } from '@/composables/useTravelType'
import { readGuestQuiz, storeGuestQuiz } from './guestQuiz'
import { cards, cardUrl, type Quiz } from './travelQuiz'

const route = useRoute()
const { owner, loaded, code, save } = useTravelType()
const dialog = ref<HTMLDialogElement>()
const draft = ref<Quiz>()
const card = computed(() => draft.value && cards.get(draft.value.mbti + '-' + draft.value.primary))
const busy = ref(false)
const failed = ref(false)
const ready = computed(() => loaded.value && !['Login','Register','OAuthCallback','VerifyEmail','ResetPassword'].includes(String(route.name)))

watch(owner, id => {
  dialog.value?.close()
  busy.value = failed.value = false
  draft.value = id ? readGuestQuiz() : undefined
}, { immediate:true })

watch([ready, card, dialog], () => {
  if (ready.value && card.value && !dialog.value?.open) dialog.value?.showModal()
}, { flush:'post' })

function dismiss(clear = false) {
  if (busy.value) return
  if (clear) storeGuestQuiz()
  dialog.value?.close()
  draft.value = undefined
}

async function accept() {
  const result = draft.value
  if (!result || busy.value) return
  busy.value = true
  failed.value = false
  try {
    await save(result.primary, result)
    if (result !== draft.value) return
    busy.value = false
    dismiss(true)
  } catch {
    if (result !== draft.value) return
    busy.value = false
    failed.value = true
  }
}
</script>

<template>
  <dialog v-if="card" ref="dialog" class="guest-quiz" aria-labelledby="guest-question"
    @cancel.prevent="dismiss()" @click.self="dismiss()">
    <section>
      <button class="close" aria-label="나중에 결정하기" :disabled="busy" @click="dismiss()">×</button>
      <img :src="cardUrl(card.id)" alt="">
      <strong>{{ card.name }}</strong>
      <h2 id="guest-question">로그인 전에 검사한 결과를<br>내 계정에 저장할까요?</h2>
      <p v-if="code">저장하면 기존 여행 성향이 이 결과로 바뀌어요.</p>
      <p v-if="failed" role="alert">저장하지 못했어요. 다시 시도해 주세요.</p>
      <div class="choices">
        <button :disabled="busy" @click="dismiss(true)">{{ code ? '기존 결과 유지' : '저장 안 함' }}</button>
        <button :disabled="busy" @click="accept">{{ busy ? '저장 중…' : '새 결과 저장하기' }}</button>
      </div>
    </section>
  </dialog>
</template>

<style scoped>
.guest-quiz { margin:auto; padding:0; width:min(400px,92vw); max-height:90dvh; border:0; border-radius:22px; background:#fffdf9; color:#19364b; text-align:center; box-shadow:0 20px 70px #13283d30 }
.guest-quiz::backdrop { background:#12233466 }
section { padding:30px clamp(16px,5vw,26px) 24px }
.close { position:absolute; top:8px; right:8px; width:44px; height:44px; font-size:24px; color:#536674 }
img { display:block; width:clamp(112px,19dvh,148px); aspect-ratio:559/690; object-fit:cover; object-position:center top; border-radius:16px; margin:0 auto 12px }
strong { color:#236957; font-size:15px }
h2 { margin:12px 0 0; font:700 21px/1.42 var(--album-body); letter-spacing:-.04em }
p { margin:10px 0 0; font-size:14px; line-height:1.55; color:#526575; word-break:keep-all }
[role=alert] { color:#ae3829 }
.choices { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:24px }
.choices button { min-height:46px; padding:8px 4px; font-size:14px; font-weight:600; border-radius:12px; background:#edf1f3; color:#254255; word-break:keep-all }
.choices button:last-child { background:#19394f; color:white }
button:hover { filter:brightness(.94) }
button:disabled { opacity:.65; cursor:wait }
</style>
