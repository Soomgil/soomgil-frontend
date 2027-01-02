<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadingState from '@/components/common/LoadingState.vue'
import ProfileImage from '@/components/common/ProfileImage.vue'
import { tripApi } from '@/api/trip.api'
import { useTripStore } from '@/stores/trip.store'
import { useAuth } from '@/composables/useAuth'
import { clearPendingInvite, readPendingInvite, savePendingInvite } from '@/utils/tripInvite'
import type { TripInvitePreview } from '@/types/trip'
import { useLocale } from '@/i18n'

type Problem = 'expired' | 'unavailable' | 'forbidden' | 'not-found' | 'error'

const route = useRoute()
const router = useRouter()
const tripStore = useTripStore()
const auth = useAuth()
const { tr } = useLocale()
const preview = ref<TripInvitePreview | null>(null)
const problem = ref<Problem | null>(null)
const joining = ref(false)
let attempt = 0

const inviteCode = computed(() => {
  const value = route.params.inviteCode
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
})
const alreadyMember = computed(() => preview.value?.availability === 'ALREADY_MEMBER')
const inviter = computed(() => preview.value?.inviterName || tr('여행 친구', 'A friend'))

const problemContent = computed(() => problem.value && ({
  expired: { title: tr('초대가 만료되었습니다', 'Invitation expired'), message: tr('방장에게 새로운 초대 링크를 요청해 주세요.', 'Ask the trip owner for a new invitation link.') },
  unavailable: { title: tr('사용할 수 없는 초대입니다', 'Invitation unavailable'), message: tr('방장이 링크를 껐거나 이미 사용된 초대예요. 새 링크를 요청해 주세요.', 'This link was turned off or already used. Ask for a new one.') },
  forbidden: { title: tr('다른 사용자에게 발급된 초대입니다', 'Invitation issued to another user'), message: tr('초대를 받은 계정으로 로그인해 주세요.', 'Log in with the account that received the invitation.') },
  'not-found': { title: tr('초대를 찾을 수 없습니다', 'Invitation not found'), message: tr('링크가 정확한지 확인하거나 방장에게 다시 요청해 주세요.', 'Check the link or ask the trip owner to send it again.') },
  error: { title: tr('초대를 불러오지 못했습니다', 'Could not load the invitation'), message: tr('잠시 후 다시 시도해 주세요.', 'Please try again later.') },
} satisfies Record<Problem, { title: string; message: string }>)[problem.value])

const period = computed(() => {
  const { startDate, endDate } = preview.value ?? {}
  if (!startDate) return ''
  const format = (date: string) => new Intl.DateTimeFormat(tr('ko-KR', 'en-US'), { month: 'short', day: 'numeric' })
    .format(new Date(`${date}T00:00:00`))
  return !endDate || endDate === startDate ? format(startDate) : `${format(startDate)} – ${format(endDate)}`
})

function classify(cause: unknown): Problem {
  const response = (cause as { response?: { status?: number; data?: { detail?: string } } })?.response
  const detail = response?.data?.detail ?? ''
  if (response?.status === 403) return 'forbidden'
  if (response?.status === 404) return 'not-found'
  if (detail.includes('expired')) return 'expired'
  if (detail.includes('pending')) return 'unavailable'
  return 'error'
}

async function load() {
  const current = ++attempt
  const code = inviteCode.value
  preview.value = null
  problem.value = null
  joining.value = false
  // 참여를 누른 뒤 로그인·가입하고 돌아온 경우에만 다시 묻지 않고 참여한다.
  const resume = auth.isAuthenticated && readPendingInvite() === code
  if (auth.isAuthenticated) clearPendingInvite()
  if (!code) { problem.value = 'not-found'; return }
  try {
    const result = await tripApi.previewInvite(code)
    if (current !== attempt) return
    if (result.availability === 'EXPIRED') problem.value = 'expired'
    else if (result.availability === 'UNAVAILABLE') problem.value = 'unavailable'
    else preview.value = result
  } catch (cause) {
    if (current === attempt) problem.value = classify(cause)
    return
  }
  if (resume && preview.value) {
    if (alreadyMember.value) openTrip()
    else await join()
  }
}

async function join() {
  const code = inviteCode.value
  if (!auth.isAuthenticated) {
    savePendingInvite(code)
    void router.push({ name: 'Login', query: { redirect: `/trip-invites/${encodeURIComponent(code)}` } })
    return
  }
  if (joining.value) return
  const current = attempt
  joining.value = true
  try {
    const trip = await tripStore.acceptInvite(code)
    if (current === attempt) await router.replace({ name: 'Route', params: { tripId: trip.id } })
  } catch (cause) {
    if (current !== attempt) return
    // 다른 탭에서 먼저 참여했으면 다시 조회해 여행으로 이어 준다.
    if ((cause as { response?: { data?: { detail?: string } } })?.response?.data?.detail?.includes('already a trip member')) await load()
    else problem.value = classify(cause)
  } finally {
    if (current === attempt) joining.value = false
  }
}

