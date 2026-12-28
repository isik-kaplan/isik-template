'use client'

import type React from 'react'
import { useState } from 'react'

import { BulkActions } from '@/components/app/BulkSelection'
import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { type Data, type Result, type Said, type Sent, usePageAct } from '@/lib/usePageAct'

import type { Api } from '@{{ cookiecutter.repo_slug }}/api'

import type { Versioned } from '@isikk/core'
import type { ActHeaders } from '@isikk/core/hooks'

type Declared<Props, R extends Result, Headers> = {
  /** What it goes by, which is also how it runs again on the way back from a proof. */
  name: string
  call: (api: Api, asked: Props, sent: Sent<Headers>) => Promise<R>
  words: (
    t: Translate,
    asked: Props
  ) => Said & {
    label: string
    /** Asked before it runs, with what its last button says when that isn't `label`. */
    ask?: { title: string; hint: string; confirm?: string }
  }
  variant?: React.ComponentProps<typeof Button>['variant']
  /** What it does can't be taken back, which the button confirming it shows. */
  destructive?: boolean
  /** Where it leads once done, another site included; without it the page is read again. */
  next?: (asked: Props, data: Data<R>) => string | undefined
  /** Whether the button stays held once done, until the page it leads to is there. */
  leaves?: boolean
}

/** One thing done with a button, from what it calls and says. What the button is given is what it's asked for, so none
 *  of it may be a secret; `version` is the row's etag, or `'*'` for any. */
export function act<Props extends object, R extends Result>(
  declared: Declared<Props, R, ActHeaders & Versioned> & { version: (asked: Props) => string | null }
): (props: Props) => React.JSX.Element
export function act<Props extends object, R extends Result>(
  declared: Declared<Props, R, ActHeaders>
): (props: Props) => React.JSX.Element
export function act<Props extends object, R extends Result>({
  name,
  call,
  words,
  variant = 'outline',
  destructive,
  version,
  next,
  leaves,
}: Declared<Props, R, ActHeaders & Versioned> & { version?: (asked: Props) => string | null }) {
  return function Act(props: Props) {
    const { t } = useClientTranslation(['auth'])
    const [open, setOpen] = useState(false)
    const close = () => setOpen(false)
    const { run, isRunning } = usePageAct(name, call, {
      said: (asked) => words(t, asked),
      // Without one, nothing is asked of the row's version.
      version: version as (asked: Props) => string | null,
      next,
      leaves,
      onDone: close,
      onStale: close,
    })
    const { label, ask } = words(t, props)

    if (!ask) {
      return (
        <Button variant={variant} size="sm" disabled={isRunning} onClick={() => run(props)}>
          {label}
        </Button>
      )
    }
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant={variant} size="sm" />}>{label}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ask.title}</DialogTitle>
            <DialogDescription>{ask.hint}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant={destructive ? 'destructive' : 'default'} disabled={isRunning} onClick={() => run(props)}>
              {ask.confirm ?? label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
}

export type BulkAct<Props = object> = {
  name: string
  call: (api: Api, ids: string[], sent: Sent, props: Props) => Promise<Result>
  words: (t: Translate, props: Props) => Said & { label: string; title: string; hint: string }
  destructive?: boolean
  /** Whether it's offered at all. */
  may?: (props: Props) => boolean
}

/** What may be done to the picked rows of a listing: each an act asked for with their ids, after saying what it does. */
export function bulkActs<Props extends object = object>(acts: BulkAct<Props>[]) {
  return function BulkActs(props: Props) {
    const { t } = useClientTranslation(['auth'])
    const actions = acts.map(({ name, call, words, destructive, may }) => {
      const { label, title, hint, ...said } = words(t, props)
      // eslint-disable-next-line react-hooks/rules-of-hooks -- the same acts in the same order on every render.
      const { run } = usePageAct(name, (api, ids: string[], sent) => call(api, ids, sent, props), {
        said: () => said,
      })
      return { label, confirm: { title, description: hint }, destructive, run, offered: may?.(props) ?? true }
    })
    return (
      <BulkActions
        count={(picked) => t('auth:adminPicked', { count: picked })}
        actions={actions.filter(({ offered }) => offered)}
      />
    )
  }
}
