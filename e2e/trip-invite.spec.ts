import { test, expect } from './fixtures/test'
import { authToken, backendUser, onboardingSurveyPending } from './fixtures/data'

const shots = process.env.SHOT_DIR
const trip = {
  id: 'trip-1', title: '부산 주말 여행', displayDestination: '부산광역시', status: 'ACTIVE', myRole: 'MEMBER',
  itineraryVersion: 0, createdAt: '2026-06-20T00:00:00Z', ownerUserId: 'owner', regions: [], members: [],
  startDate: '2026-07-01', endDate: '2026-07-03', retrippedFromPostId: null,
}
const preview = {
  availability: 'AVAILABLE', tripId: null, tripTitle: trip.title, displayDestination: trip.displayDestination,
  startDate: trip.startDate, endDate: trip.endDate, inviterName: '지훈', inviterProfileImageUrl: null, memberCount: 3,
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 1100, height: 800 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
  test(`초대받은 친구가 로그인 후 여행방에서 취향을 알려 준다 (${viewport.width}px)`, async ({ page, mock }) => {
    await page.setViewportSize(viewport)
    const shot = async (name: string) => {
      if (shots) await page.screenshot({ path: `${shots}/${name}-${viewport.width}.png` })
    }
    // 지도 화면 안내는 별도 기능이므로 이미 본 것으로 둔다.
    await page.addInitScript(() => localStorage.setItem('soomgil:map-section-tour:v1:user-1', 'done'))
    let accepted = 0
    mock.get('/trip-invites/:code', () => ({ json: preview }))
    mock.post('/trip-invites/:code/accept', () => { accepted++; return { json: trip } })
    mock.post('/auth/login', () => {
      mock.get('/me', () => ({ json: backendUser() }))
      return { json: authToken() }
    })
    mock.get('/onboarding/preference-survey', () => ({ json: onboardingSurveyPending(10) }))
    mock.get('/trips/:tripId', () => ({ json: trip }))
    mock.get('/trips/:tripId/members', () => ({ json: [] }))
    mock.get('/trips/:tripId/itinerary', () => ({ json: { tripId: trip.id, itineraryVersion: 0, days: [], routes: [], mapDrawings: [] } }))

    await page.goto('/trip-invites/JOIN-ME')
    await expect(page.getByRole('heading', { name: /지훈님이 여행에 초대했어요/ })).toBeVisible()
    await shot('invite')
    await page.getByTestId('join-trip').click()

    await expect(page).toHaveURL(/\/login/)
    await page.locator('input[type=email]').fill('demo01@soomgil.test')
    await page.locator('input[type=password]').fill('e2e-password-1!')
    await page.locator('form button[type=submit]').click()

    await expect(page).toHaveURL(/\/trips\/trip-1\/route/)
    expect(accepted).toBe(1)
    await shot('trip-first')
    const start = page.getByTestId('taste-start')
    await expect(start).toBeVisible()
    await shot('taste-intro')
    await start.click()
    await expect(page.getByText('추천 장소 1', { exact: true })).toBeVisible()
    await shot('taste-places')
    await page.locator('[data-reaction=LIKE]').click()
    await expect(page.getByText('추천 장소 2', { exact: true })).toBeVisible()
    await page.getByTestId('taste-later').click()
    await expect(page.getByTestId('taste-resume')).toContainText('1/10')
    await shot('taste-chip')
  })
}
