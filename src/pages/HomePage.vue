<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import HomeFilm from '@/components/home/HomeFilm.vue'
import TravelTest from '@/components/home/TravelTest.vue'
import HomeGallery from '@/components/home/HomeGallery.vue'
import friends from '@/assets/film/friends.jpg'
import solo from '@/assets/film/solo.jpg'
import family from '@/assets/film/family.jpg'
import couple from '@/assets/film/couple.jpg'
import spring from '@/assets/film/petals.jpg'
import album from '@/assets/backgrounds/taste-prints.jpg'

import { destinations, dailyDestination, untilMidnight } from '@/components/home/dailyDestination'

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
const prints = [
  [friends, 0, spring, 0], [solo, 0, couple, 3], [family, 0, solo, 1],
  [friends, 3, solo, 2], [spring, 3, couple, 1],
] as const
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

const snapshots = computed(() => {
  const [a, first, b, second] = prints[destinations.findIndex(d => d.city === destination.value.city)] ?? prints[0]
  return ([[a, first], [b, second]] as const).map(([src, n]) => ({
    '--ratio':src === spring ? 1 : src === solo || src === family ? 1122 / 1402 : 1.5,
    backgroundImage:'url(' + src + ')',
    backgroundPosition:(Number(n)%2 ? '99%' : '1%') + ' ' + (Number(n)>1 ? '99%' : '1%')
  }))
})
</script>

<template>
  <AppShell paper>
    <div class="home-content">
      <section class="home-hero home-width" aria-labelledby="home-heading">
        <div class="travel-spread">
        <HomeFilm disable-zoom :destination="destination" @choose="destination = $event" />
        <p class="destination"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>{{ destination.city }} · {{ destination.label }}</p>
        <div class="clippings" :key="destination.city" aria-hidden="true">
          <span v-for="(shot,i) in snapshots" :key="i"><i :style="shot"></i></span>
        </div>
        </div>
        <div class="home-search-position">
          <h1 id="home-heading">어디로 떠나고 싶나요?</h1>
          <form class="home-search paper-search" role="search" aria-label="통합 검색" @submit.prevent="submitSearch()"
            @focusin="searchFocused = true" @focusout="handleFocusOut" @keydown.esc="searchFocused = false">
            <div class="paper-search-field">
              <input v-model="query" class="paper-search-input" type="search" aria-label="검색어" placeholder="여행지, 장소, 여행기 검색"
                autocomplete="off" enterkeyhint="search" maxlength="200" />
              <button class="paper-search-submit" type="submit" aria-label="검색">
                <span class="material-symbols-rounded" aria-hidden="true">search</span>
              </button>
            </div>
            <div v-if="searchFocused && !query.trim() && recentSearches.length" class="home-search-history">
              <div class="home-search-history-heading"><span>최근 검색</span><button type="button" @click="clearHistory">전체 삭제</button></div>
              <ul aria-label="최근 검색어"><li v-for="recent in recentSearches" :key="recent"><button type="button" @click="submitSearch(recent)"><span class="material-symbols-rounded" aria-hidden="true">history</span>{{ recent }}</button></li></ul>
            </div>
          </form>
        </div>
      </section>
      <div class="home-width home-sections">
        <HomeGallery />
        <div class="album-links">
          <TravelTest @search="submitSearch" />
          <button class="album-link" type="button" @click="router.push('/swipe')">
            <img :src="album" alt="" loading="lazy" />
            <span>취향 수집하러<br>가기 <span aria-hidden="true">→</span></span>
          </button>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style scoped src="../styles/paper-search.css"></style>
