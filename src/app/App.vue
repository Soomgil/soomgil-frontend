<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import OnboardingHeader from '@/components/layout/OnboardingHeader.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import VoteResultMapOverlay from '@/components/voting/VoteResultMapOverlay.vue'
import { useAuthStore } from '@/stores/auth.store'
import { useSwipeStore } from '@/stores/swipe.store'
import { useUiLocalizer } from '@/i18n/ui-localizer'

const route = useRoute()
const isPreferenceOnboarding = computed(() => route.name === 'OnboardingPreferences')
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
 <div class="app-layout" :data-page="route.name">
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
.app-layout { position:relative; isolation:isolate; display:flow-root; min-height:100svh; background:white; --header-tint:#ecf6ff }
.app-layout[data-page=Search] { --header-tint:#c3f1f6 }
.app-layout[data-page=Home] { --header-tint:#d9f1ff }
.app-layout[data-page=Swipe] { --header-tint:#d9e9cf }
.app-layout[data-page=Community] { --header-tint:#d1dfea }
.app-layout[data-page=MyTrips] { --header-tint:#fad9bc }
.app-layout[data-page=Login] { --header-tint:#d9efff }
.app-layout[data-page=Register] { --header-tint:#e3dbff }
.app-layout[data-page=ResetPassword] { --header-tint:#cef5e5 }
.app-layout:has([data-mypage-hero][data-type=DEFAULT]) { --header-tint:#e7dffd }
.app-layout:has([data-mypage-hero][data-type=REST]) { --header-tint:#e0f0ff }
.app-layout:has([data-mypage-hero][data-type=SNAP]) { --header-tint:#ffebdc }
.app-layout:has([data-mypage-hero][data-type=TREK]) { --header-tint:#e9f7e0 }
.app-layout:has([data-mypage-hero][data-type=BITE]) { --header-tint:#ffe8ea }
.app-layout > .topbar.paper-header {
  position:sticky; top:0;
  background:linear-gradient(115deg,#ffffffdb,color-mix(in srgb,var(--header-tint) 55%,#ffffffcc),#ffffffd9);
  backdrop-filter:blur(18px) saturate(115%);
  border-bottom-color:color-mix(in srgb,var(--header-tint) 75%,white);
}
.app-layout > .paper-header .nav .nav-indicator {
  background:color-mix(in srgb,var(--header-tint) 72%,white);
  border-color:color-mix(in srgb,var(--header-tint) 88%,#7c899f);
}
.app-layout > .service-footer { margin-top: clamp(72px, 8vw, 112px); }
</style>
