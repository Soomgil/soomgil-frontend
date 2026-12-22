<script setup lang="ts">
import ArchiveDialog from './ArchiveDialog.vue'
import { ref, computed, watch } from 'vue'
import type { Place } from '@/types/place'

const props = defineProps<{ places: Place[], unsavedKeys?: Set<string> }>()
defineEmits<{ close: []; toggle: [place: Place] }>()

const searchQuery = ref('')
const appliedQuery = ref('')
const page = ref(1)
const pageSize = 10
function search() { appliedQuery.value = searchQuery.value; page.value = 1 }
function goToPage(value: number) { page.value = value }

const failedImages = ref(new Set<string>())
const placeKey = (place: Place) => `${place.provider}:${place.externalPlaceId}`
function markImageFailed(place: Place) {
  failedImages.value = new Set(failedImages.value).add(placeKey(place))
}
const filteredPlaces = computed(() => {
  if (!appliedQuery.value.trim()) return props.places
  const q = appliedQuery.value.trim().toLowerCase()
  return props.places.filter((p) =>
    p.placeName.toLowerCase().includes(q) ||
    (p.address ?? '').toLowerCase().includes(q) ||
    (p.tags ?? []).some(t => t.toLowerCase().includes(q))
  )
})
const totalPages = computed(() => Math.max(1, Math.ceil(filteredPlaces.value.length / pageSize)))
const visiblePlaces = computed(() => filteredPlaces.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(totalPages, count => { page.value = Math.min(page.value, count) })
</script>

<template>
  <ArchiveDialog v-model="searchQuery" :count="filteredPlaces.length" @search="search" :page="page" :pages="totalPages" @move="goToPage" @close="$emit('close')">
    <div v-for="place in visiblePlaces" :key="placeKey(place)" class="mypage-place-card">
      <div class="place-img-wrap">
        <img v-if="place.thumbnailUrl && !failedImages.has(placeKey(place))" :src="place.thumbnailUrl" :alt="place.placeName" @error="markImageFailed(place)" />
        <span v-else class="place-image-placeholder" aria-hidden="true"><span class="material-symbols-rounded">landscape</span></span>
        <button type="button" class="place-super-like-btn" :aria-label="unsavedKeys?.has(placeKey(place)) ? '슈퍼라이크 다시 추가' : '슈퍼라이크 취소'" @click="$emit('toggle', place)" :class="{ 'is-unsaved': unsavedKeys?.has(placeKey(place)) }">
          <span class="material-symbols-rounded">star</span>
        </button>
      </div>
      <div class="place-info-wrap">
        <h3 data-no-translate class="place-title-h3">{{ place.placeName }}</h3>
        <span data-no-translate class="place-region-category">{{ place.address }}</span>
        <p data-no-translate class="place-desc-text">{{ place.summary }}</p>
        <div class="place-tag-row">
          <span v-for="tag in (place.tags ?? []).slice(0, 3)" :key="tag" class="place-tag-pill">#{{ tag }}</span>
        </div>
      </div>
    </div>
  </ArchiveDialog>
</template>

<style scoped src="@/styles/archive-tile.css"></style>
