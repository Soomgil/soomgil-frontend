<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import OnboardingHeader from '@/components/layout/OnboardingHeader.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import ServiceBackdrop from '@/components/layout/ServiceBackdrop.vue'
import VoteResultMapOverlay from '@/components/voting/VoteResultMapOverlay.vue'
import { useAuthStore } from '@/stores/auth.store'
import { useSwipeStore } from '@/stores/swipe.store'
import { useUiLocalizer } from '@/i18n/ui-localizer'

const route = useRoute()
const isPreferenceOnboarding = computed(() => route.name === 'OnboardingPreferences')
const hasWhiteCanvas = computed(() => /^\/(community|my-trips)(\/|$)/.test(route.path))
const hasServiceBackground = computed(() => !route.meta.hideLayout &&
  /^\/(home|login|register|reset-password|auth\/reset-password|trip-invites|swipe|search|mypage|settings)(\/|$)/.test(route.path))
const showServiceFooter = computed(() => {
  if (route.meta.hideLayout || route.path === '/') return false
  return !/^\/(login|register|verify-email|reset-password|auth\/oauth)(\/|$)/.test(route.path)
})
const auth = useAuthStore()
const swipe = useSwipeStore()
useUiLocalizer()

watch(
  () => auth.token,
  (token, previousToken) => {
    if (token !== previousToken) swipe.reset()
    if (token) void swipe.warm()
  },
  { immediate: true },
)
</script>

<template>
 <div class="app-layout" :class="{ 'has-service-background': hasServiceBackground, 'white-canvas': hasWhiteCanvas }">
  <ServiceBackdrop v-if="!hasWhiteCanvas" />
  <AppHeader v-show="!route.meta.hideLayout && route.path !== '/' && !isPreferenceOnboarding" />
  <OnboardingHeader v-if="isPreferenceOnboarding" />
  <RouterView />
  <AppFooter v-if="showServiceFooter" class="service-footer" />
  <VoteResultMapOverlay />
 </div>
</template>

<style>
/* Header stays in normal flow so wrapped navigation reserves its real height. */
body:has(> #app) { padding-top:0; }
.app-layout > .topbar { position:sticky; top:0; background:#f8fbff; }
.app-layout { position: relative; isolation: isolate; display: flow-root; min-height: 100svh; }
.app-layout.white-canvas { background:#fff; }
.app-layout.has-service-background .paper-shell,
.app-layout.has-service-background .travel-paper,
.app-layout.has-service-background .swipe-discovery,
.app-layout.has-service-background .home-canvas,
.app-layout.has-service-background .auth-modern-page,
.app-layout.has-service-background .invite-shell,
.app-layout.has-service-background .search-page { background: transparent; }
.app-layout > .service-footer { margin-top: clamp(72px, 8vw, 112px); }
</style>
