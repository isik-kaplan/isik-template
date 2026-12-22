import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'

test('the admin works on a phone: its menu opens, and no page is wider than the screen', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  await page.setViewportSize({ width: 390, height: 844 })
  const nav = page.getByRole('navigation', { name: 'Admin' })
  await expect(nav).toBeHidden()

  await page.getByRole('button', { name: 'Toggle the sidebar' }).click()
  await nav.getByRole('link', { name: 'Scheduled tasks' }).click()

  await expect(page).toHaveURL(`${ADMIN}/scheduled-tasks`)
  for (const path of ['/people', '/settings', '/features']) {
    await page.goto(`${ADMIN}${path}`)
    await expect(page.getByRole('main')).toBeVisible()
    // Tables scroll inside their own box; the page itself never scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  }
})
