<script setup lang="ts">
import { ref,computed } from 'vue'
import type { Story } from '@/types/community'

const props = defineProps<{story:Story}>()
const failed = ref('')
const scene = computed(()=>{
  const text = [props.story.title,props.story.location,...props.story.tags].join(' ')
  if (!text.includes('서울')) return 'album'
  return /야경|밤/.test(text) ? 'night' : 'day'
})
</script>

<template>
  <span class="story-cover">
    <img v-if="story.image && failed!==story.image" :src="story.image" alt="" loading="lazy" @error="failed=story.image">
    <span v-else class="illustrated" :class="scene" aria-hidden="true"></span>
  </span>
</template>

<style scoped>
.story-cover{display:block;position:relative;overflow:hidden;container-type:size;width:100%}
.story-cover img{object-fit:cover;width:100%;height:100%;display:block}
.illustrated{position:absolute;inset:0;background:url('@/assets/backgrounds/travel-seoul.webp') 76% top/max(100%,300cqh) auto no-repeat}
.night{background-position:76% bottom}
.album{background:url('@/assets/backgrounds/travel-album.webp') center/cover}
</style>
