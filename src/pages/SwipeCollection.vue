<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { userApi } from '@/api/user.api'
import type { Place } from '@/types/place'
import type { SwipeAction, SwipeFeedItem } from '@/types/swipe'

const props = defineProps<{ recent: { item: SwipeFeedItem; action: SwipeAction }[] }>()
const goal = 10
const saved = ref<Place[]>([])
const failed = ref(false)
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
    <div class="cover editorial-banner">
      <img class="album" src="@/assets/backgrounds/collection-scene-journal.jpg" alt="" fetchpriority="high" />
      <div class="inner">
        <div class="copy">
          <strong>{{ count >= goal && themes.length ? '내가 고른 여행의 공통점' : '취향 수집' }}</strong>
          <p>{{ count >= goal ? (themes.length ? '최근 담은 여행지에서 자주 고른 취향이에요.' : '여행지에 태그가 추가되면 취향이 보여요.') : '마음에 드는 여행지를 한 장씩 모아보세요.' }}</p>
          <div v-if="count < goal && themes.length" class="tags">
            <span v-for="[tag] in themes" :key="tag">#{{ tag }}</span>
          </div>
          <div v-if="count < goal" class="meter" role="status">
            <div>첫 취향 분석까지 {{ goal - count }}곳 <b>{{ count }} / {{ goal }}</b></div>
            <progress :value="count" :max="goal" aria-label="여행 취향 발견 진행도" />
          </div>
          <div v-else class="breakdown" role="status" aria-atomic="true">
            <b>최근 담은 여행지 {{ count }}곳</b>
            <div v-for="[tag, matches] in themes" :key="tag" class="theme">
              <span>#{{ tag }} {{ matches.length }}곳</span>
              <progress :value="matches.length" :max="count" :aria-label="tag + ' 여행지 비중'" />
            </div>
          </div>
          <small v-if="failed">저장 기록을 불러오지 못해 이번 선택만 반영했어요.</small>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.inner { width:min(1160px,90%); margin:auto }
.inner { position:relative; min-height:clamp(195px,18.5vw,285px); display:flex; align-items:center }
.copy { position:relative; z-index:2; width:38%; padding:22px 0 }
strong { font-size:clamp(24px,3.2vw,42px); letter-spacing:-.06em; line-height:1.25; font-weight:850 }
p { font-size:clamp(14px,1.4vw,17px); margin:10px 0 0; color:#315674; word-break:keep-all }
.tags { display:flex; gap:6px; margin-top:16px }
.tags span { background:#ffffffca; color:#115490; border-radius:22px; padding:6px 12px; font-size:14px; font-weight:700; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.meter,.breakdown { margin-top:20px; color:#115790; font-size:15px; font-weight:700 }
.meter { max-width:min(340px,95%) }
.meter div { display:flex; justify-content:space-between }
progress { appearance:none; border:0; height:8px; width:100%; border-radius:8px; overflow:hidden; background:#ffffffce }
progress::-webkit-progress-bar { background:#ffffffce }
progress::-webkit-progress-value { background:linear-gradient(90deg,#48b2ff,#1675ee); border-radius:8px }
progress::-moz-progress-bar { background:#1675ee }
.breakdown { width:min(350px,95%); display:grid; gap:8px }
.theme { display:grid; align-items:center; grid-template-columns:48% 1fr; gap:8px; color:#214864 }
.theme span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.theme progress { min-width:0 }
small { display:block }
@media(max-width:760px) {
  /* 그림은 제목 뒤 위쪽만 채우고, 취향 막대는 그 아래 전체 폭에 둔다. */
  .cover > .album {
    inset:0 0 auto auto; width:57%; height:140px; max-height:none; margin:0;
    object-fit:cover; object-position:82% center;
    mask-image:linear-gradient(90deg,transparent,black 36%),linear-gradient(black 72%,transparent);
    mask-composite:intersect;
  }
  .inner { min-height:0; align-items:flex-start }
  .copy { width:100%; padding:20px 0 18px; word-break:keep-all }
  .copy > :is(strong,p) { display:block; max-width:50% }
  .copy > p { min-height:62px }
  .breakdown { width:100%; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px 12px }
  .breakdown > b { grid-column:1/-1 }
  .theme { grid-template-columns:1fr; gap:5px }
  .theme progress { height:6px }
  strong { font-size:clamp(16px,5vw,26px) }
  p { font-size:13px; margin-top:7px }
  .meter { max-width:100% }
  .meter,.breakdown { font-size:12px; margin-top:14px }
  .tags { gap:3px; margin-top:10px; flex-wrap:wrap }
  .tags span { font-size:11px; padding:4px 6px }
}
@media(prefers-reduced-motion:no-preference) {
  .tags span,.theme { animation:enter .35s ease-out }
  progress::-webkit-progress-value { transition:width .4s ease }
}
@keyframes enter { from { opacity:0; transform:translateY(5px) } }
</style>
