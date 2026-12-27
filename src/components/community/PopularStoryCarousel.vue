<script setup lang="ts">
import ProfileImage from '@/components/common/ProfileImage.vue'
import StoryReactionIcon from './StoryReactionIcon.vue'
import { useLocale } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

interface Story {
  id: string; title: string; summary: string; image: string; author: string
  authorProfileImageUrl: string | null; avatar: string; likes: number; comments: number
  tags: string[]
}
const { tr } = useLocale()
const props = defineProps<{ stories: Story[]; fallbackImage: string }>()
const emit = defineEmits<{ open: [id: string] }>()
const index = ref(0)
const playing = ref(false)
const hovered = ref(false)
const failedImages = ref(new Set<string>())
const story = computed(() => props.stories[index.value])
const previews = computed(() => props.stories.map((item, position) => ({ item, position }))
  .filter(({ position }) => position !== index.value).slice(0, 2))
let timer: ReturnType<typeof setInterval> | undefined
function move(direction: number) {
  if (!props.stories.length) return
  index.value = (index.value + direction + props.stories.length) % props.stories.length
}
function navigate(direction: number) { playing.value = false; move(direction) }
watch(() => props.stories.map(item => item.id).join(','), () => { index.value = 0 })
onMounted(() => {
  playing.value = !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  timer = setInterval(() => {
    if (playing.value && !hovered.value && !document.hidden && props.stories.length > 1) move(1)
  }, 6000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div v-if="story" class="popular-carousel" role="region" aria-roledescription="캐러셀" aria-label="인기 여행기" @mouseenter="hovered = true" @mouseleave="hovered = false" @focusin="playing = false">
    <div class="album-head">
      <h2>{{ tr('인기 여행기', 'Popular stories') }}</h2>
      <div v-if="stories.length > 1" class="album-controls">
        <div role="group" :aria-label="tr('인기 여행기 선택', 'Choose a story')">
          <button v-for="(item, position) in stories" :key="item.id" type="button" class="story-dot"
            :aria-current="position === index ? 'true' : undefined"
            :aria-label="tr(`${position + 1}번째 여행기, ${item.title}`, `Story ${position + 1}, ${item.title}`)"
            @click="navigate(position - index)"></button>
        </div>
        <button type="button" class="playback" :aria-label="playing ? '자동재생 일시정지' : '자동재생 시작'"
          @mousedown.prevent @click="playing = !playing">
          <span class="material-symbols-rounded" aria-hidden="true">{{ playing ? 'pause' : 'play_arrow' }}</span>
        </button>
      </div>
    </div>
    <div class="album-board">
      <div class="album-scenery" aria-hidden="true">
        <template v-for="(item, position) in stories" :key="item.id">
          <img v-if="item.image && item.image !== fallbackImage && !failedImages.has(item.image)"
            :src="item.image" alt="" :class="{ active: position === index }" />
        </template>
      </div>
    <Transition name="popular-slide">
    <div :key="story.id" class="featured-story" :aria-live="playing ? 'off' : 'polite'" aria-atomic="true">
      <button class="featured-polaroid" type="button" :aria-label="tr(`${story.title} 여행기 보기`, `Read ${story.title}`)" @click="emit('open', story.id)">
        <div :key="story.id" class="featured-photo">
          <img v-if="story.image !== fallbackImage && !failedImages.has(story.image)" :src="story.image" :alt="story.title" @error="failedImages.add(story.image)" />
          <span v-else class="material-symbols-rounded" aria-hidden="true">auto_stories</span>
        </div>
        <span class="photo-caption" data-no-translate>
          <span v-if="!story.tags.length">{{ story.author }}의 여행 기록</span>
          <span v-for="tag in story.tags.slice(0, 3)" :key="tag">{{ tag.startsWith('#') ? tag : `#${tag}` }}</span>
        </span>
      </button>
      <div class="featured-copy">

        <div class="story-excerpt">
          <h3 data-no-translate>{{ story.title }}</h3>
          <p class="featured-summary" :data-no-translate="story.summary ? '' : undefined">{{ story.summary || '사진 속 여행의 순간을 만나보세요.' }}</p>
        </div>
        <div class="featured-author" data-no-translate><span class="author-avatar"><ProfileImage :src="story.authorProfileImageUrl" :name="story.author" /></span><span class="author-name">{{ story.author }}</span></div>
        <div class="featured-stats"><span><StoryReactionIcon kind="like" /><span class="stat-name">{{ tr('좋아요', 'Likes') }}</span>{{ story.likes }}</span><span><StoryReactionIcon kind="comment" /><span class="stat-name">{{ tr('댓글', 'Comments') }}</span>{{ story.comments }}</span></div>
        <button class="read-story" type="button" @click="emit('open', story.id)">여행기 읽기 <span aria-hidden="true">→</span></button>
      </div>
    </div>
    </Transition>
    <div v-if="previews.length" class="other-prints">
      <button v-for="{item, position} in previews" :key="item.id" class="mini-print" type="button"
        :aria-label="tr(item.title + ' 미리보기', 'Preview ' + item.title)" @click="navigate(position - index)">
        <img v-if="item.image !== fallbackImage && !failedImages.has(item.image)" :src="item.image" alt="" @error="failedImages.add(item.image)" />
        <span v-else class="material-symbols-rounded" aria-hidden="true">auto_stories</span>
        <strong data-no-translate>{{ item.title }}</strong>
      </button>
    </div>
    </div>
  </div>
</template>

<style scoped>
.album-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px }
.album-head h2 { color:#132e4a; margin:0; font-size:clamp(21px,2vw,27px); font-weight:800; letter-spacing:-.05em }
.album-board {
  display:grid; grid-template-columns:minmax(0,1fr) 170px; align-items:center; gap:20px 34px;
  padding:32px 36px; position:relative; isolation:isolate; border-radius:24px;
}
.album-scenery {
  position:absolute; inset:0; z-index:-1; pointer-events:none; overflow:hidden;
  background:#f3f6fa; border-radius:inherit;
}
.album-scenery img {
  position:absolute; inset:-12%; width:124%; max-width:none; height:124%; object-fit:cover;
  filter:blur(34px) saturate(.65); opacity:0; transition:opacity .8s ease-in-out;
}
.album-scenery img.active { opacity:1 }
.album-scenery::after {
  content:""; position:absolute; inset:0;
  background:linear-gradient(105deg,#ffffff90,#fffffff5 57%,#ffffffc9);
}
.featured-story { display:grid; grid-template-columns:minmax(0,1.18fr) minmax(0,1fr); align-items:center; gap:38px; min-width:0; grid-column:1; grid-row:1 }
.album-board:not(:has(.other-prints)) { grid-template-columns:minmax(0,1fr) }
.featured-polaroid,.mini-print { position:relative; background:white; padding:11px 11px 0; border-radius:6px; box-shadow:0 2px 4px #192c4214,0 10px 22px #192c421c; color:#38342e; min-width:0; transform:rotate(-2deg) }
.featured-polaroid::before,.mini-print::before {
  content:''; position:absolute; z-index:1; left:50%; top:-9px; width:84px; height:23px;
  background:repeating-linear-gradient(110deg,#ffdb8ed9 0 7px,#ffe6a9e6 7px 10px);
  transform:translateX(-50%) rotate(5deg); clip-path:polygon(0 0,100% 0,97% 25%,100% 50%,97% 75%,100% 100%,0 100%,3% 75%,0 50%,3% 25%);
}
.featured-photo { position:relative; width:100%; aspect-ratio:1.7; overflow:hidden; background:#f1ece3; display:grid; place-items:center }
.featured-photo img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; min-height:0 }
.featured-photo > span { font-size:44px; color:#978467 }
.photo-caption { line-height:1.4; white-space:nowrap; display:flex; justify-content:center; gap:12px; padding:15px 3px 17px; color:#526478; font-size:14px; font-weight:650 }
.photo-caption span,.mini-print strong { white-space:nowrap; text-overflow:ellipsis; overflow:hidden }
.other-prints { display:grid; min-width:0; grid-template-columns:minmax(0,1fr); gap:24px; grid-column:2; grid-row:1; padding:6px }
.mini-print { padding:7px 7px 0; transform:rotate(4deg) }
.mini-print:nth-child(2) { transform:rotate(-4deg) }
.mini-print::before { width:54px; height:15px; background:#b4d0bcde }
.mini-print:nth-child(2)::before { background:#ffbbcad9 }
.mini-print img,.mini-print .material-symbols-rounded { width:100%; aspect-ratio:1.9; object-fit:cover; display:grid; place-items:center; background:#f4f1eb }
.mini-print strong { line-height:1.5; height:36px; box-sizing:border-box; display:block; padding:8px 2px 10px; font-size:12px }
.featured-copy { overflow-wrap:anywhere; min-width:0; padding:0 }
.album-controls,.album-controls > div { display:flex; align-items:center }
.album-controls { gap:6px }
.album-controls button { display:grid; place-items:center; width:32px; height:36px; padding:0; border:none; background:transparent; cursor:pointer; border-radius:12px }
.story-dot::before { content:""; width:9px; height:9px; border-radius:8px; background:#c3ceda }
.story-dot:hover::before { background:#729bd0 }
.story-dot[aria-current]::before { width:25px; background:#146dd2 }
.album-controls .playback { color:#50657c; background:#f3f6fa; border-radius:50%; width:34px; height:34px }
.playback span { font-size:19px; font-variation-settings:"FILL" 1 }
@media(prefers-reduced-motion:no-preference) {
  .story-dot::before { transition:width .32s ease,background-color .32s ease }
}
@media(prefers-reduced-motion:reduce) {
  .album-scenery img { transition:none }
}
@media(prefers-reduced-motion:no-preference) {
  .featured-polaroid,.mini-print { transition:transform .28s,box-shadow .28s }
  .featured-polaroid:hover,.mini-print:hover { transform:rotate(0) translateY(-4px); box-shadow:0 12px 26px #192c4226 }
}
.story-excerpt {
  display:flex; flex-direction:column; justify-content:center;
  min-height:calc(2.7 * clamp(22px,2.3vw,30px) + 10px + 3 * 1.85 * 15px);
}
.featured-copy h3 { font-family: inherit; font-weight:800; letter-spacing:-.04em; font-size: clamp(22px,2.3vw,30px); line-height: 1.35; text-wrap:balance; color: #192c42; margin: 0 0 10px; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
.featured-summary { color: #45566a; font-size: 15px; line-height: 1.85; white-space: pre-line; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin:0; word-break:keep-all; }
.featured-author { white-space:nowrap; overflow:hidden; display: flex; align-items: center; gap: 9px; margin-top: 22px; color: #575650; font-size: 13px; }
.author-avatar { flex:none; width: 30px; height: 30px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: #f1ece3; }
.author-name { overflow:hidden; text-overflow:ellipsis }
.author-avatar img { width: 100%; height: 100%; object-fit: cover; }
.featured-stats,.featured-stats > span { display: flex; align-items: center; gap: 6px; }
.featured-stats { white-space:nowrap; gap: 16px; margin-top: 14px; font-size: 12px; color: #68635d; }
.featured-stats .reaction-icon { font-size: 16px; }
.read-story { display: inline-flex; gap: 24px; align-items: center; border: none; border-bottom: 1px solid #abcbe5; padding: 12px 0 8px; margin-top: 16px; color: #3579b0; background: transparent; font-weight: 700; cursor: pointer; }

button:focus-visible { outline: 3px solid #77b9ee; outline-offset: 5px; }
.popular-slide-enter-active,.popular-slide-leave-active { transition: opacity .38s ease, transform .38s cubic-bezier(.22,1,.36,1); }
.popular-slide-enter-from { opacity:0; transform:translateX(28px) scale(.985); }
.popular-slide-leave-to { opacity:0; transform:translateX(-28px) scale(.985); }
@keyframes photo-arrive { from { opacity: .3; } to { opacity: 1; } }
@media(max-width:980px) {
  .album-board { grid-template-columns:minmax(0,1fr); padding:28px; gap:20px }
  .other-prints { display:flex; grid-column:1; grid-row:2; gap:16px }
  .mini-print { width:120px }

  .featured-copy { padding:0 }
  .other-prints { justify-content:center }
}
@media(max-width:700px) {
  .album-board { padding:24px 16px 18px; gap:14px }
  .album-scenery::after { background:linear-gradient(#ffffff90,#fffffff5 50%,#ffffffbe) }
  .featured-story { grid-template-columns:minmax(0,1fr); gap:22px }
  .featured-polaroid { width:96%; margin:auto; padding:8px 8px 0 }
  .photo-caption { padding:11px 0; font-size:12px }
  .featured-copy h3 { font-size:21px }
  .featured-summary { -webkit-line-clamp:2; font-size:14px }
  .featured-author,.featured-stats { margin-top:9px }
  .featured-stats { grid-column:1; margin-top:4px; font-size:11px; gap:7px }
  .featured-copy .read-story { grid-column:2; grid-row:2/4 }
  .featured-copy { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center }
  .story-excerpt { grid-column:1/-1; min-height:calc(2.7 * 21px + 10px + 2 * 1.85 * 14px) }
  .featured-author { overflow:hidden; white-space:nowrap }
  .featured-copy .read-story { padding:9px 14px; font-size:14px; gap:6px }
  .other-prints { justify-content:center; gap:20px }
  .mini-print { width:44% }
}
@media(max-width:400px) {
  .stat-name { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%) }
  .featured-copy .read-story { padding:9px 10px; font-size:13px }
}
@media(prefers-reduced-motion: reduce) { .featured-photo { animation: none; }.popular-slide-enter-active,.popular-slide-leave-active { transition-duration:.01ms; } }
</style>
