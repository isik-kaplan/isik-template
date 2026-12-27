import { readFile } from 'node:fs/promises'

{% if cookiecutter.people_export == "site" %}import type { Browser } from '@playwright/test'
{% endif %}import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER, {% if cookiecutter.people_export == "site" %}SUPERUSER_PASSWORD, act, {% endif %}signInToAdmin } from '../helpers'
{%- if cookiecutter.people_export == "site" %}

async function allow(browser: Browser, allowed: boolean) {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/settings`)
  const exporting = page.getByLabel('Staff may export people')
  if ((await exporting.isChecked()) !== allowed) {
    const saved = page.getByText('Saved.', { exact: true })
    await act(
      page,
      SUPERUSER_PASSWORD,
      async () => {
        await exporting.setChecked(allowed)
        await page.locator('form', { has: exporting }).getByRole('button', { name: 'Save' }).click()
      },
      saved
    )
  }
  await page.context().close()
}

test.beforeEach(({ browser }) => allow(browser, true))
test.afterEach(({ browser }) => allow(browser, false))
{%- endif %}
{%- if cookiecutter.people_export == "off" %}

test('nobody is offered an export while it is switched off', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0)
  await page.context().close()
})
{%- else %}

test('the people found are exported in the background, downloaded, and the run is on record', async ({ browser }) => {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/people?search=${encodeURIComponent(SUPERUSER)}`)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page.getByRole('button', { name: 'Person', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Username' }).check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('columnheader', { name: 'Username' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Export 1 person' }).click()

  // The worker makes it, and the page follows by itself.
  const file = page.getByRole('status').getByText('Download the file')
  await expect(file).toBeVisible({ timeout: 30_000 })
  const downloading = page.waitForEvent('download')
  await file.click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^people-\d{4}-\d\d-\d\d\.csv$/)
  const lines = (await readFile(await download.path(), 'utf8')).replace('\ufeff', '').trim().split(/\r?\n/)
  expect(lines).toEqual(['Username', SUPERUSER])

  await page.getByRole('link', { name: 'Exports of people' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Exports of people' })).toBeVisible()
  await page.goto(`${ADMIN}/task-runs?task=people.export`)
  await expect(page.getByRole('row').filter({ hasText: 'Done' }).first()).toBeVisible()
  await page.context().close()
})
{%- endif %}
