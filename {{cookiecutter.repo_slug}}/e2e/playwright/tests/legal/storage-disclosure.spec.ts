import { expect, test } from '@playwright/test'

import { login, signUpAndVerify } from '../helpers'
import { disclosedStorage{% if cookiecutter.legal_documents != "excluded" %}, legalDocuments, pathOf{% endif %} } from '../legal'

// What the page lists is what this deployment has on (lib/storageDisclosure.ts): analytics' own items only with it.
test('everything a signed-in visit stores in the browser is on the page that lists it', async ({ page, context }) => {
  const username = `storage-${Date.now()}`
  const password = 'correct-horse-battery-staple'
  await signUpAndVerify(page, username, `${username}@example.test`, password)
  await login(page, username, password)
  await expect(page).toHaveURL('/')

{% if cookiecutter.legal_documents != "excluded" %}  const legal = (await legalDocuments(page.request)).map(({ key }) => pathOf(key))
{% endif %}  for (const path of ['/profile/details', '/profile/emails', '/profile/sessions'{% if cookiecutter.legal_documents != "excluded" %}, ...legal{% endif %}]) {
    await page.goto(path)
  }
  await page.goto('/profile/details')
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click()
  // The sidebar's own shortcut, which leaves a cookie saying it is closed.
  await page.keyboard.press('Control+b')
  await expect.poll(async () => (await context.cookies()).map(({ name }) => name)).toContain('sidebar_state')

  // Every domain's: a cookie another company sets through this site needs disclosing as much as the site's own.
  const cookies = (await context.cookies()).map(({ name }) => name)
  const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage))
  const sessionStorageKeys = await page.evaluate(() => Object.keys(window.sessionStorage))

  const listed = await disclosedStorage(page)
  const disclosed = (type: string) => listed.filter((item) => item.type === type).map((item) => item.name)
  expect(cookies.length, 'a signed-in browser holds a session cookie at least').toBeGreaterThan(0)
  expect(cookies.filter((name) => !disclosed('Cookie').includes(name)), 'cookies the page leaves out').toEqual([])
  expect(
    localStorageKeys.filter((name) => !disclosed('Local storage').includes(name)),
    'local storage keys the page leaves out'
  ).toEqual([])
  expect(
    sessionStorageKeys.filter((name) => !disclosed('Session storage').includes(name)),
    'session storage keys the page leaves out'
  ).toEqual([])

  // Unticked and saved, both are deleted and stay away however often the theme and the sidebar change.
  await expect(page.getByRole('checkbox', { name: 'Allow sessionid' })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Allow theme' }).uncheck()
  await page.getByRole('checkbox', { name: 'Allow sidebar_state' }).uncheck()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.goto('/profile/details')
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click()
  await page.keyboard.press('Control+b')
  expect(await page.evaluate(() => Object.keys(window.localStorage))).toEqual(['storage-off'])
  expect((await context.cookies()).map(({ name }) => name)).not.toContain('sidebar_state')
})

test("What's new answers at its own address, and at the one it had before", async ({ page }) => {
  await page.goto('/docs/whats-new')

  await expect(page).toHaveURL('/whats-new')
  await expect(page.getByRole('heading', { level: 1, name: "What's new" })).toBeVisible()
})
