<script setup lang="ts">
import ProfileImage from '@/components/common/ProfileImage.vue'
import { formatUiText } from '@/i18n/ui-localizer'
import { onMounted, onUnmounted, ref, watch, computed } from 'vue'
import LegalRegionCombobox from '@/components/trip/LegalRegionCombobox.vue'
import TripPeriodPicker from './TripPeriodPicker.vue'
import { useTripStore } from '@/stores/trip.store'
import { tripApi } from '@/api/trip.api'
import { findShareableInvite } from '@/utils/tripInvite'
import type { LegalRegion } from '@/types/geo'
import type { TripStatus, TripSummary, TripDetail, TripDetailMember, TripInvite, TripMember } from '@/types/trip'

const props = defineProps<{
  open: boolean
  trip: TripSummary | TripDetail | null
  defaultTab?: 'tab-settings' | 'tab-members'
}>()

const emit = defineEmits<{
  close: []
  deleted: [tripId: string]
  saved: [tripId: string, settings: { startDate: string | null; endDate: string | null }]
}>()

const tripStore = useTripStore()
const activeTab = ref<'tab-settings' | 'tab-members'>('tab-settings')

// Settings Tab State
const title = ref('')
const displayDestination = ref('')
const initialDisplayDestination = ref('')
const selectedRegion = ref<LegalRegion | null>(null)
const regionSelectionChanged = ref(false)
const status = ref<Exclude<TripStatus, 'DELETED'>>('ACTIVE')
const editStartDate = ref('')
const editEndDate = ref('')
const dateDialogOpen = ref(false)
const settingsBody = ref<HTMLElement>()
watch(activeTab, () => {
  dateDialogOpen.value = false
  confirmingDelete.value = false
  if (settingsBody.value) settingsBody.value.scrollTop = 0
})
function applyDateRange(start:string,end:string) { editStartDate.value=start;editEndDate.value=end }
const error = ref('')
const confirmingDelete = ref(false)

// Invite Tab State
const inviteLink = ref('')
const activeInvite = ref<TripInvite | null>(null)
const inviteTurnedOff = ref(false)
const inviteExpiry = computed(() => activeInvite.value?.expiresAt
  ? new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(activeInvite.value.expiresAt))
  : '')
const inviteLoading = ref(false)
const inviteError = ref('')
const inviteCopied = ref(false)
const canShare = typeof navigator.share === 'function'
let inviteCopiedTimer: number | null = null
let inviteTripId: string | null = null
let inviteRequest = 0

const editDayCount = computed(() => {
  if (editStartDate.value && editEndDate.value) {
    const s = new Date(editStartDate.value)
    const e = new Date(editEndDate.value)
    const diff = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1
    return diff > 0 ? diff : 1
  }
  return 1
})

watch(
  () => [props.open, props.trip, props.defaultTab] as const,
  ([open, trip, defaultTab]) => {
    if (!open) {
      dateDialogOpen.value = false
      inviteRequest++
      inviteLoading.value = false
      inviteLink.value = ''
      inviteTurnedOff.value = false
      inviteCopied.value = false
      inviteTripId = null
      return
    }
    
    activeTab.value = defaultTab || 'tab-settings'
    
    if (!trip) return

    if (inviteTripId !== trip.id) {
      dateDialogOpen.value = false
      inviteRequest++
      inviteLoading.value = false
      inviteTripId = trip.id
      inviteTurnedOff.value = false
      inviteLink.value = ''
      inviteCopied.value = false
      inviteError.value = ''
    }
    
    title.value = trip.title
    displayDestination.value = trip.displayDestination ?? ''
    initialDisplayDestination.value = displayDestination.value
    selectedRegion.value = null
    regionSelectionChanged.value = false
    status.value = trip.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE'
    
    if (trip.startDate) {
      editStartDate.value = trip.startDate.slice(0, 10)
    } else {
      editStartDate.value = ''
    }
    if (trip.endDate) {
      editEndDate.value = trip.endDate.slice(0, 10)
    } else {
      editEndDate.value = ''
    }
    
    error.value = ''
    confirmingDelete.value = false

    // Fetch invite link if owner
    if (trip.myRole === 'OWNER' && !inviteTurnedOff.value) {
      fetchInviteLink(trip.id)
    }
  },
  { immediate: true },
)

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  },
  { immediate: true },
)

