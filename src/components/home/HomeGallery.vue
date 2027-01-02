<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { untilMidnight } from './dailyDestination'
import { koreaToday } from '@/utils/nextTripStep'
import { awardApi } from '@/api/award.api'
import type { AwardPhoto } from '@/types/award'

const router = useRouter()
const viewer = ref<HTMLDialogElement | null>(null)
const photos = ref<AwardPhoto[]>([])
const viewerIndex = ref(0)
const artwork = computed(() => photos.value[viewerIndex.value])
const loading = ref(false)
const failed = ref(false)
const autoPlaying = ref(true)
const strip = ref<HTMLElement>()
const looping = computed(() => photos.value.length > 5)
const frames = computed(() => looping.value ? photos.value.concat(photos.value) : photos.value)
let animation = 0
let day = ''
let midnight: ReturnType<typeof setTimeout>
let disposed = false
let observer: IntersectionObserver | undefined
// Observe the moving strip itself so offscreen duplicate frames don't start downloads.
const vFrame = {
  mounted(img: HTMLImageElement) {
    if (typeof IntersectionObserver === 'undefined') {
      img.src = img.dataset.src!
      return
    }
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const frame = entry.target as HTMLImageElement
        frame.src = frame.dataset.src!
        observer?.unobserve(frame)
      }
    }, { root: img.closest('.gallery-grid'), rootMargin:'0px 12%' })
    observer.observe(img)
  },
  unmounted(img: HTMLImageElement) { observer?.unobserve(img) },
}
function refreshDay() {
  clearTimeout(midnight)
  if (!document.hidden && !viewing.value && day !== koreaToday()) void loadPhotos()
  midnight = setTimeout(refreshDay, untilMidnight(Date.now()) + 100)
}
const hovering = ref(false)
const touching = ref(false)
const focused = ref(false)
function caption(photo: AwardPhoto) {
  return photo.placeName?.trim() || photo.title?.trim() || photo.filmLocation || '대한민국의 풍경'
}
function locationLabel(photo: AwardPhoto) {
  return [photo.regionName, photo.filmLocation].find(value => value && value !== caption(photo))
}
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

