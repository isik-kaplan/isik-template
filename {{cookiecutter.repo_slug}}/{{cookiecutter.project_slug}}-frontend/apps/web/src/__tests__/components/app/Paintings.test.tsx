import { PaintedPage } from '@/components/app/PaintedPage'
import { PaintedTree, Season } from '@/components/app/PaintedTree'
import { paintOn } from '@/components/app/Painting'
import { PaintingsMenu, PaintingsPanel } from '@/components/app/PaintingOptions'
import { buttonVariants } from '@/components/base/button'

import { PAINTINGS } from '@/config/paintings'
import { PaintingsProvider, usePaintings } from '@/lib/PaintingsContext'
import { PIECES, paintPiece } from '@/lib/paint/page'
import { paintTree } from '@/lib/paint/tree'
import { type Paintings, readPaintings } from '@/lib/paintings'
import { chooseToKeep } from '@/lib/storageChoices'

import { standInCanvas } from '../../support/canvas'
import { fingerprint } from '../../support/fingerprint'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pathname = vi.hoisted(() => ({ current: '/people' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))
// What was asked for in place of the picture: painting takes long, and lib/paint has tests of its own.
const asked = vi.hoisted(
  () =>
    (...what: unknown[]) =>
      new Uint8ClampedArray(new TextEncoder().encode(JSON.stringify(what)))
)
vi.mock('@/lib/paint/tree', () => ({ paintTree: asked }))
vi.mock('@/lib/paint/page', async (original) => ({ ...(await original<object>()), paintPiece: asked }))

let painted: ReturnType<typeof standInCanvas>
beforeEach(() => {
  painted = standInCanvas()
  pathname.current = '/people'
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  PAINTINGS.on = true
  chooseToKeep('paintings', true)
})

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)))
const CHOSEN = readPaintings(undefined)

function onPage(chosen: Partial<Paintings> = {}, hangs: string[] = []) {
  const kept = { ...CHOSEN, ...chosen }
  return render(
    <PaintingsProvider kept={kept}>
      <PaintedPage hangs={hangs} />
      <PaintingsPanel />
    </PaintingsProvider>
  )
}

/** Which pieces are on the page, by what was painted, and the side each lies on. */
function pieces(season: Paintings['season'] = 'random') {
  const names = Object.keys(PIECES) as (keyof typeof PIECES)[]
  const prints = new Map(names.map((name) => [fingerprint(paintPiece(name, pathname.current, season)), name]))
  return painted
    .filter(({ canvas }) => canvas.isConnected)
    .map(
      ({ canvas, pixels }) =>
        `${prints.get(fingerprint(pixels))} ${canvas.className.includes('left-0') ? 'left' : 'right'}`
    )
}

describe('PaintedTree', () => {
  it('paints the tree of its seed once the page is shown, as large as it is told, and is nothing to read', async () => {
    const { container, rerender } = render(
      <PaintedTree seed="/gone" season={Season.DUSK} width={56} height={64} className="w-full" />
    )
    const canvas = container.querySelector('canvas')!
    expect(painted).toEqual([])
    expect([canvas.width, canvas.height, canvas.getAttribute('aria-hidden')]).toEqual([56, 64, 'true'])
    expect(canvas.className).toBe('pointer-events-none w-full')

    await settle()
    const tree = { seed: '/gone', season: Season.DUSK, width: 56, height: 64 }
    expect(painted).toHaveLength(1)
    expect(painted[0]).toMatchObject({ canvas, width: 56, height: 64, at: [0, 0] })
    expect(fingerprint(painted[0].pixels)).toBe(fingerprint(paintTree(tree)))

    // The same one again is not painted again; another is.
    rerender(<PaintedTree seed="/gone" season={Season.DUSK} width={56} height={64} />)
    await settle()
    expect(painted).toHaveLength(1)
    for (const next of [{ seed: '/other' }, { season: Season.AUTUMN }, { width: 50 }, { height: 60 }]) {
      const changed = { ...tree, ...next }
      rerender(<PaintedTree {...changed} />)
      await settle()
      expect(fingerprint(painted.at(-1)!.pixels)).toBe(fingerprint(paintTree(changed)))
    }
    expect(painted).toHaveLength(5)
  })

  it('goes by where it sits when it has no seed, in any season, at a size of its own', async () => {
    const { container } = render(
      <>
        <PaintedTree />
        <PaintedTree />
      </>
    )
    await settle()
    expect(Array.from(container.querySelectorAll('canvas'), ({ width, height }) => [width, height])).toEqual([
      [560, 640],
      [560, 640],
    ])
    expect(new Set(painted.map(({ pixels }) => fingerprint(pixels))).size).toBe(2)
  })

  it('is not painted once it has left the page', async () => {
    render(<PaintedTree seed="x" width={20} height={20} />).unmount()
    await settle()
    expect(painted).toEqual([])
  })

  it('stays empty in a browser without a canvas', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    expect(() => paintOn(document.createElement('canvas'), () => new Uint8ClampedArray(4))).not.toThrow()
    expect(painted).toEqual([])
  })
})

