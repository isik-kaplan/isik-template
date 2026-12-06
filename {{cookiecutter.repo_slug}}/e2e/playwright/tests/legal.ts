import { type Browser, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { ADMIN, signInToAdmin } from './helpers'

// The web app's legal folder, mounted read-only.
const LEGAL = '/legal'

// What the bake chose, maybe nothing; each lives at /docs/legal/<slug>.
export const DOCUMENTS: { slug: string; disclosesStorage?: boolean }[] = JSON.parse(
  readFileSync(join(LEGAL, 'documents.json'), 'utf8')
).documents

export const pathOf = (slug: string) => `/docs/legal/${slug}`

export const STORAGE_ITEMS: { name: string; kind: 'cookie' | 'localStorage' }[] = JSON.parse(
  readFileSync(join(LEGAL, 'storage.json'), 'utf8')
).items

/** Publishes a version of `slug` reading `text`, through the admin as the superuser, so its page shows it. */
export async function publishDocument(browser: Browser, slug: string, text: string): Promise<void> {
  const admin = await signInToAdmin(browser)
  await admin.goto(`${ADMIN}/documents`)
  await admin.locator(`section[aria-labelledby="document-${slug}"]`).getByRole('button', { name: 'New draft' }).click()
  await expect(admin).toHaveURL(new RegExp(`${ADMIN}/documents/[0-9a-f-]+$`))
  await admin.getByLabel('Or read Markdown into the en text').fill(`# ${text}\n\nWritten by the e2e suite.\n`)
  await admin.getByRole('button', { name: 'Read Markdown' }).first().click()
  await expect(admin.getByRole('textbox', { name: 'Text in en' })).toContainText(text)
  await admin.getByRole('button', { name: 'Publish' }).click()
  await expect(admin.getByRole('button', { name: 'Publish' })).toHaveCount(0)
  await admin.context().close()
}