async function fetchInviteLink(tripId: string) {
  if (inviteLink.value || inviteLoading.value) return
  const request = ++inviteRequest
  inviteLoading.value = true
  inviteError.value = ''
  try {
    const invites = await tripApi.getInvites(tripId)
    if (request !== inviteRequest) return
    const invite = findShareableInvite(invites) ?? await tripApi.createInvite(tripId)
    if (request !== inviteRequest) return
    inviteLink.value = resolveInviteUrl(invite)
    activeInvite.value = invite
    inviteTurnedOff.value = false
  } catch {
    if (request === inviteRequest) inviteError.value = '초대 링크를 준비하지 못했습니다.'
  } finally {
    if (request === inviteRequest) inviteLoading.value = false
  }
}

/** 이미 퍼진 링크로 더 참여하지 못하게 한다. 기존 멤버는 그대로 남는다. */
async function turnOffInvite() {
  if (!props.trip || !activeInvite.value || inviteLoading.value) return
  const request = ++inviteRequest
  inviteLoading.value = true
  inviteError.value = ''
  try {
    await tripApi.revokeInvite(props.trip.id, activeInvite.value.id)
    if (request !== inviteRequest) return
    inviteLink.value = ''
    activeInvite.value = null
    inviteTurnedOff.value = true
  } catch {
    if (request === inviteRequest) inviteError.value = '초대 링크를 끄지 못했습니다. 잠시 후 다시 시도해 주세요.'
  } finally {
    if (request === inviteRequest) inviteLoading.value = false
  }
}

function resolveInviteUrl(invite: { inviteUrl: string | null; inviteCode: string }) {
  if (!invite.inviteCode?.trim()) throw new Error('Missing invite code')
  if (invite.inviteUrl) return invite.inviteUrl
  const code = encodeURIComponent(invite.inviteCode)
  return new URL(`/trip-invites/${code}`, window.location.origin).toString()
}

async function copyInviteLink() {
  if (!inviteLink.value) return
  try {
    await navigator.clipboard.writeText(inviteLink.value)
    inviteError.value = ''
    inviteCopied.value = true
    if (inviteCopiedTimer) window.clearTimeout(inviteCopiedTimer)
    inviteCopiedTimer = window.setTimeout(() => {
      inviteCopied.value = false
      inviteCopiedTimer = null
    }, 2000)
  } catch {
    inviteError.value = '초대 링크를 복사하지 못했습니다.'
  }
}

async function shareInviteLink() {
  if (!inviteLink.value) return
  if (navigator.share) {
    try {
      await navigator.share({
        title: props.trip ? `${props.trip.title} 초대` : '여행 초대',
        text: '숨길 여행에 함께 참여해 주세요.',
        url: inviteLink.value,
      })
      inviteError.value = ''
      return
    } catch (error) {
      if ((error as DOMException)?.name === 'AbortError') return
    }
  }
  await copyInviteLink()
}

function close() {
  if (!tripStore.mutating) emit('close')
}

function handleKeydown(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape') {
    if (dateDialogOpen.value) dateDialogOpen.value = false
    else close()
  }
}

function handleRegionSelect(region: LegalRegion | null) {
  selectedRegion.value = region
  regionSelectionChanged.value = true
}

async function save() {
  if (!props.trip) return
  const trimmedTitle = title.value.trim()
  if (!trimmedTitle) {
    error.value = '여행 이름을 입력해 주세요.'
    return
  }

  if (editEndDate.value && !editStartDate.value) {
    error.value = '시작 날짜를 먼저 선택해 주세요.'
    return
  }

  const effectiveStartDate = editStartDate.value || null
  const effectiveEndDate = editStartDate.value ? (editEndDate.value || editStartDate.value) : null

  if (effectiveStartDate && effectiveEndDate && new Date(effectiveEndDate) < new Date(effectiveStartDate)) {
    error.value = '종료 날짜는 시작 날짜 이후로 선택해 주세요.'
    return
  }

  error.value = ''
  try {
    const trimmedDestination = displayDestination.value.trim()
    const regionCodesChanged = Boolean(selectedRegion.value)
      || (regionSelectionChanged.value && trimmedDestination !== initialDisplayDestination.value.trim())
    
    await tripStore.updateTrip(props.trip.id, {
      title: trimmedTitle,
      displayDestination: trimmedDestination,
      ...(regionCodesChanged
        ? { legalRegionCodes: selectedRegion.value ? [selectedRegion.value.code] : [] }
        : {}),
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      ...(isOwner.value ? { status: status.value } : {}),
    })

    emit('saved', props.trip.id, {
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
    })
    emit('close')
  } catch {
    error.value = '여행 설정을 저장하지 못했습니다.'
  }
}

