import type { Page } from '@playwright/test'
import type { MockBackend } from './fixtures/mock-api'
import { test, expect } from './fixtures/test'

const photos = ['busan', 'gyeongju', 'jeju', 'seoul'].map(name => `/src/assets/backgrounds/landscape-${name}.jpg`)
const names = ['해운대해수욕장', '황리단길', '성산일출봉', '여의도한강공원']
const place = (i: number) => ({
  provider: 'KTO', externalPlaceId: `p${i}`, name: names[i], address: '대한민국 어딘가', lat: 35, lng: 129,
  thumbnailUrl: photos[i], photos: [photos[i], photos[(i + 1) % 4]], tags: ['바다', '산책'], category: 'ATTRACTION', sourceStatus: 'AVAILABLE',
  description: i === 1 ? '오래된 골목의 이야기가 이어져요. '.repeat(60) : '천천히 걸으며 바다를 볼 수 있어요.',
})

async function open(page: Page, mock: MockBackend, loginAs: () => Promise<void>) {
  await loginAs()
  await page.addInitScript(() => localStorage.setItem('soomgil:swipe-intro-tour:v2:user-1', 'done'))
  mock.get('/swipe/feed', () => ({ json: { items: names.map((_, i) => ({ place: place(i), myReaction: null, likedByFollowees: [] })), nextSeed: null } }))
  mock.get('/places/:provider/:id', ({ params }) => ({ json: place(Number(params.id.slice(1))) }))
  mock.get('/me/saved-places', () => ({ json: { items: [] } }))
  mock.put('/places/:provider/:id/view', () => ({ status: 204 }))
  mock.delete('/places/:provider/:id/preference-reaction', () => ({ status: 204 }))
  mock.put('/places/:provider/:id/swipe-reaction', ({ params, body }) => ({ json: { place: { provider: 'KTO', externalPlaceId: params.id }, ...(body as object), savedPlaceEligible: true } }))
  await page.goto('/swipe')
  await expect(page.locator('.reel-slide.now')).toContainText(names[0])
}

const calls = (mock: MockBackend) => mock.calls.filter(c => /view$|reaction$/.test(c.path))
  .map(c => `${c.path.split('/')[3]} ${c.method === 'DELETE' ? '취소' : (c.body as { reaction?: string } | null)?.reaction ?? '봄'}`)

async function drag(page: Page, selector: string, dx: number, dy: number) {
  const target = page.locator(selector)
  await target.hover() // 움직임이 멈출 때까지 기다린다.
  const box = (await target.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`${width}px: 넘기면 본 기록만 남고, 버튼을 누르면 고른 대로 저장된다`, async ({ page, mock, loginAs }) => {
    await page.setViewportSize({ width, height })
    await open(page, mock, loginAs)
    const now = page.locator('.reel-slide.now')
    await drag(page, '.reel-slide.now', 0, 260)
    await drag(page, '.reel-slide.now', -100, 0)
    await expect(now.locator('[data-place-image]').last()).toHaveAttribute('src', photos[1])
    await expect(now).toContainText(names[0])
    await drag(page, '.reel-slide.now', 0, -260)
    await expect(now).toContainText(names[1])
    await drag(page, '.reel-slide.now', 0, 260)
    await expect(now).toContainText(names[0])
    await page.mouse.wheel(0, 120)
    await expect(now).toContainText(names[1])
    expect(calls(mock)).toEqual(['p0 봄'])

    await page.getByRole('button', { name: '좋아요', exact: true }).click()
    await expect(now).toContainText(names[2])
    await page.getByRole('button', { name: '싫어요', exact: true }).click()
    await expect(now).toContainText(names[3])
    await page.getByRole('button', { name: '꼭 가고 싶어요', exact: true }).click()
    await expect(page.locator('.reel-end')).toBeVisible()
    await page.locator('.reel').hover()
    await page.mouse.wheel(0, -120)
    await expect(now).toContainText(names[3])
    const star = page.getByRole('button', { name: '꼭 가고 싶어요', exact: true })
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(calls(mock)).toEqual(['p0 봄', 'p1 LIKE', 'p2 NOPE', 'p3 SUPER_LIKE', 'p3 취소'])
  })
}

test('PC에서는 사진과 정보 두 칸만 보이고, 정보 칸에서 앨범으로 바꿀 수 있다', async ({ page, mock, loginAs }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await open(page, mock, loginAs)
  const detail = page.locator('.place-detail-panel')
  const album = page.locator('.album-side')
  await expect(detail).toBeVisible()
  await expect(album).toBeHidden()
  const reel = (await page.locator('.reel').boundingBox())!
  const side = (await detail.boundingBox())!
  expect(side.x).toBeGreaterThan(reel.x + reel.width)
  await page.getByRole('tab', { name: '나의 수집 앨범' }).click()
  await expect(album).toBeVisible()
  await expect(detail).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
})

test('휴대폰에서는 사진이 화면을 채우고, 정보와 고른 여행지는 아래에서 올라온다', async ({ page, mock, loginAs }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, mock, loginAs)
  const reel = (await page.locator('.reel').boundingBox())!
  expect(reel.width).toBe(390)
  expect(Math.round(reel.y + reel.height)).toBe(844)

  await page.locator('.reel-slide.now').getByRole('button', { name: '자세히 보기' }).click()
  await expect(page.locator('.place-detail-panel')).toContainText('천천히 걸으며')
  await page.keyboard.press('1')
  expect(calls(mock)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.place-detail-panel')).toBeHidden()

  await page.getByRole('button', { name: '좋아요', exact: true }).click()
  await expect(page.locator('.reel-slide.now')).toContainText(names[1])
  await page.getByRole('button', { name: '나의 수집 앨범' }).click()
  await expect(page.locator('.recent-choices')).toContainText(names[0])
})

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`${width}px: 사진 제목 아래에 위치가 보이고, 긴 장소 이야기만 펼치고 접을 수 있다`, async ({ page, mock, loginAs }) => {
    await page.setViewportSize({ width, height })
    await open(page, mock, loginAs)
    const now = page.locator('.reel-slide.now')
    const detail = page.locator('.place-detail-panel')
    const story = page.locator('.place-description-text p')
    await expect(now.getByText('대한민국 어딘가')).toBeVisible()
    await expect(detail.getByRole('button', { name: '더보기' })).toHaveCount(0)

    await page.keyboard.press('ArrowDown')
    await expect(now).toContainText(names[1])
    if (width < 1000) await now.getByRole('button', { name: '자세히 보기' }).click()
    const short = (await story.boundingBox())!.height
    await detail.getByRole('button', { name: '더보기' }).click()
    expect((await story.boundingBox())!.height).toBeGreaterThan(short * 2)
    await detail.getByRole('button', { name: '접기' }).click()
    expect((await story.boundingBox())!.height).toBe(short)
    await expect(detail.getByRole('button', { name: '더보기' })).toBeInViewport()

    // 펼쳐서 아래까지 읽은 뒤 넘기면 다음 여행지 정보는 맨 위부터 보인다.
    await detail.getByRole('button', { name: '더보기' }).click()
    await detail.evaluate(el => { el.scrollTop = 400 })
    if (width < 1000) await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '싫어요', exact: true }).click()
    await expect(now).toContainText(names[2])
    await expect.poll(() => detail.evaluate(el => el.scrollTop)).toBe(0)
  })
}
