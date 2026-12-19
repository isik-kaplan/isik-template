import { Editor } from '@/components/app/Editor'
import { LoadingOverlay } from '@/components/app/LoadingOverlay'
{% if cookiecutter.legal_documents != "excluded" -%}
import { Markdown } from '@/components/app/Markdown'
{% endif -%}
import {
  Overlay,
  OverlayClose,
  OverlayContent,
  OverlayDescription,
  OverlayTitle,
  OverlayTrigger,
} from '@/components/app/Overlay'
import { Paginator } from '@/components/app/Paginator'
import { SessionWatcher } from '@/components/app/SessionWatcher'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { TREES, TREE_NAMES, Tree, TreeType } from '@/components/app/Tree'
import { treeGeometry } from '@/components/app/trees'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/base/avatar'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/base/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/base/drawer'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/base/popover'
import { SidebarMenuButton, SidebarRail, SidebarTrigger } from '@/components/base/sidebar'
import { Skeleton } from '@/components/base/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/base/tabs'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/base/tooltip'

import { words } from '../../support/arbitraries'
import { freshDom } from '../../support/dom'
import { navigation } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { ThemeProvider } from 'next-themes'
import { describe, expect, vi } from 'vitest'

const settle = (ms = 0) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

describe('an overlay', () => {
  test.prop([words, words, fc.constantFrom(...(['sm', 'md', 'lg', 'xl', '2xl'] as const))])(
    'opens its content from its trigger, as a popover and as a drawer at once, and closes it again',
    async (title, body, breakpoint) => {
      freshDom()
      render(
        <Overlay breakpoint={breakpoint}>
          <OverlayTrigger>
            <button type="button">Open</button>
          </OverlayTrigger>
          <OverlayContent>
            <OverlayTitle>{title}</OverlayTitle>
            <OverlayDescription>{body}</OverlayDescription>
            <OverlayClose>
              <button type="button">Close</button>
            </OverlayClose>
          </OverlayContent>
        </Overlay>
      )
      // Both variants are in the document; a stylesheet would hide one, and jsdom applies none.
      const [popover, drawer] = screen.getAllByRole('button', { name: 'Open' })
      expect(drawer).toBeTruthy()
      fireEvent.click(popover)
      await settle()
      expect(screen.getAllByText(title).length).toBeGreaterThan(0)
      fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
      await settle(20)
      fireEvent.click(drawer)
      await settle()
      expect(screen.getAllByText(body).length).toBeGreaterThan(0)
    }
  )
})

