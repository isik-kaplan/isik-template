import { createElement } from 'react'

import { analyticsChoice, chooseAnalytics } from '@/lib/analyticsChoice'
import { chooseToKeep, mayKeep } from '@/lib/storageChoices'
import type { StorageItem } from '@/lib/storageDisclosure'
import { groupOf, useStorageDraft } from '@/lib/useStorageDraft'

import { act, renderHook, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
{%- if cookiecutter.offline != "excluded" %}

const letGo = vi.hoisted(() => vi.fn(async () => true))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => ({ letGo }) }))
{%- endif %}

const push = vi.hoisted(() => ({ state: 'off', removed: vi.fn() }))
vi.mock('@/lib/browserPush', () => ({
  browserPushState: async () => push.state,
  removeBrowserPush: async () => {
    push.removed()
    push.state = 'off'
  },
}))

const item = (name: string, choice?: StorageItem['choice']) => ({ name, choice }) as StorageItem
const SESSION = item('sessionid')
const THEME = item('theme', 'keep')
const ZONE = item('time_zone', 'keep')
const PUSH = item('push-sw.js', 'push')
const GA = item('_ga', 'analytics')
const GA_VISIT = item('_ga_1', 'analytics')
const ALL = [SESSION, THEME, ZONE, PUSH, GA, GA_VISIT]

afterEach(() => {
  push.state = 'off'
  push.removed.mockClear()
{%- if cookiecutter.offline != "excluded" %}
  letGo.mockReset().mockResolvedValue(true)
{%- endif %}
  Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true })
  window.localStorage.clear()
})

async function drafted(items = ALL) {
  const { result } = renderHook(() => useStorageDraft(items))
  // The browser's word on push comes a moment later.
  await act(async () => {})
  return {
    draft: result,
    ons: () => Object.fromEntries(result.current.ticks.map(({ item, on }) => [item.name, on])),
    fixed: () => Object.fromEntries(result.current.ticks.map(({ item, fixed }) => [item.name, fixed])),
  }
}

describe('groupOf', () => {
  it.each([
    [undefined, 'needed'],
    ['analytics', 'counting'],
    ['keep', 'preferences'],
    ['push', 'preferences'],
  ] as const)('puts %s under %s', (choice, group) => {
    expect(groupOf({ choice })).toBe(group)
  })
})

