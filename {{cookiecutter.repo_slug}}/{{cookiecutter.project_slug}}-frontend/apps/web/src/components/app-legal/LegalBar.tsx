'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useEffect, useRef, useState } from 'react'

import { Menu } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import { type LegalDocument, legalHref } from '@/lib/legalDocuments'
import type { Heading } from '@/lib/markdownHeadings'
import { STORAGE_PAGE } from '@/lib/storageDisclosure'

// Below the bar, and below where a link to a heading leaves it.
const READING_LINE = 120

/** Which of `headings` is being read: the last one scrolled past the bar, and before any is, the first. */
function useHeadingRead(headings: readonly Heading[]): Heading {
  const [read, setRead] = useState(headings[0])
  useEffect(() => {
    const look = () => {
      const passed = headings.filter(
        ({ id }) => document.getElementById(id)!.getBoundingClientRect().top <= READING_LINE
      )
      setRead(passed.at(-1) ?? headings[0])
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [headings])
  return read
}

/** What is on the page, behind a button that names the part being read. */
function Contents({ headings }: { headings: readonly Heading[] }) {
  const { t } = useClientTranslation(['legal'])
  const [open, setOpen] = useState(false)
  const read = useHeadingRead(headings)
  const button = useRef<HTMLButtonElement>(null)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        ref={button}
        aria-label={`${t('legal:onThisPage')}: ${read.text}`}
        className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 px-3 text-left font-semibold"
      >
        <Menu aria-hidden className="size-5 shrink-0" />
        <span className="truncate">{read.text}</span>
      </PopoverTrigger>
      <PopoverContent
        anchor={() => button.current!.closest('[data-legal-bar]')}
        sideOffset={0}
        // The heading chosen is where the page goes, not back to the button.
        finalFocus={false}
        className="max-h-[70svh] w-(--anchor-width) overflow-y-auto bg-card p-3 text-base"
      >
        <nav aria-label={t('legal:onThisPage')}>
          <ol className="gap-6 sm:columns-2">
            {headings.map(({ id, level, text }) => (
              <li key={id} className="break-inside-avoid">
                <a
                  href={`#${id}`}
                  aria-current={id === read.id ? 'location' : undefined}
                  onClick={() => setOpen(false)}
                  className={`block py-2 pr-3 text-muted-foreground hover:text-foreground aria-[current]:bg-sidebar-active aria-[current]:font-semibold aria-[current]:text-sidebar-active-foreground ${level === 3 ? 'pl-7' : 'pl-3'}`}
                >
                  {text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </PopoverContent>
    </Popover>
  )
}

/** Along the top of a legal page and kept in view: what is on it, then each document's page and the storage list's.
 *  The documents come from the server: a 404 under them renders in the browser, before any config is there. */
export function LegalBar({
  documents,
  headings,
}: {
  documents: readonly LegalDocument[]
  headings: readonly Heading[]
}) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const pages = [
    ...documents.map(({ key, title }) => ({ href: legalHref(key), title })),
    { href: STORAGE_PAGE, title: t('legal:storageHeading') },
  ]

  return (
    // On a phone the links are a row of their own, which scrolls away: only what is on the page stays in view.
    <div
      data-legal-bar
      className="sticky -top-11 z-10 flex flex-wrap items-center justify-between gap-x-7 rounded-t-lg border-b border-border bg-muted sm:top-0"
    >
      {headings.length > 0 && <Contents headings={headings} />}
      <nav
        aria-label={t('legal:documentsNavLabel')}
        className="order-first flex h-11 w-full overflow-x-auto text-xs whitespace-nowrap sm:order-none sm:w-auto sm:text-sm"
      >
        {pages.map(({ href, title }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}
            className="flex items-center border-b-2 border-transparent px-2.5 sm:px-4 text-muted-foreground hover:text-foreground aria-[current]:border-primary aria-[current]:bg-sidebar-active aria-[current]:font-semibold aria-[current]:text-sidebar-active-foreground"
          >
            {title}
          </Link>
        ))}
      </nav>
    </div>
  )
}
