import { reactive } from 'vue'
import { expect, it, vi } from 'vitest'
import { useTravelType } from './useTravelType'

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))
const auth = reactive({ user: { id: 'first' }, isAuthenticated: true })
vi.mock('@/api/http', () => ({ default: api }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => auth }))

it('저장 중 뒤늦게 도착한 이전 결과와 다른 계정의 결과를 표시하지 않는다', async () => {
  const { code, refresh, save } = useTravelType()
  let resolve!: (result: unknown) => void
  api.get.mockReturnValueOnce(new Promise(done => { resolve = done }))
  const before = refresh(true)
  await save('SNAP')
  expect(api.patch).toHaveBeenCalledWith('/me/travel-type', { code: 'SNAP' })
  resolve({ data: { code: 'REST' } })
  await before
  expect(code.value).toBe('SNAP')
  auth.user.id = 'second'
  expect(code.value).toBeUndefined()
  api.get.mockResolvedValueOnce({ data: { code: 'TREK' } })
  await refresh(true)
  expect(code.value).toBe('TREK')
  api.patch.mockRejectedValueOnce(new Error('offline'))
  await expect(save('BITE')).rejects.toThrow('offline')
  expect(code.value).toBe('TREK')
})
