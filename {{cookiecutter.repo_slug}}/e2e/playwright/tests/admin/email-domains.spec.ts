import type { Browser } from '@playwright/test'
import { expect, test } from '@playwright/test'

import { ADMIN, SUPERUSER_PASSWORD, act, confirming, signInToAdmin } from '../helpers'

const NAME = 'Browser test domains'

async function removeList(browser: Browser) {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/email-domains`)
  await expect(page.getByRole('heading', { level: 1, name: 'Email domains' })).toBeVisible()
  const list = page.getByRole('link', { name: NAME })
  if (await list.isVisible()) {
    await list.click()
    const gone = page.getByText('List deleted.', { exact: true })
    const remove = page.getByRole('button', { name: 'Delete' })
    await act(page, SUPERUSER_PASSWORD, () => confirming(page, remove, 'Delete'), gone)
  }
  await page.context().close()
}
{%- if cookiecutter.refuse_temporary_emails == "site" %}

async function refuse(browser: Browser, refusing: boolean) {
  const page = await signInToAdmin(browser)
  await page.goto(`${ADMIN}/settings`)
  const refusal = page.getByLabel('Refuse temporary email addresses')
  if ((await refusal.isChecked()) !== refusing) {
    const saved = page.getByText('Saved.', { exact: true })
    await act(
      page,
      SUPERUSER_PASSWORD,
      async () => {
        await refusal.setChecked(refusing)
        await page.locator('form', { has: refusal }).getByRole('button', { name: 'Save' }).click()
      },
      saved
    )
  }
  await page.context().close()
}
{%- endif %}

test.afterEach(async ({ browser }) => {
  await removeList(browser)
{%- if cookiecutter.refuse_temporary_emails == "site" %}
  await refuse(browser, false)
{%- endif %}
})

test('staff list a domain, and {% if cookiecutter.refuse_temporary_emails == "off" %}the page says it is not used yet{% else %}nobody signs up with an address on it{% endif %}', async ({ browser{% if cookiecutter.refuse_temporary_emails != "off" %}, page{% endif %} }) => {
{%- if cookiecutter.refuse_temporary_emails == "site" %}
  await refuse(browser, true)
{%- endif %}
  const admin = await signInToAdmin(browser)
  await admin.goto(`${ADMIN}/email-domains/new`)
  const listed = admin.getByRole('row', { name: new RegExp(NAME) })
  await act(
    admin,
    SUPERUSER_PASSWORD,
    async () => {
      await admin.getByLabel('Name').fill(NAME)
      await admin.getByLabel('Domains', { exact: true }).fill('throwaway.example # ours\n@other.example')
      await admin.getByRole('button', { name: 'Create' }).click()
    },
    listed
  )
  await expect(listed.getByRole('cell', { name: '2', exact: true })).toBeVisible()
{%- if cookiecutter.refuse_temporary_emails == "off" %}
  await expect(admin.getByText(/^Temporary addresses are let in at the moment/)).toBeVisible()
{%- endif %}
  await admin.context().close()
{%- if cookiecutter.refuse_temporary_emails != "off" %}

  await page.goto('/auth/signup')
  await page.getByLabel('Username').fill('throwaway')
  await page.getByLabel('Email').fill('somebody@mail.throwaway.example')
{%- if cookiecutter.phone == "required" %}
  await page.getByLabel('Phone number').fill('+4915112345678')
{%- endif %}
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery staple')
  await page.getByRole('button', { name: 'Sign up' }).click()
  await expect(page.getByText("Temporary email addresses aren't accepted. Use one you'll keep.")).toBeVisible()
  await expect(page).toHaveURL('/auth/signup')
{%- endif %}
})
