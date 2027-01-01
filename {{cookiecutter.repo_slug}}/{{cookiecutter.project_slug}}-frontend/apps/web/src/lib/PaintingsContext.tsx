'use client'

import { type ReactNode, createContext, useContext, useMemo, useState } from 'react'

import { CONFIG } from '@/config/public'
import { PAINTINGS_COOKIE_NAME, type Paintings, readPaintings, writtenPaintings } from '@/lib/paintings'
import { mayKeep } from '@/lib/storageChoices'

const YEAR = 60 * 60 * 24 * 365

type Chosen = { paintings: Paintings; choose: (changes: Partial<Paintings>) => void }

const PaintingsContext = createContext<Chosen>({ paintings: readPaintings(undefined), choose: () => {} })

/** What a person chose for the paintings, followed wherever they are drawn and wherever they are chosen. */
export function PaintingsProvider({ kept, children }: { kept: Paintings; children: ReactNode }) {
  const [paintings, setPaintings] = useState(kept)
  const chosen = useMemo<Chosen>(
    () => ({
      paintings,
      choose: (changes) => {
        const next = { ...paintings, ...changes }
        setPaintings(next)
        // The app and the admin both see it.
        if (mayKeep(PAINTINGS_COOKIE_NAME)) {
          document.cookie = `${PAINTINGS_COOKIE_NAME}=${writtenPaintings(next)}; domain=${CONFIG.DOMAIN}; path=/; max-age=${YEAR}; samesite=lax`
        }
      },
    }),
    [paintings]
  )
  return <PaintingsContext.Provider value={chosen}>{children}</PaintingsContext.Provider>
}

export const usePaintings = () => useContext(PaintingsContext)
