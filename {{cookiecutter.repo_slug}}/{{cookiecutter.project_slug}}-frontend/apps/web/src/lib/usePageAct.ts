'use client'

import { useRouter } from 'next/navigation'

import { useRef } from 'react'

import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { stale, throwAMistake, useAct } from '@/lib/submit'

import type { Api } from '@{{ cookiecutter.repo_slug }}/api'

import type { IdempotencyKey, Versioned } from '@isikk/core'
import type { ActHeaders } from '@isikk/core/hooks'
import { toast } from 'sonner'

export type Result = { data?: unknown; error?: unknown; response?: Response }
export type Data<R extends Result> = NonNullable<R['data']>

export type Said = {
  done?: string
  failed: string
  /** Said instead of `failed` for a refusal with this status. An empty one says nothing and reads the page again, which
   *  shows why. */
  refused?: Record<number, string>
  /** Said when the row was changed since, instead of what every page says. */
  changed?: string
}

type Options<Args, R extends Result> = {
  /** What is told of it, by what it was asked for. */
  said: (args: Args) => Said
  /** Where it leads once done, another site included; without it the page is read again. */
  next?: (args: Args, data: Data<R>) => string | undefined
  /** Whether it stays held once done, until the page it leads to is there. */
  leaves?: boolean
  /** Hears that it's done, before the page moves on; `false` keeps the page as it is. */
  onDone?: (data: Data<R>, args: Args) => boolean | void
  /** Hears that the row was changed since, before the page is read again. */
  onStale?: () => void
}
/** What a call sends along: the key alone, or every header, which holds the key and the version. */
export type Sent<Headers = ActHeaders> = { key: IdempotencyKey; headers: Headers }
type Call<Args, R, Headers> = (api: Api, args: Args, sent: Sent<Headers>) => Promise<R>
type PageAct<Args> = { run: (args: Args) => Promise<boolean>; isRunning: boolean }

/** Something a page does through the API: under a key a repeat is recognised by, against `version` where it has one,
 *  run again as `name` on the way back from a proof, told, and followed by the page read again or the next one. What
 *  it's asked for is kept over a proof, so none of it may be a secret. */
export function usePageAct<Args, R extends Result>(
  name: string,
  call: Call<Args, R, ActHeaders & Versioned>,
  options: Options<Args, R> & { version: (args: Args) => string | null }
): PageAct<Args>
export function usePageAct<Args, R extends Result>(
  name: string,
  call: Call<Args, R, ActHeaders>,
  options: Options<Args, R>
): PageAct<Args>
export function usePageAct<Args, R extends Result>(
  name: string,
  call: Call<Args, R, ActHeaders & Versioned>,
  { said, version, next, leaves, onDone, onStale }: Options<Args, R> & { version?: (args: Args) => string | null }
): PageAct<Args> {
  const router = useRouter()
  // Of the one running, for what is told without its arguments.
  const latest = useRef({} as Said)
  const { run, isRunning } = useAct(
    (args: Args, headers: ActHeaders & Versioned) => {
      latest.current = said(args)
      const sent = { key: headers['Idempotency-Key'], headers }
      return call(createApi(apiOrigin()), args, sent) as Promise<Result & { response: Response }>
    },
    {
      etag: (args) => version?.(args) ?? null,
      success: (args) => said(args).done ?? '',
      failure: (args) => said(args).failed,
      leavesOnSuccess: leaves,
      stale: () => latest.current.changed ?? stale(),
      onRefusal: ({ response }) => {
        const instead = latest.current.refused?.[response.status]
        if (instead) toast.error(instead)
        else if (instead === '') router.refresh()
        return instead !== undefined
      },
      onUnanswered: throwAMistake,
      onStale: () => {
        onStale?.()
        router.refresh()
      },
      onSuccess: ({ data }, _outcome, args) => {
        if (onDone?.(data as Data<R>, args) === false) return
        const to = next?.(args, data as Data<R>)
        if (!to) router.refresh()
        else if (to.startsWith('/')) router.push(to)
        else window.location.href = to
      },
    }
  )
  return { run: useResumableAct(name, run) as (args: Args) => Promise<boolean>, isRunning }
}
