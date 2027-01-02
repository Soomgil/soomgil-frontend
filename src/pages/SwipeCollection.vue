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
.album-taste { display:grid; gap:14px; margin:0; padding:18px 20px }
.album-taste::before { background-size:auto 420%; mask-image:linear-gradient(90deg,transparent 52%,black 88%) }
.collection-title { display:flex; align-items:center; gap:4px }
.collection-title h1 { white-space:nowrap }
p,.tags,small { color:#40564d; font-size:14px; margin:2px 0 0; overflow-wrap:anywhere }
.tags { display:flex; flex-wrap:wrap; gap:0 8px }
.meter,.breakdown { display:grid; gap:9px; color:#2c5546; font-size:14px; font-weight:600 }
.meter div { display:flex; gap:10px }
.breakdown b { color:var(--album-ink) }
.theme { display:grid; grid-template-columns:minmax(0,7em) minmax(0,1fr); align-items:center; gap:10px }
.theme span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
progress { appearance:none; width:100%; min-width:0; border:none; border-radius:8px; overflow:hidden; height:6px; background:#fbfdfa }
progress::-webkit-progress-bar { background:#fbfdfa }
progress::-webkit-progress-value { background:#548675; border-radius:8px }
progress::-moz-progress-bar { background:#548675 }
</style>
