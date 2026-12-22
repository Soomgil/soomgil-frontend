<script setup lang="ts">
import StoryCover from './StoryCover.vue'
import ArchiveDialog from './ArchiveDialog.vue'
import { ref, computed, watch } from 'vue'
import type { Story } from '@/types/community'

const props = defineProps<{ stories: Story[] }>()
defineEmits<{ close: []; storyClick: [storyId: string] }>()

const searchQuery = ref('')
const page = ref(1)
const pageSize = 6

const filteredStories = computed(() => {
  if (!searchQuery.value.trim()) return props.stories
  const q = searchQuery.value.trim().toLowerCase()
  return props.stories.filter((s) =>
    s.title.toLowerCase().includes(q) ||
    (s.location ?? '').toLowerCase().includes(q) || s.tags.some(tag=>tag.toLowerCase().includes(q))
  )
})
const totalPages = computed(() => Math.max(1, Math.ceil(filteredStories.value.length / pageSize)))
const visibleStories = computed(() => filteredStories.value.slice((page.value - 1) * pageSize, page.value * pageSize))

watch(searchQuery, () => { page.value = 1 })
watch(totalPages, value => { page.value = Math.min(page.value, value) })

function goToPage(value: number) {
  page.value = Math.min(Math.max(value, 1), totalPages.value)
}
</script>

<template>
  <ArchiveDialog v-model="searchQuery" stories :count="filteredStories.length" :page="page" :pages="totalPages" @move="goToPage" @close="$emit('close')">
    <button v-for="story in visibleStories" :key="story.id" class="story-tile" @click="$emit('storyClick',story.id)">
      <StoryCover :story="story" />
      <div class="place-info-wrap">
        <span class="place-region-category">{{ story.location }}　{{ story.publishedAt ? new Date(story.publishedAt).toLocaleDateString('ko-KR') : '' }}</span>
        <h3 class="place-title-h3" data-no-translate>{{ story.title }}</h3>
        <div class="place-tag-row"><span v-for="tag in story.tags.slice(0,3)" :key="tag">#{{ tag }}</span></div>
        <div class="reactions">
          <span class="material-symbols-rounded" aria-label="좋아요">favorite</span>{{ story.likes }}
          <span class="material-symbols-rounded" aria-label="댓글">chat_bubble</span>{{ story.comments }}
        </div>
      </div>
    </button>
  </ArchiveDialog>
</template>

<style scoped src="@/styles/archive-tile.css"></style>
