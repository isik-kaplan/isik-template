import { {% if cookiecutter.legal_documents != "excluded" %}type APIRequestContext, type Browser, {% endif %}type Page, expect } from '@playwright/test'
{%- if cookiecutter.legal_documents != "excluded" %}

import { ADMIN, signInToAdmin } from './helpers'
{%- endif %}

{%- if cookiecutter.legal_documents != "excluded" %}

export type LegalDocument = { key: string; title: string }

/** What the backend declares, maybe nothing, and nothing while they are off; each lives at /docs/legal/<slug>. */
export async function legalDocuments(request: APIRequestContext): Promise<LegalDocument[]> {
  const response = await request.get('http://api.{{ cookiecutter.domain }}/v0/documents/')
  return response.ok() ? await response.json() : []
}

export const pathOf = (slug: string) => `/docs/legal/${slug}`
{%- endif %}

/** Each name the Cookies and Storage page lists, with its type: the page itself, since what it lists is what is on. */
export async function disclosedStorage(page: Page): Promise<{ name: string; type: string }[]> {
  await page.goto('/docs/storage')
  const rows = page.getByRole('region', { name: 'Cookies and Storage' }).getByRole('row')
  await expect(rows.first()).toBeVisible()
  return rows.evaluateAll((all) =>
    all.slice(1).map((row) => ({
      name: row.querySelector('th')?.textContent ?? '',
      type: row.querySelector('td')?.textContent ?? '',
    }))
  )
}

{%- if cookiecutter.legal_documents != "excluded" %}

/** Publishes a version of `slug` reading `text`, through the admin as the superuser, so its page shows it. With `note`
 *  as what changed, everybody has to agree to it, the superuser too: every other spec would find them at that question. */
export async function publishDocument(browser: Browser, slug: string, text: string, note?: string): Promise<void> {
  const admin = await signInToAdmin(browser)
  await admin.goto(`${ADMIN}/documents`)
  // A panel per document, in the order they are declared.
  const documents = await legalDocuments(admin.request)
  const panel = admin.getByRole('main').getByRole('region').nth(documents.findIndex((document) => document.key === slug))
  await panel.getByRole('button', { name: 'New draft' }).click()
  // Numbered versions: the draft takes the next label, so only the dialog's own button is left to press.
  await admin.getByRole('dialog').getByLabel('People must agree to it again').setChecked(note !== undefined)
  await admin.getByRole('dialog').getByRole('button', { name: 'Start draft' }).click()
  await expect(admin).toHaveURL(new RegExp(`${ADMIN}/documents/[0-9a-f-]+$`))
  await admin.getByRole('button', { name: 'Import Markdown' }).first().click()
  await admin.getByLabel('Or read Markdown into the en text').fill(`# ${text}\n\nWritten by the e2e suite.\n`)
  await admin.getByRole('button', { name: 'Read Markdown' }).click()
  await expect(admin.getByRole('textbox', { name: 'Text in en' })).toContainText(text)
  if (note !== undefined) {
    await admin.getByLabel('What changed').fill(note)
    await admin.getByRole('complementary', { name: 'This version' }).getByRole('button', { name: 'Save' }).click()
    await expect(admin.getByText('Saved.').last()).toBeVisible()
  }
  await admin.getByRole('button', { name: 'Publish' }).click()
  await expect(admin.getByRole('button', { name: 'Publish' })).toHaveCount(0)
  await admin.context().close()
}
{%- endif %}
