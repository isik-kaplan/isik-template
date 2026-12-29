import { AutoFormButton } from '@/components/app-auth/AutoFormButton'
import { LanguageSwitcher } from '@/components/app-auth/LanguageSwitcher'
import { PasswordInput } from '@/components/app-auth/PasswordInput'
{%- if cookiecutter.social_login != "excluded" %}
import { SocialLoginButtons } from '@/components/app-auth/SocialLoginButtons'
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
import { LegalBar } from '@/components/app-legal/LegalBar'
{%- endif %}
import { BulkActions, BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import {
  EditAction,
  EditModeProvider,
  SaveActions,
  WhileEditing,
  WhileReading,
  useEditMode,
} from '@/components/app/EditMode'
import { Editor } from '@/components/app/Editor'
import { SelectFilter } from '@/components/app/Filters/SelectFilter'
import { Drawer, DrawerContent } from '@/components/base/drawer'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'

{% if cookiecutter.legal_documents != "excluded" -%}
import { LEGAL_DOCUMENTS } from '@/__tests__/support/legalDocumentList'
{% endif -%}
import { i18next, useClientTranslation } from '@/i18n/client'
import { LanguageProvider } from '@/lib/LanguageContext'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalHref } from '@/lib/legalDocuments'
{%- endif %}
import { profileSections } from '@/lib/profileSections'
{%- if cookiecutter.legal_documents != "excluded" %}
import { STORAGE_PAGE } from '@/lib/storageDisclosure'
{%- endif %}

import { words } from '../../support/arbitraries'
import { freshDom } from '../../support/dom'
import { navigation } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const config = vi.hoisted(() => ({
  DOMAIN: 'test-project.test',
  WEBHOOKS: { ENABLED: true },
  PERSONAL_ACCESS_TOKENS: { ENABLED: true },
  MFA: { ENABLED: true },
{%- if cookiecutter.legal_documents != "excluded" %}
  LEGAL_DOCUMENTS: { ENABLED: true },
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
  SOCIAL_LOGIN: { ENABLED: true, PROVIDERS: [] as string[], ICONS: [] as string[], ADMIN_ONLY: [] as string[] },
{%- endif %}
}))
vi.mock('@/config/public', () => ({ CONFIG: config }))
const project = vi.hoisted(() => ({ phone: 'required' as 'none' | 'optional' | 'required' }))
vi.mock('@/config/phone', () => ({
  phoneRequirement: () => project.phone,
}))

// A project generated with one language, whatever this one was generated with.
const spoken = vi.hoisted(() => ({ only: null as string[] | null, real: [] as string[] }))
vi.mock('@/i18n/config', async (actual) => {
  const real = await actual<typeof import('@/i18n/config')>()
  spoken.real.push(...real.languages)
  return Object.defineProperty({ ...real }, 'languages', { get: () => spoken.only ?? real.languages, enumerable: true })
})

const settle = (ms = 0) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

describe('a password field', () => {
  test.prop([fc.nat(5)])(
    'shows what was typed after an odd number of presses of its eye, and hides it after an even one',
    (presses) => {
      freshDom()
      render(<PasswordInput aria-label="Secret" defaultValue="hunter22" />)
      for (let press = 0; press < presses; press++) fireEvent.click(screen.getByRole('button'))
      const revealed = presses % 2 === 1
      expect(screen.getByLabelText('Secret').getAttribute('type')).toBe(revealed ? 'text' : 'password')
      expect(screen.getByRole('button', { name: revealed ? 'Hide password' : 'Show password' })).toBeTruthy()
    }
  )
})

describe('a refused field', () => {
  const id = fc.stringMatching(/^[a-z]{1,8}$/)
  test.prop([id, fc.option(words, { nil: undefined }), fc.option(id, { nil: undefined }), fc.boolean()], {
    examples: [
      ['email', 'Required.', undefined, true],
      ['email', 'Required.', 'hint', false],
      ['email', undefined, 'hint', true],
    ],
  })('is marked and described by its error, after its hint, while there is one', (field, error, hint, own) => {
    freshDom()
    // The input's own error line, or one drawn beside it.
    render(
      own ? (
        <Input id={field} aria-label="Field" aria-describedby={hint} errorText={error} />
      ) : (
        <>
          <input id={field} aria-label="Field" {...refusedBy(field, error, hint)} />
          <FieldError field={field}>{error}</FieldError>
          <FieldError>{error}</FieldError>
        </>
      )
    )

    const [alert, whole] = screen.queryAllByRole('alert')
    expect(alert?.textContent).toBe(error)
    expect(whole?.id).toBe(error === undefined || own ? undefined : '')
    const input = screen.getByRole('textbox')
    expect(input.getAttribute('aria-invalid')).toBe(error === undefined ? null : 'true')
    expect((input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)).toEqual(
      [hint, alert?.id].filter((each) => each !== undefined)
    )
  })
})

