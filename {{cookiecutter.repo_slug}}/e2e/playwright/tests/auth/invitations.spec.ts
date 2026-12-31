import { expect, test } from '@playwright/test'

import {
  ADMIN,
  SUPERUSER_PASSWORD,
  act,
  confirming,
  signInToAdmin,
  submitSignup,
} from '../helpers'
import { extractCodeFromEmail, extractLinkFromEmail } from '../mailpit'

// The bake's answer unless the environment says otherwise: off, nothing here is served.
const ON = (process.env.{{ cookiecutter.config_prefix }}__INVITATIONS__ENABLED ?? '{{ "true" if cookiecutter.invitations == "on" else "false" }}') === 'true'

test.skip(!ON, 'invitations are off')

test('an invitation by email brings somebody in as staff, through the link it mails them', async ({ browser }) => {
  const username = `invited-${Date.now()}`
  const email = `${username}@example.test`
  const password = 'correct-horse-battery-staple'

  const admin = await signInToAdmin(browser)
  const sent = admin.getByText(`Invitation sent to ${email}.`)
  // Inviting may make somebody staff, so it asks the superuser to prove it is them; the form is filled afresh after.
  await act(
    admin,
    SUPERUSER_PASSWORD,
    async () => {
      await admin.goto(`${ADMIN}/invitations/new`)
      await admin.getByLabel('Email address').fill(email)
      await admin.getByRole('checkbox', { name: 'Staff' }).check()
      await admin.getByRole('button', { name: 'Send invitation' }).click()
    },
    sent
  )
  await expect(admin.getByRole('cell', { name: email, exact: true })).toBeVisible()
  await admin.context().close()

  const page = await (await browser.newContext()).newPage()
  await page.goto(await extractLinkFromEmail(email, '/auth/invitation/'))
  await expect(page.getByRole('listitem').filter({ hasText: 'Staff access' })).toBeVisible()
  await page.getByRole('button', { name: 'Accept and sign up' }).click()
  await expect(page).toHaveURL('/auth/signup')
  await expect(page.getByText(`invitation, sent to ${email}.`)).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await expect(page.getByLabel('Email')).not.toBeEditable()

  await submitSignup(page, username, email, password)
  // A code, which only the browser that signed up can use, instead of the link everybody else gets.
  await expect(page.getByText('Confirm your address')).toBeVisible()
  await page.getByLabel('Code').fill(await extractCodeFromEmail(email))
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()
  // Staff from the moment they arrive: the admin lets them in.
  await page.goto(`${ADMIN}/`)
  await expect(page).toHaveURL(`${ADMIN}/people`)
})

test('a join link opens signup to whoever holds it, until it is revoked', async ({ browser }) => {
  const label = `link-${Date.now()}`
  const admin = await signInToAdmin(browser)
  await admin.goto(`${ADMIN}/join-links/new`)
  await admin.getByLabel('Name (only people who manage links see it)').fill(label)
  await admin.getByRole('button', { name: 'Make link' }).click()
  await expect(admin).toHaveURL(`${ADMIN}/join-links`)
  const url = await admin.getByRole('textbox', { name: `Link for ${label}` }).inputValue()

  const page = await (await browser.newContext()).newPage()
  await page.goto(url)
  await expect(page.getByText("You're invited")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Decline' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Accept and sign up' }).click()
  await expect(page).toHaveURL('/auth/signup')

  const row = admin.getByRole('row', { name: new RegExp(label) })
  // Revoking cuts off everybody holding the link, so it asks the superuser to prove it is them.
  await act(
    admin,
    SUPERUSER_PASSWORD,
    () => confirming(admin, row.getByRole('button', { name: 'Revoke' }), 'Revoke'),
    admin.getByText('Join link revoked.')
  )
  await admin.context().close()

  await page.goto(url)
  await expect(page.getByText('Invitation unavailable')).toBeVisible()
})
