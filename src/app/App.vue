<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import GuestQuizPrompt from '@/components/home/GuestQuizPrompt.vue'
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
const enteringService = ref(false)
const entryRoutes = new Set(['/', '/login', '/register', '/onboarding/preferences'])
watch(() => route.path, (to, from) => {
  enteringService.value = entryRoutes.has(from) && !entryRoutes.has(to) && !route.meta.hideLayout
})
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
 <div class="app-layout" :class="{ 'service-entry': enteringService }" :data-page="route.name">
  <AppHeader @logged-out="showFarewell" v-show="!route.meta.hideLayout && route.path !== '/' && !isPreferenceOnboarding" />
  <OnboardingHeader v-if="isPreferenceOnboarding" />
  <RouterView />
  <GuestQuizPrompt />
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
.app-layout[data-page=Home] { --header-tint:#edf3f8; --header-accent:#245577 }
.app-layout[data-page=MyTrips] { --cover-paper:#efdecd; --header-accent:#70472e }
.app-layout[data-page=Swipe] { --cover-paper:#e1e6d4; --header-accent:#345744 }
.app-layout[data-page=Community] { --cover-paper:#dae5ed; --header-accent:#284d69 }
.app-layout[data-page=Search] { --cover-paper:#dde7ec; --header-accent:#305761 }
.app-layout:has(.album-cover) { --header-tint:color-mix(in srgb,var(--cover-paper) 42%,white) }
.app-layout[data-page=Login] { --header-tint:#f5e9dd; --header-accent:#704c34 }
.app-layout[data-page=Register] { --header-tint:#e4ede8; --header-accent:#36594f }
.app-layout[data-page=ResetPassword] { --header-tint:#e0ecf3; --header-accent:#285570 }
.app-layout[data-page=VerifyEmail] { --header-tint:#f1e9df; --header-accent:#674c37 }
.app-layout[data-page=OAuthCallback] { --header-tint:#dfe8ee; --header-accent:#294b62 }
.app-layout[data-page=TripInviteAccept] { --header-tint:#e4eeed; --header-accent:#315e60 }
.app-layout[data-page=NotFound] { --header-tint:#ececef; --header-accent:#414f60 }
.app-layout:has([data-mypage-hero][data-type=DEFAULT]) { --profile-header:#f1eff5; --header-tint:#e7dffd; --header-accent:#67469c }
.app-layout:has([data-mypage-hero][data-type=REST]) { --profile-header:#edf2f4; --header-tint:#e0f0ff; --header-accent:#216499 }
.app-layout:has([data-mypage-hero][data-type=SNAP]) { --profile-header:#f7f0ea; --header-tint:#ffebdc; --header-accent:#944625 }
.app-layout:has([data-mypage-hero][data-type=TREK]) { --profile-header:#ebf0ed; --header-tint:#e9f7e0; --header-accent:#42662c }
.app-layout:has([data-mypage-hero][data-type=BITE]) { --profile-header:#f5efea; --header-tint:#ffe8ea; --header-accent:#9d425a }
.app-layout > .topbar.paper-header {
  --nav-ink:var(--header-accent,#245577);
  position:sticky; top:0;
  background:color-mix(in srgb,var(--header-tint) 72%,white);
  border-bottom:1px solid color-mix(in srgb,var(--nav-ink) 14%,white);
  box-shadow:none;
}
.app-layout > .topbar.paper-header:not(.route-workspace-header) {
  padding-inline:calc((100% - var(--page-width)) / 2);
}
.app-layout:is([data-page=Login],[data-page=Register],[data-page=ResetPassword],[data-page=VerifyEmail],[data-page=OAuthCallback],[data-page=TripInviteAccept],[data-page=NotFound]) > .topbar.paper-header {
  background:linear-gradient(165deg,var(--header-tint),color-mix(in srgb,var(--header-tint) 30%,white));
}
.app-layout:has([data-mypage-hero]) > .topbar.paper-header {
  background-color:var(--profile-header, #f1eff5);
  background-image:linear-gradient(to bottom, rgb(255 255 255 / 72%), transparent);
  border-bottom-color:color-mix(in srgb,var(--profile-header, #f1eff5) 92%,#344653);
}
.app-layout > .paper-header .nav a { color:#495661 }
@media(max-width:840px) {
  .app-layout:is([data-page=Login],[data-page=Register],[data-page=ResetPassword],[data-page=VerifyEmail],[data-page=OAuthCallback]) > .topbar.paper-header {
    min-height:64px;
    padding-block:10px;
  }
  .app-layout:is([data-page=Login],[data-page=Register],[data-page=ResetPassword],[data-page=VerifyEmail],[data-page=OAuthCallback]) > .paper-header .nav,
  .app-layout[data-page=Login] > .paper-header .header-actions > .btn.ghost,
  .app-layout[data-page=Register] > .paper-header .header-actions > .btn.primary { display:none }
}
.app-layout > .paper-header .nav a:is(.active,:hover,:focus-visible) { color:var(--nav-ink) }
@media(prefers-reduced-motion:no-preference) {
  .app-layout > .topbar.paper-header { transition:background-color .36s ease,border-color .36s ease }
}
.app-layout > .paper-header .header-actions .inbox-trigger { color:#293f4e; background:transparent }
.app-layout > .paper-header .header-actions .inbox-trigger:hover { background:#f2f5f7 }
.app-layout > .paper-header .nav .nav-indicator {
  background:color-mix(in srgb,var(--nav-ink) 18%,var(--header-tint));
  border:1px solid color-mix(in srgb,var(--nav-ink) 12%,transparent);
  border-radius:999px; box-shadow:none;
}
.app-layout > .paper-header .nav a {
  position:relative; z-index:1; border-radius:999px;
}
.app-layout > .paper-header .nav a.active {
  background:transparent;
  font-weight:700;
}
.app-layout > .paper-header .nav a:focus-visible {
  outline:2px solid var(--nav-ink); outline-offset:-2px;
}
.app-layout:has(> .service-footer) > .min-h-screen { min-height:0 }
.app-layout > .service-footer { margin-top:var(--footer-space); }
@media(prefers-reduced-motion:no-preference) {
  .service-entry { animation:service-develop .55s ease-out }
  @keyframes service-develop { from { opacity:.3 } to { opacity:1 } }
}

@media(max-width:360px) {
  .app-layout:is([data-page=ResetPassword],[data-page=VerifyEmail],[data-page=OAuthCallback],[data-page=NotFound]) > .paper-header .header-actions > .btn.primary { display:none }
}
</style>
