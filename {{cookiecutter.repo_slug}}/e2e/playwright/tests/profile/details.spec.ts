import { expect, test } from '@playwright/test'

import { login, signUpAndVerify } from '../helpers'

test('details open read-only, save names through Edit, and the change shows in the activity log', async ({ page }) => {
  const username = `details-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, 'correct-horse-battery-staple')
  await login(page, username, 'correct-horse-battery-staple')
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  await page.goto('/profile/details')
  // Read first: no field to type into until Edit is pressed.
  await expect(page.getByText('Not set').first()).toBeVisible()
  await expect(page.getByLabel('First name')).toHaveCount(0)

  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('First name').fill('Ada')
  await page.getByLabel('Last name').fill('Lovelace')
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible()
  await expect(page.getByText('Ada', { exact: true })).toBeVisible()
  await expect(page.getByText('Lovelace', { exact: true })).toBeVisible()

  // Saved for real, not only held in the page: a fresh load reads it back from the API.
  await page.reload()
  await expect(page.getByText('Lovelace', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Activity log' }).click()
  await expect(page).toHaveURL(/\/profile\/activity$/)
  const rows = page.getByRole('main').getByRole('listitem')
  await expect(rows.filter({ hasText: 'Account updated' }).filter({ hasText: 'First name' })).not.toHaveCount(0)
  await expect(rows.filter({ hasText: 'Signed in' })).not.toHaveCount(0)

  // Narrowed to sign-ins, which the address keeps.
  await page.getByRole('button', { name: /^Type/ }).click()
  await page.getByRole('radio', { name: 'Only these' }).check()
  const signIns = page.getByRole('checkbox', { name: 'Sign-ins', exact: true })
  // Clicked rather than checked: it is ticked once the address says so.
  await signIns.click()
  await expect(page).toHaveURL(/part=session/)
  await expect(signIns).toBeChecked()
  await expect(rows.filter({ hasText: 'Account updated' })).toHaveCount(0)
  await expect(rows.filter({ hasText: 'Signed in' })).not.toHaveCount(0)
})

test('cancelling an edit throws the typed names away', async ({ page }) => {
  const username = `details-cancel-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, 'correct-horse-battery-staple')
  await login(page, username, 'correct-horse-battery-staple')
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  await page.goto('/profile/details')
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('First name').fill('Mallory')
  await page.getByRole('button', { name: 'Cancel' }).click()

  await expect(page.getByText('Mallory')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Mallory')).toHaveCount(0)
})

test('a save from a tab opened before another saved is refused, and can take that version', async ({ page }) => {
  const username = `details-stale-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, 'correct-horse-battery-staple')
  await login(page, username, 'correct-horse-battery-staple')
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  // Two tabs on the same account, both opened before either saves.
  const other = await page.context().newPage()
  for (const tab of [page, other]) {
    await tab.goto('/profile/details')
    await tab.getByRole('button', { name: 'Edit' }).click()
  }
  await other.getByLabel('First name').fill('Ada')
  await other.getByRole('button', { name: 'Save' }).click()
  await expect(other.getByRole('definition').getByText('Ada', { exact: true })).toBeVisible()

  await page.getByLabel('First name').fill('Grace')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Someone else saved this since you opened it.')).toBeVisible()

  await page.getByRole('button', { name: 'Use their version' }).click()
  await expect(page.getByLabel('First name')).toHaveValue('Ada')

  // Now on the version the other tab left, so a save goes through.
  await page.getByLabel('First name').fill('Grace')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('definition').getByText('Grace', { exact: true })).toBeVisible()
  await page.reload()
  // The page title now names them too, so the check stays on the details row.
  await expect(page.getByRole('definition').getByText('Grace', { exact: true })).toBeVisible()
})
