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
  <aside class="album-cover album-taste" aria-label="나의 여행 취향 수집함">
    <div>
      <div class="collection-title"><h1>취향 수집</h1><slot name="help" /></div>
      <p v-if="count < goal">여행지를 고르면 내 취향이 보여요.</p>
      <p v-else>{{ themes.length ? '내가 고른 여행의 공통점' : '여행지에 태그가 추가되면 취향이 보여요.' }}</p>
      <div v-if="count < goal && themes.length" class="tags"><span v-for="[tag] in themes" :key="tag">#{{ tag }}</span></div>
      <small v-if="failed">저장 기록을 불러오지 못해 이번 선택만 반영했어요.</small>
    </div>
    <div v-if="count < goal" class="meter" role="status">
      <div>취향 분석까지 {{ goal - count }}곳 <b>{{ count }} / {{ goal }}</b></div>
      <progress :value="count" :max="goal" aria-label="여행 취향 발견 진행도" />
    </div>
    <div v-else class="breakdown" role="status" aria-atomic="true">
      <b>최근 담은 여행지 {{ count }}곳</b>
      <div v-for="[tag, matches] in themes" :key="tag" class="theme">
        <span>#{{ tag }} {{ matches.length }}곳</span>
        <progress :value="matches.length" :max="count" :aria-label="tag + ' 여행지 비중'" />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.collection-title { display:flex; align-items:center; gap:4px }
h1 { font:650 clamp(26px,3vw,38px)/1.3 var(--album-serif); margin:0 }
p,.tags,small { color:#526860; font-size:14px; margin:5px 0 0; overflow-wrap:anywhere }
.tags span { margin-right:8px }
.meter,.breakdown { display:grid; gap:9px; color:#326152; font-size:14px; font-weight:600 }
.meter { width:min(340px,100%) }
.meter div { display:flex; justify-content:space-between }
.breakdown { grid-template-columns:repeat(3,minmax(0,1fr)); width:min(48%,400px); column-gap:10px }
.breakdown b { grid-column:1/-1; color:var(--album-ink) }
.theme { display:grid; gap:7px }
.theme span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
progress { appearance:none; width:100%; min-width:0; border:none; border-radius:8px; overflow:hidden; height:6px; background:#e8eeed }
progress::-webkit-progress-bar { background:#e8eeed }
progress::-webkit-progress-value { background:#548675; border-radius:8px }
progress::-moz-progress-bar { background:#548675 }
@media(max-width:980px) {
 .breakdown,.meter { width:100%; font-size:12px; column-gap:8px }
}
@media(max-width:700px) {
  .collection-title h1 { white-space:nowrap }
  .album-taste { padding-block:10px; gap:8px }
  .tags { display:flex; overflow:hidden; white-space:nowrap }
  .tags span { min-width:0; overflow:hidden; text-overflow:ellipsis }
  .breakdown,.meter { font-size:13px }
}
@media(max-width:700px) and (max-height:740px) {
  .album-taste { gap:4px; min-height:100px }
  .album-taste p,.album-taste .tags { display:none }
  .meter,.breakdown { gap:5px }
}
</style>
