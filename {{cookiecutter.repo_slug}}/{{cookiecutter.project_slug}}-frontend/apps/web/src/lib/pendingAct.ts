'use client'

import { useEffect, useRef } from 'react'

import { provePath } from './reauthentication'

// The act a page asked for when the backend wanted a proof first, so it runs once on return instead of waiting for a
// second click that a different button could take the proof for. Only acts whose arguments are no secret are armed.
const KEY = 'pending-act'
const RESUME_PARAM = 'resume'
// Long enough to prove with a code by email, short enough that an act left behind doesn't surprise anybody later.
export const PENDING_ACT_LIFETIME_MS = 10 * 60 * 1000

type Pending = { token: string; name: string; args: unknown; path: string; at: number }

let armed: { name: string; args: unknown } | null = null

function storage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** The prove page's address for this page, carrying the armed act along when there is one. */
export function proveHere(): string {
  const here = `${window.location.pathname}${window.location.search}`
  if (!armed) return provePath(here)
  const token = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  const pending: Pending = { token, ...armed, path: window.location.pathname, at: Date.now() }
  storage()?.setItem(KEY, JSON.stringify(pending))
  const url = new URL(here, window.location.origin)
  url.searchParams.set(RESUME_PARAM, token)
  return provePath(`${url.pathname}${url.search}`)
}

/** The arguments of the act `name` this page was sent to prove for, once. Another act's return is left for it; a
 *  stale or foreign one is dropped, so coming back by any other way replays nothing. */
export function takePendingAct(name: string): { args: unknown } | null {
  // A base, so an address with no origin (about:blank, a test's stub) reads as having no token.
  const url = new URL(window.location.href || '/', 'http://localhost')
  const token = url.searchParams.get(RESUME_PARAM)
  if (!token) return null
  const raw = storage()?.getItem(KEY)
  const pending = raw ? (JSON.parse(raw) as Pending) : null
  if (pending && pending.token === token && pending.name !== name) return null
  storage()?.removeItem(KEY)
  url.searchParams.delete(RESUME_PARAM)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  if (!pending || pending.token !== token || pending.path !== url.pathname) return null
  return Date.now() - pending.at < PENDING_ACT_LIFETIME_MS ? { args: pending.args } : null
}

/** `perform` as an act that resumes after a proof: run() arms it while it's in flight, and a return from the prove
 *  page for it runs it once with the same arguments. */
export function useResumableAct<A>(name: string, perform: (args: A) => Promise<unknown> | unknown) {
  const latest = useRef(perform)
  // After each render, so a click and a resume both run the newest closure.
  useEffect(() => {
    latest.current = perform
  })
  useEffect(() => {
    const pending = takePendingAct(name)
    if (pending) void latest.current(pending.args as A)
  }, [name])

  return async function run(args: A) {
    armed = { name, args }
    try {
      return await latest.current(args)
    } finally {
      armed = null
    }
  }
}
