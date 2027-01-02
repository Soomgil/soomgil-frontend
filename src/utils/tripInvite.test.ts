import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPendingInvite, findShareableInvite, readPendingInvite, savePendingInvite } from './tripInvite'
import type { TripInvite } from '@/types/trip'

const invite = (over: Partial<TripInvite>): TripInvite => ({
  id: 'i', tripId: 't', inviteCode: 'CODE', inviteUrl: null, inviteeUserId: null,
  status: 'PENDING', expiresAt: null, createdAt: '2026-01-01T00:00:00Z', ...over,
})

describe('여행 초대 보관', () => {
  beforeEach(() => { vi.useRealTimers(); localStorage.clear() })

  it('가입하는 동안 초대를 기억하고 하루가 지나면 잊는다', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') })
    savePendingInvite('JOIN-ME')
    expect(readPendingInvite()).toBe('JOIN-ME')
    vi.setSystemTime(new Date('2026-01-02T00:00:01Z'))
    expect(readPendingInvite()).toBeNull()
  })

  it('지운 초대와 손상된 값을 무시한다', () => {
    savePendingInvite('JOIN-ME')
    clearPendingInvite()
    expect(readPendingInvite()).toBeNull()
    localStorage.setItem('soomgil:pending-trip-invite', '{broken')
    expect(readPendingInvite()).toBeNull()
  })

  it('개인 초대와 만료·취소된 링크는 공유 대상으로 고르지 않는다', () => {
    const usable = invite({ id: 'usable', expiresAt: '2999-01-01T00:00:00Z' })
    expect(findShareableInvite([
      invite({ inviteeUserId: 'friend' }), invite({ status: 'REVOKED' }),
      invite({ expiresAt: '2020-01-01T00:00:00Z' }), invite({ inviteCode: ' ' }), usable,
    ])).toBe(usable)
    expect(findShareableInvite([invite({ inviteeUserId: 'friend' })])).toBeUndefined()
  })
})