describe('edit mode', () => {
  test('is used only inside its provider', () => {
    freshDom()
    const Outside = () => {
      useEditMode()
      return null
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Outside />)).toThrow('within an EditModeProvider')
  })

  for (const saving of [false, true])
    test.prop([fc.boolean(), fc.option(words, { nil: undefined })])(
      `offers editing unless held back, saying why when it says, and while saving says so: ${saving ? 'saving' : 'idle'}`,
      (disabled, reason) => {
        freshDom()
        render(
          <EditModeProvider>
            <EditAction disabled={disabled} disabledReason={reason} />
            <WhileReading>reading</WhileReading>
            <WhileEditing>
              <SaveActions isSubmitting={saving} />
            </WhileEditing>
          </EditModeProvider>
        )
        expect(screen.queryByText(reason ?? '\u0000') !== null).toBe(disabled && reason !== undefined)
        const edit = screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement
        expect(edit.disabled).toBe(disabled)
        if (disabled) return
        fireEvent.click(edit)
        expect(screen.queryByText('reading')).toBeNull()
        expect(screen.getByRole('button', { name: saving ? 'Saving…' : 'Save' })).toBeTruthy()
      }
    )
})

{% if cookiecutter.social_login == "excluded" -%}
describe("the profile's sections", () => {
  test.prop([
    fc.constantFrom(...(['none', 'optional', 'required'] as const)),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
  ])(
    'list phone, two-factor, tokens and the applications only where they exist, each group together and in order',
    (phone, appsOn, staff, tokens, mfa) => {
      project.phone = phone
      config.PERSONAL_ACCESS_TOKENS.ENABLED = tokens
      config.MFA.ENABLED = mfa
      const me = { is_staff: staff, is_superuser: false, permissions: [], applications_on: appsOn } as never
      const sections = profileSections(me)
      const hrefs = sections.map(({ href }) => href)

      expect(hrefs.includes('/profile/phone')).toBe(phone !== 'none')
      expect(hrefs.includes('/profile/applications')).toBe({% if cookiecutter.oauth_provider == "excluded" %}false{% else %}appsOn{% endif %})
      expect(hrefs.includes('/applications')).toBe({% if cookiecutter.oauth_provider == "excluded" %}false{% else %}appsOn{% endif %})
      expect(hrefs.includes('/profile/tokens')).toBe({% if cookiecutter.personal_access_tokens == "excluded" %}false{% else %}tokens{% endif %})
      expect(hrefs.includes('/profile/two-factor')).toBe(mfa)
      // What every account has, whatever was drawn.
      for (const always of ['/profile/details', '/profile/emails', '/profile/password', '/profile/settings'])
        expect(hrefs).toContain(always)
      // A group never comes back after another has started, and a developer may have nothing to see.
      const order = sections.map(({ group }) => group).filter((group, at, all) => at === 0 || group !== all[at - 1])
      expect(['activity', 'account', 'preferences', 'developer'].slice(0, order.length)).toEqual(order)
    }
  )
})
{%- else -%}
const passwords = vi.hoisted(() => ({ signIn: true }))
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => passwords.signIn }))

