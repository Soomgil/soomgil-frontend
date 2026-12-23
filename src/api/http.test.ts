import { describe, expect, it } from 'vitest'
import { COLLABORATION_SESSION_HEADER, registerCollaborationSessionId, unregisterCollaborationSessionId } from '@/realtime/collaborationSession'
import http, { buildLoginRedirectUrl } from './http'

describe('HTTP authentication redirect', () => {
  it('인증 만료 시 현재 경로와 query 및 hash를 로그인 복귀 주소로 보존한다', () => {
    const redirectUrl = buildLoginRedirectUrl({
      pathname: '/trip-invites/JOIN-ME',
      search: '?source=notification',
      hash: '#accept',
    })

    expect(redirectUrl).toBe(
      '/login?redirect=%2Ftrip-invites%2FJOIN-ME%3Fsource%3Dnotification%23accept',
    )
  })

  it('로그인 요청의 401은 로그인 화면 자기 자신을 복귀 주소로 만들지 않는다', () => {
    expect(buildLoginRedirectUrl({ pathname: '/login', search: '', hash: '' })).toBe('/login')
  })
})

it('preserves the live drawing session across access token renewal', async () => {
  const original = localStorage.getItem('accessToken')
  registerCollaborationSessionId('drawing-session')
  try {
    const token = (exp: number) => 'test.' + btoa(JSON.stringify({ exp })) + '.test'
    localStorage.setItem('accessToken', token(1))
    const adapter: import('axios').AxiosAdapter = async config => ({
      config, status: 200, statusText: 'OK', headers: {}, data: null,
    })
    await http.get('/public', { adapter })
    localStorage.setItem('accessToken', token(Date.now() / 1000 + 600))
    const result = await http.patch('/trips/trip-1/map-drawings/drawing-1', {}, { adapter })
    expect(result.config.headers.get(COLLABORATION_SESSION_HEADER)).toBe('drawing-session')
  } finally {
    unregisterCollaborationSessionId('drawing-session')
    if (original === null) localStorage.removeItem('accessToken')
    else localStorage.setItem('accessToken', original)
  }
})
