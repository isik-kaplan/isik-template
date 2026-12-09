import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER_PASSWORD, act, login, proveWithPassword, signInToAdmin, signUpAndVerify } from '../helpers'
import { enrollTotp } from '../mfa'

const PASSWORD = 'correct-horse-battery-staple'

test('required two-factor sends them to setup until they enroll, and after a reset', async ({ page, browser }) => {
  // Two codes from one secret can be up to a 30-second step apart.
  test.setTimeout(120_000)
  const username = `required-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await login(page, username, PASSWORD)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  // Their own setting requires it as MFA__REQUIRED would, at once and without a restart.
  await page.goto('/profile/settings')
  const required = page.getByLabel('Require two-factor sign-in')
  await act(
    page,
    PASSWORD,
    async () => {
      if (!(await required.isChecked())) await required.click()
    },
    page.getByText('Saved.')
  )
  await page.goto('/profile/notifications')
  await expect(page).toHaveURL(/\/profile\/two-factor/)

  await enrollTotp(page, PASSWORD)
  await page.goto('/profile/notifications')
  await expect(page).toHaveURL(/\/profile\/notifications/)

  const admin = await signInToAdmin(browser)
  const found = await admin.request.get(`http://api.{{ cookiecutter.domain }}/v0/users/?search=${username}`)
  const [{ id }] = (await found.json()).results
  await admin.goto(`${ADMIN}/people/${id}`)
  await admin.getByRole('button', { name: 'Reset 2FA' }).click()
  await admin.getByRole('dialog').getByRole('button', { name: 'Reset', exact: true }).click()
  // The reset asks the superuser for a fresh proof, then goes ahead on the way back.
  await expect(admin).toHaveURL(/\/auth\/prove/)
  await proveWithPassword(admin, SUPERUSER_PASSWORD)
  await expect(admin.getByText(/^Two-factor authentication was reset for /)).toBeVisible()
  await admin.context().close()

  await page.goto('/profile/notifications')
  await expect(page).toHaveURL(/\/profile\/two-factor/)
})
