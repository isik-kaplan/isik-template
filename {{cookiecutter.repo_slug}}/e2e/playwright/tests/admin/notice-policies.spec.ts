import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'

test('staff change who gets a notification from the admin, and put it back', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Notifications' }).click()
  await expect(page).toHaveURL(`${ADMIN}/notifications`)
  await page.getByRole('link', { name: 'Changes to your account, in your inbox' }).click()
  const inbox = page.getByRole('combobox', { name: 'inbox' })
  await expect(inbox).toHaveValue('default_on')

  await inbox.selectOption('never')
  await expect(page.getByText('Nobody gets it, also those who turned it on.')).toBeVisible()
  await page.getByRole('button', { name: 'Save' }).first().click()
  await expect(page.getByText('inbox: never')).toBeVisible()

  await page.getByRole('button', { name: 'Back to the default' }).click()
  await expect(page.getByText('inbox: on unless turned off')).toBeVisible()
  await expect(inbox).toHaveValue('default_on')
  await expect(page.getByRole('button', { name: 'Back to the default' })).toHaveCount(0)
})
