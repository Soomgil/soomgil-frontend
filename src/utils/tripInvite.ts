import type { TripInvite } from '@/types/trip'

const PENDING_KEY = 'soomgil:pending-trip-invite'
const PENDING_LIFETIME_MS = 24 * 60 * 60 * 1000

/** 참여를 누른 초대를 로그인·가입·이메일 인증이 끝날 때까지 기억한다. */
export function savePendingInvite(code: string) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify({ code, savedAt: Date.now() })) }
  catch { /* 저장이 막혀 있으면 가입 후 초대 링크를 다시 열면 된다. */ }
}

export function readPendingInvite(): string | null {
  try {
    const stored = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as { code?: unknown; savedAt?: unknown } | null
    if (typeof stored?.code === 'string' && typeof stored.savedAt === 'number'
      && Date.now() - stored.savedAt < PENDING_LIFETIME_MS) return stored.code
  } catch { /* 손상된 값은 없는 것으로 본다. */ }
  return null
}

export function clearPendingInvite() {
  try { localStorage.removeItem(PENDING_KEY) } catch { /* 하루가 지나면 무시된다. */ }
}

/** 여러 명에게 보낼 수 있는 링크 초대만 고른다. 특정인에게 보낸 초대는 제외한다. */
export function findShareableInvite(invites: TripInvite[]) {
  return invites.find(invite => invite.status === 'PENDING' && !invite.inviteeUserId
    && Boolean(invite.inviteCode?.trim()) && (!invite.expiresAt || Date.parse(invite.expiresAt) > Date.now()))
}
