<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import HomeFilm from '@/components/home/HomeFilm.vue'
import TravelTest from '@/components/home/TravelTest.vue'
import HomeGallery from '@/components/home/HomeGallery.vue'
import HomeDiscovery from '@/components/home/HomeDiscovery.vue'

import { dailyDestination, untilMidnight } from '@/components/home/dailyDestination'

const destination = ref(dailyDestination(Date.now()))
let nextDay = 0
let midnight: ReturnType<typeof setTimeout>
function refreshDestination() {
  clearTimeout(midnight)
  const now = Date.now()
  if (now >= nextDay) destination.value = dailyDestination(now)
  nextDay = now + untilMidnight(now)
  midnight = setTimeout(refreshDestination, nextDay - now)
}
onUnmounted(() => {
  clearTimeout(midnight)
  document.removeEventListener('visibilitychange', refreshDestination)
})
const router = useRouter()
const query = ref('')
const searchFocused = ref(false)
const recentSearches = ref<string[]>([])
const historyKey = 'soomgil.home.recent-searches'
function submitSearch(value = query.value) {
  const q = value.trim()
  if (!q) return
  recentSearches.value = [q, ...recentSearches.value.filter((item) => item !== q)].slice(0, 5)
  try { localStorage.setItem(historyKey, JSON.stringify(recentSearches.value)) } catch { /* 저장이 제한되어도 검색은 계속한다. */ }
  void router.push({ path: '/search', query: { q, tab: '전체' } })
}
function clearHistory() {
  recentSearches.value = []
  try { localStorage.removeItem(historyKey) } catch { /* 메모리의 검색 기록은 즉시 지운다. */ }
}
function handleFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) searchFocused.value = false
}

onMounted(() => {
  refreshDestination()
  document.addEventListener('visibilitychange', refreshDestination)
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) || '[]')
    if (Array.isArray(stored)) recentSearches.value = stored.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).slice(0, 5)
  } catch { /* 손상되거나 접근할 수 없는 검색 기록은 무시한다. */ }
})
</script>

<template>
  <AppShell paper>
    <div class="home-content">
      <section class="home-hero" aria-labelledby="home-heading">
        <HomeFilm disable-zoom :destination="destination" @choose="destination = $event" />
        <div class="home-width">
          <div class="home-search-position">
            <p class="destination"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ destination.city }} · {{ destination.label }}</p>
            <h1 id="home-heading">오늘은 어디로 떠날까요?</h1>
            <form class="home-search paper-search" role="search" aria-label="통합 검색" @submit.prevent="submitSearch()"
              @focusin="searchFocused = true" @focusout="handleFocusOut" @keydown.esc="searchFocused = false">
              <div class="paper-search-field">
                <span class="material-symbols-rounded paper-search-icon" aria-hidden="true">search</span>
                <input v-model="query" class="paper-search-input" type="search" aria-label="검색어" placeholder="지역, 장소, 여행기를 검색해 보세요"
                  autocomplete="off" enterkeyhint="search" maxlength="200" />
                <button class="paper-search-submit" type="submit" aria-label="검색">
                  <span class="material-symbols-rounded" aria-hidden="true">search</span> 검색
                </button>
              </div>
              <div v-if="searchFocused && !query.trim() && recentSearches.length" class="home-search-history">
                <div class="home-search-history-heading"><span>최근 검색</span><button type="button" @click="clearHistory">전체 삭제</button></div>
                <ul aria-label="최근 검색어"><li v-for="recent in recentSearches" :key="recent"><button type="button" @click="submitSearch(recent)"><span class="material-symbols-rounded" aria-hidden="true">history</span>{{ recent }}</button></li></ul>
              </div>
            </form>
            <div class="suggestions">
              <strong>추천 검색</strong>
              <button v-for="word in [destination.city, ...destination.tags]" :key="word" type="button" @click="submitSearch(word)">#{{ word }}</button>
            </div>
          </div>
        </div>
      </section>
      <div class="home-width home-sections">
        <HomeGallery />
        <TravelTest @search="submitSearch" />
        <HomeDiscovery @search="submitSearch" />
      </div>
    </div>
  </AppShell>