describe("the profile's sections", () => {
  test.prop([
    fc.constantFrom(...(['none', 'optional', 'required'] as const)),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
    fc.boolean(),
  ])(
    'list phone, password, two-factor, linked accounts, tokens and the applications only where they exist, each group together and in order',
    (phone, appsOn, signsIn, staff, tokens, social, providers, mfa) => {
      project.phone = phone
      config.PERSONAL_ACCESS_TOKENS.ENABLED = tokens
      config.MFA.ENABLED = mfa
      config.SOCIAL_LOGIN.ENABLED = social
      config.SOCIAL_LOGIN.PROVIDERS = providers ? ['github'] : []
      passwords.signIn = signsIn
      const me = { is_staff: staff, is_superuser: false, permissions: [], applications_on: appsOn } as never
      const sections = profileSections(me)
      const hrefs = sections.map(({ href }) => href)

      expect(hrefs.includes('/profile/phone')).toBe(phone !== 'none')
      expect(hrefs.includes('/profile/password')).toBe(signsIn)
      // Nothing to link without a provider configured, so no section.
      expect(hrefs.includes('/profile/connections')).toBe(social && providers)
      expect(hrefs.includes('/profile/applications')).toBe({% if cookiecutter.oauth_provider == "excluded" %}false{% else %}appsOn{% endif %})
      expect(hrefs.includes('/applications')).toBe({% if cookiecutter.oauth_provider == "excluded" %}false{% else %}appsOn{% endif %})
      expect(hrefs.includes('/profile/tokens')).toBe({% if cookiecutter.personal_access_tokens == "excluded" %}false{% else %}tokens{% endif %})
      expect(hrefs.includes('/profile/two-factor')).toBe(mfa)
      // What every account has, whatever was drawn.
      for (const always of ['/profile/details', '/profile/emails', '/profile/settings']) expect(hrefs).toContain(always)
      // A group never comes back after another has started, and a developer may have nothing to see.
      const order = sections.map(({ group }) => group).filter((group, at, all) => at === 0 || group !== all[at - 1])
      expect(['activity', 'account', 'preferences', 'developer'].slice(0, order.length)).toEqual(order)
      expect(order.length).toBeGreaterThanOrEqual(2)
    }
  )
})
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

describe('the bar over a legal page', () => {
  // Each document's page, then the storage list's, in the order it links them.
  const PAGES = [...LEGAL_DOCUMENTS.map(({ key }) => legalHref(key)), STORAGE_PAGE]
  test.prop([fc.option(fc.constantFrom(...PAGES), { nil: null })])(
    'links every page and marks the one shown',
    (here) => {
      freshDom()
      navigation.pathname = here ?? '/docs/legal'
      render(<LegalBar documents={LEGAL_DOCUMENTS} headings={[]} />)
      const links = screen.getAllByRole('link')
      expect(links.map((link) => link.getAttribute('href'))).toEqual(PAGES)
      const marked = links.filter((link) => link.getAttribute('aria-current') === 'page')
      expect(marked.map((link) => link.getAttribute('href'))).toEqual(here ? [here] : [])
    }
  )

  test.prop([fc.array(fc.integer({ min: -500, max: 900 }), { minLength: 1, maxLength: 5 })], {
    examples: [[[121, 400]], [[-10, 120, 121]]],
  })('names the last part scrolled past it, or the first before any is', (drawn) => {
    freshDom()
    // Down the page, as headings are.
    const tops = [...drawn].sort((one, other) => one - other)
    const place = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { top: tops[Number(this.id.slice(1))] } as DOMRect
    })
    const headings = tops.map((_, at) => ({ level: 2 as const, text: `Part ${at}`, id: `p${at}` }))
    render(
      <>
        {headings.map(({ id }) => (
          <p key={id} id={id} />
        ))}
        <LegalBar documents={LEGAL_DOCUMENTS} headings={headings} />
      </>
    )
    const read = Math.max(tops.filter((top) => top <= 120).length - 1, 0)
    expect(screen.getByRole('button').textContent).toBe(`Part ${read}`)
    place.mockRestore()
  })
})
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}

describe('social login buttons', () => {
  test('are none when no provider is configured', () => {
    freshDom()
    config.SOCIAL_LOGIN.PROVIDERS = []
    const { container } = render(
      <SocialLoginButtons action="http://auth.test-project.test/x" callbackUrl="http://test-project.test/y" />
    )
    expect(container.innerHTML).toBe('')
  })
})
{%- endif %}

