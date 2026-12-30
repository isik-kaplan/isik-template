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
  const listed = page.getByRole('region', { name: 'Cookies and Storage' })
  await expect(listed.locator('summary').first()).toBeVisible()
  for (const group of await listed.locator('summary').all()) await group.click()
  const rows = listed.locator('tbody tr')
  await expect(rows.first()).toBeVisible()
  return rows.evaluateAll((all) =>
    all.map((row) => ({
      name: row.querySelector('th')?.textContent ?? '',
      // The small line says the type, then who sets it.
      type: row.querySelector('small')?.textContent?.split(',')[0] ?? '',
    }))
  )
}

{%- if cookiecutter.legal_documents != "excluded" %}

/** Starts a draft of `slug` in the admin, its English text a heading of `text` and `body` below; `reaccept` asks again. */
export async function startDraft(admin: Page, slug: string, text: string, reaccept = false, body = 'Written by the e2e suite.'): Promise<void> {
  await admin.goto(`${ADMIN}/documents`)
  // A panel per document, in the order they are declared.
  const documents = await legalDocuments(admin.request)
  const panel = admin.getByRole('main').getByRole('region').nth(documents.findIndex((document) => document.key === slug))
  await panel.getByRole('button', { name: 'New draft' }).click()
  // Numbered versions: the draft takes the next label, so only the form's own button is left to press.
  await admin.getByRole('region', { name: 'New draft' }).getByLabel('People must agree to it again').setChecked(reaccept)
  await admin.getByRole('region', { name: 'New draft' }).getByRole('button', { name: 'Start draft' }).click()
  await expect(admin).toHaveURL(new RegExp(`${ADMIN}/documents/[0-9a-f-]+$`))
  await admin.getByRole('button', { name: 'Import Markdown' }).first().click()
  await admin.getByLabel('Or read Markdown into the English text').fill(`# ${text}\n\n${body}\n`)
  await admin.getByRole('button', { name: 'Read Markdown' }).click()
  await expect(admin.getByRole('textbox', { name: 'Text in English' })).toContainText(text)
}

/** Publishes a version of `slug` reading `text`, through the admin as the superuser, so its page shows it. With `note`
 *  as what changed, everybody has to agree to it, the superuser too: every other spec would find them at that question. */
export async function publishDocument(browser: Browser, slug: string, text: string, note?: string, body?: string): Promise<void> {
  const admin = await signInToAdmin(browser)
  await startDraft(admin, slug, text, note !== undefined, body)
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