function openTrip() {
  if (preview.value?.tripId) void router.push({ name: 'Route', params: { tripId: preview.value.tripId } })
}

watch(inviteCode, load, { immediate: true })
</script>

<template>
  <div class="app-shell invite-shell">
    <main class="invite-page">
      <section class="invite-status" aria-live="polite">
        <template v-if="problemContent">
          <span class="invite-symbol material-symbols-rounded" aria-hidden="true">{{ problem === 'error' ? 'cloud_off' : 'link_off' }}</span>
          <h1>{{ problemContent.title }}</h1>
          <p class="invite-lead">{{ problemContent.message }}</p>
          <div class="invite-actions">
            <button class="dialog-button" type="button" @click="router.push({ name: auth.isAuthenticated ? 'MyTrips' : 'Landing' })">
              {{ auth.isAuthenticated ? tr('내 여행으로 이동', 'Go to My trips') : tr('숨길 둘러보기', 'Explore Soomgil') }}
            </button>
            <button v-if="problem === 'error'" class="dialog-button is-primary" type="button" data-testid="retry-invite" @click="load">{{ tr('다시 시도', 'Try again') }}</button>
          </div>
        </template>

        <div v-else-if="!preview" class="invite-loading">
          <LoadingState />
          <p>{{ tr('여행 초대를 확인하고 있어요', 'Checking your invitation') }}</p>
        </div>

        <template v-else>
          <ProfileImage class="invite-host" :src="preview.inviterProfileImageUrl" :name="inviter" />
          <h1 v-if="alreadyMember">{{ tr('이미 참여 중인 여행이에요', 'You already joined this trip') }}</h1>
          <h1 v-else><span data-no-translate>{{ inviter }}</span>{{ tr('님이 여행에 초대했어요', ' invited you to a trip') }}</h1>
          <article class="invite-trip-card">
            <strong data-no-translate>{{ preview.tripTitle }}</strong>
            <p>
              <span v-if="preview.displayDestination">{{ preview.displayDestination }}</span>
              <span v-if="period">{{ period }}</span>
              <span v-if="preview.memberCount">{{ tr(`${preview.memberCount}명 참여 중`, `${preview.memberCount} joined`) }}</span>
            </p>
          </article>
          <div class="invite-actions">
            <button v-if="alreadyMember" class="dialog-button is-primary" type="button" data-testid="open-trip" @click="openTrip">{{ tr('여행 열기', 'Open trip') }}</button>
            <button v-else class="dialog-button is-primary" type="button" data-testid="join-trip" :disabled="joining" @click="join">
              {{ joining ? tr('참여하는 중…', 'Joining…') : auth.isAuthenticated ? tr('여행 참여하기', 'Join trip') : tr('로그인하고 참여하기', 'Log in and join') }}
            </button>
          </div>
        </template>
      </section>
    </main>
  </div>
</template>

<style scoped>
.invite-shell { background:transparent; min-height:76svh; overflow:hidden }
.invite-page { display:flex; align-items:center; justify-content:center; min-height:76svh; padding:48px 20px }
.invite-status {
  box-sizing:border-box; width:100%; max-width:460px; padding:40px 36px 32px; text-align:center;
  background:#fff; border:1px solid rgb(211 228 239 / 90%); border-radius:20px; box-shadow:var(--album-shadow);
}
.invite-loading { padding:24px 0; color:#5b7083 }
.invite-loading p { margin:20px 0 0; font-size:14px }
.invite-host { width:72px; height:72px; margin:0 auto 18px; border-radius:50%; font-size:26px }
.invite-symbol { display:grid; place-items:center; width:64px; height:64px; margin:0 auto 18px; border-radius:50%; background:#eef4f9; color:#55718a; font-size:30px }
.invite-status h1 { margin:0; color:#30465a; font-family:var(--album-serif); font-size:clamp(23px, 4vw, 28px); letter-spacing:-.04em; line-height:1.35; overflow-wrap:anywhere; word-break:keep-all }
.invite-lead { margin:10px 0 0; color:#586977; font-size:14px; line-height:1.7; word-break:keep-all }
.invite-trip-card { display:grid; gap:6px; margin:24px 0 0; padding:18px 16px; border-radius:14px; background:#f3f8fc }
.invite-trip-card strong { color:#263f56; font-size:17px; line-height:1.4; overflow-wrap:anywhere }
.invite-trip-card p { display:flex; flex-wrap:wrap; justify-content:center; gap:2px 0; margin:0; color:#506275; font-size:14px; line-height:1.6 }
.invite-trip-card span + span::before { content:'·'; margin:0 7px; color:#9db0c1 }
.invite-actions { display:flex; gap:8px; margin-top:24px }
@media (max-width:480px) {
  .invite-page { padding:var(--page-space) 4% }
  .invite-status { padding:32px 20px 24px }
}
</style>