describe('the dialog, drawer, popover and tooltip', () => {
  test.prop([words, words, fc.boolean()])(
    'show their parts while open and none while shut',
    async (title, body, open) => {
      freshDom()
      render(
        <TooltipProvider>
          <Dialog open={open}>
            <DialogTrigger>dialog</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{`${title} d`}</DialogTitle>
                <DialogDescription>{`${body} d`}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose>shut</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Drawer open={open}>
            <DrawerTrigger>drawer</DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>{`${title} r`}</DrawerTitle>
                <DrawerDescription>{`${body} r`}</DrawerDescription>
              </DrawerHeader>
              <DrawerFooter>
                <DrawerClose>shut</DrawerClose>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
          <Popover open={open}>
            <PopoverTrigger>popover</PopoverTrigger>
            <PopoverContent>
              <PopoverHeader>
                <PopoverTitle>{`${title} p`}</PopoverTitle>
                <PopoverDescription>{`${body} p`}</PopoverDescription>
              </PopoverHeader>
            </PopoverContent>
          </Popover>
          <Tooltip open={open}>
            <TooltipTrigger>tooltip</TooltipTrigger>
            <TooltipContent>{`${title} t`}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
      await settle()
      for (const suffix of ['d', 'r', 'p', 't'])
        expect(screen.queryAllByText(`${title} ${suffix}`).length > 0).toBe(open)
      for (const suffix of ['d', 'r', 'p']) expect(screen.queryAllByText(`${body} ${suffix}`).length > 0).toBe(open)
    }
  )
})

describe('tabs', () => {
  test.prop([
    fc.uniqueArray(fc.stringMatching(/^[a-z]{3,8}$/), { minLength: 2, maxLength: 4 }),
    fc.nat(),
    fc.constantFrom(...(['horizontal', 'vertical'] as const)),
  ])('show the panel of the tab chosen, and only it', async (names, pick, orientation) => {
    freshDom()
    const chosen = names[pick % names.length]
    render(
      <Tabs defaultValue={names[0]} orientation={orientation}>
        <TabsList>
          {names.map((name) => (
            <TabsTrigger key={name} value={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {names.map((name) => (
          <TabsContent key={name} value={name}>{`panel ${name}`}</TabsContent>
        ))}
      </Tabs>
    )
    fireEvent.click(screen.getByRole('tab', { name: chosen }))
    await settle()
    expect(screen.getByRole('tab', { name: chosen }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText(`panel ${chosen}`)).toBeTruthy()
  })
})

describe('cards, avatars and placeholders', () => {
  test.prop([words, words, fc.stringMatching(/^[A-Z]{1,2}$/), fc.constantFrom(...(['sm', 'default', 'lg'] as const))])(
    'hold whatever they are given',
    (title, body, initials, size) => {
      freshDom()
      render(
        <Card>
          <CardHeader>
            <CardTitle>{`${title} t`}</CardTitle>
            <CardDescription>{`${body} b`}</CardDescription>
            <CardAction>act</CardAction>
          </CardHeader>
          <CardContent>
            <Avatar size={size}>
              <AvatarImage src="" alt="" />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <Skeleton data-testid="skeleton" />
          </CardContent>
          <CardFooter>end</CardFooter>
        </Card>
      )
      expect(screen.getByText(`${title} t`)).toBeTruthy()
      expect(screen.getByText(`${body} b`)).toBeTruthy()
      expect(screen.getByText(initials)).toBeTruthy()
      expect(screen.getByTestId('skeleton')).toBeTruthy()
    }
  )
})

describe('a loading overlay', () => {
  // One property per state, the message drawn present as often as absent.
  for (const [loading, disabled] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])
    test.prop([fc.oneof(fc.constant(undefined), words)])(
      `keeps its children mounted, shutting them away while loading or disabled, and says why when disabled: ${loading ? 'loading' : 'idle'}${disabled ? ', disabled' : ''}`,
      (message) => {
        freshDom()
        const { container } = render(
          <LoadingOverlay loading={loading} disabled={disabled} message={message}>
            <p>content</p>
          </LoadingOverlay>
        )
        expect(screen.getByText('content')).toBeTruthy()
        const shut = loading || disabled
        expect(container.querySelector('[aria-hidden="true"]') !== null).toBe(shut)
        expect(message !== undefined && screen.queryByText(message) !== null).toBe(Boolean(message) && shut && !loading)
      }
    )
})

describe('{% if cookiecutter.legal_documents != "excluded" %}markdown and {% endif %}the editor', () => {
{%- if cookiecutter.legal_documents != "excluded" %}
  test.prop([words, fc.array(words, { minLength: 1, maxLength: 3 })])(
    'render a heading and a list as such',
    (heading, items) => {
      freshDom()
      render(<Markdown>{`# ${heading}\n\n${items.map((item) => `- ${item}`).join('\n')}`}</Markdown>)
      expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
      expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(items)
    }
  )
{% endif %}
  test.prop([words, fc.boolean()])('shows the content it was given, editable or not', async (text, editable) => {
    freshDom()
    const { container } = render(<Editor content={`<p>${text}</p>`} editable={editable} />)
    await settle(10)
    const surface = container.querySelector('[contenteditable]')
    expect(surface?.getAttribute('contenteditable')).toBe(String(editable))
    expect(surface?.textContent).toBe(text)
  })
})

describe('the paginator', () => {
  // The ends drawn on their own: one page in twenty is the first, and either is the end that has no link.
  // One property per place in the pages: nothing to page, the first, one between, the last.
  for (const place of ['single', 'first', 'between', 'last'] as const)
    test.prop([
      fc.integer({ min: 3, max: 20 }),
      fc.nat(),
      fc.dictionary(fc.stringMatching(/^[a-z]{1,5}$/), fc.stringMatching(/^[a-z0-9]{1,5}$/), { maxKeys: 2 }),
    ])(
      `links the pages either side that exist, keeping the query, and is nothing for one page: ${place}`,
      async (pages, pick, query) => {
        freshDom()
        const total = place === 'single' ? pick % 2 : pages
        const page = { single: 1, first: 1, between: 2 + (pick % (pages - 2)), last: pages }[place]
        const node = await Paginator({ queryParams: query, currentPage: page, totalPages: total })
        if (total <= 1) {
          expect(node).toBeNull()
          return
        }
        render(node as React.ReactElement)
        const previous = screen.getByLabelText('Previous page')
        const next = screen.getByLabelText('Next page')
        expect(previous.tagName === 'A').toBe(page > 1)
        expect(next.tagName === 'A').toBe(page < total)
        if (page < total) {
          const href = new URL(next.getAttribute('href') as string, 'http://x')
          expect(href.searchParams.get('page')).toBe(String(page + 1))
          for (const [key, value] of Object.entries(query))
            if (key !== 'page') expect(href.searchParams.get(key)).toBe(value)
        }
      }
    )
})

describe('the session watcher', () => {
  test.prop([fc.array(fc.constantFrom('visible', 'hidden'), { maxLength: 4 })])(
    'checks the session again whenever the tab comes back into view',
    (changes) => {
      freshDom()
      render(<SessionWatcher />)
      for (const state of changes) {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
        document.dispatchEvent(new Event('visibilitychange'))
      }
      expect(navigation.refresh).toHaveBeenCalledTimes(changes.filter((state) => state === 'visible').length)
    }
  )

  test('leaves for login when another tab says the session died', async () => {
    freshDom()
    Object.defineProperty(window, 'location', { configurable: true, value: { href: 'http://test-project.test/here' } })
    render(<SessionWatcher />)
    const otherTab = new BroadcastChannel('{{ cookiecutter.project_slug }}-session')
    otherTab.postMessage('session-cleared')
    await settle(30)
    otherTab.close()
    expect(window.location.href).toBe('/auth/login')
  })
})

describe('the theme switch', () => {
  test.prop([fc.constantFrom('light', 'dark')])('offers the other theme, and switches to it', async (start) => {
    freshDom()
    // next-themes keeps the choice, so the example before this one's would win over its default.
    localStorage.clear()
    render(
      <ThemeProvider attribute="class" defaultTheme={start} enableSystem={false}>
        <ThemeToggle />
      </ThemeProvider>
    )
    await settle()
    const other = start === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    fireEvent.click(screen.getByRole('button', { name: other }))
    await settle()
    expect(
      screen.getByRole('button', { name: start === 'dark' ? 'Switch to dark theme' : 'Switch to light theme' })
    ).toBeTruthy()
  })
})

describe('the sidebar', () => {
  test.prop([fc.constantFrom('trigger', 'rail', 'entry'), words])(
    'has no part that works outside its provider',
    (part, label) => {
      freshDom()
      const lone = {
        trigger: <SidebarTrigger label={label} />,
        rail: <SidebarRail label={label} />,
        entry: <SidebarMenuButton>{label}</SidebarMenuButton>,
      }[part]
      const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
      expect(() => render(lone)).toThrow('useSidebar must be used within a SidebarProvider.')
      quiet.mockRestore()
    }
  )
})

describe('a tree', () => {
  const choice = fc.constantFrom<(typeof TREE_NAMES)[number] | typeof TreeType.RANDOM | undefined>(
    ...TREE_NAMES,
    TreeType.RANDOM,
    undefined
  )
  const color = fc.option(fc.constantFrom('red', 'rgb(1, 2, 3)'), { nil: undefined })

  test.prop([choice, fc.boolean(), fc.boolean(), fc.boolean(), color, words], {
    // Growing and drawn, bare and leafed, chosen and not, and every color given: each branch every run.
    examples: [
      ['oak', true, false, true, 'red', 'Loading'],
      [undefined, false, true, false, undefined, 'x'],
      [TreeType.RANDOM, false, false, true, undefined, 'x'],
    ],
  })(
    'is a status only while it grows, drops its leaves when bare, and wears the colors it is given',
    (treeType, loading, bare, sway, given, label) => {
      freshDom()
      const { container } = render(
        <Tree
          treeType={treeType}
          loading={loading}
          bare={bare}
          sway={sway}
          label={label}
          branchColor={given}
          leafColor={given}
          groundColor={given}
        />
      )
      const tree = container.firstChild as HTMLElement

      expect(tree.getAttribute('role')).toBe(loading ? 'status' : null)
      expect(tree.getAttribute('aria-label')).toBe(loading ? label : null)
      expect(tree.getAttribute('aria-hidden')).toBe(loading ? null : 'true')
      expect(tree.classList.contains('tree--drawn')).toBe(!loading)
      expect(tree.classList.contains('tree--no-sway')).toBe(!sway)
      const leaves = container.querySelectorAll('.tree__leaf').length
      if (bare || (treeType && treeType !== TreeType.RANDOM && TREES[treeType].leaf === 'none')) expect(leaves).toBe(0)
      else if (treeType && treeType !== TreeType.RANDOM) expect(leaves).toBeGreaterThan(0)
      if (given) {
        expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe(given)
        expect(container.querySelector('stop')?.getAttribute('stop-color')).toBe(given)
      }
    }
  )

  const planted = fc.oneof(fc.integer(), fc.string(), fc.constant(undefined))
  const pathsOf = (scope: ParentNode) =>
    [...scope.querySelectorAll('.tree__segment')].map((segment) => segment.getAttribute('d'))

  test.prop([choice, planted], {
    // A number, a name and nothing at all, each beside a named type and without one: every arm every run.
    examples: [
      ['oak', 7],
      ['oak', 'acme'],
      ['oak', undefined],
      [undefined, 7],
      [undefined, 'acme'],
      [undefined, undefined],
      [TreeType.RANDOM, 12],
    ],
  })('grows the individual its seed names, and the species too where no type was named', (treeType, seed) => {
    freshDom()
    const { container } = render(
      <div>
        <Tree treeType={treeType} seed={seed} />
        <span />
        <Tree treeType={treeType} seed={seed} />
      </div>
    )

    const [first, second] = [...container.querySelectorAll('svg')]
    expect(pathsOf(first).length).toBeGreaterThan(0)
    // One drawing in two slots, which is the thing the instance id alone cannot give and the point of a seed.
    const settled = seed !== undefined || (treeType !== undefined && treeType !== TreeType.RANDOM)
    if (settled) expect(pathsOf(first)).toEqual(pathsOf(second))
  })

  // A seed that moves - a slider, or a list long enough to name hundreds of things - would otherwise
  // keep every drawing it ever grew. What the bound costs is the regrowing, never the answer.
  test.prop([fc.constantFrom('sapling' as const, 'ancient' as const)], { numRuns: 2 })(
    'keeps a bounded number of drawings, however far a seed moves',
    (name) => {
      const first = treeGeometry(name, -999)
      for (let seed = 0; seed < 300; seed += 1) treeGeometry(name, 500_000 + seed)

      expect(treeGeometry(name, -999)).not.toBe(first)
      expect(treeGeometry(name, -999)).toEqual(first)
    }
  )
})
