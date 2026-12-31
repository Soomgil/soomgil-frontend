<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import type { OAuthProvider } from '@/types/auth'
import { useLocale } from '@/i18n'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { tr } = useLocale()

const status = ref<'processing' | 'error'>('processing')
const errorMessage = ref('')

const VALID_PROVIDERS: OAuthProvider[] = ['kakao', 'google']

onMounted(async () => {
  const providerRaw = String(route.params.provider || '').toLowerCase()
  const code = route.query.code as string | undefined
  const state = route.query.state as string | undefined

  // 1. provider 검증
  if (!VALID_PROVIDERS.includes(providerRaw as OAuthProvider)) {
    status.value = 'error'
    errorMessage.value = `${tr('지원하지 않는 OAuth 제공자입니다', 'Unsupported OAuth provider')}: ${providerRaw}`
    return
  }

  // 2. code/state 존재 확인 (Kakao/Google이 error=access_denied 등으로 돌려줄 수도)
  const errorParam = route.query.error as string | undefined
  if (errorParam) {
    status.value = 'error'
    errorMessage.value = `${tr('제공자에서 로그인이 거부되었습니다', 'Login was declined by the provider')}: ${errorParam}`
    return
  }
  if (!code || !state) {
    status.value = 'error'
    errorMessage.value = tr('로그인 정보를 확인할 수 없어요. 로그인 화면에서 다시 시도해 주세요.', 'Please return to the login page and try again.')
    return
  }

  // 3. 백엔드 콜백 처리 (store에서 state CSRF 검증까지 수행)
  try {
    const next = await auth.completeOAuthLogin(providerRaw as OAuthProvider, code, state)
    await router.replace(next || '/home')
  } catch (e: unknown) {
    status.value = 'error'
    errorMessage.value =
      e instanceof Error ? e.message : tr('OAuth 로그인 중 오류가 발생했습니다.', 'An error occurred during OAuth login.')
    console.error('[OAuthCallback] failed:', e)
  }
})
</script>

<template>
  <div class="app-shell">
    <main class="arrival-page">
      <section class="arrival-card">
        <img class="travel-print" src="@/assets/backgrounds/arrival-oauth.jpg" alt="">
        <div class="arrival-form">
          <!-- 처리 중 -->
          <div v-if="status === 'processing'" class="oauth-callback-state">
            <div class="oauth-spinner" :aria-label="tr('로그인 처리 중', 'Processing login')"></div>
            <h1>{{ tr('로그인 처리 중...', 'Processing login...') }}</h1>
            <p class="small muted">{{ tr('잠시만 기다려주세요.', 'Please wait a moment.') }}</p>
          </div>

          <!-- 실패 -->
          <div v-else class="oauth-callback-state">
            <h1>{{ tr('로그인 실패', 'Login failed') }}</h1>
            <p class="small" style="color:#9a3548; margin-bottom:16px; font-size:15px; line-height:1.6; word-break:keep-all;">{{ errorMessage }}</p>
            <button class="btn primary auth-main-action" type="button" @click="router.push('/login')">
              <span class="material-symbols-rounded">login</span>{{ tr('로그인 페이지로', 'Go to login') }}
            </button>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.oauth-callback-state {
  text-align: center;
  padding: 0;
}

.oauth-spinner {
  width: 36px;
  height: 36px;
  border: 3px solid var(--line);
  border-top-color: var(--violet);
  border-radius: 50%;
  margin: 0 auto;
  animation: oauth-spin 0.8s linear infinite;
}
@keyframes oauth-spin {
  to { transform: rotate(360deg); }
}

</style>
<style scoped src="@/styles/arrival.css"></style>
