{% if cookiecutter.legal_documents != "excluded" -%}
import { type APIRequestContext, type Browser, expect } from '@playwright/test'
{% endif -%}
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
{%- if cookiecutter.legal_documents != "excluded" %}

import { ADMIN, signInToAdmin } from './helpers'
{%- endif %}

// The web app's legal folder, mounted read-only.
const LEGAL = '/legal'

{%- if cookiecutter.legal_documents != "excluded" %}

export type LegalDocument = { key: string; title: string; discloses_storage: boolean }

/** What the backend declares, maybe nothing, and nothing while they are off; each lives at /docs/legal/<slug>. */
export async function legalDocuments(request: APIRequestContext): Promise<LegalDocument[]> {
  const response = await request.get('http://api.{{ cookiecutter.domain }}/v0/documents/')
  return response.ok() ? await response.json() : []
}

export const pathOf = (slug: string) => `/docs/legal/${slug}`
{%- endif %}

export const STORAGE_ITEMS: { name: string; kind: 'cookie' | 'localStorage' }[] = JSON.parse(
  readFileSync(join(LEGAL, 'storage.json'), 'utf8')
).items

{%- if cookiecutter.legal_documents != "excluded" %}

/** Publishes a version of `slug` reading `text`, through the admin as the superuser, so its page shows it. */
export async function publishDocument(browser: Browser, slug: string, text: string): Promise<void> {
  const admin = await signInToAdmin(browser)
  await admin.goto(`${ADMIN}/documents`)
  // A panel per document, in the order they are declared.
  const documents = await legalDocuments(admin.request)
  const panel = admin.getByRole('main').getByRole('region').nth(documents.findIndex((document) => document.key === slug))
  await panel.getByRole('button', { name: 'New draft' }).click()
  // Numbered versions: the draft takes the next label, so only the dialog's own button is left to press.
  await admin.getByRole('dialog').getByRole('button', { name: 'Start draft' }).click()
  await expect(admin).toHaveURL(new RegExp(`${ADMIN}/documents/[0-9a-f-]+$`))
  await admin.getByRole('button', { name: 'Import Markdown' }).first().click()
  await admin.getByLabel('Or read Markdown into the en text').fill(`# ${text}\n\nWritten by the e2e suite.\n`)
  await admin.getByRole('button', { name: 'Read Markdown' }).click()
  await expect(admin.getByRole('textbox', { name: 'Text in en' })).toContainText(text)
  await admin.getByRole('button', { name: 'Publish' }).click()
  await expect(admin.getByRole('button', { name: 'Publish' })).toHaveCount(0)
  await admin.context().close()
}
{%- endif %}
