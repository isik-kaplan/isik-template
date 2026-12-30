import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin, signUpAndVerify } from '../helpers'
import { legalDocuments, pathOf, publishDocument } from '../legal'


test('every legal document is one footer click away, and shows its text or says it is missing', async ({ page }) => {
  const documents = await legalDocuments(page.request)
  for (const { key: slug } of documents) {
    const path = pathOf(slug)
    await page.goto('/')
    const link = page.getByRole('navigation', { name: 'Legal', exact: true }).locator(`a[href="${path}"]`)
    const title = (await link.textContent()) ?? ''
    await link.click()

    await expect(page).toHaveURL(path)
    const pages = page.getByRole('navigation', { name: 'Legal documents' })
    await expect(pages.getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
    // Another test may have published one already; either way the page answers.
    await expect(page.getByRole('article').or(page.getByText("This document hasn't been added yet"))).toBeVisible()
  }
})

test("the footer's cookie line leads to the storage list, linked beside the documents", async ({ page }) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length === 0, 'the bake chose no documents')

  await page.goto('/auth/login')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Cookies and Storage' }).click()

  await expect(page).toHaveURL('/docs/storage')
  const pages = page.getByRole('navigation', { name: 'Legal documents' })
  await expect(pages.getByRole('link', { name: 'Cookies and Storage' })).toHaveAttribute('aria-current', 'page')
  await page.getByText('Needed', { exact: true }).first().click()
  await expect(page.getByRole('rowheader', { name: 'sessionid' })).toBeVisible()
  await pages.getByRole('link', { name: documents[0].title }).click()
  await expect(page).toHaveURL(pathOf(documents[0].key))
})

test('with no documents there are no legal links, but the cookie line still leads to the list', async ({ page }) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length > 0, 'the bake chose documents')

  await page.goto('/auth/login')
  await expect(page.getByRole('navigation', { name: 'Legal' })).toHaveCount(0)
  await page.getByRole('contentinfo').getByRole('link', { name: 'Cookies and Storage' }).click()
  await expect(page).toHaveURL('/docs/storage')
  await page.getByText('Needed', { exact: true }).first().click()
  await expect(page.getByRole('rowheader', { name: 'sessionid' })).toBeVisible()
  expect((await page.goto('/docs/legal'))?.status()).toBe(404)
})

test('a slug no document has is a 404', async ({ page }) => {
  const response = await page.goto('/docs/legal/no-such-document')

  expect(response?.status()).toBe(404)
  await expect(page.getByText('Page not found')).toBeVisible()
})

test('a version published in the admin is what the page shows, its contents behind a button that stays in view', async ({ page, browser }) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length === 0, 'the bake chose no documents')
  const [{ key: slug }] = documents
  const path = pathOf(slug)
  const title = `Published ${Date.now()}`
  const words = 'Some words to read. '.repeat(400)
  await publishDocument(browser, slug, title, undefined, `## First part\n\n${words}\n\n## Second part\n\n${words}`)

  await page.goto(path)
  await expect(page.getByRole('article').getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByText(/^In force since /)).toBeVisible()
  await page.getByRole('button', { name: 'On this page: First part' }).click()
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Second part' }).click()
  await expect(page).toHaveURL(`${path}#second-part`)
  await expect(page.getByRole('button', { name: 'On this page: Second part' })).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Second part' })).toBeInViewport()
})

test('signing up records which version of each document the new account agreed to', async ({ page, browser }) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length === 0, 'the bake chose no documents')
  await publishDocument(browser, documents[0].key, `Agreed ${Date.now()}`)
  const username = `terms-${Date.now()}`
  await page.goto('/auth/signup')
  const notice = page.getByText(/By continuing, you agree to the/)
  for (const { key: slug } of documents) {
    await expect(notice.locator(`a[href="${pathOf(slug)}"]`)).toBeVisible()
  }
  await signUpAndVerify(page, username, `${username}@example.test`, 'correct-horse-battery-staple')

  const admin = await signInToAdmin(browser)
  // Looked up as the admin would, by the address.
  const found = await admin.request.get(`http://api.{{ cookiecutter.domain }}/v0/users/?search=${username}`)
  const [{ id }] = (await found.json()).results
  await admin.goto(`${ADMIN}/people/${id}`)
  const agreed = admin.getByText('Agreed to').locator('xpath=following-sibling::span[1]')
  await expect(agreed).toContainText(/version \d+ \(English\)/)
  // Each leads to the very version, on the site.
  const link = agreed.getByRole('link').first()
  await expect(link).toHaveAttribute('href', /^http:\/\/[^/]+\/docs\/legal\/[^/]+\/v\d+$/)
  const opened = await admin.request.get((await link.getAttribute('href'))!)
  expect(opened.status()).toBe(200)
  await admin.context().close()
})