describe('useStorageDraft', () => {
  it('starts from what is kept now, with what is needed and what is not in use fixed', async () => {
    chooseToKeep('theme', false)
    const { draft, ons, fixed } = await drafted()

    expect(ons()).toEqual({
      sessionid: true,
      theme: false,
      time_zone: true,
      'push-sw.js': false,
      _ga: false,
      _ga_1: false,
    })
    expect(fixed()).toEqual({
      sessionid: 'needed',
      theme: undefined,
      time_zone: undefined,
      'push-sw.js': 'notUsed',
      _ga: undefined,
      _ga_1: undefined,
    })
    expect([draft.current.answers, draft.current.changed]).toEqual([true, false])
  })

  it('takes no press on the server, nor push for being on before the browser said so', async () => {
    let answers: unknown
    const Page = () => {
      answers = useStorageDraft(ALL).answers
      return null
    }
    renderToStaticMarkup(createElement(Page))
    expect(answers).toBe(false)

    const { result } = renderHook(() => useStorageDraft([PUSH]))
    expect(result.current.ticks[0]).toMatchObject({ on: false, fixed: 'notUsed' })
    await act(async () => {})
  })

  it('changes nothing until it is saved, and is unchanged again once a tick is put back', async () => {
    const { draft, ons } = await drafted()

    act(() => draft.current.tick([THEME, GA], false))
    act(() => draft.current.tick([GA], true))
    expect(ons()).toMatchObject({ theme: false, time_zone: true, _ga: true, _ga_1: true })
    expect(draft.current.changed).toBe(true)
    expect([mayKeep('theme'), analyticsChoice()]).toEqual([true, 'unasked'])

    act(() => draft.current.tick([THEME], true))
    act(() => draft.current.tick([GA], false))
    expect(draft.current.changed).toBe(false)

    act(() => draft.current.tick([THEME, GA], false))
    await act(() => draft.current.save())
    expect([mayKeep('theme'), mayKeep('time_zone'), analyticsChoice()]).toEqual([false, true, 'rejected'])
    expect([draft.current.changed, draft.current.answers]).toEqual([false, true])
    expect(ons()).toMatchObject({ theme: false, _ga: false })
  })

  it('takes saving for an answer about being counted, changed or not', async () => {
    const { draft } = await drafted()
    await act(() => draft.current.save())
    expect(analyticsChoice()).toBe('rejected')

    act(() => chooseAnalytics('accepted'))
    await act(() => draft.current.save())
    expect(analyticsChoice()).toBe('accepted')
  })

  it('says nothing about being counted where nothing counts', async () => {
    const { draft } = await drafted([SESSION, THEME])
    await act(() => draft.current.saveAll(true))

    expect(analyticsChoice()).toBe('unasked')
    expect(window.localStorage.length).toBe(0)
  })

  it('goes back to what a first visit has, which nobody is counted on, and saves all or nothing at once', async () => {
    const { draft, ons } = await drafted()
    await act(() => draft.current.saveAll(true))
    expect(analyticsChoice()).toBe('accepted')
    await act(() => draft.current.saveAll(false))
    expect(ons()).toMatchObject({ sessionid: true, theme: false, time_zone: false, _ga: false })
    expect([mayKeep('theme'), mayKeep('time_zone'), analyticsChoice()]).toEqual([false, false, 'rejected'])

    act(() => chooseAnalytics('accepted'))
    act(() => draft.current.reset())
    expect(ons()).toMatchObject({ theme: true, time_zone: true, _ga: false })
    expect(mayKeep('theme')).toBe(false)
    await act(() => draft.current.save())
    expect([mayKeep('theme'), analyticsChoice()]).toEqual([true, 'rejected'])
  })

  it('leaves counting fixed where the browser refuses it, and never overrules it', async () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    const { draft, ons, fixed } = await drafted()
    expect(fixed()).toMatchObject({ theme: undefined, _ga: 'notUsed', _ga_1: 'notUsed' })
    act(() => draft.current.tick([GA, PUSH, THEME], true))
    expect(ons()).toMatchObject({ _ga: false, 'push-sw.js': false, theme: true })

    await act(() => draft.current.saveAll(true))
    expect(ons()._ga).toBe(false)
    expect(window.localStorage.getItem('analytics-choice')).toBeNull()
  })

  it('turns notifications off, which only their settings turn on, and looks again', async () => {
    push.state = 'on'
    const { draft, ons, fixed } = await drafted()
    expect([ons()['push-sw.js'], fixed()['push-sw.js']]).toEqual([true, undefined])

    await act(() => draft.current.save())
    expect(push.removed).not.toHaveBeenCalled()
    act(() => draft.current.tick([PUSH], false))
    await act(() => draft.current.save())
    expect(push.removed).toHaveBeenCalledOnce()
    await waitFor(() => expect(fixed()['push-sw.js']).toBe('notUsed'))
  })

  it('takes no press while it saves', async () => {
    push.state = 'on'
    const { draft } = await drafted()
    act(() => draft.current.tick([PUSH], false))
    let saved: Promise<void> = Promise.resolve()
    act(() => {
      saved = draft.current.save()
    })
    expect(draft.current.answers).toBe(false)
    await act(() => saved)
    expect(draft.current.answers).toBe(true)
  })
{%- if cookiecutter.offline != "excluded" %}

  it('lets the copy on the device go only once they would rather lose it, all of it as one', async () => {
    const OFFLINE = [item('offline-copy', 'offline'), item('offline-page', 'offline')]
    const { draft, ons } = await drafted(OFFLINE)
    expect(ons()).toEqual({ 'offline-copy': true, 'offline-page': true })

    letGo.mockResolvedValue(false)
    act(() => draft.current.tick([OFFLINE[1]], false))
    expect(ons()).toEqual({ 'offline-copy': false, 'offline-page': false })
    await act(() => draft.current.save())
    expect([mayKeep('offline-copy'), letGo.mock.calls.length]).toEqual([true, 1])
    expect(ons()['offline-copy']).toBe(true)

    letGo.mockResolvedValue(true)
    await act(() => draft.current.saveAll(false))
    expect([mayKeep('offline-copy'), mayKeep('offline')]).toEqual([false, true])

    await act(() => draft.current.saveAll(true))
    expect([mayKeep('offline-copy'), letGo.mock.calls.length]).toEqual([true, 2])
  })
{%- endif %}
})
