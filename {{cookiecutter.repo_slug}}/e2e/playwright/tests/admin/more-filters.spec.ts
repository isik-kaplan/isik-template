import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'

test('the list of people folds its later filters away, and says which of them are on', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/people?is_staff=true`)
  await expect(page.getByLabel('Two-factor', { exact: true })).toBeHidden()

  await page.getByRole('button', { name: 'More filters' }).click()
  await page.getByLabel('Joined from').fill('2020-01-02')
  await expect(page).toHaveURL(/joined_from=2020-01-02/)
  await page.getByLabel('Two-factor', { exact: true }).selectOption('Off')
  await expect(page).toHaveURL(/second_factor=false/)
  await page.getByRole('button', { name: 'Fewer filters' }).click()

  const tag = page.getByRole('button', { name: 'Remove Joined from Jan 2, 2020' })
  await expect(tag).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove Two-factor: Off' })).toBeVisible()
  await tag.click()
  await expect(page).toHaveURL(`${ADMIN}/people?is_staff=true&second_factor=false`)
  await page.getByRole('button', { name: 'Clear these' }).click()
  await expect(page).toHaveURL(`${ADMIN}/people?is_staff=true`)
  await page.context().close()
})
