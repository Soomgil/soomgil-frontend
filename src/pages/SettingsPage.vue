<script setup lang="ts">
import { ref, computed, unref, onMounted, watch, watchEffect } from 'vue'
import router from '@/router'
import AppShell from '@/components/layout/AppShell.vue'
import { useAuth } from '@/composables/useAuth'
import { userApi } from '@/api/user.api'
import type { UpdateUserSettingsRequest, UserProfileVisibility } from '@/types/auth'
import { useToast } from '@/composables/useToast'
import { useLocale } from '@/i18n'

const { logout, user, fetchUser } = useAuth()
const currentUser = computed(() => unref(user))
const toast = useToast()
const { t, setLocale } = useLocale()

const loading = ref(false)
const saving = ref(false)

const settingsForm = ref({
  displayLanguage: 'ko',
  tripInviteEmailOptIn: true,
})

const languages = [
  { value: 'ko', label: '한국어' },
  { value: 'en', label: '영어' },
]

const errorMessage = ref('')
const accountLoading = ref(false)

// 프로필 공개 범위 상태
const profileVisibility = ref<UserProfileVisibility>('PUBLIC')
const updatingVisibility = ref(false)

watchEffect(() => {
  if (currentUser.value?.profileVisibility) {
    profileVisibility.value = currentUser.value.profileVisibility
  }
})

watch(
  () => settingsForm.value.displayLanguage,
  (language) => setLocale(language),
)

onMounted(async () => {
  loading.value = true
  try {
    const settings = await userApi.getSettings()
    settingsForm.value = {
      displayLanguage: settings.displayLanguage || 'ko',
      tripInviteEmailOptIn: settings.tripInviteEmailOptIn,
    }
    setLocale(settingsForm.value.displayLanguage)
  } catch {
    errorMessage.value = t('settings.loadError')
  } finally {
    loading.value = false
  }
})

async function updateProfileVisibility(newVisibility: UserProfileVisibility) {
  if (profileVisibility.value === newVisibility || updatingVisibility.value) return
  updatingVisibility.value = true
  const prev = profileVisibility.value
  profileVisibility.value = newVisibility
  try {
    if (userApi.updateMe) {
      await userApi.updateMe({ profileVisibility: newVisibility })
    }
    if (fetchUser) {
      await fetchUser()
    }
    toast.success(newVisibility === 'PUBLIC' ? t('settings.publicChanged') : t('settings.privateChanged'))
  } catch (err: any) {
    profileVisibility.value = prev
    toast.error(t('settings.visibilityError'))
  } finally {
    updatingVisibility.value = false
  }
}

async function requestAccountDeletion() {
  if (!window.confirm(t('settings.deleteConfirm'))) return
  accountLoading.value = true
  errorMessage.value = ''
  try {
    await userApi.deleteMe()
    await logout()
    toast.success(t('settings.deleteSuccess'))
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.detail || t('settings.deleteError')
  } finally {
    accountLoading.value = false
  }
}

async function saveSettings() {
  saving.value = true
  errorMessage.value = ''
  try {
    const payload: UpdateUserSettingsRequest = {
      displayLanguage: settingsForm.value.displayLanguage,
      tripInviteEmailOptIn: settingsForm.value.tripInviteEmailOptIn,
    }
    await userApi.updateSettings(payload)
    if (fetchUser) await fetchUser()
    setLocale(settingsForm.value.displayLanguage)
    toast.success(t('settings.saved'))
  } catch {
    // 에러는 인터셉터에서 처리
  } finally {
    saving.value = false
  }
}

</script>

