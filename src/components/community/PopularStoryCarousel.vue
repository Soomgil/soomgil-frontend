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
const expanded = ref(false)
const failedImages = ref(new Set<string>())
const story = computed(() => props.stories[index.value])
let timer: ReturnType<typeof setInterval> | undefined
function restart() {
  clearInterval(timer)
  if (props.stories.length < 2) return
  timer = setInterval(() => {
    if (!document.hidden) index.value = (index.value + 1) % props.stories.length
  }, 6000)
}
function selectStory(position: number) {
  index.value = position
  restart()
}
watch(() => props.stories.map(item => item.id).join(','), () => selectStory(0))
onMounted(restart)
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div v-if="story" class="popular-carousel" role="region" aria-roledescription="캐러셀" aria-label="인기 여행기">
    <div class="album-scenery">
      <Transition name="expose">
        <article :key="story.id" class="cover-story" aria-live="off">
          <button type="button" class="featured-polaroid featured-photo" :aria-label="story.title + ' 여행기 보기'" @click="emit('open',story.id)">
            <img v-if="story.image && story.image !== fallbackImage && !failedImages.has(story.image)" class="active" :src="story.image" alt="" @error="failedImages.add(story.image)" />
          </button>
          <div class="feature-caption">
            <span class="photo-caption" data-no-translate>{{ story.tags.slice(0,3).map(tag => tag.startsWith('#') ? tag : '#' + tag).join('  ') }}</span>
            <h3 data-no-translate>{{ story.title }}</h3>
            <p class="featured-summary" data-no-translate>{{ story.summary }}</p>
            <div class="byline">
              <span class="portrait"><ProfileImage :src="story.authorProfileImageUrl" :name="story.author" /></span>
              <strong data-no-translate>{{ story.author }}</strong>
              <StoryReactionIcon kind="like" />{{ story.likes }}
              <StoryReactionIcon kind="comment" />{{ story.comments }}
            </div>
          </div>
        </article>
      </Transition>
    </div>
    <div class="story-index" :class="{ expanded }" v-if="stories.length > 1">
      <div class="index-label"><b>{{ tr('인기 여행기','Popular stories') }}</b>
        <button class="toggle-index" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
          {{ expanded ? tr('접기','Collapse') : tr('목록 보기','Show list') }}
          <span class="material-symbols-rounded" aria-hidden="true">{{ expanded ? 'expand_less' : 'expand_more' }}</span>
        </button>
      </div>
      <button v-for="(item, position) in stories" :class="{ selected: position === index }" :key="item.id" class="mini-print" type="button"
        :aria-current="position === index ? 'true' : undefined"
        :aria-label="tr(item.title + ' 미리보기', 'Preview ' + item.title)" @click="selectStory(position)">
        <i>{{ String(position + 1).padStart(2,'0') }}</i>
        <span class="entry">
          <strong data-no-translate>{{ item.title }}</strong>
          <span class="byline">
            <strong class="list-author" data-no-translate>{{ item.author }}</strong>
            <StoryReactionIcon kind="like" />{{ item.likes }}
            <StoryReactionIcon kind="comment" />{{ item.comments }}
          </span>
        </span>
        <img loading="lazy" decoding="async" v-if="item.image && item.image !== fallbackImage && !failedImages.has(item.image)" :src="item.image" alt="" @error="failedImages.add(item.image)" />
      </button>
    </div>
  </div>
</template>

<style scoped>

