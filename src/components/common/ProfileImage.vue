<script setup lang="ts">
import { computed, ref, watch } from 'vue'

/** 부모가 정한 원형 틀을 채우는 프로필 사진. 사진이 없거나 불러오지 못하면 이름 첫 글자를 보여준다. */
const props = withDefaults(defineProps<{
  src?: string | null
  name?: string | null
  alt?: string
}>(), { alt: '' })

const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
const initial = computed(() => Array.from(props.name?.trim() ?? '')[0] ?? '?')
</script>

<template>
  <img v-if="src && !failed" class="profile-image" :src="src" :alt="alt" loading="lazy" draggable="false" @error="failed = true" />
  <span v-else class="profile-initial" data-no-translate :role="alt ? 'img' : undefined"
    :aria-label="alt || undefined" :aria-hidden="alt ? undefined : true">{{ initial }}</span>
</template>

<style scoped>
.profile-image { display:block; width:100%; height:100%; min-height:0; object-fit:cover }
.profile-initial {
  display:grid; place-items:center; width:100%; height:100%; border-radius:inherit;
  background:#e6f3ff; color:#285586; font-weight:700; line-height:1;
}
</style>
