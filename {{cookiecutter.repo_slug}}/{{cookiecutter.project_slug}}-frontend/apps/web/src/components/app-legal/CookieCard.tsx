'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useEffect, useRef, useState } from 'react'

import { ChevronDown, X } from 'lucide-react'

import { StorageTickBox } from '@/components/app-legal/StorageTickBox'
import { Button } from '@/components/base/button'

import { COOKIE_CARD_PLACE, PLACES } from '@/config/cookieCard'
import { useClientTranslation } from '@/i18n/client'
import { useAnalyticsChoice } from '@/lib/analyticsChoice'
import { onCookieCard } from '@/lib/cookieCard'
import { inTheShell } from '@/lib/shellSurface'
import {
  STORAGE_PAGE,
  type StorageItem,
  storageGroupHints,
  storageGroupLabels,
  storagePurposeLabels,
} from '@/lib/storageDisclosure'
import { type StorageGroup, groupOf, useStorageDraft } from '@/lib/useStorageDraft'
import { cn } from '@/lib/utils'

/** What may be kept, in a card over the page's edge, above the banners that hold its foot. It comes by itself only where something needs an answer, which it
 *  can go without: nothing is counted meanwhile. Anybody else opens it from the footer. */
export function CookieCard({ items, asks }: { items: StorageItem[]; asks: boolean }) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const choice = useAnalyticsChoice()
  const [opened, setOpened] = useState(false)
  const card = useRef<HTMLElement>(null)
  useEffect(() => onCookieCard(() => setOpened(true)), [])
  useEffect(() => {
    if (opened) card.current?.focus()
  }, [opened])

  // The storage page has the same choices, and the shell fills the window.
  const elsewhere = pathname !== STORAGE_PAGE && !inTheShell(pathname)
  const shown = elsewhere && (opened || (asks && choice === 'unasked'))
  return (
    <div aria-live="polite">
      {shown && (
        <section
          ref={card}
          tabIndex={-1}
          aria-label={t('legal:cookieCardHeading')}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpened(false)
          }}
          className={cn(
            'fixed inset-x-3 bottom-3 z-60 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-4 overflow-y-auto border border-border bg-background p-5 text-sm shadow-lg outline-none sm:inset-auto sm:w-110',
            PLACES[COOKIE_CARD_PLACE]
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold">{t('legal:cookieCardHeading')}</h2>
            {opened && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('legal:cookieCardClose')}
                onClick={() => setOpened(false)}
              >
                <X />
              </Button>
            )}
          </div>
          <Choices items={items} onSaved={() => setOpened(false)} />
        </section>
      )}
    </div>
  )
}

function Choices({ items, onSaved }: { items: StorageItem[]; onSaved: () => void }) {
  const { t } = useClientTranslation(['legal'])
  const labels = storageGroupLabels(t)
  const hints = storageGroupHints(t)
  const purposes = storagePurposeLabels(t)
  const { ticks, answers, tick, save, saveAll } = useStorageDraft(items)
  const groups = (Object.keys(labels) as StorageGroup[])
    .map((group) => ({ group, ticks: ticks.filter(({ item }) => groupOf(item) === group) }))
    // What the site needs is said in one sentence here, and item by item on the page.
    .filter(({ group, ticks }) => group === 'needed' || ticks.length > 0)
  const done = (saved: Promise<void>) => void saved.then(onSaved)

  return (
    <>
      <p className="text-muted-foreground">
        {t('legal:cookieCardIntro')}{' '}
        <Link href={STORAGE_PAGE} className="text-foreground underline underline-offset-4">
          {t('legal:footerStorageLink')}
        </Link>
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {groups.map(({ group, ticks }) => (
          <li key={group} className="flex items-start gap-3 py-3">
            <span className="flex h-6 items-center">
              <StorageTickBox
                label={t('legal:storageAllow', { name: labels[group] })}
                ticks={ticks}
                answers={answers}
                onTick={(on) =>
                  tick(
                    ticks.map(({ item }) => item),
                    on
                  )
                }
              />
            </span>
            <details className="group min-w-0 flex-1">
              <summary className="flex h-6 cursor-pointer list-none items-center justify-between gap-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                {labels[group]}
                <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                  {group === 'needed' && t('legal:storageAlwaysOn')}
                  <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <p className="mt-1.5 text-muted-foreground">{hints[group]}</p>
              {group !== 'needed' && (
                <ul className="mt-2 flex flex-col gap-1.5 text-xs text-muted-foreground">
                  {ticks.map(({ item }) => (
                    <li key={item.name}>
                      <span className="font-mono text-foreground">{item.name}</span> {purposes[item.purpose]}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={!answers} onClick={() => done(saveAll(false))}>
          {t('legal:cookieCardRejectAll')}
        </Button>
        <Button variant="outline" disabled={!answers} onClick={() => done(saveAll(true))}>
          {t('legal:cookieCardAcceptAll')}
        </Button>
        <Button className="col-span-2" disabled={!answers} onClick={() => done(save())}>
          {t('legal:cookieCardSave')}
        </Button>
      </div>
    </>
  )
}
