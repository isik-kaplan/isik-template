import { PaintedPage } from '@/components/app/PaintedPage'
import { PaintedTree } from '@/components/app/PaintedTree'
import { PaintingsMenu, PaintingsPanel } from '@/components/app/PaintingOptions'

import NotFound from '@/app/not-found'
import { PAINTINGS } from '@/config/paintings'
import { PaintingsProvider, usePaintings } from '@/lib/PaintingsContext'
import { Shape } from '@/lib/paint/Shape'
import { Sheet } from '@/lib/paint/Sheet'
import { chance, shuffled } from '@/lib/paint/chance'
import { PIECES, type PieceName, paintPiece } from '@/lib/paint/page'
import { pigment } from '@/lib/paint/seasons'
import { paintTree } from '@/lib/paint/tree'
import { type Paintings, SEASON_CHOICES, readPaintings, writtenPaintings } from '@/lib/paintings'
import { paintingsHere } from '@/lib/paintingsHere'
import { chooseToKeep } from '@/lib/storageChoices'

import { words } from '../../support/arbitraries'
import { standInCanvas } from '../../support/canvas'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, vi } from 'vitest'

const path = fc.webPath().map((at) => `/${at}`)
const season = fc.constantFrom(...SEASON_CHOICES)
const chosen: fc.Arbitrary<Paintings> = fc.record({ on: fc.boolean(), season, brush: fc.boolean(), wash: fc.boolean() })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)))

afterEach(() => {
  vi.restoreAllMocks()
  PAINTINGS.on = true
  delete requestCookies.value.paintings
})

describe('a picture', () => {
  test.prop([path, season, fc.integer({ min: 20, max: 90 }), fc.integer({ min: 20, max: 90 })])(
    'of a tree is the same for the same seed, and stands on the ground at any size',
    (seed, wanted, width, height) => {
      const pixels = paintTree({ seed, season: wanted, width, height })

      expect(pixels).toHaveLength(width * height * 4)
      expect(paintTree({ seed, season: wanted, width, height })).toEqual(pixels)
      const foot = pixels.subarray(Math.floor(height * 0.85) * width * 4)
      expect(foot.some((value) => value > 0)).toBe(true)
    }
  )

  test.prop([fc.constantFrom(...(Object.keys(PIECES) as PieceName[])), path, season], {
    examples: (Object.keys(PIECES) as PieceName[]).map((name): [PieceName, string, 'random'] => [
      name,
      '/people',
      'random',
    ]),
  })('for a page has paint on it, and is see-through around it', (name, seed, wanted) => {
    const pixels = paintPiece(name, seed, wanted)
    const alpha = pixels.filter((_, i) => i % 4 === 3)

    expect(pixels).toHaveLength(PIECES[name].width * PIECES[name].height * 4)
    expect(alpha.some((value) => value > 0)).toBe(true)
    expect(alpha.some((value) => value === 0)).toBe(true)
  })

  test.prop([fc.integer({ min: -60, max: 90 }), fc.integer({ min: -60, max: 90 }), fc.nat()], {
    // Beside the sheet, under it, and on it.
    examples: [
      [-60, 0, 1],
      [0, 90, 1],
      [10, 10, 1],
    ],
  })('takes no paint from a wash beside the sheet', (x, y, seed) => {
    const sheet = new Sheet(40, 40, 1)
    sheet.wash(
      (shape) => shape.ellipse(x, y, 8, 8),
      [x - 8, y - 8, x + 8, y + 8],
      pigment('rust'),
      pigment('gold'),
      chance(seed),
      {}
    )

    const on = sheet.pixels().some((value) => value > 0)
    if (x < -20 || y < -20 || x > 60 || y > 60) expect(on).toBe(false)
    if (x >= 0 && y >= 0 && x < 40 && y < 40) expect(on).toBe(true)
  })

  test.prop([fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 12 })])(
    'covers a whole rectangle, and nothing beside it',
    (width, height) => {
      const shape = new Shape(0, 0, 16, 16)
      shape.polygon([[0, 0], [width, 0], [width, height], [0, height]]) // prettier-ignore
      expect(shape.on.reduce((sum, value) => sum + value)).toBe((width + 1) * height)
    }
  )

  test.prop([fc.array(fc.integer()), fc.nat()])('loses nothing in a shuffle', (items, seed) => {
    expect(shuffled(chance(seed), items).sort()).toEqual([...items].sort())
  })
})

