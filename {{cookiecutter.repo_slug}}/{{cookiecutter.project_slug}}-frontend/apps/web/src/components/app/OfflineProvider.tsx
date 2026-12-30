'use client'

import { usePathname } from 'next/navigation'

import { type ReactNode, createContext, useContext, useEffect, useState } from 'react'

import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/base/dialog'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { useSession } from '@/lib/SessionContext'
import { OFFLINE_PATH, canKeepCopy, dropCopy, openCopy, registerWorker, storeOfflinePage } from '@/lib/offline'
import { OFFLINE_COPY, forgetSignedOut, hasSignedOut, readKept, saySignedOut, writeKept } from '@/lib/offlineKept'
import { useRefusedNames } from '@/lib/storageChoices'

import { type DeviceCopy, isPastKeeping } from '@{{ cookiecutter.repo_slug }}/api/offline'

type Offline = {
  /** This person's copy on the device; null while it opens, and where there is none. */
  copy: DeviceCopy | null
  /** Whether it is known by now if there is a copy. */
  ready: boolean
  /** Deletes the copy, first asking about changes still waiting in it. False when they'd rather keep them. */
  letGo: (options?: { ask: boolean }) => Promise<boolean>
}

const OfflineContext = createContext<Offline>({ copy: null, ready: false, letGo: async () => true })

export function useOffline(): Offline {
  return useContext(OfflineContext)
}

async function unsent(copy: DeviceCopy): Promise<number> {
  const { pending, sending, conflicts, dead } = await copy.pendingCounts()
  return pending + sending + conflicts + dead
}

/** Keeps the signed-in person's own data in this browser while working offline is on, and deletes it once it is off,
 *  refused on /docs/storage, or somebody else's. Off entirely for `days` undefined: support signed in as somebody. */
export function OfflineProvider({ days, children }: { days?: number | null; children: ReactNode }) {
  const { t } = useClientTranslation(['auth'])
  const user = useSession()?.user.id
  const language = useLanguage()
  const allowed = !useRefusedNames().includes(OFFLINE_COPY)
  // The one page that opens a copy with no session: stored signed out, or seen after a session ended.
  const reads = usePathname() === OFFLINE_PATH && !user
  const [copy, setCopy] = useState<DeviceCopy | null>(null)
  const [ready, setReady] = useState(false)
  const [asked, setAsked] = useState<{ count: number; answer: (letGo: boolean) => void } | null>(null)

  useEffect(() => {
    let left = false
    let mine: DeviceCopy | undefined

    async function whose(): Promise<string | null> {
      const kept = readKept()
      if (!user) return kept && (reads || hasSignedOut(kept.user)) ? kept.user : null
      forgetSignedOut()
      if (kept && kept.user !== user) await dropCopy(kept.user)
      if (typeof days !== 'number' || !allowed) {
        if (kept || !allowed) await dropCopy(user)
        return null
      }
      writeKept({ language, ...(kept?.user === user && kept), user, days })
      return user
    }

    async function open() {
      if (days === undefined || !canKeepCopy()) return
      const owner = await whose()
      if (!owner || left) return
      mine = await openCopy(owner)
      const kept = readKept()
      // Its words are in the language it was asked for in.
      const spoken = user !== undefined && kept?.language !== language
      const old = !user && kept !== null && (hasSignedOut(owner) || isPastKeeping(kept.synced ?? null, kept.days))
      if ((spoken || old) && (await unsent(mine)) === 0) {
        mine.close()
        await dropCopy(owner)
        if (!user || typeof days !== 'number') return
        writeKept({ user, language, days })
        mine = await openCopy(owner)
      }
      // Opened only to see what waits in it: this page shows none of it.
      if (left || (!user && !reads)) {
        mine.close()
        return
      }
      mine.subscribeStatus(() => {
        const synced = mine?.status().lastSyncedAt
        const held = readKept()
        if (synced && held && held.synced !== synced) writeKept({ ...held, synced })
      })
      mine.start()
      setCopy(mine)
      if (user) {
        await registerWorker()
        await storeOfflinePage(language)
      }
    }

    // A browser that refuses storage works as if this were off.
    open()
      .catch(() => undefined)
      .finally(() => {
        if (!left) setReady(true)
      })
    return () => {
      left = true
      mine?.close()
      setCopy(null)
      setReady(false)
    }
  }, [user, days, allowed, language, reads])

  async function letGo({ ask } = { ask: true }): Promise<boolean> {
    const owner = readKept()?.user
    if (!owner) {
      if (user && typeof days === 'number') saySignedOut(user)
      return true
    }
    const count = ask && copy ? await unsent(copy) : 0
    if (count > 0 && !(await new Promise<boolean>((answer) => setAsked({ count, answer })))) return false
    copy?.close()
    setCopy(null)
    saySignedOut(owner)
    await dropCopy(owner).catch(() => undefined)
    return true
  }

  function answer(letGo: boolean) {
    asked?.answer(letGo)
    setAsked(null)
  }

  const offline = { copy, ready, letGo }
  return (
    <OfflineContext.Provider value={offline}>
      {children}
      <Dialog open={asked !== null} onOpenChange={(open) => !open && answer(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('auth:offlineLetGoTitle', { count: asked?.count ?? 0 })}</DialogTitle>
            <DialogDescription>{t('auth:offlineLetGoExplained')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => answer(false)}>
              {t('auth:offlineLetGoKeep')}
            </Button>
            <Button variant="destructive" onClick={() => answer(true)}>
              {t('auth:offlineLetGoDelete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OfflineContext.Provider>
  )
}
