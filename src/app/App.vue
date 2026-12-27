<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import OnboardingHeader from '@/components/layout/OnboardingHeader.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import VoteResultMapOverlay from '@/components/voting/VoteResultMapOverlay.vue'
import { useAuthStore } from '@/stores/auth.store'
import { useSwipeStore } from '@/stores/swipe.store'
import { useUiLocalizer } from '@/i18n/ui-localizer'

import { useLocale } from '@/i18n'

const { t } = useLocale()
const route = useRoute()
const farewell = ref(false)
let farewellTimer: ReturnType<typeof setTimeout> | undefined
function dismissFarewell() {
  clearTimeout(farewellTimer)
  farewell.value = false
}
function showFarewell() {
  dismissFarewell()
  if (route.path !== '/') return
  farewell.value = true
  farewellTimer = setTimeout(dismissFarewell, 3500)
}
watch(() => route.path, dismissFarewell)
onUnmounted(dismissFarewell)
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
  <AppHeader @logged-out="showFarewell" v-show="!route.meta.hideLayout && route.path !== '/' && !isPreferenceOnboarding" />
  <OnboardingHeader v-if="isPreferenceOnboarding" />
  <RouterView />
  <Transition name="farewell">
    <div v-if="farewell" class="guest-farewell" role="status">
      <img src="@/assets/backgrounds/guest-farewell.jpg" alt="" width="64" height="64" />
      {{ t('auth.farewell') }}
    </div>
  </Transition>
  <AppFooter v-if="showServiceFooter" class="service-footer" />
  <VoteResultMapOverlay />
 </div>
</template>

<style>
.guest-farewell {
  position:fixed; bottom:calc(24px + env(safe-area-inset-bottom)); left:50%; translate:-50% 0;
  display:flex; align-items:center; gap:14px; width:max-content; max-width:92vw;
  padding:8px 22px 8px 8px; border-radius:20px; color:#233852; background:white;
  box-shadow:0 6px 28px #20375724; font-weight:700; font-size:15px; pointer-events:none; z-index:1100;
}
.guest-farewell img { border-radius:14px; flex:none }
@media(prefers-reduced-motion:no-preference) {
  .farewell-enter-active,.farewell-leave-active { transition:opacity .24s ease, transform .24s ease }
  .farewell-enter-from,.farewell-leave-to { opacity:0; transform:translateY(8px) }
}
/* Header stays in normal flow so wrapped navigation reserves its real height. */
body:has(> #app) { padding-top:0; }
.app-layout { position:relative; isolation:isolate; display:flow-root; min-height:100svh; background:white; --header-tint:#ecf6ff; --header-accent:#1766ae }
.app-layout[data-page=Settings] { --header-tint:#e6f5ff; --header-accent:#14648f }
.app-layout[data-page=Search] { --header-tint:#c3f1f6; --header-accent:#086776 }
.app-layout[data-page=Home] { --header-tint:#f3f9ff; --header-accent:#1766ae }
.app-layout[data-page=Swipe] { --header-tint:#f3faf6; --header-accent:#286947 }
.app-layout[data-page=Community] { --header-tint:#f4f7fc; --header-accent:#425b99 }
.app-layout[data-page=MyTrips] { --header-tint:#fcf8f3; --header-accent:#85512b }
.app-layout[data-page=Login] { --header-tint:#d9efff }
.app-layout[data-page=Register] { --header-tint:#e3dbff }
.app-layout[data-page=ResetPassword] { --header-tint:#cef5e5 }
.app-layout:has([data-mypage-hero][data-type=DEFAULT]) { --header-tint:#e7dffd; --header-accent:#67469c }
.app-layout:has([data-mypage-hero][data-type=REST]) { --header-tint:#e0f0ff; --header-accent:#216499 }
.app-layout:has([data-mypage-hero][data-type=SNAP]) { --header-tint:#ffebdc; --header-accent:#944625 }
.app-layout:has([data-mypage-hero][data-type=TREK]) { --header-tint:#e9f7e0; --header-accent:#42662c }
.app-layout:has([data-mypage-hero][data-type=BITE]) { --header-tint:#ffe8ea; --header-accent:#9d425a }
.app-layout > .topbar.paper-header {
  position:sticky; top:0;
  background:linear-gradient(115deg,#ffffffdb,color-mix(in srgb,var(--header-tint) 55%,#ffffffcc),#ffffffd9);
  backdrop-filter:blur(18px) saturate(115%);
  border-bottom-color:color-mix(in srgb,var(--header-tint) 75%,white);
}
.app-layout:is([data-page=Home],[data-page=Swipe],[data-page=Community],[data-page=MyTrips],[data-page=MyPage],[data-page=UserProfile]) > .topbar.paper-header {
  background:var(--header-tint);
  transition:background-color .25s ease;
}
.app-layout:is([data-page=Home],[data-page=Swipe],[data-page=Community],[data-page=MyTrips],[data-page=MyPage],[data-page=UserProfile]) > .topbar.paper-header.header-scrolled { background:#fff }
.app-layout > .paper-header .nav .nav-indicator {
  background:color-mix(in srgb,var(--header-tint) 72%,white);
  border-color:color-mix(in srgb,var(--header-tint) 88%,#7c899f);
}
.app-layout > .service-footer { margin-top: clamp(72px, 8vw, 112px); }
</style>