describe('the paintings chosen', () => {
  test.prop([chosen])('are read back as they were written, by the browser and by the server', async (paintings) => {
    const cookie = writtenPaintings(paintings)
    expect(readPaintings(cookie)).toEqual(paintings)
    requestCookies.value = { paintings: cookie }
    expect(await paintingsHere()).toEqual(paintings)
  })

  test.prop([words, words])('are the project own where the cookie says nothing known', async (one, other) => {
    fc.pre(![one, other].some((word) => ['off', 'brush', 'wash', ...SEASON_CHOICES].includes(word)))
    expect(readPaintings(`${one}.${other}`)).toEqual(readPaintings(undefined))
    requestCookies.value = {}
    expect(await paintingsHere()).toEqual(readPaintings(undefined))
  })

  test.prop([chosen, chosen, fc.boolean(), fc.boolean(), fc.constantFrom('/people', '/profile/details', '/x')], {
    examples: [
      [{ on: true, season: 'random', brush: true, wash: true }, { on: false, season: 'dusk', brush: false, wash: false }, true, true, '/people'],
      [{ on: true, season: 'dusk', brush: false, wash: false }, { on: true, season: 'dusk', brush: true, wash: true }, false, true, '/profile/details'],
      [{ on: true, season: 'dusk', brush: false, wash: false }, { on: true, season: 'random', brush: false, wash: false }, true, false, '/x'],
    ], // prettier-ignore
  })(
    'are what the page shows, and are kept where the person lets them be',
    async (kept, next, allowed, project, at) => {
      freshDom()
      const painted = standInCanvas()
      const written = vi.spyOn(document, 'cookie', 'set')
      PAINTINGS.on = project
      navigation.pathname = at
      chooseToKeep('paintings', allowed)
      written.mockClear()
      const { container, unmount } = render(
        <PaintingsProvider kept={kept}>
          <PaintedPage hangs={['/profile/details']} />
          <PaintingsMenu />
          <PaintingsPanel />
        </PaintingsProvider>
      )
      if (!project) {
        expect(container.innerHTML).toBe('')
        return
      }

      // Each that differs, the rest of them while the paintings are on.
      const on = screen.getByRole('checkbox', { name: 'Paintings' })
      if (!kept.on) fireEvent.click(on)
      for (const [label, name] of [
        ['Brush strokes', 'brush'],
        ['Corner wash', 'wash'],
      ] as const) {
        // prettier-ignore
        if (kept[name] !== next[name]) fireEvent.click(screen.getByLabelText(label))
      }
      if (kept.season !== next.season)
        fireEvent.change(screen.getByLabelText('Season'), { target: { value: next.season } })
      if (!next.on) fireEvent.click(on)
      await settle()

      const shown = next.on ? (at === '/profile/details' ? 2 : 3) + (next.wash ? 1 : 0) : 0
      expect(container.querySelectorAll('canvas')).toHaveLength(shown)
      expect(painted.filter(({ canvas }) => canvas.isConnected)).toHaveLength(shown)
      expect(document.documentElement.dataset.brushed).toBe(next.on && next.brush ? '' : undefined)
      const last = written.mock.lastCall?.[0]
      if (!allowed) expect(last).toBeUndefined()
      else if (last !== undefined) expect(last).toContain(`paintings=${writtenPaintings(next)};`)
      // The menu in the top bar says the same as the settings.
      fireEvent.click(screen.getByRole('button', { name: 'Paintings' }))
      const menu = within(await screen.findByRole('dialog', { name: 'Paintings' }))
      expect(menu.getByLabelText<HTMLSelectElement>('Season').value).toBe(next.season)
      expect(menu.getByLabelText<HTMLInputElement>('Brush strokes').checked).toBe(next.brush)
      unmount()
      chooseToKeep('paintings', true)
    }
  )

  test.prop([chosen])('change nothing outside the provider', (changes) => {
    freshDom()
    const Reader = () => {
      const { paintings, choose } = usePaintings()
      choose(changes)
      return writtenPaintings(paintings)
    }
    expect(render(<Reader />).container.textContent).toBe('on.random')
  })
})

describe('a wrong address', () => {
  test.prop([fc.option(path), fc.integer({ min: 1, max: 4 })], {
    examples: [
      [null, 1],
      ['/gone', 2],
    ],
  })('says so beside a tree, and leads back or home', async (address, pages) => {
    freshDom()
    navigation.back.mockClear()
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(pages)
    requestHeaders.value = new Headers(address === null ? {} : { 'x-page-path': address })
    expect(render(await NotFound()).container.querySelectorAll('canvas')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expect(navigation.back).toHaveBeenCalledTimes(pages > 1 ? 1 : 0)
    expect(navigation.push.mock.calls).toEqual(pages > 1 ? [] : [['/']])
  })

  test.prop([words])('has a tree at any size asked for, or its own', async (seed) => {
    freshDom()
    const painted = standInCanvas()
    render(<PaintedTree seed={seed} width={24} height={30} />)
    await settle()
    expect(painted.map(({ width, height }) => [width, height])).toEqual([[24, 30]])
  })
})