<style scoped>
.home-content {
  --action-blue:#19364b; --action-blue-hover:#28516a;
  background:var(--album-paper); color:var(--album-ink); letter-spacing:-.035em;
  padding:var(--page-space) 0 0;
}
.home-width { width:var(--page-width); margin-inline:auto }
.home-hero { position:relative; display:grid; place-items:center; height:clamp(280px,24vw,386px); isolation:isolate; z-index:2 }
.home-hero :deep(.film) { border-radius:22px; background:#53636b }
.home-hero :deep(.art.still) { object-fit:cover; object-position:78% center; height:100% }
.home-hero :deep(.film::after) { background:linear-gradient(transparent 64%,#071b2885),radial-gradient(ellipse at 50% 40%,#071e3070,transparent 69%) }
.home-hero :deep(.controls),.destination { position:absolute; inset:auto 2% 5% auto; background:none; color:white; padding:0 }
.home-hero :deep(.controls>span) { display:none }
.home-hero :deep(.controls button::before) { width:9px; height:9px; border:2px solid white; background:transparent; box-shadow:0 1px 5px #15243380 }
.home-hero :deep(.controls button[aria-pressed=true]::before) { background:white }
.destination { left:2%; right:auto; display:flex; gap:5px; align-items:center; min-height:30px; font-size:14px; text-shadow:0 1px 5px #142231 }
.destination span { font-size:18px }
.home-search-position { position:relative; width:min(620px,90%); z-index:4 }
h1 { font:500 clamp(28px,3.3vw,50px)/1.35 var(--album-serif); color:white; letter-spacing:-.05em; text-align:center; margin:0 0 20px; text-shadow:0 2px 12px #10233290 }
.home-search .paper-search-field { background:#fffefaFA; border:none; padding:6px 9px 6px 20px; box-shadow:0 5px 20px #12233326 }
.home-search .paper-search-field:focus-within { outline:3px solid #a8daff }
.home-search .paper-search-submit { background:var(--action-blue); width:48px; height:48px; padding:0; justify-content:center }
.home-search .paper-search-submit span { display:block; font-size:25px }
.home-search .paper-search-input { font-size:17px }
.home-search-history { position: absolute; top: calc(100% + 8px); left: 0; right: 0; padding: 18px; border: 1px solid #dfe7ee; border-radius: 20px; background: #ffffff; box-shadow: 0 8px 24px rgb(56 89 124 / 8%); color: #35434a; }
.home-search-history-heading { display: flex; justify-content: space-between; align-items: center; padding: 0 8px 8px; font-size: 13px; color: #62707b; }
.home-search-history button { border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; }
.home-search-history-heading button { min-height: 32px; }
.home-search-history ul { list-style: none; margin: 0; padding: 0; }
.home-search-history li button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 8px; text-align: left; border-radius: 10px; overflow-wrap: anywhere; }
.home-search-history li button:hover { background: #f1f6fb; }
.home-search-history .material-symbols-rounded { color: #7a8791; font-size: 20px; }

.home-sections { margin-top:var(--page-space) }
.album-links { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--grid-space); margin-top:var(--page-space) }
.album-links :deep(.album-link) {
  position:relative; display:flex; align-items:center; width:100%; aspect-ratio:3.14;
  border-radius:19px; overflow:hidden; isolation:isolate; background:#e2e5dc; padding-left:5%;
  color:#142837; font:600 clamp(19px,2vw,32px)/1.45 var(--album-serif); text-align:left; letter-spacing:-.055em
}
.album-links :deep(.album-link img) { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:-1 }
@media(prefers-reduced-motion:no-preference) {
  :global(.service-entry[data-page=Home] .home-hero .film) { animation:print-arrival .72s ease-out }
  @keyframes print-arrival { from { opacity:.25; translate:0 10px } }
  .album-links :deep(.album-link img) { transition:scale .5s }
  .album-links :deep(.album-link:hover img) { scale:1.035 }
}
@media(max-width:760px) {
  .home-width { width:92% }
  .home-hero { height:clamp(288px,54vw,330px); align-items:start }
  .home-search-position { margin-top:19px }
  .home-hero h1 { margin-bottom:11px; font-size:clamp(22px,6.4vw,31px) }
  .home-hero :deep(.film::after) { background:linear-gradient(#09203578,transparent 56%,#10243485) }
  .home-search-history { max-height:230px; overflow:auto }
  .home-hero :deep(.art.still) { object-position:84% center }
  .home-search .paper-search-field { padding:5px 6px 5px 10px }
  .home-search .paper-search-submit { width:40px; height:40px; min-height:40px }
  .home-search .paper-search-input { font-size:15px; padding:8px }
  .destination { left:4% }
  .home-hero :deep(.controls button) { width:24px }
  .destination { gap:1px; font-size:clamp(10px,3vw,13px) }
  .album-links { grid-template-columns:1fr }
  .album-links :deep(.album-link) { font-size:clamp(18px,5vw,29px); border-radius:15px }
}


.home-hero { grid-template-columns:42% 58%; height:auto; padding:0; border-radius:20px; background:#f8f8f5 url('@/assets/film/white-album.jpg') center/cover }
.travel-spread { position:relative; grid-column:2; grid-row:1; width:100%; height:clamp(268px,22vw,322px); isolation:isolate }
.home-search-position { grid-column:1; grid-row:1; margin:0; width:calc(100% - 2 * var(--banner-inset)) }
.home-hero h1 { font-size:clamp(25px,2.7vw,42px); text-shadow:none; color:var(--album-ink); text-align:left; margin-bottom:22px }
.home-search .paper-search-field { border:1px solid #102e431c; background:white; box-shadow:0 4px 15px #1727320c }
.travel-spread :deep(.film) { left:10%; border-radius:0 20px 20px 0; clip-path:polygon(3% 0,100% 0,100% 100%,0 100%,1% 93%,.4% 88%,2% 78%,1% 69%,2.5% 61%,1.4% 56%,3% 42%,1% 37%,2% 31%,1% 23%,3% 14%,2% 8%) }
.travel-spread :deep(.film::after) { background:linear-gradient(transparent 67%,#091a26ac) }
.travel-spread .destination { left:31%; margin:0; width:fit-content; border-radius:10px; padding:4px 9px; background:#10223599 }
.clippings { position:absolute; inset:0; pointer-events:none }
.clippings span { position:absolute; width:24%; height:48%; top:5%; left:0; container-type:size; border:6px solid white; transform:rotate(-6deg); box-shadow:2px 6px 14px #19282435 }
.clippings span i {
  display:block; width:100%; height:100%;
  /* Crop a single frame from each contact sheet without stretching it. */
  background-size:max(205cqw,205cqh * var(--ratio)) max(205cqw / var(--ratio),205cqh);
}
.clippings span+span { top:49%; left:6%; height:45%; width:21%; transform:rotate(5deg) }
.clippings span:first-child:before { content:''; position:absolute; background:#e2d5b4be; width:42%; height:13%; top:-9%; left:29%; transform:rotate(4deg) }
@media(prefers-reduced-motion:no-preference) {
 .clippings span { animation:paste .48s ease-out backwards }
 .clippings span+span { animation-delay:.1s }
 @keyframes paste { from { opacity:0; translate:0 -9px } }
}
@media(max-width:900px) {
 .home-hero { display:flex; flex-direction:column; align-items:center }
 .travel-spread { height:clamp(182px,38vw,274px); width:97%; margin-left:auto }
 .travel-spread :deep(.film) { border-radius:0 20px 0 0 }
 .clippings span { border-width:4px; width:29% }
 .clippings span+span { width:24% }
 .travel-spread .destination { left:31%; max-width:68%; font-size:13px; bottom:18%; right:auto; justify-content:flex-end }
 .travel-spread :deep(.controls) { top:auto; left:auto; bottom:3%; right:3% }
 .home-search-position { width:calc(100% - 2 * var(--banner-inset)); padding:var(--page-space) 0 }
 .home-hero h1 { text-align:center; font-size:24px; margin-bottom:12px }
}
</style>
