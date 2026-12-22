import type { Browser } from '@playwright/test'
import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER_PASSWORD, act, signInToAdmin } from '../helpers'

// Changed from the admin, as an operator would.
async function letSignUp(browser: Browser, who: 'Anybody' | 'Nobody') {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/settings`)
  const choice = page.getByRole('radio', { name: who, exact: true })
  // Already there, Save stays off: there is nothing to change.
  if (!(await choice.isChecked())) {
    const saved = page.getByText('Saved.', { exact: true })
    await act(
      page,
      SUPERUSER_PASSWORD,
      async () => {
        await choice.check()
        // The form holding the choice: the switches below have a Save of their own.
        await page.locator('form', { has: choice }).getByRole('button', { name: 'Save' }).click()
      },
      saved
    )
  }
  await page.context().close()
}

test.afterEach(async ({ browser }) => {
  // Every later spec signs somebody up.
  await letSignUp(browser, 'Anybody')
})

test('staff close sign-up from the admin, and the signup page is gone until they open it again', async ({
  browser,
  request,
}) => {
  await letSignUp(browser, 'Nobody')
  expect((await request.get('/auth/signup')).status()).toBe(404)

  await letSignUp(browser, 'Anybody')
  expect((await request.get('/auth/signup')).status()).toBe(200)
})
