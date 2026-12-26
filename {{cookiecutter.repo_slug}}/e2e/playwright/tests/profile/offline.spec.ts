import { type Page, expect, test } from '@playwright/test'

import { ADMIN, LOGIN_LABEL, SUPERUSER, SUPERUSER_PASSWORD, login, signUpAndVerify } from '../helpers'

const PASSWORD = 'correct-horse-battery-staple'
const API = 'http://api.{{ cookiecutter.domain }}'
const HOSTS = `http://{{ cookiecutter.domain }},${ADMIN}`

// A browser runs a worker and stores pages only over https; the stack's own certificate is one no worker trusts.
// The whole Chromium, as the headless shell ignores this flag.
test.use({ channel: 'chromium', launchOptions: { args: [`--unsafely-treat-insecure-origin-as-secure=${HOSTS}`] } })

/** Waits until this browser has the page and the copy it opens without internet. */
async function ready(page: Page) {
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('offline-copy') ?? '{}')), { timeout: 20_000 })
    .toMatchObject({ page: expect.any(String), synced: expect.any(Number) })
}

test('a page that cannot be reached opens the copy, and a name changed there is saved once back', async ({
  page,
  context,
}) => {
  const username = `offline-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await login(page, username, PASSWORD)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()
  await ready(page)
  // A second visit: a worker serves only the pages opened after it was there.
  await page.goto('/profile/details')

  await context.setOffline(true)
  await page.goto('/profile/emails')
  await expect(page).toHaveURL(/\/offline\?from=/)
  await expect(page.getByRole('heading', { level: 1, name: 'Working offline' })).toBeVisible()
  const waiting = page.getByRole('region', { name: 'Waiting to be sent' })
  await page.getByLabel('First name').fill('Grace')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(waiting).toContainText('First name: Grace')
  // Kept across a reload, still without internet.
  await page.reload()
  await expect(waiting).toContainText('First name: Grace')

  await context.setOffline(false)
  await page.getByRole('button', { name: 'Update now' }).click()
  await expect(waiting).toContainText('Nothing is waiting.')
  await page.getByRole('link', { name: 'Try that page again' }).click()
  await expect(page).toHaveURL('/profile/emails')
  const me = await (await page.request.get(`${API}/v0/users/me/`)).json()
  expect(me.first_name).toBe('Grace')

  await page.getByRole('button', { name: 'Log out' }).first().click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('offline-copy'))).toBeNull()
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name))).toEqual([])
})

test('labels put on somebody without internet wait, and are on them once back', async ({ page, context }) => {
  const username = `labelled-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await page.goto(`${ADMIN}/`)
  await page.getByLabel(LOGIN_LABEL).fill(SUPERUSER)
  await page.getByLabel('Password', { exact: true }).fill(SUPERUSER_PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page).toHaveURL(`${ADMIN}/people`)
  await ready(page)

  const name = `Press ${Date.now()}`
  await page.goto(`${ADMIN}/labels/new`)
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page).not.toHaveURL(/\/new$/)
  const found = await (await page.request.get(`${API}/v0/users/?search=${username}`)).json()
  const { id } = found.results[0]
  await page.goto(`${ADMIN}/people/${id}`)
  await page.getByRole('combobox', { name: 'Labels' }).click()
  await page.getByRole('option', { name }).click()

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText("Waiting: takes effect when you're online")).toBeVisible()
  await expect(page.getByRole('link', { name: '1 change waiting' })).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByRole('link', { name: '1 change waiting' })).toHaveCount(0, { timeout: 30_000 })
  const { labellings } = await (await page.request.get(`${API}/v0/users/${id}/`)).json()
  expect(labellings.map((each: { name: string }) => each.name)).toEqual([name])
})