describe('a button that posts a form', () => {
  test.prop([fc.dictionary(fc.stringMatching(/^[a-z]{1,6}$/), fc.stringMatching(/^[a-z0-9]{0,6}$/), { maxKeys: 3 })])(
    'also does whatever else its click was given, asking for a CSRF cookie first when there is none',
    async (payload) => {
      // Both cookie states in each example: a new visitor has none, and that is the path that reads the session.
      for (const cookie of ['csrftoken=abc; path=/', 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/']) {
        freshDom()
        document.cookie = cookie
        const primed = vi.fn(async (_input: RequestInfo | URL) => new Response(null))
        vi.stubGlobal('fetch', primed)
        const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {})
        const clicked = vi.fn()
        render(
          <AutoFormButton action="http://auth.test-project.test/post" payload={payload} onClick={clicked}>
            Go
          </AutoFormButton>
        )
        fireEvent.click(screen.getByRole('button', { name: 'Go' }))
        expect(clicked).toHaveBeenCalledTimes(1)
        await vi.waitFor(() => expect(submit).toHaveBeenCalled())
        expect(primed).toHaveBeenCalledTimes(cookie.includes('abc') ? 0 : 1)
        submit.mockRestore()
      }
    }
  )
})

describe('a select filter', () => {
  test.prop([fc.uniqueArray(fc.stringMatching(/^[a-z]{2,6}$/), { minLength: 1, maxLength: 3 }), fc.nat()])(
    'puts the chosen value in the address, back on page one',
    (values, pick) => {
      freshDom()
      navigation.push.mockClear()
      navigation.pathname = '/things'
      render(
        <SelectFilter
          name="kind"
          label="Kind"
          anyLabel="Any"
          options={values.map((value) => ({ value, label: value }))}
        />
      )
      const chosen = values[pick % values.length]
      fireEvent.change(screen.getByLabelText('Kind'), { target: { value: chosen } })
      expect(navigation.push).toHaveBeenCalledWith(`/things?kind=${chosen}`)
    }
  )
})

describe('rows picked to act on several', () => {
  test('are picked only inside a selection', () => {
    freshDom()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<RowBox id="a" label="Pick a" />)).toThrow('Inside a BulkSelection only.')
  })

  // Each step a row's box by its place, or the header's box (-1).
  const steps = fc.array(fc.integer({ min: -1, max: 3 }), { maxLength: 6 })
  test.prop([fc.uniqueArray(fc.stringMatching(/^[a-z]{2,6}$/), { minLength: 1, maxLength: 4 }), steps, fc.boolean()], {
    // A row picked, then the rest from the header, then one put back, for an action of each kind: every way the boxes
    // turn and the action reads, every run.
    examples: [
      [['ab', 'cd', 'ef'], [0, -1, 1, -1, -1], true],
      [['ab'], [0], false],
    ],
  })(
    'hold exactly the boxes ticked, and the action runs on those once confirmed, then none',
    async (ids, clicks, destructive) => {
      freshDom()
      const run = vi.fn(async (_ids: string[]) => true)
      const action = { label: 'Archive', confirm: { title: 'Archive them?', description: 'Gone.' }, destructive, run }
      render(
        <BulkSelection ids={ids}>
          <BulkActions count={(picked) => `${picked} picked`} actions={[action]} />
          <SelectAllBox label="Every row" />
          {ids.map((id) => (
            <RowBox key={id} id={id} label={`Pick ${id}`} />
          ))}
        </BulkSelection>
      )
      const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement
      const picked = new Set<string>()
      for (const click of clicks) {
        const id = ids[click]
        if (click === -1) {
          const all = picked.size === ids.length
          picked.clear()
          if (!all) for (const each of ids) picked.add(each)
          fireEvent.click(box('Every row'))
        } else if (id) {
          if (!picked.delete(id)) picked.add(id)
          fireEvent.click(box(`Pick ${id}`))
        }
        expect(ids.filter((each) => box(`Pick ${each}`).checked)).toEqual(ids.filter((each) => picked.has(each)))
        expect([box('Every row').checked, box('Every row').indeterminate]).toEqual([
          picked.size === ids.length,
          picked.size > 0 && picked.size < ids.length,
        ])
        expect(screen.queryByRole('toolbar')?.textContent ?? null).toBe(
          picked.size ? `${picked.size} pickedArchive` : null
        )
      }
      if (picked.size === 0) return

      // Turned down once first: that runs nothing and keeps every pick.
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(run).not.toHaveBeenCalled()
      expect(screen.getByRole('toolbar').textContent).toBe(`${picked.size} pickedArchive`)
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'Archive' }).at(-1)!)
      // The open dialog hides the rest of the page, toolbar included, so its closing is what says the run is over.
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(screen.queryByRole('toolbar')).toBeNull()
      expect([...run.mock.calls[0][0]].sort()).toEqual([...picked].sort())
      expect(ids.some((each) => box(`Pick ${each}`).checked)).toBe(false)
    }
  )
})

