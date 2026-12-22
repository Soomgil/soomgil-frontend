<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { userApi } from '@/api/user.api'
import type { Place } from '@/types/place'
import type { SwipeAction, SwipeFeedItem } from '@/types/swipe'

const props = defineProps<{ recent: { item: SwipeFeedItem; action: SwipeAction }[] }>()
const goal = 10
const saved = ref<Place[]>([])
const failed = ref(false)
const open = ref(false)
onMounted(async () => {
  try { saved.value = await userApi.getSavedPlaces() }
  catch { failed.value = true }
})

const key = (p: Place) => p.provider + ':' + p.externalPlaceId
const places = computed(() => {
  const unique = new Map<string, Place>()
  const seen = new Set<string>()
  for (const { item: { place }, action } of props.recent) {
    seen.add(key(place))
    if (action !== 'NOPE') unique.set(key(place), place)
  }
  for (const place of saved.value) {
    if (!seen.has(key(place))) unique.set(key(place), place)
  }
  return [...unique.values()].slice(0, 100)
})
const count = computed(() => places.value.length)
const themes = computed(() => {
  const groups = new Map<string, Place[]>()
  for (const place of places.value) {
    const tags = new Set(place.tags?.map(tag => tag.trim().replace(/^#+/, '').trim()).filter(Boolean))
    if (!tags.size && place.category && /[가-힣]/.test(place.category)) tags.add(place.category)
    for (const tag of tags) {
      if (!groups.has(tag)) groups.set(tag, [])
      groups.get(tag)!.push(place)
    }
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 3)
})
</script>

<template>
  <aside class="collection-hero" aria-label="나의 여행 취향 수집함">
    <div class="sky">
      <div class="inner">
        <svg class="route" viewBox="0 0 250 100" aria-hidden="true">
          <path d="M0 80 Q110 92 105 42 C102 -5 42 57 112 65 Q165 71 212 20" stroke="white" stroke-width="2" stroke-dasharray="6 6" fill="none"/>
          <path fill="white" d="M193 12 244 2 218 44 212 24Z"/>
          <path fill="#91c8ef" d="M212 24 244 2 216 29 209 37Z"/>
        </svg>
        <div class="copy">
          <strong>{{ count >= goal && themes.length ? '내가 고른 여행의 공통점' : '나의 여행 취향 수집함' }}</strong>
          <p>{{ count >= goal ? (themes.length ? '마음에 담은 여행지에서 찾은 취향이에요.' : '여행지에 태그가 추가되면 취향이 보여요.') : '마음에 드는 여행지를 고르면 취향이 보여요.' }}</p>
          <div v-if="themes.length" class="tags">
            <span v-for="[tag] in themes" :key="tag">#{{ tag }}</span>
          </div>
          <div v-if="count < goal" class="meter" role="status">
            <div>첫 취향 분석까지 {{ goal - count }}곳 <b>{{ count }} / {{ goal }}</b></div>
            <progress :value="count" :max="goal" aria-label="여행 취향 발견 진행도" />
          </div>
          <button v-else-if="themes.length" type="button" :aria-expanded="open" @click="open = !open">
            {{ open ? '분석 접기 ↑' : '내 취향 분석 보기 →' }}
          </button>
          <small v-if="failed">저장 기록을 불러오지 못해 이번 선택만 반영했어요.</small>
        </div>
        <img class="album" src="@/assets/backgrounds/collection-pocket.webp" alt="" />
      </div>
    </div>
    <div v-if="open && count >= goal && themes.length" class="analysis">
      <p>최근 담은 {{ count }}곳 기준 · 한 장소가 여러 취향에 포함될 수 있어요.</p>
      <div v-for="[tag, matches] in themes" :key="tag">
        <b>{{ tag }} {{ matches.length }}곳</b>
        {{ matches.slice(0, 3).map(place => place.placeName).join(' · ') }}
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sky {
  overflow:hidden;
  background:radial-gradient(ellipse at 16% 70%,#effaff,transparent 55%),
    radial-gradient(ellipse at 87% 110%,#effbff,transparent 52%),linear-gradient(115deg,#bde6ff,#87ceff);
}
.inner,.analysis { width:min(1160px,90%); margin:auto }
.inner { position:relative; min-height:clamp(280px,24vw,320px); display:flex; align-items:center }
.inner::before,.inner::after {
  content:''; position:absolute; width:160px; height:40px; background:#ffffff85; border-radius:60px;
  box-shadow:30px -24px 0 -2px #ffffff85,68px -10px 0 -4px #ffffff85; filter:blur(9px);
  right:-12%; top:40%;
}
.inner::after { right:52%; top:87%; opacity:.65 }
.route { position:absolute; width:19%; top:6%; left:34% }
.album { position:absolute; width:55%; bottom:-2%; right:-2%; z-index:1; filter:drop-shadow(0 8px 10px #3676a72b) }
.copy { position:relative; z-index:2; width:46%; padding:32px 0 }
strong { font-size:clamp(24px,3.2vw,42px); letter-spacing:-.06em; line-height:1.25; font-weight:850 }
p { font-size:clamp(14px,1.4vw,17px); margin:10px 0 0; color:#315674; word-break:keep-all }
.tags { display:flex; gap:6px; margin-top:16px }
.tags span { background:#ffffffca; color:#115490; border-radius:22px; padding:6px 12px; font-size:14px; font-weight:700; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.meter,button { margin-top:20px; color:#115790; font-size:15px; font-weight:700 }
.meter { max-width:340px }
.meter div { display:flex; justify-content:space-between }
progress { appearance:none; border:0; height:8px; width:100%; border-radius:8px; overflow:hidden; background:#ffffffce }
progress::-webkit-progress-bar { background:#ffffffce }
progress::-webkit-progress-value { background:linear-gradient(90deg,#48b2ff,#1675ee); border-radius:8px }
progress::-moz-progress-bar { background:#1675ee }
button { padding:6px 0; text-decoration:underline; text-underline-offset:5px }
small { display:block }
.analysis { padding:12px 0; font-size:14px }
.analysis div { margin-top:12px }
.analysis b { display:inline-block; min-width:115px; margin-right:12px; color:#115790 }
@media(max-width:760px) {
  .inner { min-height:205px }
  .copy { width:56%; padding:22px 0 }
  strong { font-size:clamp(16px,5vw,26px) }
  p { font-size:13px; margin-top:7px }
  .album { width:58%; right:-9%; bottom:0 }
  .route { width:30%; left:66%; top:12% }
  .meter,button { font-size:12px; margin-top:12px }
  .tags { gap:3px; margin-top:10px; flex-wrap:wrap }
  .tags span { font-size:11px; padding:4px 6px }
}
@media(prefers-reduced-motion:no-preference) {
  .album { animation:float 6s ease-in-out infinite; transform-origin:bottom }
  .route { animation:glide 8s ease-in-out infinite }
  .inner::before,.inner::after { animation:drift 13s ease-in-out infinite alternate }
  .tags span,.analysis { animation:enter .35s ease-out }
  progress::-webkit-progress-value { transition:width .4s ease }
}
@keyframes float { 50% { transform:translateY(3px) rotate(.6deg) } }
@keyframes glide { 50% { transform:translate(6%,-6%) rotate(-4deg) } }
@keyframes drift { to { transform:translateX(-32%) } }
@keyframes enter { from { opacity:0; transform:translateY(5px) } }
</style>
