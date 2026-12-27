<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { awardApi } from '@/api/award.api'
import type { AwardPhoto } from '@/types/award'

const router = useRouter()
const viewer = ref<HTMLDialogElement | null>(null)
const photos = ref<AwardPhoto[]>([])
const pageSize = 5
const page = ref(0)
const pageCount = computed(() => Math.ceil(photos.value.length / pageSize))
const currentIndex = computed(() => page.value * pageSize)
const viewerIndex = ref(0)
const artwork = computed(() => photos.value[viewerIndex.value])
const loading = ref(false)
const failed = ref(false)
const autoPlaying = ref(true)
const AUTO_PLAY_DELAY_MS = 7000
let autoPlayTimer: number | undefined
const currentPhoto = computed(() => photos.value[currentIndex.value])
const photoTitle = computed(() => currentPhoto.value?.placeName || currentPhoto.value?.title || '대한민국의 풍경')
function explorePhoto(photo: AwardPhoto) {
  const keyword = photo.placeName?.trim() || photo.regionName?.trim()
  if (keyword) void router.push({ path: '/search', query: { q: keyword, tab: '전체' } })
}
function planPhotoTrip() {
  const photo = artwork.value
  const destination = photo?.regionName?.trim()
  if (!photo || !destination) return
  const title = photo.title?.trim() || photo.placeName?.trim() || destination
  void router.push({ path: '/my-trips', query: { create: '1', title, destination } })
}

const viewing = ref(false)
const previews = computed(() => photos.value.slice(currentIndex.value + 1, currentIndex.value + pageSize))