describe('PaintedPage', () => {
  it('paints two branches at the foot and a flick at the top, on sides the address picks', async () => {
    onPage()
    await settle()
    expect(pieces()).toEqual(['flick right', 'rising right', 'across left'])
    const sides = new Set<string>()
    for (let i = 0; i < 12; i++) {
      pathname.current = `/people/${i}`
      const { container, unmount } = onPage()
      sides.add(
        Array.from(container.querySelectorAll('canvas'), ({ className }) => className.includes('left-0')).join()
      )
      unmount()
    }
    expect(sides).toEqual(new Set(['false,true,false', 'false,false,true']))
  })

  it('is painted anew for another address and another season', async () => {
    const page = (season: Paintings['season']) => (
      <PaintingsProvider key={season} kept={readPaintings(`on.${season}.brush`)}>
        <PaintedPage hangs={[]} />
      </PaintingsProvider>
    )
    const { rerender } = render(page('dusk'))
    await settle()
    expect(painted).toHaveLength(6)
    pathname.current = '/groups'
    rerender(page('dusk'))
    await settle()
    expect(painted).toHaveLength(12)
    expect(new TextDecoder().decode(painted.at(-1)!.pixels)).toContain('/groups')
  })

  it('hangs a branch in where the top right is free, in place of the second', async () => {
    pathname.current = '/profile/details'
    onPage({ season: 'dusk' }, ['/profile/emails', '/profile/details'])
    await settle()
    expect(pieces('dusk').map((piece) => piece.split(' ')[0])).toEqual(['hanging', 'rising'])
    expect(pieces('dusk')[0]).toBe('hanging right')
  })

  it('adds the wash to whoever asked for it', async () => {
    onPage({ wash: true })
    await settle()
    expect(pieces()[0]).toBe('wash right')
  })

  it('lies behind the page and out of the way', () => {
    const { container } = onPage()
    const box = container.querySelector('canvas')!.parentElement!
    expect(box.className).toBe('pointer-events-none absolute inset-0 -z-10 overflow-hidden')
    expect(box.getAttribute('aria-hidden')).toBe('true')
    expect(Array.from(box.querySelectorAll('canvas'), ({ className }) => className)).toEqual([
      'pointer-events-none absolute h-auto right-0 top-0 hidden w-[27.5rem] lg:block',
      'pointer-events-none absolute h-auto right-0 bottom-0 w-72 md:w-[30rem]',
      'pointer-events-none absolute h-auto left-0 -scale-x-100 bottom-0 hidden w-[27.5rem] xl:block',
    ])
  })

  it('paints nothing for whoever turned it off, or where the project did', () => {
    expect(onPage({ on: false, brush: true }).container.querySelector('canvas')).toBeNull()
    PAINTINGS.on = false
    expect(onPage().container.innerHTML).toBe('')
  })

  it('brushes the title, the current entry and the picture while asked to, and cleans up after', async () => {
    const { dataset, style } = document.documentElement
    const strokes = () => ['row', 'underline', 'blot'].map((name) => style.getPropertyValue(`--stroke-${name}`))
    const { unmount } = onPage({ brush: true })
    expect(dataset.brushed).toBeUndefined()

    await settle()
    expect(dataset.brushed).toBe('')
    expect(strokes()).toEqual(['url(data:240x44)', 'url(data:200x14)', 'url(data:48x48)'])
    const loose = painted.filter(({ canvas }) => !canvas.isConnected)
    expect(loose.map(({ pixels }) => fingerprint(pixels))).toEqual(
      (['row', 'underline', 'blot'] as const).map((name) => fingerprint(paintPiece(name, '/people', 'random')))
    )

    unmount()
    expect(dataset.brushed).toBeUndefined()
    expect(strokes()).toEqual(['', '', ''])

    onPage({ brush: true }).unmount()
    await settle()
    expect(dataset.brushed).toBeUndefined()
  })

  it('leaves the plain colors to whoever did not ask for strokes', async () => {
    onPage()
    await settle()
    expect(document.documentElement.dataset.brushed).toBeUndefined()
  })
})

