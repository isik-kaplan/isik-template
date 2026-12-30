import { expect, test } from '@playwright/test'

import { login, requireTwoFactor, signUpAndVerify } from '../helpers'

const PASSWORD = 'correct-horse-battery-staple'

test('a setting is kept beyond a reload, and one guarding the account asks who it is first', async ({ page }) => {
  const username = `settings-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await login(page, username, PASSWORD)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  await page.goto('/profile/settings')
  // No limit until somebody sets one.
  const lifetime = page.getByLabel('Longest token lifetime')
  await expect(lifetime).toHaveAttribute('placeholder', 'No limit')
  await lifetime.fill('60')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Longest token lifetime')).toHaveValue('60')

  // Required now, and they have no factor yet: everything but setting one up sends them there.
  await requireTwoFactor(page, PASSWORD)
})
