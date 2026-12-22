<script setup lang="ts">
import StoryReactionIcon from '@/components/community/StoryReactionIcon.vue'

defineProps<{ likes: number; comments: number }>()
</script>

<template>
  <span class="story-reactions">
    <span><StoryReactionIcon kind="like" /><span class="sr-only">좋아요</span>{{ likes }}</span>
    <span><StoryReactionIcon kind="comment" /><span class="sr-only">댓글</span>{{ comments }}</span>
  </span>
</template>

<style scoped>
.story-reactions,.story-reactions > span { display:inline-flex; align-items:center; gap:4px }
.story-reactions { gap:12px; font-size:13px; font-weight:650; color:#536987; flex:none }
.story-reactions .reaction-icon { font-size:16px }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%) }
</style>
