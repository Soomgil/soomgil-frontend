<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { useTravelType } from '@/composables/useTravelType'

import personalityFriends from '@/assets/backgrounds/mbti-personality-friends.jpg'

const titles = ['투명한 여름 바다','벚꽃 핀 한옥길','숲을 달리는 기차','창가의 브런치','불빛 가득한 서울','산 위에서 맞는 아침','숲속 해먹','북적이는 야시장','강 위의 카약','동네 책방','바다 앞 아이스크림','안개 낀 차밭','도자기 공방','노을빛 도심','바닷가 등대','야생화 트레킹']
const groups = [0,1,2,3,1,2,0,3,2,1,3,0,3,1,0,2] as const
const types = [
  { code:'REST', name:'쉼표 물범', story:'파도 소리를 들으며 한곳에 오래 머무는 편이에요. 일정 사이에 아무 약속 없는 오후가 있으면 더 좋아요.', search:'바다' },
  { code:'SNAP', name:'찰칵 햄스터', story:'낯선 골목과 빛이 예쁜 순간을 찾아다녀요. 목적지까지 가는 길에도 사진을 찍을 시간이 필요해요.', search:'야경' },
  { code:'TREK', name:'탐험 수달', story:'새로운 길에 들어설 때 설레요. 기차를 타고 떠나거나 직접 몸을 움직이는 경험을 좋아해요.', search:'트레킹' },
  { code:'BITE', name:'한입 토끼', story:'동네의 맛과 손으로 만드는 경험에 끌려요. 작은 카페나 공방 한 곳이 여행의 이유가 되기도 해요.', search:'카페' },
] as const
const { code, save } = useTravelType()
const props = defineProps<{ compact?: boolean; preview?: boolean; resume?: string }>()
const emit = defineEmits<{ search: [keyword: string] }>()
const dialog = ref<HTMLDialogElement>()
const selected = ref<number[]>([])
const done = ref(false)
watch(done, () => { if (dialog.value) dialog.value.scrollTop = 0 }, { flush:'post' })
const resumed = ref(types.findIndex(type => type.code === props.resume))
onMounted(() => {
  if (props.preview && resumed.value >= 0) {
    done.value = true
    dialog.value?.showModal()
  }
})
watch(code, value => {
  if (props.preview) return
  done.value = !!value
  selected.value = []
}, { immediate: true })
const winner = computed(() => {
  if (props.preview && resumed.value >= 0) return resumed.value
  if (!selected.value.length && code.value) return types.findIndex(type => type.code === code.value)
  const votes = selected.value.map(index => groups[index]!)
  const count = (id: number) => votes.filter(v => v === id).length
  // 동점이면 먼저 선택한 풍경을 우선한다.
  return votes.sort((a,b) => count(b) - count(a))[0] ?? 0
})
const result = computed(() => types[winner.value]!)
const pending = ref(false)
const failed = ref(false)
function finish() {
  done.value = true
  if (!props.preview) void saveResult()
}
async function saveResult() {
  pending.value = true
  failed.value = false
  try { await save(result.value.code) }
  catch { failed.value = true }
  finally { pending.value = false }
}
function position(index: number, size = 2) {
  return (index % size * 100 / (size - 1)) + '% ' + (Math.floor(index / size) * 100 / (size - 1)) + '%'
}
function toggle(index: number) {
  const at = selected.value.indexOf(index)
  if (at >= 0) selected.value.splice(at,1)
  else if (selected.value.length < 4) selected.value.push(index)
}
</script>

