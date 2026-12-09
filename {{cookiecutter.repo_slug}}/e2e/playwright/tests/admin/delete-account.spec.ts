import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER_PASSWORD, login, proveWithPassword, signInToAdmin, signUpAndVerify } from '../helpers'

const PASSWORD = 'correct-horse-battery-staple'

test('a superuser deletes somebody from the admin after a fresh proof, and they cannot sign in', async ({
  page,
  browser,
}) => {
  const username = `deleted-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)

  const admin = await signInToAdmin(browser)
  const found = await admin.request.get(`http://api.{{ cookiecutter.domain }}/v0/users/?search=${username}`)
  const [{ id }] = (await found.json()).results
  await admin.goto(`${ADMIN}/people/${id}`)
  await admin.getByRole('button', { name: 'Delete account' }).click()
  const dialog = admin.getByRole('dialog')
  await expect(dialog).toContainText(`Delete ${username}'s account?`)
  await expect(dialog).toContainText(
    '{{ "What they did stays, under a nameless account" if cookiecutter.account_deletion == "anonymize" else "its history included" }}'
  )
  await dialog.getByRole('button', { name: 'Delete for good' }).click()
  // The deletion asks the superuser for a fresh proof, then goes ahead on the way back.
  await expect(admin).toHaveURL(/\/auth\/prove/)
  await proveWithPassword(admin, SUPERUSER_PASSWORD)
  await expect(admin.getByText(`${username}'s account was deleted.`)).toBeVisible()
  await expect(admin).toHaveURL(`${ADMIN}/people`)
  await admin.context().close()

  await login(page, username, PASSWORD)
  await expect(page.getByText(/username and\/or password you specified are not correct/i)).toBeVisible()
})
