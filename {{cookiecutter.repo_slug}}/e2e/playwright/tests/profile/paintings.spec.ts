import { type Page, expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'

/** How many of the page's pictures have paint on them. */
const painted = (page: Page) =>
  page.locator('canvas').evaluateAll(
    (canvases) =>
      (canvases as HTMLCanvasElement[]).filter((canvas) =>
        canvas
          .getContext('2d')!
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value) => value > 0)
      ).length
  )

test('the paintings can be turned off and told which to be, for the admin and the profile at once', async ({
  browser,
}) => {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/people`)
  await expect.poll(() => painted(page)).toBeGreaterThan(1)

  await page.getByRole('button', { name: 'Paintings' }).click()
  await page.getByLabel('Season').selectOption('dusk')
  await page.getByLabel('Brush strokes').check()
  await expect(page.locator('html')).toHaveAttribute('data-brushed', '')
  await page.getByRole('checkbox', { name: 'Paintings' }).uncheck()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-brushed', '')
  await expect(page.getByLabel('Season')).toBeDisabled()

  // The other host, from its first draw.
  await page.goto('/profile/settings')
  const paintings = page.getByRole('region', { name: 'Paintings' })
  await expect(paintings.getByLabel('Season')).toHaveValue('dusk')
  await expect(page.locator('canvas')).toHaveCount(0)
  await paintings.getByRole('checkbox', { name: 'Paintings' }).check()
  await expect.poll(() => painted(page)).toBeGreaterThan(1)
  await expect(page.locator('html')).toHaveAttribute('data-brushed', '')
  await paintings.getByRole('checkbox', { name: 'Paintings' }).uncheck()

  // A wrong address keeps its tree.
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect.poll(() => painted(page)).toBe(1)
  await page.getByRole('button', { name: 'Go back' }).click()
  await expect(page).toHaveURL('/profile/settings')
})
