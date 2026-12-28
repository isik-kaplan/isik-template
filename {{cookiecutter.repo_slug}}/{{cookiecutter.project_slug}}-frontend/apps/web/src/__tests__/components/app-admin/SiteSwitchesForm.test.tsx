import { SiteSwitchesForm } from '@/components/app-admin/SiteSwitchesForm'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Settings = Parameters<typeof SiteSwitchesForm>[0]['settings']
// Everything left to the admin: what the site settings hold is what shows.
const OPEN = {
  mfa_required: null,
  mfa_required_from: null,
  mfa_pause_tokens: null,
  self_deletion: null,
  deletion_after_days: null,
{%- if cookiecutter.oauth_provider != "excluded" %}
  oauth_provider_mode: null,
{%- endif %}
  app_session_days: null,
  offered_languages: null,
{%- if cookiecutter.profile_photo != "excluded" %}
  profile_photo: null,
{%- endif %}
  delete_inactive: null,
  inactive_after_days: null,
  inactive_warning_days: null,
  minimum_age: null,
  store_age_check: null,
  refuse_temporary_emails: null,
  unclear_bounces: null,
{%- if cookiecutter.data_export != "excluded" %}
  data_export: null,
  data_export_every_days: null,
  data_export_keep_days: null,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  people_export: null,
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
  offline: null,
  offline_days: null,
{%- endif %}
}
const SETTINGS = {
  mfa_required: 'off',
  mfa_required_from: null,
  mfa_pause_tokens: false,
  self_deletion: true,
  deletion_after_days: 14,
{%- if cookiecutter.oauth_provider != "excluded" %}
  oauth_provider_mode: 'off',
{%- endif %}
  app_session_days: 90,
  // None chosen yet: every language shipped is offered.
  offered_languages: null,
  languages: ['en', 'de', 'tr'],
{%- if cookiecutter.profile_photo != "excluded" %}
  profile_photo: true,
{%- endif %}
  delete_inactive: false,
  inactive_after_days: 730,
  inactive_warning_days: 30,
  minimum_age: 0,
  store_age_check: false,
  refuse_temporary_emails: false,
  unclear_bounces: 3,
{%- if cookiecutter.data_export != "excluded" %}
  data_export: true,
  data_export_every_days: 1,
  data_export_keep_days: 7,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  people_export: false,
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
  offline: false,
  offline_days: 30,
{%- endif %}
  fixed: OPEN,
} as unknown as Settings
const ETAG = '"3"'
const GROUPS = [
  'Two-factor authentication',
  'Deleting accounts',
{%- if cookiecutter.oauth_provider != "excluded" %}
  'Signing in to other apps',
{%- endif %}
  'Mobile app',
  'Languages',
  'Temporary email addresses',
  'Mail that comes back',
{%- if cookiecutter.profile_photo != "excluded" %}
  'Profile photos',
{%- endif %}
  'Accounts nobody uses',
  'Age',
{%- if cookiecutter.data_export != "excluded" %}
  'Downloading your data',
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  'Exporting people',
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
  'Working offline',
{%- endif %}
]
const FIXED = 'Set in the server configuration.'

// A checkbox's label holds its hint too, so it is found by how it starts.
const control = (name: string) => screen.getByLabelText(new RegExp(`^${name}`)) as HTMLInputElement

function answering(status: number, body: unknown) {
  const fetchMock = vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  )
  globalThis.fetch = fetchMock
  return async () => (fetchMock.mock.calls[0] as unknown as [Request])[0]
}