<template>
  <section class="travel-test">
    <slot v-if="preview" name="start" :open="() => dialog?.showModal()" :done="done" />
    <button v-else-if="compact" class="quiz-link" type="button" @click="dialog?.showModal()">여행 MBTI 검사하기 →</button>
    <button v-else class="invite" type="button" @click="dialog?.showModal()">
      <img class="friends" :src="personalityFriends" alt="" width="2172" height="724" loading="lazy" />
      <span class="invite-copy">
        <small>{{ done ? 'MY TRAVEL PASS' : 'TRAVEL MBTI TEST' }}</small>
        <strong>{{ done ? '내 여행 친구는 ' + result.name : '나는 어떤 여행자일까?' }}</strong>
        {{ done ? '내 여행 타입과 어울리는 여행지를 만나보세요.' : '여행 사진 4장으로 나와 닮은 친구를 찾아보세요.' }}
      </span>
      <span class="album-action">{{ done ? '내 탑승권 보기' : '여행 MBTI 검사하기' }} <span aria-hidden="true">→</span></span>
    </button>
    <dialog :class="{ issued: done }" ref="dialog" aria-labelledby="quiz-title">
      <button type="button" class="close" aria-label="검사 닫기" @click="dialog?.close()">×</button>
      <template v-if="!done">
        <small>TRAVEL MBTI</small>
        <h2 id="quiz-title">마음에 드는 풍경 4장을 골라주세요</h2>
        <div class="choices">
          <button v-for="(title,i) in titles" :key="title" type="button" class="travel-choice" :aria-label="title"
            :aria-pressed="selected.includes(i)" :disabled="selected.length === 4 && !selected.includes(i)"
            :style="{backgroundPosition:position(i,4)}" @click="toggle(i)">
            <b v-if="selected.includes(i)">{{ selected.indexOf(i)+1 }}</b>
          </button>
        </div>
        <button type="button" class="primary travel-result" :disabled="selected.length !== 4" @click="finish">내 여행 타입 보기 · {{ selected.length }}/4</button>
      </template>
      <div v-else class="ticket" :data-type="result.code" aria-live="polite">
        <div class="boarding-pass">
          <div class="pass-top">
            <img src="@/assets/images/soomgil.svg" alt="Soomgil" width="86">
            <span class="flight-line" aria-hidden="true"><span class="material-symbols-rounded">flight</span></span>
            <small>나의 여행 탑승권</small>
          </div>
          <div class="ticket-scene" :style="{backgroundPosition:position(winner)}" aria-hidden="true"></div>
          <div class="ticket-type"><h2 id="quiz-title">{{ result.name }}</h2><strong>{{ result.code }}</strong></div>
          <p>{{ result.story }}</p>
        </div>
        <div class="pass-stub">
          <div class="stub">
            <span>추천 여행 키워드 <strong>#{{ result.search }}</strong></span>
            <span class="barcode" aria-hidden="true"></span>
          </div>
          <div class="ticket-actions" :class="{ 'is-preview': preview }">
            <button type="button" :disabled="pending" class="travel-reset" @click="done=false; selected=[]; resumed=-1; failed=false"><span class="material-symbols-rounded" aria-hidden="true">refresh</span>다시 검사하기</button>
            <slot v-if="preview" name="result" :result="result" :saved="code === result.code" :save="saveResult" :pending="pending" />
            <button v-else type="button" class="ticket-explore" @click="dialog?.close(); emit('search',result.search)">
              여행지 둘러보기
              <span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
            </button>
          </div>
          <p v-if="failed" role="alert">결과를 저장하지 못했어요. <button type="button" @click="saveResult">다시 저장</button></p>
        </div>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.quiz-link { margin-top:8px; font-weight:750; color:#2358bc; font-size:14px }
.invite { display:flex; align-items:center; justify-content:space-between; padding:0 0 0 3%; gap:12px; overflow:hidden; width:100%; background:linear-gradient(110deg,#edf7ff,#fff6e9 45%,#e5f4ff); border-radius:16px; color:#524961; text-align:left; font-size:14px; word-break:keep-all }
small { display:block; color:#0964cd; font-size:11px; letter-spacing:.14em; font-weight:800 }
.invite small { color:#155dbb }
.invite strong { display:block; font-size:clamp(20px,2vw,27px); font-weight:800; color:#29223f; margin:6px 0 4px; letter-spacing:-.05em }
.friends { order:3; width:41%; height:auto; flex:none; mask-image:linear-gradient(90deg,transparent 2%,black 16%) }
.invite-copy { padding:14px 0; flex:1; line-height:1.45 }
.album-action { display:flex; align-items:center; gap:12px; flex:none; width:fit-content; background:#0969ed; color:white; padding:11px 19px; border-radius:12px; font-weight:700 }
.invite:hover .album-action { background:#085acf }
@media(prefers-reduced-motion:no-preference) {
  .album-action span { transition:transform .25s }
  .invite:hover .album-action span { transform:translateX(4px) }
}
dialog { margin:auto; width:min(94vw,550px,74vh); max-height:94dvh; border:0; border-radius:24px; background:white; color:#132f50; padding:clamp(16px,3vw,28px); text-align:center; overscroll-behavior:contain }
dialog::backdrop { background:#456a8959; backdrop-filter:blur(7px) }
.close { position:absolute; right:8px; top:4px; width:42px; height:42px; font-size:26px }
h2 { font-size:clamp(17px,3vw,22px); font-weight:800; margin:12px 0 }
.choices { display:grid; grid-template-columns:repeat(4,1fr); gap:6px }
.travel-choice { position:relative; aspect-ratio:1; background:url('@/assets/backgrounds/travel-choices.webp') 0 0/407% 407%; border-radius:12px }
.travel-choice[aria-pressed=true] { box-shadow:inset 0 0 0 3px #0874ff }
b { position:absolute; top:4px; right:4px; width:22px; line-height:22px; border-radius:50%; background:#0969ed; color:white }
button:disabled { opacity:.5; cursor:default }
.primary { background:#0969ed; color:white; padding:13px; width:100%; margin-top:16px; border-radius:14px; font-weight:700 }
dialog.issued { width:min(92vw,404px); padding:0; background:transparent; overflow-y:auto; max-height:calc(100dvh - 24px) }
.issued .close { top:11px; right:10px; color:#48617d; z-index:1; border-radius:50% }
.issued .close:hover { background:#edf5ff }
.ticket { --accent:#1067ca; --tint:#e6f5ff; word-break:keep-all; line-height:1.6 }
.ticket[data-type=SNAP] { --accent:#9f4675; --tint:#ffedf6 }
.ticket[data-type=TREK] { --accent:#20734f; --tint:#e7f8eb }
.ticket[data-type=BITE] { --accent:#ad5028; --tint:#fff0df }
.boarding-pass,.pass-stub {
  --cut:bottom;
  mask-image:radial-gradient(circle at left var(--cut),transparent 11px,black 12px),
    radial-gradient(circle at right var(--cut),transparent 11px,black 12px);
  mask-composite:intersect;
}
.boarding-pass { background:white }
.pass-stub { display:flex; flex-direction:column; --cut:top; background:var(--tint); padding:0 26px 16px }
.pass-stub::before { content:""; display:block; border-top:2px dashed #94a8ba80; margin:0 -10px }
.pass-top small { white-space:nowrap; font-size:13px; letter-spacing:-.025em; color:#39536e }
.pass-top,.stub,.flight-line { display:flex; align-items:center; justify-content:space-between }
.pass-top { padding:0 60px 0 24px; height:64px; gap:10px }
.ticket-type { display:flex; align-items:center; justify-content:center; gap:9px; padding:22px 0 9px }
.ticket-type strong { background:var(--tint); color:var(--accent); font-size:13px; letter-spacing:.09em; padding:3px 11px; border-radius:12px }
.flight-line { flex:1; gap:7px; color:var(--accent) }
.flight-line span { transform:rotate(90deg); font-size:22px; color:#2375d5; font-variation-settings:"FILL" 1 }
.flight-line:before,.flight-line:after { content:""; flex:1; border-top:1px dashed #b5cce1 }
.ticket-scene { aspect-ratio:3/2; background:url('@/assets/backgrounds/pass-scenes.jpg') no-repeat 0 0 / 200% 200% }
.ticket h2 { font-size:25px; margin:0; letter-spacing:-.04em }
.ticket p { margin:0; padding:0 7% 24px; color:#405770; font-size:14px }
.stub { text-align:left; padding:18px 0; font-size:12px; color:#455975 }
.pass-stub :slotted(.pill) {
  width:100%; margin:0; padding:13px 10px; border-radius:14px; font-size:15px; font-weight:750;
  background:#1269da; color:white; box-shadow:none;
}

.stub strong { display:block; color:var(--accent); font-size:16px }
.ticket-actions {
  display:flex; align-items:center; justify-content:space-between; gap:8px;
  border-top:1px solid #1637561a; padding-top:13px;
}
.ticket-actions.is-preview { flex-direction:column-reverse }
.ticket-actions button {
  display:inline-flex; align-items:center; justify-content:center; gap:5px;
  min-height:42px; margin:0; border:0; font:inherit; font-weight:700;
  letter-spacing:-.025em; white-space:nowrap; cursor:pointer;
}
.ticket-actions .travel-reset {
  background:transparent; color:#40566b; font-size:13px; padding:0 9px; border-radius:10px;
  text-decoration:none;
}
@media (hover:hover) {
  .ticket-actions .travel-reset:hover:enabled { background:#ffffffb3; color:#163959; text-decoration:none }
}
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  .travel-reset { transition:background-color .16s ease,color .16s ease }
  .travel-reset span { transition:transform .24s ease-out }
  .travel-reset:hover:enabled span { transform:rotate(45deg) }
}
.ticket-actions .ticket-explore {
  color:white; background:#163959; padding:0 16px; border-radius:11px; font-size:14px; gap:9px;
}
.ticket-explore:hover { background:#0c2a45 }
.ticket-actions .material-symbols-rounded { font-size:17px }
.ticket-actions button:focus-visible { outline:3px solid #539bee; outline-offset:2px }
@media(max-width:360px) {
  .ticket-actions .ticket-explore { padding:0 10px; gap:4px; font-size:13px }
  .ticket-actions .travel-reset { font-size:12px; gap:3px }
}
.barcode { width:34%; height:32px; background:repeating-linear-gradient(90deg,#294464 0 2px,transparent 2px 4px,#294464 4px 5px,transparent 5px 8px,#294464 8px 12px,transparent 12px 14px) }

@media (min-width:721px) and (max-width:1100px) {
  .invite { font-size:13px; gap:6px }
  .album-action { padding:10px; gap:5px }
  .friends {
    mask-image:linear-gradient(90deg,transparent 2%,black 16%),
               linear-gradient(transparent,black 9% 94%,transparent);
    mask-composite:intersect;
  }
}
@media(max-width:720px) {
  .invite { flex-direction:column; gap:0; text-align:center; padding:0; font-size:12px; background:linear-gradient(#edf7ff,#fff6e9 54%,#e5f4ff) }
  .invite-copy { padding:14px 5px 0 }
  .album-action { margin:10px auto; padding:9px 15px }
  .friends { width:100%; mask-image:linear-gradient(transparent,black 9%) }
}
@media(max-height:710px), (max-width:360px) {
  dialog.issued { width:min(92vw, max(310px, 60dvh), 386px) }
  .pass-top { height:52px; padding:0 48px 0 16px; gap:6px }
  .pass-top img { width:72px }
  .issued .close { top:5px; right:4px }
  .ticket-type { padding:15px 0 6px }
  .ticket h2 { font-size:21px }
  .ticket p { padding:0 18px 17px; line-height:1.5 }
  .pass-stub { padding:0 18px 9px }
  .stub { padding:12px 0 }
  .pass-stub :slotted(.pill) { padding:10px; line-height:1.5 }
  .ticket-actions { padding-top:8px }
}
@media(max-height:600px) {
  .ticket-type { padding-top:11px }
  .stub { padding:9px 0 }
  .pass-stub { padding-bottom:6px }
}
@media(max-height:580px) and (min-width:560px) {
  dialog.issued { width:min(94vw,680px) }
  .ticket { position:relative; padding-left:44% }
  .ticket-scene { position:absolute; left:0; top:50%; transform:translateY(-50%); width:44% }
  .ticket::before { content:''; position:absolute; inset:0 56% 0 0; background:var(--tint) }
  .boarding-pass,.pass-stub { mask-image:none }
  .pass-stub { background:white }
}
</style>
