import { expect, test } from '@playwright/test'

import { login, signUpAndVerify } from '../helpers'

const PASSWORD = 'correct-horse-battery-staple'

test('the menu is drawn as it was left: a group folded, and the whole of it down to its icons', async ({ page }) => {
  const username = `menu-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await login(page, username, PASSWORD)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()
  await page.goto('/profile/details')
  const title = page.getByRole('button', { name: 'Activity', exact: true })
  const log = page.getByRole('link', { name: 'Activity log' })
  await expect(log).toBeVisible()

  await title.click()
  await expect(log).toBeHidden()
  // The server's own answer: the browser reads nothing back.
  await page.reload()
  await expect(title).toHaveAttribute('aria-expanded', 'false')
  await expect(log).toBeHidden()

  // Its icons have no titles to unfold with, so each of them shows.
  await page.keyboard.press('Control+b')
  await expect(title).toBeHidden()
  await page.reload()
  await expect(page.locator('[data-slot="sidebar"]')).toHaveAttribute('data-state', 'collapsed')
  await expect(log).toBeVisible()
})
