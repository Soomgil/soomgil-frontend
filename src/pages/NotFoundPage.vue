<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useLocale } from '@/i18n'

const router = useRouter()
const { tr } = useLocale()
</script>

<template>
  <div class="missing-page flex items-center justify-center px-6">
    <div class="text-center">
      <img class="travel-print" src="@/assets/backgrounds/arrival-lost.jpg" alt="">
      <span class="error-code">404</span>
      <h1 class="mt-4">{{ tr('페이지를 찾을 수 없습니다', 'Page not found') }}</h1>
      <p class="text-muted mt-2 mb-8">{{ tr('요청하신 페이지가 존재하지 않거나 이동되었을 수 있습니다.', 'The page may not exist or may have moved.') }}</p>
      <button
        class="return-home"
        @click="router.push('/home')"
      >
        {{ tr('홈으로 돌아가기', 'Back to home') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.missing-page { padding-block:32px; min-height:76svh; word-break:keep-all; color:var(--album-ink) }
.error-code { font:600 clamp(34px,5vw,48px)/1 var(--album-serif); color:#466681 }
h1 { font:var(--album-section-title) }
p { line-height:1.65; max-width:32em; color:var(--text-secondary) }
.return-home { border-radius:var(--button-radius); padding:0 22px; min-height:46px; color:white; background:var(--album-ink) }
</style>
<style scoped src="@/styles/arrival.css"></style>