async function deleteTrip() {
  if (!props.trip) return
  error.value = ''
  try {
    await tripStore.deleteTrip(props.trip.id)
    emit('deleted', props.trip.id)
    emit('close')
  } catch {
    error.value = '여행을 삭제하지 못했습니다.'
  }
}

interface DisplayMember {
  id: string
  userId: string
  displayName: string
  profileImageUrl: string | null
  role: 'OWNER' | 'MEMBER'
}

function toDisplayMember(member: TripDetailMember | TripMember): DisplayMember | null {
  if ('user' in member) {
    if (!member.user?.id) return null
    return {
      id: member.id,
      userId: member.user.id,
      displayName: member.user.displayName || '알 수 없음',
      profileImageUrl: member.user.profileImageUrl ?? null,
      role: member.accessRole ?? member.role,
    }
  }

  if (!member.userId) return null
  return {
    id: member.id,
    userId: member.userId,
    displayName: member.displayName || '알 수 없음',
    profileImageUrl: member.profileImageUrl ?? null,
    role: member.role,
  }
}

const fetchedMembers = ref<TripDetailMember[] | null>(null)
const membersLoading = ref(false)
const membersError = ref('')
let membersRequest = 0
async function loadMembers() {
  const id = props.trip?.id
  if (!id) return
  const request = ++membersRequest
  membersLoading.value = true
  membersError.value = ''
  try {
    const members = await tripApi.getMembers(id)
    if (request === membersRequest) fetchedMembers.value = members
  } catch {
    if (request === membersRequest) membersError.value = '참여 중인 멤버를 불러오지 못했습니다.'
  } finally {
    if (request === membersRequest) membersLoading.value = false
  }
}
watch(() => [props.open, props.trip?.id, activeTab.value] as const, ([open, , tab]) => {
  membersRequest++
  fetchedMembers.value = null
  membersLoading.value = false
  membersError.value = ''
  if (open && tab === 'tab-members' && !(props.trip && 'members' in props.trip)) void loadMembers()
}, { immediate: true })

const membersList = computed<DisplayMember[]>(() => {
  if (!props.trip) return []
  return ((fetchedMembers.value ?? (props.trip as TripDetail | (TripSummary & { members?: TripMember[] })).members ?? []) as Array<TripDetailMember | TripMember>)
    .filter((member) => member.status === 'ACTIVE')
    .map(toDisplayMember)
    .filter((member): member is DisplayMember => Boolean(member))
})

const isOwner = computed(() => props.trip?.myRole === 'OWNER')

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => {
  inviteRequest++
  document.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
  if (inviteCopiedTimer) window.clearTimeout(inviteCopiedTimer)
})
</script>