function openViewer(photo: AwardPhoto, event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  viewer.value?.style.setProperty('--from-x', (rect.left + rect.width / 2 - innerWidth / 2) + 'px')
  viewer.value?.style.setProperty('--from-y', (rect.top + rect.height / 2 - innerHeight / 2) + 'px')
  viewerIndex.value = photos.value.indexOf(photo)
  stopAutoPlay()
  viewing.value = true
  viewer.value?.showModal()
}
function stopAutoPlay() {
  if (animation) cancelAnimationFrame(animation)
  animation = 0
}
function scheduleAutoPlay() {
  stopAutoPlay()
  if (!looping.value || viewing.value || !autoPlaying.value || document.hidden || hovering.value || touching.value || focused.value) return
  let last = 0
  let fraction = 0
  function move(now: number) {
    const track = strip.value
    if (!track || !looping.value) return
    const first = track.children[0] as HTMLElement
    const copy = track.children[photos.value.length] as HTMLElement
    const period = copy.offsetLeft - first.offsetLeft
    const elapsed = last ? Math.min(now - last, 64) : 0
    last = now
    // Retain fractional pixels on browsers that round scrollLeft.
    if (period > 0) {
      const speed = Math.min(30, Math.max(18, track.clientWidth / 44))
      const next = (track.scrollLeft + fraction + elapsed * speed / 1000) % period
      track.scrollLeft = next
      fraction = next - track.scrollLeft
    }
    animation = requestAnimationFrame(move)
  }
  animation = requestAnimationFrame(move)
}
function changePhoto(direction: number) {
  viewerIndex.value = (viewerIndex.value + direction + photos.value.length) % photos.value.length
}
function toggleAutoPlay() {
  autoPlaying.value = !autoPlaying.value
  scheduleAutoPlay()
}
function handleVisibilityChange() {
  if (document.hidden) stopAutoPlay()
  else { refreshDay(); scheduleAutoPlay() }
}
function closeViewer() {
  viewing.value = false
  refreshDay()
  hovering.value = !!window.matchMedia?.('(hover:hover)').matches && !!strip.value?.matches(':hover')
  scheduleAutoPlay()
}
function handleImageError(photo: AwardPhoto) {
  if (!photos.value.includes(photo)) return
  const active = artwork.value
  photos.value = photos.value.filter((item) => item !== photo)
  viewerIndex.value = active && active !== photo
    ? photos.value.indexOf(active)
    : viewerIndex.value % (photos.value.length || 1)
  scheduleAutoPlay()
  if (!photos.value.length) {
    observer?.disconnect()
    observer = undefined
    failed.value = true
    if (viewer.value?.open) viewer.value.close()
  }
}
async function loadPhotos() {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const requestedDay = koreaToday()
    const awards = await awardApi.getAwardPhotos({ limit: 10 })
    if (disposed) return
    day = requestedDay
    viewerIndex.value = 0
    photos.value = awards.filter(photo => photo.imageUrl?.trim()).slice(0, 10)
    scheduleAutoPlay()
  } catch { failed.value = true } finally { loading.value = false }
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) autoPlaying.value = false
  document.addEventListener('visibilitychange', handleVisibilityChange)
  refreshDay()
})
onUnmounted(() => {
  disposed = true
  observer?.disconnect()
  clearTimeout(midnight)
  stopAutoPlay()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>
<template>
  <section aria-labelledby="daily-heading">
    <div class="section-heading">
      <h2 id="daily-heading">오늘의 숨길</h2>
    </div>
    <div v-if="photos.length" class="strip"
      @pointerenter="if ($event.pointerType === 'mouse') { hovering = true; stopAutoPlay() }" @pointerleave="hovering = false; scheduleAutoPlay()"
      @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible'); scheduleAutoPlay()" @focusout="focused = false; scheduleAutoPlay()"
      @touchstart.passive="touching = true; stopAutoPlay()" @touchend.passive="touching = false; scheduleAutoPlay()" @touchcancel.passive="touching = false; scheduleAutoPlay()">
        <div ref="strip" class="gallery-grid" :class="{ looping }">
          <button v-for="(photo, i) in frames" :key="i + ':' + photo.imageUrl" type="button"
            :tabindex="i >= photos.length ? -1 : undefined" :aria-hidden="i >= photos.length || undefined"
            :class="{ 'home-backdrop': i === 0 }" :data-frame="String(i % photos.length + 1).padStart(2,'0')"
            @click="openViewer(photo, $event)">
            <img v-frame :data-src="photo.imageUrl" alt="" decoding="async" @error="handleImageError(photo)" />
            <span class="caption" data-no-translate>
              <strong class="home-artwork-title">{{ caption(photo) }}</strong>
              <small v-if="locationLabel(photo)">{{ locationLabel(photo) }}</small>
            </span>
          </button>
        </div>
    </div>
    <div v-else class="home-photo-status" role="status">
      <p>{{ loading ? '대한민국의 풍경을 불러오는 중…' : failed ? '사진을 불러오지 못했어요. 검색은 바로 이용할 수 있어요.' : '새로운 풍경을 준비하고 있어요.' }}</p>
      <button v-if="failed && !loading" type="button" @click="loadPhotos">다시 불러오기</button>
    </div>
    <div v-if="looping" class="film-playback">
      <button type="button" :aria-label="autoPlaying ? '수상작 자동재생 일시정지' : '수상작 자동재생 시작'" @click="toggleAutoPlay">
        <span class="material-symbols-rounded" aria-hidden="true">{{ autoPlaying ? 'pause' : 'play_arrow' }}</span>
      </button>
    </div>
    <dialog ref="viewer" aria-label="오늘의 숨길 사진 감상" @close="closeViewer" @click.self="viewer?.close()"
      @keydown.left.prevent="changePhoto(-1)" @keydown.right.prevent="changePhoto(1)">
      <div v-if="viewing && artwork" class="viewer">
        <div class="controls">
          <strong>오늘의 숨길 <span>{{ viewerIndex + 1 }} / {{ photos.length }}</span></strong>
          <button type="button" aria-label="사진 감상 닫기" @click="viewer?.close()"><span class="material-symbols-rounded" aria-hidden="true">close</span></button>
        </div>
        <div class="frame">
          <img :key="artwork.imageUrl" :src="artwork.imageUrl" :alt="artwork.title || artwork.placeName || '여행 사진'" @error="handleImageError(artwork)" />
          <template v-if="photos.length > 1">
            <button type="button" aria-label="이전 작품" @click="changePhoto(-1)"><span class="material-symbols-rounded" aria-hidden="true">chevron_left</span></button>
            <button type="button" aria-label="다음 작품" @click="changePhoto(1)"><span class="material-symbols-rounded" aria-hidden="true">chevron_right</span></button>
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
.section-heading { display:flex; align-items:center; gap:clamp(18px,3vw,48px); margin:0 2% clamp(15px,1.8vw,26px) }
.section-heading::before,.section-heading::after { content:''; height:1px; background:#bbb7ad; flex:1 }
h2 { font:600 clamp(23px,2.35vw,34px)/1.3 var(--album-serif); letter-spacing:-.04em; color:#1e3039; margin:0 }
.strip {
  --rail:clamp(16px,2vw,27px); --gap:clamp(5px,.7vw,11px);
  position:relative; overflow:hidden; border-radius:12px; background:#292420;
  box-shadow:0 4px 12px #34291f12;
}
.strip::before,.strip::after {
  content:''; position:absolute; left:1%; right:1%; height:calc(var(--rail)*.32);
  background:repeating-linear-gradient(90deg,#f7f2e7 0 36%,transparent 36% 100%) 0 0 / calc(var(--rail)*1.04) 100%;
  pointer-events:none; z-index:1;
}
.strip::before { top:calc(var(--rail)*.26) }
.strip::after { bottom:calc(var(--rail)*.26) }
.gallery-grid {
  display:flex; gap:var(--gap); padding:var(--rail) var(--gap);
  height:clamp(195px,22vw,334px); width:100%; overflow-x:auto;
  scroll-behavior:auto; scrollbar-width:none;
}

.gallery-grid button {
  position:relative; flex:1; min-width:0; overflow:hidden; border-radius:5px;
  scroll-snap-align:start; background:#433d38; text-align:left; color:white;
}
.gallery-grid.looping button { flex:0 0 calc((100% - 4 * var(--gap)) / 5) }
.gallery-grid button::after {
  content:attr(data-frame); position:absolute; top:7px; right:8px; color:#ffdf9c;
  font:600 11px monospace; text-shadow:0 1px 4px #000;
}
.gallery-grid button:focus-visible { outline:2px solid #fff }
.gallery-grid img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:brightness(.96) }
.gallery-grid button:is(:hover,:focus-visible) img { transform:scale(1.025); filter:brightness(1.02) }
.caption { position:absolute; inset:auto 0 0; padding:44px clamp(9px,1.2vw,18px) 14px; background:linear-gradient(transparent,#081726db); text-shadow:0 1px 4px #0006 }
.caption strong,.caption small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.caption strong { font-size:clamp(14px,1.25vw,19px); font-weight:650; letter-spacing:-.035em }
.caption small { margin-top:4px; font-size:13px; color:white }
.home-photo-status { text-align:center; padding:42px 14px; border-radius:20px; background:#eaf4ff; }
.controls { display:flex; align-items:center; gap:8px }
.film-playback { display:flex; justify-content:center; margin-top:6px }
.film-playback button { display:grid; place-items:center; width:40px; height:36px; color:#526777 }
.film-playback span { font-size:18px }
dialog { margin:auto; padding:0; border:0; width:min(94vw,940px); max-width:94vw; max-height:94dvh; overflow:auto; border-radius:20px; background:white; color:#19364b; box-shadow:0 22px 85px #15467438; overscroll-behavior:contain }
dialog::backdrop { background:#08182784; backdrop-filter:blur(7px) }
.viewer { padding:0 clamp(12px,2vw,22px) 22px }
.controls { justify-content:space-between; padding:12px 0; font:650 21px/1.35 var(--album-serif) }
.controls strong span { color:#617386; font:600 13px/1.4 system-ui; margin-left:6px; padding:5px 11px; border-radius:18px; font-variant-numeric:tabular-nums }
.controls button,.frame button { display:grid; place-items:center; width:40px; height:40px; border-radius:50%; font-size:26px; background:#fffffff0; box-shadow:0 3px 12px #22486f21 }
.frame { position:relative; background:#f2f5f6; border-radius:12px; overflow:hidden }
.frame img { display:block; width:100%; height:auto; min-height:140px; max-height:min(60dvh,620px); object-fit:contain }
.frame button { position:absolute; top:50%; transform:translateY(-50%); left:12px; font:32px/1 Arial }
.frame button:last-child { left:auto; right:12px }
.details,.credits { display:flex; justify-content:space-between; align-items:center; gap:14px; margin:0 5px; overflow-wrap:anywhere }
.details { padding:18px 0 }
.details h3 { font:650 clamp(20px,2vw,26px)/1.35 var(--album-serif); margin:0 }
.location,.credits a,.actions button { display:flex; align-items:center; gap:5px }
.location { font-size:14px; color:#526b82; margin-top:6px }
.location span { color:#456074 }
.viewer .material-symbols-rounded { font-size:18px }
.viewer .frame button span { font-size:26px }
.viewer .controls { display:flex; align-items:center; position:sticky; top:0; z-index:2; background:white }
.controls button { background:#f1f4f6; box-shadow:none }
.actions { display:flex; flex-shrink:0; gap:8px }
.actions button { flex:1; white-space:nowrap; justify-content:center; padding:13px 16px; border-radius:10px; font-size:14px; font-weight:700 }
.home-explore-link { background:#edf2f5; color:#19364b }
.home-plan-link { background:#19364b; color:white }
.actions button:hover,.frame button:hover { filter:brightness(.95) }
.credits { border-top:1px solid #e0edf6; padding-top:14px; color:#586c81; font-size:12px }
.credits strong { font-size:13px; color:#334d68 }
.award { display:inline-block; background:#f1f6fc; color:#405b79; border-radius:12px; padding:3px 9px; margin-left:7px }
.credits p { margin-top:4px }
.credits a { flex:none; color:#34536b; font-weight:600 }
.credits a:hover { text-decoration:underline }
.viewer .credits a span { font-size:15px }
@media(prefers-reduced-motion:no-preference) {
  .strip { animation:thread .8s cubic-bezier(.2,.75,.25,1) }
  @keyframes thread { from { opacity:.2; transform:translateX(7%) } }
  .gallery-grid img,.caption { transition:filter .4s, transform .5s, opacity .32s }
  dialog[open] { animation:print-photo .42s cubic-bezier(.2,.8,.28,1) }
  @keyframes print-photo { from { opacity:.25; transform:translate(var(--from-x),var(--from-y)) scale(.65) } }
  .frame img { animation:reveal .32s ease-out }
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
@media(max-width:700px) {
  .frame img { max-height:48dvh }
  .gallery-grid button { min-width:38%; scroll-snap-align:center }
  .gallery-grid { height:clamp(192px,54vw,260px) }
}
</style>
