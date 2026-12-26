import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER, SUPERUSER_PASSWORD, login, signInToAdmin, signUpAndVerify } from '../helpers'
import { legalDocuments, pathOf, publishDocument } from '../legal'

const PASSWORD = 'correct-horse-battery-staple'

test('a new version that needs agreeing to is asked about on every page, and then not again', async ({
  page,
  browser,
}) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length === 0, 'the bake chose no documents')
  const [{ key: slug, title }] = documents
  const username = `agrees-${Date.now()}`
  await signUpAndVerify(page, username, `${username}@example.test`, PASSWORD)
  await login(page, username, PASSWORD)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  const heading = page.getByRole('heading', { level: 1, name: 'Before you go on' })
  const text = `Agree ${Date.now()}`
  const note = `Refunds take a day. ${Date.now()}`
  try {
    await publishDocument(browser, slug, text, note)

    await page.goto('/profile/emails')
    await expect(heading).toBeFocused()
    const section = page.getByRole('region', { name: title })
    await expect(section.getByText(note)).toBeVisible()
    const link = section.getByRole('link')
    await expect(link).toHaveAttribute('href', new RegExp(`${pathOf(slug)}/v`))

    // The link, which the mail about the version has too, opens that version's text.
    await page.goto((await link.getAttribute('href'))!)
    await expect(page.getByRole('article')).toContainText(text)

    // The documents, and the page people leave from, open without agreeing.
    await page.goto(pathOf(slug))
    await expect(page.getByRole('article')).toBeVisible()
    await expect(heading).toHaveCount(0)
    await page.goto('/profile/emails')
    await page.getByRole('link', { name: 'Delete your account' }).click()
    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()

    // Agreeing opens the very page that was asked for.
    await page.goto('/profile/emails')
    const goOn = page.getByRole('button', { name: 'Continue', exact: true })
    await expect(goOn).toBeDisabled()
    await page.getByRole('checkbox', { name: `I agree to the ${title}` }).check()
    await goOn.click()
    await expect(heading).toHaveCount(0)
    await expect(page).toHaveURL('/profile/emails')
    await expect(page.getByText(`${username}@example.test`).first()).toBeVisible()
    const asked = page.waitForResponse((response) => response.url().includes('/v0/document-agreements/'))
    await page.reload()
    expect(await (await asked).json()).toEqual([])
  } finally {
    // The superuser owes it too: never asked in the admin, but on the app, where later specs sign them in.
    const admin = await signInToAdmin(browser)
    await expect(admin.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0)
    await admin.goto(`${ADMIN}/documents`)
    await expect(admin.getByRole('main').getByRole('region').first()).toBeVisible()
    await admin.context().close()
    const app = await (await browser.newContext()).newPage()
    await login(app, SUPERUSER, SUPERUSER_PASSWORD)
    await app.getByRole('checkbox', { name: `I agree to the ${title}` }).check()
    await app.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(app.getByText(`Signed in as ${SUPERUSER}.`)).toBeVisible()
    await app.context().close()
  }
})
