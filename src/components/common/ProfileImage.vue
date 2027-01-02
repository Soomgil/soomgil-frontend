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
/** 이름으로 색을 골라, 사진 없는 멤버끼리도 어느 화면에서나 같은 색으로 구분되게 한다. */
const tone = computed(() => Array.from(props.name?.trim() ?? '').reduce((hash, char) => Math.imul(hash ^ char.codePointAt(0)!, 16777619), -2128831035) >>> 0)
const initial = computed(() => Array.from(props.name?.trim() ?? '')[0] ?? '?')
</script>

<template>
  <img v-if="src && !failed" class="profile-image" :src="src" :alt="alt" loading="lazy" draggable="false" @error="failed = true" />
  <span v-else class="profile-initial" data-no-translate :data-tone="(tone >>> 8) % 7" :role="alt ? 'img' : undefined"
    :aria-label="alt || undefined" :aria-hidden="alt ? undefined : true">{{ initial }}</span>
</template>

<style scoped>
.profile-image { display:block; width:100%; height:100%; min-height:0; object-fit:cover }
.profile-initial {
  display:grid; place-items:center; width:100%; height:100%; border-radius:inherit;
  background:#e6f3ff; color:#285586; font-weight:700; line-height:1;
}
[data-tone="1"] { background:#e0f2e8; color:#22604a }
[data-tone="2"] { background:#fdecdc; color:#87480f }
[data-tone="3"] { background:#eee8fb; color:#5a3f93 }
[data-tone="4"] { background:#fbe5eb; color:#92304d }
[data-tone="5"] { background:#dcf1f3; color:#1d5b66 }
[data-tone="6"] { background:#f9f0cb; color:#6b530f }
</style>