.popular-carousel { display:grid; grid-template-columns:minmax(0,1.12fr) minmax(0,1fr); gap:12px clamp(22px,3vw,46px); color:var(--album-ink) }
.popular-carousel:not(:has(.story-index)) { display:flex; flex-direction:column }
.index-label,.byline,.mini-print { display:flex; align-items:center; gap:10px; min-width:0 }
.index-label { justify-content:space-between }
h3 { margin:0; font:650 clamp(26px,2.6vw,38px)/1.3 var(--album-serif); letter-spacing:-.05em }
.album-scenery { min-height:320px; position:relative; border-radius:18px; overflow:hidden; background:linear-gradient(135deg,#657d87,#20384a) }
.cover-story,.featured-photo,.featured-photo img { position:absolute; inset:0; width:100%; height:100%; padding:0; object-fit:cover }
.featured-photo { background:transparent }
.featured-photo:focus-visible { outline:3px solid white; outline-offset:-6px }
.feature-caption { position:absolute; inset:0; padding:5%; display:flex; flex-direction:column; justify-content:flex-end; color:white; background:linear-gradient(transparent,#081828e3); pointer-events:none }
.feature-caption h3 { color:inherit; margin:7px 0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere }
.featured-summary,.photo-caption,.entry>strong,.byline strong { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.featured-summary,.photo-caption { font-size:14px; margin:0 }
.feature-caption .byline { margin-top:14px }
.byline { gap:6px; font-size:13px }
.byline svg { width:16px; height:16px; margin-left:6px; flex:none }
.portrait { width:23px; height:23px; border-radius:50%; overflow:hidden; flex:none }
.portrait :deep(img) { width:100%; height:100%; object-fit:cover }
.index-label { font-size:15px; margin-bottom:5px }
.mini-print { width:100%; border-top:var(--album-edge); padding:9px 12px; text-align:left; min-height:76px; color:inherit }
.mini-print i { font:600 15px/1.4 var(--album-serif); color:#698091 }
.entry { min-width:0; flex:1 }
.entry>strong { display:block; font:650 clamp(15px,1.2vw,18px)/1.45 var(--album-body); margin-bottom:7px }
.entry .byline { color:#526576 }
.mini-print img { width:32%; height:clamp(54px,4.5vw,72px); object-fit:cover }
.story-index { min-width:0 }
.mini-print.selected { background:#f0f5f8 }
.mini-print.selected i { color:#134a70 }
.mini-print:hover { background:#e9f1f5 }
.featured-photo { cursor:pointer }
@media(hover:hover) and (prefers-reduced-motion:no-preference) {
 .featured-photo img { transition:transform .45s }
 .featured-photo:hover img { transform:scale(1.025) }
}
.mini-print:hover .entry>strong { text-decoration:underline; text-underline-offset:4px }
@media(prefers-reduced-motion:no-preference) {
 .expose-enter-active,.expose-leave-active { transition:opacity .35s }
 .expose-enter-from,.expose-leave-to { opacity:0 }
}
@media(max-width:840px) {
 .popular-carousel { display:flex; flex-direction:column }
 .album-scenery { min-height:clamp(248px,50vw,345px) }
 .mini-print { min-height:74px; padding:8px 10px }
 .mini-print img { height:60px; width:25% }
 .mini-print i { font-size:20px }
 .byline { font-size:12px; gap:4px }
}
@media(max-width:480px) {
 .mini-print i { display:none }
 .featured-summary { font-size:13px }
 .mini-print img { width:22% }
}

.mini-print .entry { display:flex; align-items:center; gap:12px; white-space:nowrap }
.mini-print .entry>strong { flex:1; min-width:0; margin:0; font-family:var(--album-body) }
.mini-print .entry .byline { flex:none; gap:5px; font-variant-numeric:tabular-nums }
.mini-print .list-author { max-width:6em; margin-right:5px }
.mini-print img { width:clamp(54px,6vw,86px); height:54px }
@media(max-width:1280px) { .mini-print .list-author { display:none } }
@media(max-width:540px) { .mini-print .entry { gap:5px } .mini-print .entry .byline { gap:3px; font-size:13px } }
.toggle-index { display:none }
@media(max-width:840px) {
  .toggle-index { display:flex; align-items:center; gap:4px; background:none; border:0; color:var(--album-ink); min-height:44px; font-size:14px; font-weight:600 }
  .toggle-index span { font-size:20px }
  .story-index:not(.expanded) .mini-print { display:none }
  .index-label { margin:0 }
  .popular-carousel { gap:6px }
}
</style>
