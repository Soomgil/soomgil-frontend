<script setup lang="ts">
import { ref } from 'vue'
import type { Story } from '@/types/community'

defineProps<{story:Story}>()
const failed = ref('')
</script>

<template>
  <span class="story-cover">
    <img v-if="story.image && failed!==story.image" :src="story.image" alt="" loading="lazy" @error="failed=story.image">
    <span v-else class="material-symbols-rounded no-photo" aria-hidden="true">photo_camera</span>
  </span>
</template>

<style scoped>
.story-cover{display:block;position:relative;overflow:hidden;container-type:size;width:100%}
.story-cover img{object-fit:cover;width:100%;height:100%;display:block}
.no-photo{position:absolute;inset:0;display:grid;place-items:center;background:#f1f4f6;color:#8194a2;font-size:30px}
</style>
