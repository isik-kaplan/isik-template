import { CookieCard } from '@/components/app-legal/CookieCard'
import { LegalPaper } from '@/components/app-legal/LegalPaper'
import { SiteFooter } from '@/components/app-legal/SiteFooter'
import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'
import { ForgottenTheme } from '@/components/app/ForgottenTheme'
import { PaintingsPanel } from '@/components/app/PaintingOptions'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { SidebarProvider, useSidebar } from '@/components/base/sidebar'

import { PaintingsProvider } from '@/lib/PaintingsContext'
import { TimeZoneProvider } from '@/lib/TimeZoneContext'
import type { Analytics } from '@/lib/analytics'
import { analyticsChoice } from '@/lib/analyticsChoice'
import { readPaintings } from '@/lib/paintings'
import { chooseToKeep, mayKeep } from '@/lib/storageChoices'
import { STORAGE_ITEMS, storageItems } from '@/lib/storageDisclosure'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { ThemeProvider } from 'next-themes'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, vi } from 'vitest'

const GOOGLE: Analytics = { tool: 'google', site: 'G-AB12', host: 'https://www.googletagmanager.com' }
const DISCLOSED = { analytics: GOOGLE, sentry: false{% if cookiecutter.impersonation != "excluded" %}, impersonation: true{% endif %} }
const KEPT = STORAGE_ITEMS.filter(({ choice }) => choice === 'keep').map(({ name }) => name)
const stored = () => [
  ...Object.keys(window.localStorage),
  ...document.cookie.split('; ').map((cookie) => cookie.split('=')[0]),
]
const signal = (value: string | null) => Object.defineProperty(navigator, 'doNotTrack', { value, configurable: true })

afterEach(() => {
  window.localStorage.clear()
  signal(null)
  for (const name of KEPT) document.cookie = `${name}=; path=/; max-age=0`
})

function Edge() {
  const { toggleSidebar } = useSidebar()
  return <button onClick={toggleSidebar}>Edge</button>
}

