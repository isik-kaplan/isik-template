import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER_PASSWORD, act, signInToAdmin } from '../helpers'

const SUMMARY = 'http://api.{{ cookiecutter.domain }}/v0/feature-summaries/webhooks/'

test('staff set what a feature gives and offer it, and anybody then reads what it gives', async ({
  browser,
  request,
}) => {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/features/webhooks`)
  const panel = page.getByRole('region', { name: 'What this feature changes' })
  const saved = page.getByText('Saved. Everybody holding it has the new values now.')
  const sets = panel.getByRole('checkbox', { name: 'Changes the webhook endpoints' })
  await expect(sets).not.toBeChecked()
  // Signed out, a feature nobody offers isn't there.
  expect((await request.get(SUMMARY)).status()).toBe(404)

  await sets.check()
  await panel.getByRole('textbox', { name: 'webhook endpoints' }).fill('12')
  await panel.getByRole('checkbox', { name: 'Offered' }).check()
  await act(page, SUPERUSER_PASSWORD, () => panel.getByRole('button', { name: 'Save' }).click(), saved)

  await expect(panel.getByRole('textbox', { name: 'webhook endpoints' })).toHaveValue('12')
  const summary = await request.get(SUMMARY)
  expect(summary.status()).toBe(200)
  expect((await summary.json()).effects['notifications.webhooklimits'].values).toEqual({ endpoints: 12 })

  // Put back as it was: inheriting the baseline, offered to nobody.
  await saved.waitFor({ state: 'hidden' })
  await sets.uncheck()
  await panel.getByRole('checkbox', { name: 'Offered' }).uncheck()
  await act(page, SUPERUSER_PASSWORD, () => panel.getByRole('button', { name: 'Save' }).click(), saved)
  await expect(sets).not.toBeChecked()
  expect((await request.get(SUMMARY)).status()).toBe(404)
})