<template>
  <div
    class="modal-overlay trip-settings-overlay"
    :class="{ show: open, 'is-open': open }"
    :aria-hidden="!open"
    @click.self="close"
  >
    <div class="trip-settings-card" role="dialog" aria-modal="true" aria-labelledby="trip-settings-title">
      <header class="dialog-head">
        <h3 id="trip-settings-title" class="dialog-title">여행 관리</h3>
        <button class="dialog-close" type="button" aria-label="닫기" :disabled="tripStore.mutating" @click="close">
          <span class="material-symbols-rounded" aria-hidden="true">close</span>
        </button>
      </header>

      <div class="settings-tabs">
        <button :class="{ active: activeTab === 'tab-settings' }" :aria-pressed="activeTab === 'tab-settings'" data-tab="tab-settings" type="button" @click="activeTab = 'tab-settings'">여행 정보</button>
        <button :class="{ active: activeTab === 'tab-members' }" :aria-pressed="activeTab === 'tab-members'" data-tab="tab-members" type="button" @click="activeTab = 'tab-members'">멤버</button>
      </div>

      <div ref="settingsBody" class="settings-body">
        <form v-show="activeTab === 'tab-settings'" id="trip-settings-form" class="settings-form" @submit.prevent="save">
          <label class="settings-field">
            <span>여행 이름</span>
            <input v-model="title" class="field" type="text" name="title" maxlength="160" required>
          </label>
          <div class="settings-field">
            <label for="trip-settings-destination">여행 지역</label>
            <LegalRegionCombobox
              id="trip-settings-destination"
              v-model="displayDestination"
              name="displayDestination"
              @select="handleRegionSelect"
            />
          </div>
          <div class="settings-field">
            <span>여행 기간</span>
            <TripPeriodPicker v-model:expanded="dateDialogOpen" :start="editStartDate" :end="editEndDate"
              :days="editDayCount" test-id="trip-period-card" calendar-id="settings-period-calendar"
              @apply="applyDateRange" />
          </div>
          <p v-if="confirmingDelete" class="settings-notice is-danger" role="alert">여행을 삭제할까요? 삭제하면 되돌릴 수 없어요.</p>
          <button v-else-if="isOwner" class="dialog-text-button is-danger settings-delete" type="button" data-testid="delete-open" @click="confirmingDelete = true">여행 삭제</button>
          <p v-if="error" class="settings-notice is-danger" role="alert">{{ error }}</p>
        </form>

        <div v-show="activeTab === 'tab-members'" class="settings-members">
          <section v-if="isOwner" aria-labelledby="invite-share-title">
            <h4 id="invite-share-title">초대 링크</h4>
            <p v-if="inviteTurnedOff" class="settings-notice" role="status">초대 링크를 껐어요.</p>
            <template v-else>
              <input
                class="field invite-url"
                type="text"
                readonly
                :value="inviteLink"
                :placeholder="inviteLoading ? '초대 링크 생성 중...' : '초대 링크 준비 중'"
                aria-label="초대 링크"
                @focus="($event.target as HTMLInputElement).select()"
              >
              <div v-if="activeInvite" class="invite-meta">
                <span v-if="inviteExpiry">{{ formatUiText('{0}까지 사용 가능', 'Valid until {0}', [inviteExpiry]) }}</span>
                <button class="dialog-text-button is-danger" type="button" data-testid="turn-off-invite" :disabled="inviteLoading" @click="turnOffInvite">링크 끄기</button>
              </div>
            </template>
            <p v-if="inviteError" class="settings-notice is-danger" role="alert">{{ inviteError }}</p>
          </section>

          <section aria-labelledby="member-list-title">
            <h4 id="member-list-title">멤버 <span v-if="!membersLoading && !membersError">{{ formatUiText("{0}명", "{0} people", [membersList.length]) }}</span></h4>
            <p v-if="membersLoading" class="settings-notice" role="status">멤버를 불러오는 중…</p>
            <p v-else-if="membersError" class="settings-notice is-danger" role="alert">{{ membersError }} <button class="dialog-text-button" type="button" @click="loadMembers">다시 시도</button></p>
            <p v-else-if="!membersList.length" class="settings-notice">참여 중인 멤버가 없습니다.</p>
            <ul v-else class="member-rows">
              <li v-for="member in membersList" :key="member.id" class="member-row">
                <span class="member-photo"><ProfileImage :src="member.profileImageUrl" :name="member.displayName" :alt="`${member.displayName} 프로필 사진`" /></span>
                <strong data-no-translate :title="member.displayName">{{ member.displayName }}</strong>
                <span v-if="member.role === 'OWNER'" class="member-owner">방장</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <footer v-if="activeTab === 'tab-settings' && confirmingDelete" class="dialog-actions">
        <button class="dialog-button" type="button" :disabled="tripStore.mutating" @click="confirmingDelete = false">취소</button>
        <button class="dialog-button is-danger" type="button" data-testid="delete-confirm" :disabled="tripStore.mutating" @click="deleteTrip">
          {{ tripStore.mutating ? '삭제 중...' : '삭제하기' }}
        </button>
      </footer>
      <footer v-else-if="activeTab === 'tab-settings'" class="dialog-actions">
        <button class="dialog-button" type="button" :disabled="tripStore.mutating" @click="close">취소</button>
        <button class="dialog-button is-primary" type="submit" form="trip-settings-form" data-testid="settings-save" :disabled="tripStore.mutating">
          {{ tripStore.mutating ? '저장 중...' : '저장' }}
        </button>
      </footer>
      <footer v-else-if="isOwner && trip" class="dialog-actions">
        <button v-if="inviteTurnedOff" class="dialog-button is-primary" type="button" data-testid="new-invite" :disabled="inviteLoading" @click="fetchInviteLink(trip.id)">새 링크 만들기</button>
        <button v-else-if="inviteError && !inviteLink" class="dialog-button is-primary" type="button" :disabled="inviteLoading" @click="fetchInviteLink(trip.id)">다시 시도</button>
        <template v-else>
          <button v-if="canShare" class="dialog-button" type="button" :disabled="inviteLoading || !inviteLink" @click="shareInviteLink">공유</button>
          <button class="dialog-button is-primary" type="button" data-testid="copy-invite" :disabled="inviteLoading || !inviteLink" @click="copyInviteLink">
            {{ inviteCopied ? '복사했어요' : '링크 복사' }}
          </button>
        </template>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.trip-settings-overlay {
  --ink:#182f45; --muted:#506275; --line:#dbe4ed;
  position:fixed; inset:0; z-index:30000; display:flex; align-items:center; justify-content:center; box-sizing:border-box;
  padding:16px; background:#23354b61; backdrop-filter:blur(7px); opacity:0; pointer-events:none; transition:opacity .2s ease;
}
.trip-settings-overlay.is-open { opacity:1; pointer-events:auto }
/* 탭을 바꿔도 제목·탭·아래 버튼이 움직이지 않게 높이를 고정한다. */
.trip-settings-card {
  display:flex; flex-direction:column; box-sizing:border-box; width:min(100%,480px); height:min(600px,calc(100dvh - 32px));
  overflow:hidden; border-radius:var(--dialog-radius); background:#fff; box-shadow:var(--dialog-shadow); color:var(--ink);
}
.settings-tabs { display:grid; grid-template-columns:1fr 1fr; flex:none; margin:0 var(--dialog-space); border-bottom:1px solid var(--line) }
.settings-tabs button { height:44px; margin-bottom:-1px; padding:0; border:0; border-bottom:2px solid transparent; background:none; color:var(--muted); font:inherit; font-size:15px; font-weight:600; cursor:pointer }
.settings-tabs button:hover { color:var(--ink) }
.settings-tabs button.active { border-color:var(--action-blue); color:var(--action-blue); font-weight:700 }
.settings-tabs button:focus-visible { outline:3px solid #82baff; outline-offset:-3px; border-radius:6px }
.settings-body { flex:1; min-height:0; padding:20px var(--dialog-space) 4px; overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:#cadced transparent }
.settings-form,.settings-field,.settings-members { display:grid; grid-template-columns:minmax(0,1fr) }
.settings-form { gap:20px; margin:0 }
.settings-field { gap:8px }
.settings-field > :is(span,label),.settings-members h4 { margin:0; color:var(--ink); font-size:14px; font-weight:700; line-height:1.4 }
.trip-settings-card :deep(.field) {
  box-sizing:border-box; width:100%; min-width:0; height:var(--dialog-control); min-height:0; margin:0; padding:0 14px;
  border:1px solid var(--line); border-radius:var(--dialog-control-radius); background:#fff; box-shadow:none; color:var(--ink); font-size:15px; font-weight:500;
}
.trip-settings-card :deep(.legal-region-input-wrap .field) { padding-right:42px }
.trip-settings-card :deep(.field:focus) { border-color:#75aff1; outline:3px solid #e6f1ff }
.trip-settings-card :deep(.trip-period-card) { border-color:var(--line) }
.settings-delete { justify-self:start; margin-top:-8px }
.settings-notice { margin:0; color:var(--muted); font-size:14px; line-height:1.6; word-break:keep-all }
.settings-notice.is-danger { color:#a92f43 }
.settings-members { gap:24px }
.settings-members h4 span { margin-left:2px; color:var(--muted); font-weight:600 }
.settings-members section { display:grid; grid-template-columns:minmax(0,1fr); gap:8px }
.trip-settings-card .invite-url { background:#f6f9fc; text-overflow:ellipsis }
.invite-meta { display:flex; align-items:center; min-height:40px; margin-top:-4px; color:var(--muted); font-size:14px }
.invite-meta button { margin-left:auto }
.member-rows { margin:0; padding:0; list-style:none }
.member-row { display:flex; align-items:center; gap:12px; height:56px }
.member-photo { flex:none; width:40px; height:40px; overflow:hidden; border-radius:50% }
.member-row strong { flex:1; min-width:0; overflow:hidden; font-size:15px; font-weight:600; text-overflow:ellipsis; white-space:nowrap }
.member-owner { flex:none; color:var(--muted); font-size:14px }
@media(max-width:480px) { .trip-settings-card :deep(.field) { font-size:16px } }
</style>
