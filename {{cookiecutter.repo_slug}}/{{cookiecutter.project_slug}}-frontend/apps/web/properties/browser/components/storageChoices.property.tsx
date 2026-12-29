import { LegalPaper } from '@/components/app-legal/LegalPaper'
import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'
import { ForgottenTheme } from '@/components/app/ForgottenTheme'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { SidebarProvider, useSidebar } from '@/components/base/sidebar'

import { TimeZoneProvider } from '@/lib/TimeZoneContext'
import type { Analytics } from '@/lib/analytics'
import { chooseToKeep, mayKeep } from '@/lib/storageChoices'
import { STORAGE_ITEMS } from '@/lib/storageDisclosure'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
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
    'is not stored again by the theme, the sidebar and the time zone once refused, in this tab or by another',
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
      render(
        <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem>
          <ForgottenTheme />
          <ThemeToggle />
          <TimeZoneProvider last="UTC">
            <SidebarProvider>
              <Edge />
            </SidebarProvider>
          </TimeZoneProvider>
        </ThemeProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: /theme$/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Edge' }))
      act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: null })))
      for (const name of KEPT) expect(stored().includes(name)).toBe(!refused.includes(name))
      for (const name of KEPT) chooseToKeep(name, false)
      vi.unstubAllGlobals()
    }
  )

  test.prop([fc.boolean(), fc.array(fc.nat(), { maxLength: 5 })], { examples: [[true, [0, 1, 2, 3, 4]]] })(
    'shows on the page: what is needed never changes, and the rest does as it is pressed',
    (refusing, presses) => {
      freshDom()
      window.localStorage.clear()
      signal(refusing ? '1' : null)
      render(<StorageDisclosure disclosed={DISCLOSED} />)
      const boxes = screen.getAllByRole<HTMLInputElement>('checkbox')
      const fixed = boxes.filter((box) => box.disabled)
      const open = boxes.filter((box) => !box.disabled)
      expect(open).toHaveLength(KEPT.length + (refusing ? 0 : 2))
      const before = fixed.map((box) => box.checked)
      for (const press of presses) {
        const box = open[press % open.length]
        const was = box.checked
        fireEvent.click(box)
        expect(box.checked).toBe(!was)
      }
      expect(fixed.map((box) => box.checked)).toEqual(before)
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