<template>
  <AppShell paper class="preferences">
    <div class="settings-page">
      <header class="pref-heading">
        <h1>{{ t('settings.title') }}</h1>
        <p>{{ t('settings.lead') }}</p>
      </header>

      <div v-if="loading" class="settings-loading-card">
        <div class="loading-spinner-wrap">
          <span class="material-symbols-rounded animate-spin">progress_activity</span>
        </div>
        <p class="loading-text">{{ t('common.loading') }}</p>
      </div>

      <!-- 메인 2열 그리드 레이아웃 -->
      <div v-else class="settings-cards-group">
        <!-- 환경 설정 카드 -->
        <section class="pref-panel pref-panel--unified">
          <!-- 카드 헤더 (설명 및 뱃지 제거) -->
          <div class="pref-panel__head">
            <div class="pref-head-title-group">
              <div class="pref-head-icon pref-head-icon--violet">
                <span class="material-symbols-rounded" aria-hidden="true">tune</span>
              </div>
              <div>
                <h2>{{ t('settings.environment') }}</h2>
              </div>
            </div>
          </div>

          <!-- 환경 및 알림, 공개 범위 설정 항목 목록 -->
          <div class="settings-items-list">
            <!-- 1. 표시 언어 항목 -->
            <div class="settings-item-card">
              <div class="settings-item__icon-wrap">
                <span class="material-symbols-rounded" aria-hidden="true">translate</span>
              </div>
              <div class="settings-item__info">
                <span id="settings-language-label" class="settings-item__title">
                  {{ t('settings.language') }}
                </span>
                <p class="settings-item__desc">
                  {{ t('settings.languageHint') }}
                </p>
              </div>
              <div class="settings-item__control">
                <div
                  class="settings-select-wrap"
                  role="group"
                  aria-labelledby="settings-language-label"
                >
                  <button
                    v-for="language in languages"
                    :key="language.value"
                    type="button"
                    class="settings-language-btn"
                    :class="{ 'is-active': settingsForm.displayLanguage === language.value }"
                    :aria-pressed="settingsForm.displayLanguage === language.value"
                    @click="settingsForm.displayLanguage = language.value"
                  >
                    {{ language.label }}
                  </button>
                </div>
              </div>
            </div>

            <!-- 2. 프로필 공개 범위 항목 ("공개" 텍스트 적절한 설명으로 개선) -->
            <div class="settings-item-card">
              <div class="settings-item__icon-wrap">
                <span class="material-symbols-rounded" aria-hidden="true">visibility</span>
              </div>
              <div class="settings-item__info">
                <span class="settings-item__title">{{ t('settings.visibility') }} <small>{{ t('settings.instant') }}</small></span>
                <p class="settings-item__desc">
                  {{ profileVisibility === 'PUBLIC' ? t('settings.publicHint') : t('settings.privateHint') }}
                </p>
              </div>
              <div class="settings-item__control">
                <div class="visibility-segmented-control">
                  <button
                    type="button"
                    class="visibility-segment-btn"
                    :class="{ 'is-active': profileVisibility === 'PUBLIC' }"
                    :aria-pressed="profileVisibility === 'PUBLIC'"
                    :disabled="updatingVisibility"
                    @click="updateProfileVisibility('PUBLIC')"
                  >
                    <span class="material-symbols-rounded" aria-hidden="true">public</span>
                    <span>{{ t('settings.public') }}</span>
                  </button>
                  <button
                    type="button"
                    class="visibility-segment-btn"
                    :class="{ 'is-active': profileVisibility === 'PRIVATE' }"
                    :aria-pressed="profileVisibility === 'PRIVATE'"
                    :disabled="updatingVisibility"
                    @click="updateProfileVisibility('PRIVATE')"
                  >
                    <span class="material-symbols-rounded" aria-hidden="true">lock</span>
                    <span>{{ t('settings.private') }}</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- 3. 여행 초대 이메일 수신 토글 항목 -->
            <label
              class="settings-item-card settings-item-card--toggle"
            >
              <div class="settings-item__icon-wrap">
                <span class="material-symbols-rounded" aria-hidden="true">mark_email_unread</span>
              </div>
              <div class="settings-item__info">
                <strong class="settings-item__title">{{ t('settings.tripEmail') }}</strong>
                <p class="settings-item__desc">{{ t('settings.tripEmailHint') }}</p>
              </div>
              <div class="settings-item__control">
                <span class="pref-switch-control">
                  <input type="checkbox" v-model="settingsForm.tripInviteEmailOptIn" :aria-label="t('settings.tripEmail')" />
                  <span class="pref-switch-track" />
                </span>
              </div>
            </label>
          </div>

          <!-- 하단 액션 영역 -->
          <div class="settings-section settings-section--actions">
            <div class="settings-actions-status" role="status">
              <p v-if="!errorMessage">{{ t('settings.saveHint') }}</p>
              <p v-else class="settings-save-status error-status text-brand-rose">
                <span class="material-symbols-rounded" aria-hidden="true">error</span>
                <span>{{ errorMessage }}</span>
              </p>
            </div>
            <div class="settings-actions-buttons">
              <button
                class="btn primary settings-save-btn"
                type="button"
                :disabled="saving"
                @click="saveSettings"
              >{{ t('common.save') }}</button>
            </div>
          </div>
        </section>

        <!-- 2열 2행: 회원 정보 삭제 카드 (환경설정 카드 바로 아래 붙어서 표시) -->
        <section class="pref-panel pref-panel--danger">
          <div class="pref-panel__head">
            <div class="pref-head-title-group">
              <div class="pref-head-icon pref-head-icon--orange">
                <span class="material-symbols-rounded" aria-hidden="true">shield</span>
              </div>
              <div>
                <h2>{{ t('settings.account') }}</h2>
              </div>
            </div>
          </div>

          <!-- 계정 탈퇴 안내 및 액션 행 (설명 텍스트 2행 표시) -->
          <div class="settings-danger-row">
            <div class="settings-danger-bullet-list">
              <div class="danger-bullet-item">
                <span class="material-symbols-rounded bullet-icon" aria-hidden="true">cancel</span>
                <span>{{ t('settings.deleteData') }}</span>
              </div>
              <div class="danger-bullet-item">
                <span class="material-symbols-rounded bullet-icon" aria-hidden="true">cancel</span>
                <span>{{ t('settings.deleteTrips') }}</span>
              </div>
            </div>

            <div class="settings-danger-action">
              <button
                type="button"
                class="btn danger-action-btn"
                :disabled="accountLoading"
                @click="requestAccountDeletion"
              >{{ t('settings.withdraw') }}</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </AppShell>
