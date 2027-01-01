import { createElement } from 'react'

import { chooseToKeep, mayKeep, useRefusedNames } from '@/lib/storageChoices'

import { act, renderHook } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})

describe('storageChoices', () => {
  it('keeps everything until somebody says otherwise, and stores nothing about it', () => {
    expect(mayKeep('theme')).toBe(true)
    expect(window.localStorage.length).toBe(0)
  })

  it('forgets a key and a cookie once refused, each on its own, and remembers only that', () => {
    window.localStorage.setItem('theme', 'dark')
    document.cookie = 'sidebar_state=false; path=/'

    chooseToKeep('theme', false)
    expect([mayKeep('theme'), mayKeep('sidebar_state')]).toEqual([false, true])
    expect(window.localStorage.getItem('theme')).toBeNull()
    expect(document.cookie).toBe('sidebar_state=false')

    chooseToKeep('sidebar_state', false)
    chooseToKeep('sidebar_state', false)
    expect(document.cookie).toBe('')
    expect(window.localStorage.getItem('storage-off')).toBe('["theme","sidebar_state"]')
  })

  it('forgets a cookie the app and the admin share too', () => {
    const written = vi.spyOn(document, 'cookie', 'set')
    chooseToKeep('paintings', false)
    expect(written.mock.calls).toEqual([
      ['paintings=; path=/; max-age=0'],
      ['paintings=; domain=test-project.test; path=/; max-age=0'],
    ])
    chooseToKeep('paintings', true)
    expect(written).toHaveBeenCalledTimes(2)
  })

  it('may keep it again once allowed, and leaves what is stored by then alone', () => {
    chooseToKeep('theme', false)
    chooseToKeep('sidebar_state', false)
    chooseToKeep('theme', true)
    expect(window.localStorage.getItem('storage-off')).toBe('["sidebar_state"]')

    window.localStorage.setItem('theme', 'dark')
    document.cookie = 'sidebar_state=false; path=/'
    chooseToKeep('theme', true)
    chooseToKeep('sidebar_state', true)
    expect(mayKeep('theme')).toBe(true)
    expect(window.localStorage.getItem('theme')).toBe('dark')
    expect(document.cookie).toBe('sidebar_state=false')
    expect(window.localStorage.getItem('storage-off')).toBeNull()
  })

  it.each(['not json', 'null', '{"theme":1}', '"theme"'])('reads %s as nothing refused', (kept) => {
    window.localStorage.setItem('storage-off', kept)

    expect(mayKeep('theme')).toBe(true)
    chooseToKeep('theme', false)
    expect(window.localStorage.getItem('storage-off')).toBe('["theme"]')
  })

  it('goes on in a browser that stores nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })

    expect(() => chooseToKeep('theme', false)).not.toThrow()
    expect(mayKeep('theme')).toBe(true)
    expect(renderHook(() => useRefusedNames()).result.current).toEqual([])
  })
})

describe('useRefusedNames', () => {
  it('follows a choice made here and one made in another tab, until it is let go', () => {
    const removed = vi.spyOn(window, 'removeEventListener')
    const { result, unmount } = renderHook(() => useRefusedNames())
    expect(result.current).toEqual([])

    act(() => chooseToKeep('theme', false))
    expect(result.current).toEqual(['theme'])

    window.localStorage.clear()
    act(() => void window.dispatchEvent(new Event('storage')))
    expect(result.current).toEqual([])

    unmount()
    expect(removed.mock.calls.map(([name]) => name)).toEqual(expect.arrayContaining(['storage', 'storage-off']))
  })

  it('refuses nothing on the server, which cannot read it', () => {
    chooseToKeep('theme', false)
    const Said = () => createElement('p', null, JSON.stringify(useRefusedNames()))

    expect(renderToStaticMarkup(createElement(Said))).toBe('<p>[]</p>')
  })
})
