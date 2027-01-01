<script setup lang="ts">
import FilmIntro from '@/components/home/FilmIntro.vue'
import TravelTest from '@/components/home/TravelTest.vue'
import { ref } from 'vue'
const test=ref<InstanceType<typeof TravelTest>>()
</script>

<template>
  <div class="passport-preview immersive">
    <FilmIntro><button class="try-quiz" @click="test?.open()">여행 MBTI 검사하기 →</button></FilmIntro>
    <TravelTest ref="test" landing />
  </div>
</template>

<style scoped>
.passport-preview{color:#102b4d;background:white;font-size:16px;letter-spacing:-.035em;line-height:1.5;--blue:#146de0}
.try-quiz{font:inherit;color:inherit;padding:8px;cursor:pointer}
</style>