describe('what a visitor lets the site keep', () => {
  test.prop([fc.array(fc.tuple(fc.constantFrom(...KEPT), fc.boolean()), { maxLength: 6 })])(
    'is what they last said of each, however often they change their mind',
    (said) => {
      window.localStorage.clear()
      for (const [name, on] of said) chooseToKeep(name, on)
      const last = new Map(said)
      for (const name of KEPT) expect(mayKeep(name)).toBe(last.get(name) ?? true)
      expect(window.localStorage.getItem('storage-off') === null).toBe(![...last.values()].includes(false))
    }
  )

  test.prop([fc.string()], { examples: [['{'], ['null'], ['["theme"]']] })(
    'is everything, unless what is kept is a list naming it',
    (kept) => {
      window.localStorage.setItem('storage-off', kept)
      expect(mayKeep('theme')).toBe(kept !== '["theme"]')
      window.localStorage.clear()
    }
  )

  test.prop([fc.uniqueArray(fc.constantFrom(...KEPT))], { examples: [[[]], [KEPT]] })(
    'is not stored again by the theme, the paintings, the sidebar and the time zone once refused, in this tab or by another',
    (refused) => {
      freshDom()
      window.localStorage.clear()
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      }))
      for (const name of refused) chooseToKeep(name, false)
      // For a domain jsdom isn't at, so it is never in the jar.
      const written = vi.spyOn(document, 'cookie', 'set')
      const painted = () =>
        written.mock.calls.some(([cookie]) => cookie.startsWith('paintings=o')) ? ['paintings'] : []
      render(
        <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem>
          <ForgottenTheme />
          <ThemeToggle />
          <PaintingsProvider kept={readPaintings(undefined)}>
            <PaintingsPanel />
          </PaintingsProvider>
          <TimeZoneProvider last="UTC">
            <SidebarProvider>
              <Edge />
            </SidebarProvider>
          </TimeZoneProvider>
        </ThemeProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: /theme$/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Edge' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Paintings' }))
      act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: null })))
      for (const name of KEPT) expect([...stored(), ...painted()].includes(name)).toBe(!refused.includes(name))
      written.mockRestore()
      for (const name of KEPT) chooseToKeep(name, false)
      vi.unstubAllGlobals()
    }
  )

  test.prop([fc.boolean(), fc.array(fc.nat(), { maxLength: 5 })], { examples: [[true, [0, 1, 2, 3, 4]]] })(
    'shows on the page: what is needed never changes, and the rest only once it is saved',
    async (refusing, presses) => {
      freshDom()
      window.localStorage.clear()
      signal(refusing ? '1' : null)
      render(<StorageDisclosure disclosed={DISCLOSED} />)
      // Less each group's own, which follows those in it.
      const boxes = screen.getAllByRole<HTMLInputElement>('checkbox').filter((box) => box.closest('table'))
      const fixed = boxes.filter((box) => box.disabled)
      const open = boxes.filter((box) => !box.disabled)
      expect(open).toHaveLength(KEPT.length + (refusing ? 0 : 2))
      const stored = () => JSON.stringify(window.localStorage)
      const untouched = stored()
      const before = fixed.map((box) => box.checked)
      for (const press of presses) {
        const box = open[press % open.length]
        const was = box.checked
        fireEvent.click(box)
        expect(box.checked).toBe(!was)
      }
      expect(fixed.map((box) => box.checked)).toEqual(before)
      expect(stored()).toBe(untouched)
      const ticked = new Map(open.map((box) => [box.getAttribute('aria-label')!.replace('Allow ', ''), box.checked]))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
      for (const name of KEPT) expect(mayKeep(name)).toBe(ticked.get(name))
      const chosen = ticked.get('_ga') ? 'accepted' : 'rejected'
      expect(analyticsChoice()).toBe(refusing ? 'refused' : chosen)
    }
  )

  const GROUPS = ['Your preferences', 'Counting visits'] as const
  test.prop(
    [
      fc.array(fc.constantFrom(...GROUPS), { maxLength: 4 }),
      fc.constantFrom('Reject all', 'Accept all', 'Save my choices', 'Close'),
      fc.boolean(),
    ],
    {
      examples: [
        [['Counting visits'], 'Save my choices', false],
        [['Your preferences'], 'Reject all', true],
        [[], 'Accept all', true],
        [['Your preferences'], 'Close', true],
      ],
    }
  )('is taken from the card, whatever was pressed on it before', async (presses, answer, byHand) => {
    freshDom()
    window.localStorage.clear()
    render(
      <>
        <CookieCard items={storageItems(DISCLOSED).filter(({ choice }) => choice)} asks />
        <SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} />
      </>
    )
    if (byHand || answer === 'Close') fireEvent.click(screen.getByRole('button', { name: 'Cookie choices' }))
    const group = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${name}` })
    for (const name of presses) fireEvent.click(group(name))
    const ticked = GROUPS.map((name) => group(name).checked)
    fireEvent.click(screen.getByRole('button', { name: answer }))
    if (answer === 'Close') {
      expect([analyticsChoice(), mayKeep('theme')]).toEqual(['unasked', true])
      return
    }
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    const [keeps, counts] = answer === 'Save my choices' ? ticked : [answer === 'Accept all', answer === 'Accept all']
    expect(analyticsChoice()).toBe(counts ? 'accepted' : 'rejected')
    for (const name of KEPT) expect(mayKeep(name)).toBe(keeps)
  })

  test.prop([fc.array(fc.constantFrom('Allow all', 'Disallow all', 'Reset'), { minLength: 1, maxLength: 4 })])(
    "is the last of the page's own buttons once saved",
    async (presses) => {
      freshDom()
      window.localStorage.clear()
      render(<StorageDisclosure disclosed={DISCLOSED} />)
      for (const name of presses) fireEvent.click(screen.getByRole('button', { name }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
      const last = presses.at(-1)
      expect(analyticsChoice()).toBe(last === 'Allow all' ? 'accepted' : 'rejected')
      for (const name of KEPT) expect(mayKeep(name)).toBe(last !== 'Disallow all')
    }
  )

  test.prop([fc.array(fc.constantFrom(...GROUPS), { minLength: 1, maxLength: 4 })], {
    examples: [[['Your preferences']], [[...GROUPS]]],
  })('is all of a group at once by its own box on the page', async (presses) => {
    freshDom()
    window.localStorage.clear()
    render(<StorageDisclosure disclosed={DISCLOSED} />)
    const group = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${name}` })
    for (const name of presses) fireEvent.click(group(name))
    const [keeps, counts] = GROUPS.map((name) => group(name).checked)
    expect(keeps).toBe(presses.filter((name) => name === GROUPS[0]).length % 2 === 0)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
    expect(analyticsChoice()).toBe(counts ? 'accepted' : 'rejected')
    for (const name of KEPT) expect(mayKeep(name)).toBe(keeps)
  })

  test.prop([fc.constantFrom('Escape', 'Enter', 'a')], { examples: [['Escape'], ['a']] })(
    'is left as it was where the card goes with Escape, which no other key does',
    (key) => {
      freshDom()
      window.localStorage.clear()
      render(
        <>
          <CookieCard items={storageItems(DISCLOSED).filter(({ choice }) => choice)} asks={false} />
          <SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} />
        </>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Cookie choices' }))
      fireEvent.keyDown(screen.getByRole('region'), { key })
      expect(screen.queryByRole('region') === null).toBe(key === 'Escape')
      expect(analyticsChoice()).toBe('unasked')
    }
  )

  test('is taken as everything where nothing can be stored', () => {
    for (const method of ['getItem', 'setItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('denied')
      })
    }
    chooseToKeep('theme', false)
    expect(mayKeep('theme')).toBe(true)
    vi.restoreAllMocks()
  })

  test('is ticked on the server, which cannot know, and not to be pressed yet', () => {
    chooseToKeep('theme', false)
    const page = document.createElement('div')
    page.innerHTML = renderToString(<StorageDisclosure disclosed={DISCLOSED} />)
    const box = page.querySelector<HTMLInputElement>('[aria-label="Allow theme"]')!
    expect([box.checked, box.disabled]).toEqual([true, true])
  })
})

describe('the paper it is on', () => {
  test.prop([fc.option(fc.stringMatching(/^[a-z]{1,8}$/), { nil: undefined })], { examples: [[undefined], ['since']] })(
    'says a line under its title only when given one',
    (subtitle) => {
      freshDom()
      const { container } = render(
        <LegalPaper title="Title" subtitle={subtitle}>
          text
        </LegalPaper>
      )
      expect(container.textContent).toBe(`Title${subtitle ?? ''}text`)
    }
  )
})