describe('SiteSwitchesForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('shows what the site holds, every control open, and nothing to save until one changes', () => {
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    expect(control('Who must have it').value).toBe('off')
    expect(control('Required from').value).toBe('')
    expect(control('People may delete their own account').checked).toBe(true)
    expect(control('Days to change their mind').value).toBe('14')
    expect(screen.queryByText(FIXED)).toBeNull()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('names every choice, each group of switches, and what each switch does', () => {
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)
    const options = (name: string) => Array.from(control(name).querySelectorAll('option')).map((o) => o.textContent)

    expect(options('Who must have it')).toEqual(['Nobody', 'Superusers', 'Staff and superusers', 'Everyone'])
{%- if cookiecutter.oauth_provider != "excluded" %}
    expect(options('Other apps signing people in with this site')).toEqual([
      'Off',
      'Each app approved by a superuser',
      'Every app at once',
    ])
{%- endif %}
    for (const name of GROUPS) expect(screen.getByRole('group', { name }).tagName).toBe('FIELDSET')
    for (const hint of [
      'Before this day they are reminded; from it they must have one. Empty: at once.',
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
      'Their tokens stop working until they set one up.',
{%- endif %}
      "Staff who may delete accounts still can, from a person's page.",
      'Using the app renews it. 0 keeps it signed in until they sign out.',
      'The languages people may see and pick. The default is always offered: everything falls back to it.',
    ])
      expect(screen.getByText(hint)).toBeTruthy()
  })

  it('says so in its own words when saving fails with nothing to show', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 500 }))
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    await userEvent.click(control('People may delete their own account'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(toast.error).toHaveBeenCalledWith('Could not save the settings.')
  })

  it('sends only what changed, against the version shown', async () => {
    const sent = answering(200, SETTINGS)
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    await userEvent.selectOptions(control('Who must have it'), 'staff')
    await userEvent.type(control('Required from'), '2027-03-04')
    await userEvent.click(control('People may delete their own account'))
    await userEvent.clear(control('Days to change their mind'))
    await userEvent.type(control('Days to change their mind'), '30')
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
    await userEvent.click(control('Pause tokens of people without it'))
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    await userEvent.selectOptions(control('Other apps signing people in with this site'), 'approval')
{%- endif %}
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const request = await sent()
    expect(request.headers.get('If-Match')).toBe(ETAG)
    expect(await request.json()).toEqual({
      mfa_required: 'staff',
      mfa_required_from: '2027-03-04',
      self_deletion: false,
      deletion_after_days: 30,
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
      mfa_pause_tokens: true,
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
      oauth_provider_mode: 'approval',
{%- endif %}
      mail_the_people_signed_out: false,
    })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('offers every shipped language until some are picked, the default always, and sends them in catalog order', async () => {
    const sent = answering(200, SETTINGS)
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    expect(['English', 'Deutsch', 'Türkçe'].map((name) => control(name).checked)).toEqual([true, true, true])
    expect(control('English').disabled).toBe(true)
    await userEvent.click(control('Deutsch'))
    await userEvent.click(control('Türkçe'))
    await userEvent.click(control('Türkçe'))
    await userEvent.clear(control('Days the app stays signed in unused'))
    await userEvent.type(control('Days the app stays signed in unused'), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (await sent()).json()).toEqual({
      app_session_days: 0,
      offered_languages: ['en', 'tr'],
      mail_the_people_signed_out: false,
    })
  })

  it('counts a language ticked off and on again as no change', async () => {
    const picked = { ...SETTINGS, offered_languages: ['en', 'tr'] } as Settings
    render(<SiteSwitchesForm settings={picked} etag={ETAG} mayChange />)

    expect(control('Deutsch').checked).toBe(false)
    await userEvent.click(control('Türkçe'))
    await userEvent.click(control('Türkçe'))

    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the languages and days the server configuration fixes, greyed out', () => {
    const fixed = { ...OPEN, app_session_days: 0, offered_languages: ['en'] }
    const settings = { ...SETTINGS, fixed } as Settings
    render(<SiteSwitchesForm settings={settings} etag={ETAG} mayChange />)

    expect([control('Days the app stays signed in unused').value, control('Türkçe').checked]).toEqual(['0', false])
    expect([control('Days the app stays signed in unused').disabled, control('Türkçe').disabled]).toEqual([true, true])
    // Once for the days and once for the languages.
    expect(screen.getAllByText(FIXED).map(({ className }) => className)).toEqual(
      Array(2).fill('text-xs text-muted-foreground')
    )
  })

  it('holds the days before a deletion, and those the app stays signed in, to what the API takes', () => {
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)
    const held = [/^Days to change/, /^Days the app stays/].map((name) => screen.getByLabelText<HTMLInputElement>(name))
    expect(held.map(({ min, max }) => [min, max])).toEqual([
      ['1', '365'],
      ['0', '3650'],
    ])
    expect(screen.queryByText(FIXED)).toBeNull()
  })

  it.each<[string, string, number | boolean, string, [number, number]?]>([
{%- if cookiecutter.profile_photo != "excluded" %}
    [
      'People may have a profile photo',
      'profile_photo',
      false,
      'Off, the photos already there are hidden, not deleted.',
    ],
{%- endif %}
    [
      'Delete accounts nobody uses',
      'delete_inactive',
      true,
      'Their people are warned by mail first, and using the account keeps it. Never staff.',
    ],
    [
      'Days unused before an account is deleted',
      'inactive_after_days',
      400,
      'Counted from the last time they used the app or the site.',
      [90, 3650],
    ],
    ['Days of warning before it', 'inactive_warning_days', 14, 'When the mail warning them goes out.', [7, 89]],
    [
      'Youngest age for an account',
      'minimum_age',
      16,
      'By the birth date they give at signup. 0 asks nobody.',
      [0, 25],
    ],
    [
      'Ask the app stores for the age group',
      'store_age_check',
      true,
      'The mobile app asks where the law requires it. Needs an age above.',
    ],
    [
      'Refuse temporary email addresses',
      'refuse_temporary_emails',
      true,
      'By the lists under Email domains. Accounts already made and the invited are not touched.',
    ],
    [
      'Refusals before an address counts as bad',
      'unclear_bounces',
      5,
      "Emails sent back without a clear reason. An address that doesn't exist counts at once. Notices then skip email; what people ask for is still sent.",
      [1, 20],
    ],
{%- if cookiecutter.data_export != "excluded" %}
    ['People may download their data', 'data_export', false, 'Off, staff may still send somebody theirs.'],
    [
      'Days between two exports',
      'data_export_every_days',
      3,
      'How long somebody waits before asking again. 0 lets them ask at any time.',
      [0, 365],
    ],
    [
      'Days an export can be downloaded',
      'data_export_keep_days',
      9,
      'After that the file is deleted, and they can ask for a new one.',
      [1, 90],
    ],
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    [
      'Staff may export people',
      'people_export',
      true,
      'Only those with the permission to. Files already made stay as they are.',
    ],
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    [
      'People may keep a copy of their own data on their device',
      'offline',
      true,
      'Their inbox and profile then open without internet, and what they change there is sent later.',
    ],
    ['Days a device keeps its copy', 'offline_days', 9, 'Counted from the last time it was online.', [1, 90]],
{%- endif %}
  ])('lets staff change "%s", within its bounds, and says what it does', async (label, name, value, hint, bounds) => {
    const sent = answering(200, SETTINGS)
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    expect(screen.getByText(hint)).toBeTruthy()
    if (bounds) {
      expect([control(label).min, control(label).max]).toEqual(bounds.map(String))
      await userEvent.clear(control(label))
      await userEvent.type(control(label), String(value))
    } else {
      expect(control(label).checked).toBe(!value)
      await userEvent.click(control(label))
    }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (await sent()).json()).toEqual({ [name]: value, mail_the_people_signed_out: false })
  })

  it.each<[string, string, number | boolean]>([
{%- if cookiecutter.profile_photo != "excluded" %}
    ['People may have a profile photo', 'profile_photo', false],
{%- endif %}
    ['Delete accounts nobody uses', 'delete_inactive', true],
    ['Days unused before an account is deleted', 'inactive_after_days', 400],
    ['Days of warning before it', 'inactive_warning_days', 14],
    ['Youngest age for an account', 'minimum_age', 16],
    ['Ask the app stores for the age group', 'store_age_check', true],
    ['Refuse temporary email addresses', 'refuse_temporary_emails', true],
    ['Refusals before an address counts as bad', 'unclear_bounces', 5],
{%- if cookiecutter.data_export != "excluded" %}
    ['People may download their data', 'data_export', false],
    ['Days between two exports', 'data_export_every_days', 3],
    ['Days an export can be downloaded', 'data_export_keep_days', 9],
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    ['Staff may export people', 'people_export', true],
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    ['People may keep a copy of their own data on their device', 'offline', true],
    ['Days a device keeps its copy', 'offline_days', 9],
{%- endif %}
  ])('shows "%s" as the server configuration fixes it, greyed out', (label, name, value) => {
    const settings = { ...SETTINGS, fixed: { ...OPEN, [name]: value } } as Settings
    render(<SiteSwitchesForm settings={settings} etag={ETAG} mayChange />)

    const found = control(label)
    expect([found.disabled, found.type === 'checkbox' ? found.checked : Number(found.value)]).toEqual([true, value])
    expect(screen.getAllByText(FIXED)).toHaveLength(1)
  })

  it('clears a day back to at once', async () => {
    const sent = answering(200, SETTINGS)
    const dated = { ...SETTINGS, mfa_required_from: '2027-01-02' }
    render(<SiteSwitchesForm settings={dated} etag={ETAG} mayChange />)

    await userEvent.clear(control('Required from'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (await sent()).json()).toEqual({ mfa_required_from: null, mail_the_people_signed_out: false })
  })

  it("shows what the server configuration fixes, greyed out and never sent, with the site's own value hidden", async () => {
    const sent = answering(200, SETTINGS)
    const fixed = { ...OPEN, mfa_required: 'everyone', mfa_required_from: '', self_deletion: false }
    const settings = { ...SETTINGS, fixed } as Settings
    render(<SiteSwitchesForm settings={settings} etag={ETAG} mayChange />)

    expect([control('Who must have it').value, control('Who must have it').disabled]).toEqual(['everyone', true])
    expect(control('Required from').disabled).toBe(true)
    expect(control('People may delete their own account').checked).toBe(false)
    expect(control('People may delete their own account').disabled).toBe(true)
    expect(screen.getAllByText(FIXED)).toHaveLength(3)

    await userEvent.clear(control('Days to change their mind'))
    await userEvent.type(control('Days to change their mind'), '7')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (await sent()).json()).toEqual({ deletion_after_days: 7, mail_the_people_signed_out: false })
  })

  it('reloads what is current when somebody saved first, claiming nothing', async () => {
    answering(412, { detail: 'Changed.', code: 'precondition_failed', current: SETTINGS })
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange />)

    await userEvent.click(control('People may delete their own account'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(toast.success).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
  })

  it("names a rule of the project's own by its path, with nothing to choose", () => {
    const fixed = { ...OPEN, mfa_required: 'apps.users.rules.admins' }
    const settings = { ...SETTINGS, fixed } as Settings
    render(<SiteSwitchesForm settings={settings} etag={ETAG} mayChange />)

    expect(screen.queryByRole('combobox', { name: 'Who must have it' })).toBeNull()
    const rule = screen.getByText('apps.users.rules.admins')
    expect([rule.tagName, document.getElementById(rule.getAttribute('aria-labelledby')!)?.textContent]).toEqual([
      'CODE',
      'Who must have it',
    ])
    expect(screen.getByText(FIXED).className).toBe('text-xs text-muted-foreground')
  })

  it('shows them to read only, with no way to save, to staff without the permission', () => {
    render(<SiteSwitchesForm settings={SETTINGS} etag={ETAG} mayChange={false} />)

    expect(control('Who must have it').disabled).toBe(true)
    expect(control('Days to change their mind').disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })
})