</template>


<style scoped>
.settings-page {
  --blue:var(--action-blue); --line:#e1eaf3; --muted:var(--text-secondary);
  width:min(800px,92%); margin:0 auto; padding:var(--page-space) 0 0;
  color:#162c4a; letter-spacing:-.025em; word-break:keep-all; overflow-wrap:anywhere;
}
.settings-page :is(h1,h2,p) { margin:0 }
.preferences { background:white }
.pref-heading {
  position:relative; isolation:isolate; overflow:hidden; border-radius:23px;
  padding:26px 50% 26px var(--banner-inset); margin-bottom:var(--page-space); min-height:158px;
  display:flex; flex-direction:column; justify-content:center; background:linear-gradient(105deg,#e6f5ff 28%,#c7ecff 48%);
}
.pref-heading::before {
  content:''; position:absolute; inset:0 0 0 auto; margin-block:auto; aspect-ratio:5/2; width:min(50%,395px); z-index:-1;
  background:center / 100% auto no-repeat;
  background-image:image-set(
    url('@/assets/backgrounds/settings-1x.webp') 1x,
    url('@/assets/backgrounds/settings-2x.webp') 2x,
    url('@/assets/backgrounds/settings-3x.webp') 3x
  );
  mask-image:linear-gradient(90deg,transparent,black 8% 98%,transparent),linear-gradient(transparent,black 4% 96%,transparent);
  mask-composite:intersect;
}
.pref-heading h1 { font-size:30px; font-weight:850; line-height:1.35; letter-spacing:-.055em }
.pref-heading p { color:#385976; margin:7px 0 0; font-size:15px; line-height:1.55 }
.pref-panel,.settings-loading-card { background:white; border:1px solid var(--line); border-radius:23px }
.settings-loading-card { padding:56px; text-align:center }
.pref-head-title-group,.danger-bullet-item,.visibility-segment-btn { display:flex; align-items:center; gap:6px }
.bullet-icon,.visibility-segment-btn span:first-child { font-size:16px }
.settings-cards-group { display:grid; gap:var(--toolbar-gap); min-width:0 }
.pref-panel { padding:22px 26px }
.pref-head-title-group { gap:9px }
.pref-head-title-group h2 { font-size:20px; font-weight:800 }
.pref-head-icon,.settings-item__icon-wrap { display:grid; place-items:center; color:var(--blue) }
.pref-head-icon span { font-size:24px }
.settings-items-list { margin-top:6px }
.settings-item-card { display:grid; grid-template-columns:40px 1fr auto; align-items:center; gap:14px; padding:21px 0; border-bottom:1px solid var(--line) }
.settings-item__icon-wrap { border-radius:13px; background:#edf6ff; height:40px }
.settings-item__icon-wrap span { font-size:21px }
.settings-item__title { font-weight:750; font-size:16px }
.settings-item__title small { color:#2467aa; background:#edf6ff; border-radius:7px; padding:3px 6px; font-size:12px; white-space:nowrap }
.settings-item__desc,.settings-actions-status,.settings-danger-row { color:var(--muted); font-size:14px; line-height:1.6 }
.settings-item__info .settings-item__desc { margin-top:4px }
.settings-select-wrap,.visibility-segmented-control { display:grid; grid-template-columns:1fr 1fr; padding:4px; gap:3px; background:#eef3f8; border-radius:13px; min-width:184px }
.settings-language-btn,.visibility-segment-btn { display:flex; align-items:center; justify-content:center; padding:0 9px; min-height:36px; color:#53657b; font-size:14px; border-radius:10px; font-weight:650 }
.settings-page button { cursor:pointer }
.settings-page button:disabled { opacity:.6; cursor:wait }
.settings-page button.is-active { background:white; color:#1064c9; box-shadow:0 1px 4px #22486a1a }
.settings-item-card--toggle { cursor:pointer }
.pref-switch-control { position:relative; display:block; width:48px; height:28px }
.pref-switch-control input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer }
.pref-switch-track { display:block; border-radius:18px; padding:3px; background:#b1c0cf; pointer-events:none }
.pref-switch-track:before { content:''; display:block; width:22px; height:22px; background:white; border-radius:50%; box-shadow:0 1px 4px #172b4530 }
.pref-switch-control input:checked + .pref-switch-track { background:var(--blue) }
.pref-switch-control input:checked + .pref-switch-track:before { transform:translateX(20px) }
.pref-switch-control input:focus-visible + .pref-switch-track { outline:3px solid #80b9fa; outline-offset:3px }
@media(prefers-reduced-motion:no-preference) { .pref-switch-track:before { transition:transform .2s } }
.settings-section--actions,.settings-danger-row { display:flex; align-items:center; justify-content:space-between; gap:14px; margin-top:18px }
.settings-page .btn { padding:0 20px; min-height:44px; font-size:14px; font-weight:700; border-radius:13px; white-space:nowrap; box-shadow:none }
.settings-save-btn { background:var(--blue); color:white }
.settings-save-btn:hover { background:var(--action-blue-hover) }
.pref-panel--danger .pref-head-icon { color:#7589a2 }
.danger-bullet-item { gap:8px; margin:3px 0 }
.bullet-icon,.error-status { color:#c5495b }
.settings-page .danger-action-btn { color:#ad3044; background:#ffedf0; border:1px solid #f6cdd4 }
.settings-page .danger-action-btn:hover:not(:disabled) { background:#ffdee4 }
@media(max-width:620px) {
  .pref-heading { padding:18px 55% 18px var(--banner-inset); min-height:132px }
  .pref-heading::before { width:54% }
  .pref-heading h1 { font-size:24px }
  .pref-heading p { font-size:13px }
  .pref-panel { padding:18px 16px }
  .settings-item-card { grid-template-columns:36px 1fr; gap:10px; padding:16px 0 }
  .settings-item__icon-wrap { height:36px }
  .settings-item__control { grid-column:1/-1 }
  .settings-item-card--toggle { grid-template-columns:36px 1fr auto }
  .settings-item-card--toggle .settings-item__control { grid-column:auto }
  .settings-section--actions,.settings-danger-row { align-items:stretch; flex-direction:column }
  .settings-page .btn { width:100% }
}
</style>