</template>

<style scoped src="../styles/paper-search.css"></style>
<style scoped>
.home-content { background:white; color: #132f50; letter-spacing: -.035em; }
.home-width { width: min(1160px, 90%); margin-inline: auto; }
@media (min-width: 881px) {
  .home-hero > .home-width {
    display: flex;
    align-items: center;
    min-height: clamp(186px, 17.6vw, 264px);
  }
}
.home-hero { position: relative; background: #cfeaff; }
.home-hero :deep(.art) { filter: saturate(.75); }
.home-search-position { position: relative; width: min(510px, 46%); padding: 12px 0; z-index: 2; }
.destination, .suggestions { display: flex; align-items: center; font-size: 13px; }
.destination { width: fit-content; border-radius: 22px; padding: 5px 12px; background: #ffffffd9; color: #155999; gap: 4px; font-weight: 700; }
.destination span { font-size: 17px; }
h1 { font-size: clamp(26px, 3vw, 36px); font-weight: 800; letter-spacing: -.055em; line-height: 1.35; margin: 5px 0 10px; }
.suggestions { flex-wrap: wrap; gap: 4px 12px; color: #25496b; margin-top: 6px; }
.suggestions button { padding: 5px 0; }
.suggestions button:hover { text-decoration: underline; }
.home-search .paper-search-field { border: none; padding: 5px 6px 5px 11px; box-shadow: 0 6px 24px #18496e16; }
.home-search .paper-search-icon { display: none; }
.home-search .paper-search-submit { background: var(--action-blue); padding-inline: 20px; }
.home-search .paper-search-field:focus-within { outline: 2px solid #1565c0; }
.home-sections { padding-top: 20px; display: grid; gap: 30px; grid-template-columns: minmax(0, 1fr); }
.home-sections :deep(.section-heading) { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 0 16px; }
.home-sections :deep(.section-heading h2) { margin: 0; font-size: clamp(21px, 2vw, 26px); font-weight: 800; letter-spacing: -.05em; }
.home-sections :deep(.section-heading button) { color: #095bb8; font-size: 14px; font-weight: 650; padding: 8px 0; }
.home-search-history { position: absolute; top: calc(100% + 8px); left: 0; right: 0; padding: 18px; border: 1px solid #dfe7ee; border-radius: 20px; background: #ffffff; box-shadow: 0 8px 24px rgb(56 89 124 / 8%); color: #35434a; }
.home-search-history-heading { display: flex; justify-content: space-between; align-items: center; padding: 0 8px 8px; font-size: 13px; color: #62707b; }
.home-search-history button { border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; }
.home-search-history-heading button { min-height: 32px; }
.home-search-history ul { list-style: none; margin: 0; padding: 0; }
.home-search-history li button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 8px; text-align: left; border-radius: 10px; overflow-wrap: anywhere; }
.home-search-history li button:hover { background: #f1f6fb; }
.home-search-history .material-symbols-rounded { color: #7a8791; font-size: 20px; }

@media(max-width: 880px) {
  .home-hero :deep(.art) { height: 20vw; }
  .home-hero :deep(.film::after) {
    background: linear-gradient(transparent 17vw, #d9f1ff 20vw),
                linear-gradient(90deg, #d9f1ff 44%, transparent 61%);
  }
  .home-search-position { width: 100%; padding: 20vw 0 12px; }
  .destination { display:none }
  h1 { width:100%; word-break: keep-all; margin: 8px 0 13px; font-size: 23px; }
  .home-search .paper-search-submit { font-size: 14px; gap: 0; width: 60px; min-height: 42px; padding: 0; }
  .home-search .paper-search-input { padding: 8px; font-size: 14px; }
  .suggestions { font-size: 12px; gap: 11px; flex-wrap: wrap; }
  .home-search-history { max-height: 235px; overflow-y: auto; }
  .home-sections { padding-top: 16px; gap: 24px; }
}
</style>
