import type { MockBackend } from './fixtures/mock-api'
import { test, expect } from './fixtures/test'

const day = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(Date.now() + offset * 86_400_000))
const member = { id: 'm1', tripId: 'trip-1', role: 'MEMBER', accessRole: 'OWNER', status: 'ACTIVE', joinedAt: '2026-06-20T00:00:00Z', user: { id: 'user-1', displayName: '민지', profileImageUrl: null } }

function serveTrip(mock: MockBackend, startDate: string | null) {
  const trip = { id: 'trip-1', title: '부산 주말 여행', displayDestination: '부산광역시', status: 'ACTIVE', myRole: 'OWNER', itineraryVersion: 1, createdAt: '2026-06-20T00:00:00Z', startDate, endDate: startDate }
  mock.get('/trips', () => ({ json: { items: [trip], page: { page: 0, size: 100, totalElements: 1, totalPages: 1, sort: [] } } }))
  mock.get('/trips/:t', () => ({ json: { ...trip, ownerUserId: 'user-1', regions: [], members: [member], retrippedFromPostId: null } }))
  mock.get('/trips/:t/members', () => ({ json: [member] }))
  mock.get('/trips/:t/itinerary', () => ({ json: { tripId: 'trip-1', itineraryVersion: 1, routes: [], mapDrawings: [], days: [] } }))
  mock.get('/trips/:t/invites', () => ({ json: [{ id: 'inv', tripId: 'trip-1', inviteCode: 'BUSAN', inviteUrl: 'https://soomgil.test/trip-invites/BUSAN', inviteeUserId: null, status: 'PENDING', expiresAt: null, createdAt: '2027-01-01T00:00:00Z' }] }))
}

test('헤더 일정에서 다음 할 일을 누르면 여행방의 해당 창이 바로 열린다', async ({ page, mock, loginAs }) => {
  await loginAs()
  serveTrip(mock, day(12))
  await page.goto('/home')
  const schedule = page.getByRole('button', { name: '여행 일정, 할 일 있음' })
  await schedule.click()
  await expect(page.locator('#header-briefing-panel')).toContainText('D-12')
  await page.getByRole('button', { name: '친구 초대하기' }).click()
  await expect(page.getByTestId('copy-invite')).toBeVisible()
  await expect(page).toHaveURL(/\/trips\/trip-1\/route$/)

  serveTrip(mock, null)
  await page.goto('/home')
  await schedule.click()
  await page.getByRole('button', { name: '날짜 정하기' }).click()
  await expect(page.locator('#trip-settings-form')).toBeVisible()
})

test('예정된 여행이 없으면 헤더 일정에서 새 여행을 만들고, 닫은 뒤에도 다시 열 수 있다', async ({ page, mock, loginAs }) => {
  await loginAs()
  mock.get('/trips', () => ({ json: { items: [], page: { page: 0, size: 100, totalElements: 0, totalPages: 0, sort: [] } } }))
  await page.goto('/home')
  const dialog = page.getByRole('dialog', { name: /새 여행/ })
  for (let visit = 0; visit < 2; visit++) {
    await page.getByRole('button', { name: '여행 일정', exact: true }).click()
    await page.locator('#header-briefing-panel').getByRole('button', { name: '여행 만들기' }).click()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: '취소' }).click()
    await expect(dialog).toBeHidden()
  }
})