describe('the editor', () => {
  test.prop([words])('hands on what was typed into it', async (text) => {
    freshDom()
    const changed = vi.fn()
    const { container } = render(<Editor content="<p></p>" onChange={changed} />)
    await settle(10)
    const surface = container.querySelector('[contenteditable]') as HTMLElement
    surface.innerHTML = `<p>${text}</p>`
    await settle(30)
    expect(changed).toHaveBeenLastCalledWith(`<p>${text}</p>`)
  })
})

describe('a drawer', () => {
  test('is opened only inside its root', () => {
    freshDom()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<DrawerContent>x</DrawerContent>)).toThrow('within a Drawer')
  })

  // One property per backdrop and snap points: a backdrop marking snap points is one draw in six otherwise.
  for (const [modal, snapPoints, label] of [
    [true, [0.5, 1], 'modal, snapping'],
    [true, undefined, 'modal'],
    [false, [], 'not modal, no snap points'],
  ] as const)
    test.prop([fc.constantFrom(...(['down', 'up', 'left', 'right'] as const)), fc.boolean()])(
      `slides from the side it is told, with a handle and a backdrop only when asked, marking its snap points: ${label}`,
      async (side, handle) => {
        freshDom()
        render(
          <Drawer
            open
            swipeDirection={side}
            showSwipeHandle={handle}
            modal={modal}
            snapPoints={snapPoints && [...snapPoints]}
          >
            <DrawerContent>inside</DrawerContent>
          </Drawer>
        )
        await settle()
        const popup = document.querySelector('[data-slot=drawer-popup]') as HTMLElement
        expect(popup.getAttribute('data-swipe-axis')).toBe(side === 'down' || side === 'up' ? 'y' : 'x')
        expect(popup.hasAttribute('data-snap-points')).toBe((snapPoints?.length ?? 0) > 0)
        expect(document.querySelector('[data-slot=drawer-swipe-handle]') !== null).toBe(handle)
        expect(document.querySelector('[data-slot=drawer-overlay]') !== null).toBe(modal)
      }
    )
})

describe('the language switcher', () => {
  test('is not there with only one language to speak', () => {
    freshDom()
    const offered = ['en'] as never
    const { container } = render(
      <LanguageProvider language="en" offered={offered}>
        <LanguageSwitcher />
      </LanguageProvider>
    )
    expect(container.innerHTML).toBe('')
  })

  // Two languages even in a project generated with one, whose switcher would otherwise never show.
  const two = () => (spoken.real.length > 1 ? [...spoken.real] : [spoken.real[0], 'xx'])
  test.prop([fc.nat(), fc.nat()], {
    // The same language and another, every run.
    examples: [
      [0, 0],
      [0, 1],
    ],
  })('saves another language and moves the page to it, and does nothing for the same one', async (from, to) => {
    freshDom()
    navigation.refresh.mockClear()
    spoken.only = two()
    const [current, chosen] = [spoken.only[from % spoken.only.length], spoken.only[to % spoken.only.length]]
    const sent = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
    )
    vi.stubGlobal('fetch', sent)
    render(
      <LanguageProvider language={current as never} offered={spoken.only as never}>
        <LanguageSwitcher />
      </LanguageProvider>
    )
    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }))
    await userEvent.click((await screen.findAllByRole('option'))[spoken.only.indexOf(chosen)])
    if (chosen === current) {
      expect(sent).not.toHaveBeenCalled()
    } else {
      await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      const patch = sent.mock.calls
        .map(([input]) => input as Request)
        .find((request) => request.method === 'PATCH') as Request
      expect(await patch.json()).toEqual({ language: chosen })
      expect(patch.headers.get('If-Match')).toBe('*')
    }
    spoken.only = null
  })
})

describe('the translations in the browser', () => {
  test.prop([fc.constantFrom('xx', 'yy')])('catch up with the language the page was rendered in', async (rendered) => {
    freshDom()
    const Reader = () => {
      useClientTranslation(['common'])
      return null
    }
    render(
      <LanguageProvider language={rendered as never}>
        <Reader />
      </LanguageProvider>
    )
    await vi.waitFor(() => expect(i18next.language).toBe(rendered))
    await act(() => i18next.changeLanguage('en'))
  })
})