describe('choosing the paintings', () => {
  it('follows each choice at once, and keeps it for a year where the app and the admin both see it', async () => {
    const written = vi.spyOn(document, 'cookie', 'set')
    const { container } = onPage()
    const panel = within(screen.getByRole('region', { name: 'Paintings' }))
    const kept = (value: string) => `paintings=${value}; domain=example.test; path=/; max-age=31536000; samesite=lax`

    await userEvent.selectOptions(panel.getByLabelText('Season'), 'Always spring')
    await userEvent.click(panel.getByLabelText('Brush strokes'))
    await userEvent.click(panel.getByLabelText('Corner wash'))
    expect(written.mock.calls.map(([cookie]) => cookie)).toEqual(
      ['on.spring', 'on.spring.brush', 'on.spring.brush.wash'].map(kept)
    )
    expect(container.querySelectorAll('canvas')).toHaveLength(4)

    await userEvent.click(panel.getByRole('checkbox', { name: 'Paintings' }))
    expect(written.mock.lastCall).toEqual([kept('off.spring.brush.wash')])
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('offers the rest only while the paintings are on, and says what each is', async () => {
    onPage({ on: false, season: 'dusk', wash: true })
    const on = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Paintings' })
    const rest = ['Season', 'Brush strokes', 'Corner wash'].map((name) => screen.getByLabelText<HTMLInputElement>(name))
    expect([on, ...rest].map(({ disabled }) => disabled)).toEqual([false, true, true, true])
    expect(rest[0].value).toBe('dusk')
    expect([on, ...rest].map(({ id }) => id.split('-').at(-1))).toEqual(['on', 'season', 'brush', 'wash'])
    expect(on.closest('li')!.className).toBe('flex items-center justify-between gap-4 px-5 py-4')
    expect([on, rest[1], rest[2]].map(({ checked }) => checked)).toEqual([false, false, true])
    expect(Array.from(rest[0].children, ({ textContent }) => textContent)).toEqual([
      'Random',
      'Always autumn',
      'Always spring',
      'Always summer',
      'Always dusk',
    ])
    expect(
      [on, ...rest].map((field) => document.getElementById(field.getAttribute('aria-describedby')!)!.textContent)
    ).toEqual([
      'Branches and splashes of paint on the pages of your profile and the admin.',
      'Random gives each page its own.',
      'Under the title, and behind the page you are on.',
      'A pale cloud of color at the top right.',
    ])
    expect(screen.getByText('Kept in this browser.')).toBeTruthy()

    await userEvent.click(on)
    expect(rest.map(({ disabled }) => disabled)).toEqual([false, false, false])
  })

  it('holds for the visit alone once somebody said not to keep it', async () => {
    chooseToKeep('paintings', false)
    const written = vi.spyOn(document, 'cookie', 'set')
    onPage()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Paintings' }))
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Paintings' }).checked).toBe(false)
    expect(written).not.toHaveBeenCalled()
  })

  it('is in the top bar too, without the hints', async () => {
    render(
      <PaintingsProvider kept={CHOSEN}>
        <PaintingsMenu />
      </PaintingsProvider>
    )
    expect(screen.queryByLabelText('Season')).toBeNull()
    const brush = screen.getByRole('button', { name: 'Paintings' })
    expect(brush.className).toBe(`${buttonVariants({ variant: 'ghost', size: 'icon' })} max-sm:hidden`)
    await userEvent.click(brush)
    const menu = within(await screen.findByRole('dialog', { name: 'Paintings' }))
    const season = menu.getByLabelText('Season')
    expect(season.hasAttribute('aria-describedby')).toBe(false)
    expect(season.closest('li')!.className).toBe('flex items-center justify-between gap-4 min-h-11 px-4 py-2')
    expect(menu.queryByText('Random gives each page its own.')).toBeNull()
  })

  it('is offered nowhere in a project without paintings', () => {
    PAINTINGS.on = false
    const { container } = render(
      <>
        <PaintingsMenu />
        <PaintingsPanel />
      </>
    )
    expect(container.innerHTML).toBe('')
  })

  it('has the project own paintings, and nothing to choose, outside the provider', () => {
    let chosen: ReturnType<typeof usePaintings> | undefined
    const Reader = () => {
      chosen = usePaintings()
      return null
    }
    render(<Reader />)
    expect(chosen!.paintings).toEqual(CHOSEN)
    expect(chosen!.choose({ on: false })).toBeUndefined()
  })
})
