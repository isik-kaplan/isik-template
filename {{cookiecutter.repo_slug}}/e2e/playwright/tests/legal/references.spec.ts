import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'
import { legalDocuments, pathOf, publishDocument, startDraft } from '../legal'

test('a document named in another text is found on typing @, links there, and says what names it', async ({
  page,
  browser,
}) => {
  const documents = await legalDocuments(page.request)
  test.skip(documents.length < 2, 'one document has no other to name')
  const [naming, named] = documents
  const text = `Named ${Date.now()}`
  await publishDocument(browser, named.key, text)

  const admin = await signInToAdmin(browser)
  await startDraft(admin, naming.key, `Naming ${Date.now()}`)
  const body = admin.getByRole('textbox', { name: 'Text in English' })
  await body.press('ControlOrMeta+End')
  await body.pressSequentially(` See @${named.title.slice(0, 4)}`)
  // By its title, which no column of the table holds.
  await admin.getByRole('option', { name: named.title }).getByText(named.title).click()
  await expect(body).toContainText(`See ${named.title}`)
  // Not before it is saved: what is published can't be changed.
  await expect(admin.getByRole('button', { name: 'Publish' })).toBeDisabled()
  await admin.getByRole('tabpanel').getByRole('button', { name: 'Save', exact: true }).click()
  await admin.getByRole('button', { name: 'Publish' }).click()
  await expect(admin.getByRole('button', { name: 'Publish' })).toHaveCount(0)

  await page.goto(pathOf(naming.key))
  await page.getByRole('article').getByRole('link', { name: named.title }).click()
  await expect(page).toHaveURL(new RegExp(`${pathOf(named.key)}$`))
  await expect(page.getByRole('article')).toContainText(text)

  await admin.goto(`${ADMIN}/documents`)
  const panel = admin.getByRole('main').getByRole('region').nth(1)
  await panel.getByRole('link').first().click()
  await expect(
    admin.getByRole('region', { name: 'Named in' }).getByRole('link', { name: naming.title }).first()
  ).toBeVisible()
  await admin.context().close()
})
