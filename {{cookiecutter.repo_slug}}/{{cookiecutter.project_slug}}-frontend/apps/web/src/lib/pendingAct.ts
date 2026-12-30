'use client'

import { useEffect, useRef } from 'react'

import { RESUME_PARAM, provePath } from './reauthentication'

// The act a page asked for when the backend wanted a proof first, so it runs once on return instead of waiting for a
// second click that a different button could take the proof for. Only acts whose arguments are no secret are armed.
const KEY = 'pending-act'
// Long enough to prove with a code by email, short enough that an act left behind doesn't surprise anybody later.
export const PENDING_ACT_LIFETIME_MS = 10 * 60 * 1000

type Pending = { token: string; name: string; args: unknown; path: string; at: number }

let armed: { name: string; args: unknown } | null = null

/** This tab's storage, or null where the browser refuses it. */
export function storage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** Refuses `operation`, one the backend may ask a proof for, unless it's sent from an act that can run again once
 *  proved: otherwise the proof would come back to a page that has forgotten what was asked. */
export function requireArmedAct(operation: string): void {
  if (!armed)
    throw new Error(
      `${operation} may need a fresh proof of who's acting: send it from useResumableAct, so it runs again once proved.`
    )
}

/** The prove page's address for this page, carrying the armed act along when there is one. */
export function proveHere(): string {
  const here = `${window.location.pathname}${window.location.search}`
  return armed ? proveAndResume(armed, here) : provePath(here)
}

/** The prove page's address for an act already refused on another site's page, which sent the browser back here. */
export function proveFor(name: string, args: unknown): string {
  return proveAndResume({ name, args }, window.location.pathname)
}

function proveAndResume(act: { name: string; args: unknown }, here: string): string {
  const token = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  const pending: Pending = { token, ...act, path: window.location.pathname, at: Date.now() }
  storage()?.setItem(KEY, JSON.stringify(pending))
  const url = new URL(here, window.location.origin)
  url.searchParams.set(RESUME_PARAM, token)
  return provePath(`${url.pathname}${url.search}`)
}

/** What this page came back from proving with: the address's token, and the act kept for one, if any. */
function returned(): { url: URL; token: string | null; pending: Pending | null } {
  // A base, so an address with no origin (about:blank, a test's stub) reads as having no token.
  const url = new URL(window.location.href || '/', 'http://localhost')
  const raw = storage()?.getItem(KEY)
  return { url, token: url.searchParams.get(RESUME_PARAM), pending: raw ? (JSON.parse(raw) as Pending) : null }
}

/** Whether this page was sent back from proving for the act `name`, without taking it: for a page whose form for it
 *  is shown only once asked for. */
export function hasPendingAct(name: string): boolean {
  const { token, pending } = returned()
  return pending?.token === token && pending.name === name
}

/** The arguments of the act `name` this page was sent to prove for, once. Another act's return is left for it; a
 *  stale or foreign one is dropped, so coming back by any other way replays nothing. */
export function takePendingAct(name: string): { args: unknown } | null {
  if (!name) throw new Error('An act needs a name of its own: it is found by it on the way back from a proof.')
  const { url, token, pending } = returned()
  if (!token) return null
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
    // Armed again, so a gated request in it is sent, and a second proof asked for carries it once more.
    if (pending) void armedFor(name, pending.args, () => latest.current(pending.args as A))
  }, [name])

  return (args: A) => armedFor(name, args, () => latest.current(args))
}

/** Runs `perform` as the act `name` with `args`, armed until it's done. */
async function armedFor<R>(name: string, args: unknown, perform: () => R | Promise<R>): Promise<R> {
  const act = { name, args }
  armed = act
  try {
    return await perform()
  } finally {
    // Another one asked for meanwhile stays armed.
    if (armed === act) armed = null
  }
}

type ResumableForm<S> = { formState: S; setFormState: (state: S) => void }

/** A form's submit as an act that resumes after a proof. What's carried is the form's state, put back on return and
 *  submitted through the form again, so it's validated and answered as a click is. With `version`, the version it
 *  was asked against: one changed meanwhile puts the state back and leaves the saving to `onChanged`'s reader. */
export function useResumableForm<S>(
  name: string,
  form: ResumableForm<S>,
  submit: () => Promise<unknown>,
  { version = null, onChanged = () => {} }: { version?: string | null; onChanged?: () => void } = {}
) {
  const latest = useRef({ form, submit, version, onChanged })
  useEffect(() => {
    latest.current = { form, submit, version, onChanged }
  })
  // The state put back, until the render that holds it: that's the one whose submit sends it.
  const restored = useRef<{ state: S } | null>(null)

  const run = () =>
    armedFor(name, { state: latest.current.form.formState, version: latest.current.version }, latest.current.submit)

  useEffect(() => {
    const pending = takePendingAct(name)
    if (!pending) return
    const { state, version: asked } = pending.args as { state: S; version: string | null }
    latest.current.form.setFormState(state)
    if (asked === latest.current.version) restored.current = { state }
    else latest.current.onChanged()
  }, [name])
  useEffect(() => {
    if (restored.current?.state !== latest.current.form.formState) return
    restored.current = null
    void run()
  })

  return run
}
