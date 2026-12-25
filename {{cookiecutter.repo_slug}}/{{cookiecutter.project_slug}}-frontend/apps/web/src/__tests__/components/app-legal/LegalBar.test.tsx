import { LegalBar } from '@/components/app-legal/LegalBar'

import { LEGAL_DOCUMENTS as DOCUMENTS } from '@/__tests__/support/legalDocumentList'
import type { Heading } from '@/lib/markdownHeadings'

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let pathname = '/docs/legal/terms-of-service'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const HEADINGS: Heading[] = [
  { level: 2, text: 'About', id: 'about' },
  { level: 3, text: 'Who we are', id: 'who' },
  { level: 2, text: 'Contact', id: 'contact' },
]
const current = () => screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')

describe('LegalBar', () => {
  beforeEach(() => {
    pathname = '/docs/legal/terms-of-service'
  })

  it("links every document's page, in order, then the storage list's", () => {
    render(<LegalBar documents={DOCUMENTS} headings={[]} />)

    const pages = screen.getByRole('navigation', { name: 'Legal documents' })
    expect(
      Array.from(pages.querySelectorAll('a')).map((link) => [link.textContent, link.getAttribute('href')])
    ).toEqual([
      ['Terms of Service', '/docs/legal/terms-of-service'],
      ['Privacy Policy', '/docs/legal/privacy-policy'],
      ['Cookies and Storage', '/docs/storage'],
    ])
    // Nothing on the page to list.
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['/docs/legal/privacy-policy', 'Privacy Policy'],
    ['/docs/legal/privacy-policy/latest', 'Privacy Policy'],
    ['/docs/legal/privacy-policy/v2', 'Privacy Policy'],
    ['/docs/storage', 'Cookies and Storage'],
  ])('marks the page shown at %s', (path, title) => {
    pathname = path
    render(<LegalBar documents={DOCUMENTS} headings={[]} />)

    expect(current().map((link) => link.textContent)).toEqual([title])
  })

  it('marks nothing on a path that only shares a prefix with a document', () => {
    pathname = '/docs/legal/privacy-policy-old'
    render(<LegalBar documents={DOCUMENTS} headings={[]} />)

    expect(current()).toEqual([])
  })

  describe('what is on the page', () => {
    const tops: Record<string, number> = {}
    const scrolledTo = (about: number, who: number, contact: number) => {
      Object.assign(tops, { about, who, contact })
      act(() => void window.dispatchEvent(new Event('scroll')))
    }
    const shown = (headings = HEADINGS) => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const width = this.hasAttribute('data-legal-bar') ? 800 : 100
        return { top: tops[this.id] ?? 0, left: 0, x: 0, y: 0, width, height: 40, right: width, bottom: 40 } as DOMRect
      })
      return render(
        <>
          <LegalBar documents={DOCUMENTS} headings={headings} />
          {HEADINGS.map(({ id }) => (
            <div key={id} id={id} />
          ))}
        </>
      )
    }
    const button = () => screen.getByRole('button')

    beforeEach(() => void Object.assign(tops, { about: 200, who: 400, contact: 900 }))
    afterEach(() => vi.restoreAllMocks())

    it('is behind a button naming the part being read, the first before any is reached', () => {
      shown()
      expect(button().getAttribute('aria-label')).toBe('On this page: About')

      scrolledTo(-500, 120, 600)
      expect(button().getAttribute('aria-label')).toBe('On this page: Who we are')
      scrolledTo(-500, 121, 600)
      expect(button().getAttribute('aria-label')).toBe('On this page: About')
      scrolledTo(-1500, -900, -10)
      expect(button().getAttribute('aria-label')).toBe('On this page: Contact')
      expect(button().textContent).toBe('Contact')
    })

    it('starts at the part a link opened the page at', () => {
      Object.assign(tops, { about: -300, who: 80, contact: 700 })
      shown()

      expect(button().getAttribute('aria-label')).toBe('On this page: Who we are')
    })

    it('follows the headings of the page now shown, and stops looking once gone', () => {
      const { rerender, unmount } = shown()
      scrolledTo(-1500, -900, -10)
      rerender(
        <>
          <LegalBar documents={DOCUMENTS} headings={HEADINGS.slice(0, 2)} />
          <div id="about" />
          <div id="who" />
        </>
      )
      expect(button().getAttribute('aria-label')).toBe('On this page: Who we are')

      unmount()
      // Looking for a heading that is gone would throw.
      const failed = vi.fn()
      window.addEventListener('error', failed)
      window.dispatchEvent(new Event('scroll'))
      window.removeEventListener('error', failed)
      expect(failed).not.toHaveBeenCalled()
    })

    it('lists every heading with a link to it, marks the one being read, and closes on the one chosen', async () => {
      const user = userEvent.setup()
      shown()
      expect(button().getAttribute('aria-expanded')).toBe('false')
      await user.click(button())

      const contents = await screen.findByRole('navigation', { name: 'On this page' })
      const links = Array.from(contents.querySelectorAll('a'))
      expect(
        links.map((link) => [link.textContent, link.getAttribute('href'), link.getAttribute('aria-current')])
      ).toEqual([
        ['About', '#about', 'location'],
        ['Who we are', '#who', null],
        ['Contact', '#contact', null],
      ])
      // As wide as the bar it opens under, not as the button.
      await waitFor(() =>
        expect(
          contents.closest<HTMLElement>('[style*="--anchor-width"]')!.style.getPropertyValue('--anchor-width')
        ).toBe('800px')
      )
      // A third-level heading is set in.
      expect(links.map((link) => link.classList.contains('pl-7'))).toEqual([false, true, false])
      expect(links.map((link) => link.classList.contains('pl-3'))).toEqual([true, false, true])

      await user.click(links[2])
      await waitFor(() => expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull())
      // The page goes to the heading, so the keyboard isn't sent back to the button.
      expect(document.activeElement).not.toBe(button())
    })
  })
})
