import {
  Sidebar,
  SidebarContent,
  SidebarFoldingGroup,
  SidebarFooter,
  SidebarGroup,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/base/sidebar'

import { chooseToKeep } from '@/lib/storageChoices'

import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mobile = vi.fn(() => false)
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobile() }))

const RED = { color: 'red' }

function Shell({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="extra" style={RED}>
      <SidebarTrigger label="Toggle" className="trigger" />
      <Sidebar label="Navigation" className="container">
        <SidebarRail label="Edge" />
        <SidebarContent className="content">
          <SidebarGroup className="group">
            <SidebarMenu className="menu">
              <SidebarMenuItem className="item">
                <SidebarMenuButton isActive className="button" render={<a href="#people">People</a>} />
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton render={<a href="#groups">Groups</a>} />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="footer">footer</SidebarFooter>
      </Sidebar>
      <SidebarInset className="inset">page</SidebarInset>
    </SidebarProvider>
  )
}

const sidebar = () => document.querySelector('[data-slot="sidebar"]') as HTMLElement
const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`) as HTMLElement

describe('Sidebar on a wide screen', () => {
  beforeEach(() => {
    mobile.mockReturnValue(false)
    document.cookie = 'sidebar_state=; max-age=0; path=/'
  })

  it('starts open, lights the current page, and takes the classes it is given', () => {
    render(<Shell />)

    expect(sidebar().dataset.state).toBe('expanded')
    expect(sidebar().dataset.collapsible).toBe('')
    expect(slot('sidebar-wrapper').className).toContain('extra')
    expect(slot('sidebar-wrapper').style.getPropertyValue('--sidebar-width')).toBe('14.5rem')
    expect(slot('sidebar-wrapper').style.getPropertyValue('--sidebar-width-icon')).toBe('3rem')
    expect(slot('sidebar-wrapper').style.color).toBe('red')
    expect(slot('sidebar-container').className).toContain('container')
    expect(slot('sidebar-content').className).toContain('content')
    expect(slot('sidebar-group').className).toContain('group')
    expect(slot('sidebar-menu').className).toContain('menu')
    expect(slot('sidebar-menu-item').className).toContain('item')
    expect(slot('sidebar-footer').className).toContain('footer')
    expect(slot('sidebar-inset').className).toContain('inset')
    // Each part's own look, alongside what it was given.
    for (const [name, own] of [
      ['sidebar-wrapper', 'group/sidebar-wrapper flex min-h-svh w-full'],
      ['sidebar-container', 'fixed inset-y-0 left-0'],
      ['sidebar-content', 'flex min-h-0 flex-1 flex-col overflow-auto'],
      ['sidebar-group', 'relative flex w-full min-w-0 flex-col px-3 py-4'],
      ['sidebar-footer', 'flex flex-col gap-2 p-2'],
      ['sidebar-menu', 'flex w-full min-w-0 flex-col gap-0.5'],
      ['sidebar-menu-item', 'relative'],
      ['sidebar-inset', 'relative flex w-full flex-1 flex-col bg-canvas'],
    ])
      expect(slot(name).className.startsWith(own), name).toBe(true)
    const people = screen.getByRole('link', { name: 'People' })
    expect(people.hasAttribute('data-active')).toBe(true)
    expect(people.className).toContain('button')
    expect(people.className).toContain('data-active:bg-sidebar-active')
    expect(screen.getByRole('link', { name: 'Groups' }).hasAttribute('data-active')).toBe(false)
    expect(screen.getByRole('button', { name: 'Toggle' }).className).toContain('trigger')
    const rail = screen.getByRole('button', { name: 'Edge' })
    expect(rail.getAttribute('title')).toBe('Edge')
    expect(rail.tabIndex).toBe(-1)
  })

  it('collapses without remembering it where the visitor said not to', () => {
    chooseToKeep('sidebar_state', false)
    render(<Shell />)

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(sidebar().dataset.state).toBe('collapsed')
    expect(document.cookie).not.toContain('sidebar_state')
    chooseToKeep('sidebar_state', true)
  })

  it('collapses to its icons from the trigger, the edge or the keyboard, and remembers which', () => {
    const written = vi.spyOn(document, 'cookie', 'set')
    render(<Shell />)

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(sidebar().dataset.state).toBe('collapsed')
    expect(sidebar().dataset.collapsible).toBe('icon')
    expect(document.cookie).toContain('sidebar_state=false')
    // Remembered for a week.
    expect(written).toHaveBeenLastCalledWith('sidebar_state=false; path=/; max-age=604800')
    written.mockRestore()

    fireEvent.click(screen.getByRole('button', { name: 'Edge' }))
    expect(sidebar().dataset.state).toBe('expanded')
    expect(document.cookie).toContain('sidebar_state=true')

    fireEvent.keyDown(window, { key: 'b', metaKey: true })
    expect(sidebar().dataset.state).toBe('collapsed')
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
    expect(sidebar().dataset.state).toBe('expanded')
  })

  it('leaves other keys, and b alone, to the page', () => {
    render(<Shell />)
    const handled = (init: KeyboardEventInit) =>
      !window.dispatchEvent(new KeyboardEvent('keydown', { ...init, cancelable: true }))

    expect(handled({ key: 'b' })).toBe(false)
    expect(handled({ key: 'k', metaKey: true })).toBe(false)
    expect(sidebar().dataset.state).toBe('expanded')
    expect(handled({ key: 'b', metaKey: true })).toBe(true)
  })

  it('starts collapsed when it was left so', () => {
    render(<Shell defaultOpen={false} />)

    expect(sidebar().dataset.state).toBe('collapsed')
  })

  it('stops listening for the shortcut once gone', () => {
    const removed = vi.spyOn(window, 'removeEventListener')
    const { unmount } = render(<Shell />)

    unmount()

    expect(removed).toHaveBeenCalledWith('keydown', expect.any(Function))
    removed.mockRestore()
  })
})

describe('A group that folds', () => {
  const folding = (lit = false, folded?: string[]) => (
    <SidebarProvider defaultFolded={folded}>
      <SidebarTrigger label="Toggle" />
      <Sidebar label="Navigation">
        <SidebarFoldingGroup name="Konto, usw." lit={lit}>
          <SidebarMenuItem>Emails</SidebarMenuItem>
        </SidebarFoldingGroup>
        <SidebarFoldingGroup name="Developer" lit={false}>
          <SidebarMenuItem>Tokens</SidebarMenuItem>
        </SidebarFoldingGroup>
      </Sidebar>
    </SidebarProvider>
  )
  const title = (name = 'Konto, usw.') => screen.getByRole('button', { name })
  const entries = () => screen.getByText('Emails').parentElement!
  const LIT = 'text-sidebar-active-foreground'

  beforeEach(() => {
    mobile.mockReturnValue(false)
    document.cookie = 'sidebar_state=; max-age=0; path=/'
  })

  it('folds and unfolds on its title, on its own, and is remembered beside the sidebar', () => {
    render(folding())
    expect(title().getAttribute('aria-expanded')).toBe('true')
    // A finger's width on a phone, and gone with the sidebar down to its icons.
    expect(title().className.split(' ')).toEqual(
      expect.arrayContaining(['min-h-11', 'md:min-h-7', 'group-data-[collapsible=icon]:hidden'])
    )
    expect(title().querySelector('svg')!.getAttribute('class')).toContain('size-3.5')
    expect(entries().className).not.toContain('hidden')
    expect(title().querySelector('svg')!.getAttribute('class')).not.toContain('-rotate-90')

    fireEvent.click(title())
    expect(title().getAttribute('aria-expanded')).toBe('false')
    expect(title().querySelector('svg')!.getAttribute('class')).toContain('-rotate-90')
    // Down to its icons the sidebar has no titles to unfold with, so there the entries show.
    expect(entries().className.split(' ')).toEqual(
      expect.arrayContaining(['hidden', 'group-data-[collapsible=icon]:flex'])
    )
    expect(title('Developer').getAttribute('aria-expanded')).toBe('true')
    expect(document.cookie).toContain('sidebar_state=true%2CKonto%2C%20usw.')

    fireEvent.click(title('Developer'))
    fireEvent.click(title())
    expect(title().getAttribute('aria-expanded')).toBe('true')
    expect(document.cookie).toContain('sidebar_state=true%2CDeveloper')

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(document.cookie).toContain('sidebar_state=false%2CDeveloper')
    fireEvent.click(title())
    expect(document.cookie).toContain('sidebar_state=false%2CDeveloper%2CKonto%2C%20usw.')
  })

  it('folds without remembering it where the visitor said not to', () => {
    chooseToKeep('sidebar_state', false)
    render(folding())

    fireEvent.click(title())
    expect(title().getAttribute('aria-expanded')).toBe('false')
    expect(document.cookie).not.toContain('sidebar_state')
    chooseToKeep('sidebar_state', true)
  })

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
  ])('with the page in it %s and folded %s, its title is lit: %s', (lit, folded, expected) => {
    render(folding(lit, folded ? ['Konto, usw.'] : []))

    expect(title().className.includes(LIT)).toBe(expected)
  })
})

describe('Sidebar on a narrow screen', () => {
  beforeEach(() => {
    mobile.mockReturnValue(true)
  })
  afterEach(() => {
    document.cookie = 'sidebar_state=; max-age=0; path=/'
  })

  it('is a drawer the trigger opens, named for a screen reader, that a choice closes', async () => {
    render(<Shell />)
    expect(screen.queryByRole('link', { name: 'People' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    const drawer = await screen.findByRole('dialog', { name: 'Navigation' })
    expect(drawer.dataset.mobile).toBe('true')
    // Opening a drawer is not a choice somebody would want kept for their next visit.
    expect(document.cookie).not.toContain('sidebar_state')

    fireEvent.click(screen.getByRole('link', { name: 'People' }))
    await vi.waitFor(() => expect(screen.queryByRole('link', { name: 'People' })).toBeNull())
  })

  it('closes the drawer on Escape, as any dialog', async () => {
    render(<Shell />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await screen.findByRole('dialog', { name: 'Navigation' })

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes the drawer from the trigger too', async () => {
    render(<Shell />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await screen.findByRole('dialog', { name: 'Navigation' })

    fireEvent.keyDown(window, { key: 'b', metaKey: true })

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('SidebarMenuButton', () => {
  it('is a button of its own without a link to render', () => {
    mobile.mockReturnValue(false)
    render(
      <SidebarProvider>
        <SidebarMenuButton>Plain</SidebarMenuButton>
      </SidebarProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Plain' }))
    expect(screen.getByRole('button', { name: 'Plain' }).dataset.slot).toBe('sidebar-menu-button')
  })
})

describe('useSidebar', () => {
  it('needs a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useSidebar())).toThrow('useSidebar must be used within a SidebarProvider.')
  })
})