function openViewer(photo: AwardPhoto) {
  viewerIndex.value = photos.value.indexOf(photo)
  stopAutoPlayTimer()
  viewing.value = true
  viewer.value?.showModal()
}
function stopAutoPlayTimer() {
  if (autoPlayTimer !== undefined) window.clearTimeout(autoPlayTimer)
  autoPlayTimer = undefined
}
function scheduleAutoPlay() {
  stopAutoPlayTimer()
  if (viewing.value || !autoPlaying.value || pageCount.value < 2 || document.hidden) return
  autoPlayTimer = window.setTimeout(() => {
    page.value = (page.value + 1) % pageCount.value
    scheduleAutoPlay()
  }, AUTO_PLAY_DELAY_MS)
}
function changePhoto(direction: number) {
  viewerIndex.value = (viewerIndex.value + direction + photos.value.length) % photos.value.length
}
function selectPage(index: number) {
  page.value = index
  scheduleAutoPlay()
}
function toggleAutoPlay() {
  autoPlaying.value = !autoPlaying.value
  scheduleAutoPlay()
}
function handleVisibilityChange() {
  if (document.hidden) stopAutoPlayTimer()
  else scheduleAutoPlay()
}
function closeViewer() {
  viewing.value = false
  scheduleAutoPlay()
}
function previewError(event: Event, photo: AwardPhoto) {
  const image = event.target as HTMLImageElement
  if (image.getAttribute('src') !== photo.imageUrl) image.src = photo.imageUrl
  else handleImageError(event)
}
function handleImageError(event: Event) {
  const imageUrl = (event.target as HTMLImageElement).getAttribute('src')
  const photo = photos.value.find((item) => item.imageUrl === imageUrl)
  if (!photo) return
  const active = artwork.value
  photos.value = photos.value.filter((item) => item !== photo)
  page.value = Math.min(page.value, Math.max(0, pageCount.value - 1))
  viewerIndex.value = active && active !== photo
    ? photos.value.indexOf(active)
    : viewerIndex.value % (photos.value.length || 1)
  scheduleAutoPlay()
  if (!photos.value.length) {
    failed.value = true
    if (viewer.value?.open) viewer.value.close()
  }
}
async function loadPhotos() {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const awards = await awardApi.getAwardPhotos({ limit: 10 })
    photos.value = awards.filter(photo => photo.imageUrl?.trim()).slice(0, 10)
    page.value = 0
    scheduleAutoPlay()
  } catch { failed.value = true } finally { loading.value = false }
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) autoPlaying.value = false
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void loadPhotos()
})
onUnmounted(() => {
  stopAutoPlayTimer()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>
<template>
  <section aria-labelledby="daily-heading">
    <div class="section-heading">
      <h2 id="daily-heading">오늘의 숨길</h2>
      <div v-if="pageCount > 1" class="gallery-dots" role="group" aria-label="오늘의 숨길 사진 묶음">
        <button v-for="n in pageCount" :key="n" type="button" :aria-pressed="page === n - 1"
          :aria-label="(n - 1) * pageSize + 1 + '번째부터 ' + Math.min(n * pageSize, photos.length) + '번째 사진 보기'"
          @click="selectPage(n - 1)"></button>
        <button type="button" :aria-label="autoPlaying ? '수상작 자동재생 일시정지' : '수상작 자동재생 시작'" @click="toggleAutoPlay">
          <span class="material-symbols-rounded" aria-hidden="true">{{ autoPlaying ? 'pause' : 'play_arrow' }}</span>
        </button>
      </div>
    </div>
    <div v-if="currentPhoto" :key="page" class="gallery-grid" :class="{ single: !previews.length }">
      <button class="home-backdrop" type="button" @click="openViewer(currentPhoto)">
        <img :key="currentPhoto.imageUrl" :src="currentPhoto.imageUrl" :alt="currentPhoto.title || photoTitle"
          fetchpriority="high" @error="handleImageError" />
        <span class="caption">
          <strong class="home-artwork-title">{{ photoTitle }}</strong>
          <small v-if="currentPhoto.title !== photoTitle">{{ currentPhoto.title }}</small>
          <small>{{ [currentPhoto.regionName || currentPhoto.filmLocation, currentPhoto.photographer].filter(Boolean).join(' · ') }}</small>
        </span>
      </button>
      <div v-if="previews.length" class="previews" :class="{ pair: previews.length <= 2 }">
        <button v-for="photo in previews" :key="photo.imageUrl" type="button" @click="openViewer(photo)">
          <img :src="photo.thumbnailUrl || photo.imageUrl" alt="" @error="previewError($event, photo)" />
          <span class="caption">
            <strong>{{ photo.title || photo.placeName || '대한민국의 풍경' }}</strong>
            <small>{{ [photo.regionName, photo.photographer].filter(Boolean).join(' · ') }}</small>
          </span>
        </button>
      </div>
    </div>
    <div v-else class="home-photo-status" role="status">
      <p>{{ loading ? '대한민국의 풍경을 불러오는 중…' : failed ? '사진을 불러오지 못했어요. 검색은 바로 이용할 수 있어요.' : '새로운 풍경을 준비하고 있어요.' }}</p>
      <button v-if="failed && !loading" type="button" @click="loadPhotos">다시 불러오기</button>
    </div>
    <dialog ref="viewer" aria-label="오늘의 숨길 사진 감상" @close="closeViewer"
      @keydown.left.prevent="changePhoto(-1)" @keydown.right.prevent="changePhoto(1)">
      <div v-if="viewing && artwork" class="viewer">
        <div class="controls">
          <strong>오늘의 숨길 <span>{{ viewerIndex + 1 }} / {{ photos.length }}</span></strong>
          <button type="button" aria-label="사진 감상 닫기" @click="viewer?.close()">×</button>
        </div>
        <div class="frame">
          <img :key="artwork.imageUrl" :src="artwork.imageUrl" :alt="artwork.title || artwork.placeName || '여행 사진'" @error="handleImageError" />
          <template v-if="photos.length > 1">
            <button type="button" aria-label="이전 작품" @click="changePhoto(-1)">‹</button>
            <button type="button" aria-label="다음 작품" @click="changePhoto(1)">›</button>
          </template>
        </div>
        <div class="details">
          <div class="metadata" aria-live="polite">
            <h3>{{ artwork.title || artwork.placeName || '대한민국의 풍경' }}</h3>
            <p v-if="artwork.filmLocation || artwork.placeName || artwork.regionName" class="location">
              <span class="material-symbols-rounded" aria-hidden="true">location_on</span>
              {{ artwork.filmLocation || artwork.placeName || artwork.regionName }}
            </p>
          </div>
          <div class="actions">
            <button v-if="artwork.placeName?.trim() || artwork.regionName?.trim()" class="home-explore-link" type="button" @click="explorePhoto(artwork)">
              <span class="material-symbols-rounded" aria-hidden="true">explore</span>여행지 둘러보기
            </button>
            <button v-if="artwork.regionName?.trim()" class="home-plan-link" type="button" @click="planPhotoTrip">
              <span class="material-symbols-rounded" aria-hidden="true">calendar_add_on</span>여행계획 세우기
            </button>
          </div>
        </div>
        <div class="credits">
          <div>
            <strong v-if="artwork.photographer">사진 · {{ artwork.photographer }}</strong>
            <span v-if="artwork.awardDivision" class="award">{{ artwork.awardDivision }}</span>
            <p>한국관광공사 관광사진 공모전</p>
          </div>
          <a :href="artwork.imageUrl" target="_blank" rel="noopener noreferrer">원본 보기 <span class="material-symbols-rounded" aria-hidden="true">open_in_new</span></a>
        </div>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.home-photo-status button { color: #075dbf; }
.gallery-grid, .previews { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.gallery-grid { height: clamp(320px, 33vw, 430px); }
.previews { grid-auto-rows: 1fr; }
.previews.pair, .gallery-grid.single { grid-template-columns: 1fr; }
.gallery-grid button { border-radius: 19px; overflow: hidden; position: relative; text-align: left; color: white; background: #345674; }
.gallery-grid img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transition: transform .35s; }
.gallery-grid button:hover img { transform:scale(1.04); }
.caption { position:absolute; inset:auto 0 0; padding: 40px 17px 16px; background:linear-gradient(transparent, #031a31e6); }
.caption strong,.caption small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.caption small { margin-top:3px; font-size:12px; }
.home-backdrop .caption { padding:60px 24px 24px; }
.home-artwork-title { font-size:26px; }
.previews button:last-child:nth-child(3) { grid-column:span 2; }
.home-photo-status { text-align:center; padding:42px 14px; border-radius:20px; background:#eaf4ff; }
.controls { display:flex; align-items:center; gap:8px }
.gallery-dots { display:flex; align-items:center }
.gallery-dots button { display:grid; place-items:center; width:34px; height:36px; color:#527294 }
.gallery-dots span { font-size:18px }
.gallery-dots button[aria-pressed]::before { content:''; width:10px; height:10px; border-radius:12px; background:#c1d4e8 }
.gallery-dots button[aria-pressed=true]::before { background:#1477f5 }
dialog { margin:auto; padding:0; border:0; width:min(94vw,940px); max-width:94vw; max-height:94dvh; overflow:auto; border-radius:26px; background:linear-gradient(#eff9ff,white 36%); color:#132f50; box-shadow:0 22px 85px #15467438; overscroll-behavior:contain }
dialog::backdrop { background:#456a8959; backdrop-filter:blur(7px) }
.viewer { padding:0 clamp(12px,2vw,22px) 22px }
.controls { justify-content:space-between; padding:12px 0; font-size:18px }
.controls span { background:#deefff; color:#095bb8; font-size:13px; margin-left:6px; padding:5px 11px; border-radius:18px; font-variant-numeric:tabular-nums }
.controls button,.frame button { display:grid; place-items:center; width:40px; height:40px; border-radius:50%; font-size:26px; background:#fffffff0; box-shadow:0 3px 12px #22486f21 }
.frame { position:relative; background:#edf6fc; border-radius:16px; overflow:hidden }
.frame img { display:block; width:100%; height:clamp(200px,51dvh,570px); object-fit:contain }
.frame button { position:absolute; top:50%; transform:translateY(-50%); left:12px; font:32px/1 Arial }
.frame button:last-child { left:auto; right:12px }
.details,.credits { display:flex; justify-content:space-between; align-items:center; gap:14px; margin:0 5px; overflow-wrap:anywhere }
.details { padding:18px 0 }
.details h3 { font-size:clamp(20px,2vw,26px); font-weight:800; line-height:1.3 }
.location,.credits a,.actions button { display:flex; align-items:center; gap:5px }
.location { font-size:14px; color:#526b82; margin-top:6px }
.location span { color:#1476df }
.viewer .material-symbols-rounded { font-size:18px }
.actions { display:flex; flex-shrink:0; gap:8px }
.actions button { flex:1; white-space:nowrap; justify-content:center; padding:13px 16px; border-radius:14px; font-size:14px; font-weight:700 }
.home-explore-link { background:#ebf5ff; color:#075bbd }
.home-plan-link { background:var(--action-blue); color:white }
.actions button:hover,.frame button:hover { filter:brightness(.95) }
.credits { border-top:1px solid #e0edf6; padding-top:14px; color:#586c81; font-size:12px }
.credits strong { font-size:13px; color:#334d68 }
.award { display:inline-block; background:#f1f6fc; color:#405b79; border-radius:12px; padding:3px 9px; margin-left:7px }
.credits p { margin-top:4px }
.credits a { flex:none; color:#1267be; font-weight:600 }
.credits a:hover { text-decoration:underline }
.viewer .credits a span { font-size:15px }
@media(prefers-reduced-motion:no-preference) {
  .gallery-grid,dialog[open],.frame img { animation:reveal .32s ease-out }
  @keyframes reveal { from { opacity:.3; transform:translateY(5px) } }
}
@media(max-width:760px) {
  .details { align-items:stretch; flex-direction:column; padding:14px 0 }
  .actions button { font-size:clamp(11px,3.4vw,14px); padding:13px 2px; gap:3px }
  .viewer .actions span { font-size:16px }
  .location { font-size:12px }
  .credits { flex-wrap:wrap; gap:8px }
  .award { font-size:11px }
}
@media(min-width:701px) {
  .gallery-grid { grid-template-columns:none; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); height:clamp(208px,23vw,304px) }
  .previews { display:contents }
  .previews button:last-child:nth-child(3) { grid-column:auto }
  .gallery-grid button { border-radius:14px }
  .gallery-grid .caption { padding:44px 12px 14px }
  .caption strong { font-size:clamp(15px,1.35vw,19px) }
}
@media(max-width:700px) {
  .frame img { height:min(75vw,42dvh) }
  .gallery-grid { height:auto; grid-template-columns:1fr; }
  .home-backdrop { aspect-ratio:1.8; }
  .previews.pair { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .previews button { min-height:115px; }
  .previews button:only-child { grid-column:span 2; }
  .gallery-grid,.previews { gap:8px; }
  .gallery-grid button { border-radius:13px; }
  .caption { padding:30px 10px 9px; font-size:14px; }
  .home-backdrop .caption { padding:35px 16px 14px; }
  .home-artwork-title { font-size:21px; }
}
@media(prefers-reduced-motion:reduce) { .gallery-grid img { transition:none; } }
</style>
