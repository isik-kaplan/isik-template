import { expect, test } from '@playwright/test'

import { ADMIN, signInToAdmin } from '../helpers'
import { legalDocuments } from '../legal'

// Staff saw a first save land and every later one send nothing (2026-12-22): each save here must reach the server.
test('staff save a text, change it and save it again, then save it in a second language', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  const documents = await legalDocuments(page.request)
  test.skip(documents.length === 0, 'this project declares no legal documents')
  await page.goto(`${ADMIN}/documents`)
  await page.getByRole('main').getByRole('region').first().getByRole('button', { name: 'New draft' }).click()
  await page.getByRole('region', { name: 'New draft' }).getByRole('button', { name: 'Start draft' }).click()
  await expect(page).toHaveURL(new RegExp(`${ADMIN}/documents/[0-9a-f-]+$`))

  async function save(language: string, words: string, method: 'POST' | 'PATCH') {
    const text = page.getByRole('textbox', { name: `Text in ${language}` })
    await text.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.type(` ${words}`)
    const sent = page.waitForRequest(
      (request) => request.method() === method && request.url().includes('/v0/document-texts/')
    )
    await page.getByRole('tabpanel').getByRole('button', { name: 'Save', exact: true }).click()
    expect((await (await sent).response())?.ok()).toBe(true)
    await expect(page.getByText('Saved.').last()).toBeVisible()
    await expect(text).toContainText(words)
  }

  await save('English', 'First words.', 'POST')
  await save('English', 'Second words.', 'PATCH')
  await save('English', 'Third words.', 'PATCH')
  await page.getByRole('tab', { name: 'Türkçe' }).click()
  await save('Türkçe', 'Birinci.', 'POST')
  await save('Türkçe', 'İkinci.', 'PATCH')

  // Kept, not only shown: a fresh load reads both back from the server.
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Text in English' })).toContainText('Third words.')
  await page.getByRole('tab', { name: 'Türkçe' }).click()
  await expect(page.getByRole('textbox', { name: 'Text in Türkçe' })).toContainText('İkinci.')
})
