import { test, expect } from './fixtures/test'

for (const width of [390, 1440]) {
  test('부산 배너와 여행 취향 검사 ' + width, async ({ page, loginAs }) => {
    await page.setViewportSize({width,height:900})
    await page.clock.setFixedTime(new Date('2026-12-22T12:00:00+09:00'))
    await loginAs()
    await page.goto('/home')
    const controls = page.getByRole('group',{name:'여행 지역 선택'})
    await expect(controls).toContainText('해운대 스카이캡슐')
    await expect(controls).toContainText('광안대교의 밤',{timeout:12000})
    await page.getByLabel('모션 정지').click()
    await controls.getByLabel('제주').click()
    await expect(controls).toContainText('감귤밭 나들이')
    await expect(page.getByLabel('모션 재생')).toBeVisible()
    await page.getByLabel('모션 재생').click()
    await expect(controls).toContainText('성산의 노을', { timeout:12000 })
    await expect(controls.getByLabel('제주')).toHaveAttribute('aria-pressed','true')
    await page.getByText('내 여행 MBTI 알아보기',{exact:false}).click()
    const choices = page.locator('.travel-choice')
    for (const index of [1,4,9,13]) await choices.nth(index).click()
    await page.getByText('내 여행 타입 보기',{exact:false}).click()
    await expect(page.getByRole('dialog')).toContainText('찰칵 햄스터')
    await page.getByText('#야경 여행지 둘러보기',{exact:false}).click()
    await expect(page).toHaveURL(/\/search\?/)
  })
}
