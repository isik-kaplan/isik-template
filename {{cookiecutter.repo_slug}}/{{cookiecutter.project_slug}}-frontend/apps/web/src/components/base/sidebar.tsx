'use client'

import * as React from 'react'

import { ChevronDown, PanelLeftIcon } from 'lucide-react'

import { Button } from '@/components/base/button'
import { Drawer, DrawerContent, DrawerTitle } from '@/components/base/drawer'

import { useIsMobile } from '@/hooks/use-mobile'
import { SIDEBAR_COOKIE_NAME } from '@/lib/sidebarCookie'
import { mayKeep } from '@/lib/storageChoices'
import { cn } from '@/lib/utils'

import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'

// The parts of shadcn's sidebar the admin shell uses.
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'
const SIDEBAR_WIDTHS = { '--sidebar-width': '14.5rem', '--sidebar-width-icon': '3rem' }

type SidebarContextProps = {
  state: 'expanded' | 'collapsed'
  isMobile: boolean
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  toggleSidebar: () => void
  /** The groups folded away, by name. */
  folded: readonly string[]
  toggleGroup: (name: string) => void
}

// Remembered so the server renders it the same way next time (lib/sidebarState.ts).
function remember(open: boolean, folded: readonly string[]) {
  if (!mayKeep(SIDEBAR_COOKIE_NAME)) return
  const value = encodeURIComponent([open, ...folded].join())
  document.cookie = `${SIDEBAR_COOKIE_NAME}=${value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
}

const SidebarContext = React.createContext<SidebarContextProps | null>(null)

export function useSidebar() {
  const context = React.useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.')
  }
  return context
}

export function SidebarProvider({
  defaultOpen = true,
  defaultFolded = [],
  className,
  style,
  children,
  ...props
}: React.ComponentProps<'div'> & { defaultOpen?: boolean; defaultFolded?: readonly string[] }) {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = React.useState(false)
  const [open, setOpen] = React.useState(defaultOpen)
  const [folded, setFolded] = React.useState(defaultFolded)

  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((shown) => !shown)
      return
    }
    remember(!open, folded)
    setOpen(!open)
  }, [isMobile, open, folded])

  const toggleGroup = React.useCallback(
    (name: string) => {
      const next = folded.includes(name) ? folded.filter((each) => each !== name) : [...folded, name]
      remember(open, next)
      setFolded(next)
    },
    [open, folded]
  )

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleSidebar])

  const value = React.useMemo<SidebarContextProps>(
    () => ({
      state: open ? 'expanded' : 'collapsed',
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
      folded,
      toggleGroup,
    }),
    [open, isMobile, openMobile, toggleSidebar, folded, toggleGroup]
  )

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-slot="sidebar-wrapper"
        style={Object.assign({}, SIDEBAR_WIDTHS, style)}
        className={cn('group/sidebar-wrapper flex min-h-svh w-full', className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

/** Collapses to its icons on a wide screen; a drawer from the left on a narrow one. */
export function Sidebar({
  label,
  className,
  children,
}: {
  // Names the drawer for a screen reader, which has no other way to tell what opened.
  label: string
  className?: string
  children: React.ReactNode
}) {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar()

  if (isMobile) {
    return (
      <Drawer open={openMobile} onOpenChange={(open) => setOpenMobile(open)} swipeDirection="left">
        <DrawerContent
          data-sidebar="sidebar"
          data-mobile="true"
          className="bg-sidebar p-0 text-sidebar-foreground [--drawer-content-width:18rem]!"
        >
          <DrawerTitle className="sr-only">{label}</DrawerTitle>
          <div className="flex h-full w-full flex-col">{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-state={state}
      data-collapsible={state === 'collapsed' ? 'icon' : ''}
      data-side="left"
      data-slot="sidebar"
    >
      {/* Holds the sidebar's width in the flow, since the sidebar itself is fixed. */}
      <div
        data-slot="sidebar-gap"
        className="relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear group-data-[collapsible=icon]:w-(--sidebar-width-icon)"
      />
      <div
        data-slot="sidebar-container"
        className={cn(
          'fixed inset-y-0 left-0 z-10 hidden h-svh w-(--sidebar-width) border-r border-sidebar-border transition-[left,right,width] duration-200 ease-linear group-data-[collapsible=icon]:w-(--sidebar-width-icon) md:flex',
          className
        )}
      >
        <div data-sidebar="sidebar" data-slot="sidebar-inner" className="flex size-full flex-col bg-sidebar">
          {children}
        </div>
      </div>
    </div>
  )
}

export function SidebarTrigger({ label, className }: { label: string; className?: string }) {
  const { toggleSidebar } = useSidebar()
  return (
    <Button
      data-sidebar="trigger"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      className={className}
      onClick={toggleSidebar}
    >
      <PanelLeftIcon />
    </Button>
  )
}

/** The sidebar's edge: hovering shows it, a click collapses the sidebar. Out of the tab order, since ⌘B is the keyboard's way. */
export function SidebarRail({ label }: { label: string }) {
  const { toggleSidebar } = useSidebar()
  return (
    <button
      type="button"
      data-sidebar="rail"
      aria-label={label}
      title={label}
      tabIndex={-1}
      onClick={toggleSidebar}
      className="absolute inset-y-0 -right-4 z-20 hidden w-4 -translate-x-1/2 cursor-w-resize transition-all ease-linear group-data-[state=collapsed]:cursor-e-resize after:absolute after:inset-y-0 after:start-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex"
    />
  )
}

export function SidebarInset({ className, ...props }: React.ComponentProps<'main'>) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn('relative flex w-full flex-1 flex-col bg-canvas', className)}
      {...props}
    />
  )
}

export function SidebarContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-auto group-data-[collapsible=icon]:overflow-hidden',
        className
      )}
      {...props}
    />
  )
}

export function SidebarGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group"
      // px-2 collapsed: the rail is one size-8 button wide, so the roomier padding would push icons off center.
      className={cn('relative flex w-full min-w-0 flex-col px-3 py-4 group-data-[collapsible=icon]:px-2', className)}
      {...props}
    />
  )
}

/** A group whose title folds its entries away. `lit` says the current page is one of them, which the title shows while
 *  they are folded. The sidebar collapsed to its icons has no titles, so it shows every entry. */
export function SidebarFoldingGroup({
  name,
  lit,
  children,
}: {
  name: string
  lit: boolean
  children: React.ReactNode
}) {
  const { folded, toggleGroup } = useSidebar()
  const open = !folded.includes(name)
  return (
    <SidebarGroup>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => toggleGroup(name)}
        className={cn(
          'mb-1 flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-2 text-left text-xs font-medium text-muted-foreground ring-sidebar-ring outline-hidden group-data-[collapsible=icon]:hidden hover:text-sidebar-foreground focus-visible:ring-2 md:min-h-7',
          !open && lit && 'text-sidebar-active-foreground'
        )}
      >
        {name}
        <ChevronDown aria-hidden className={cn('size-3.5 shrink-0 transition-transform', !open && '-rotate-90')} />
      </button>
      <SidebarMenu className={cn(!open && 'hidden group-data-[collapsible=icon]:flex')}>{children}</SidebarMenu>
    </SidebarGroup>
  )
}

export function SidebarFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="sidebar-footer" className={cn('flex flex-col gap-2 p-2', className)} {...props} />
}

export function SidebarMenu({ className, ...props }: React.ComponentProps<'ul'>) {
  return <ul data-slot="sidebar-menu" className={cn('flex w-full min-w-0 flex-col gap-0.5', className)} {...props} />
}

export function SidebarMenuItem({ className, ...props }: React.ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" className={cn('relative', className)} {...props} />
}

const MENU_BUTTON =
  'flex h-11 w-full items-center gap-2 overflow-hidden border-l-2 border-l-transparent px-3 py-2 text-left text-[0.8125rem] text-sidebar-foreground/70 ring-sidebar-ring outline-hidden transition-[width,height,padding] group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:border-l-0 group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 data-active:border-l-primary data-active:bg-sidebar-active data-active:font-medium data-active:text-sidebar-active-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate'

/** One destination; `render` is the link it is. Shuts the drawer it may sit in, since the page it opens is behind it. */
export function SidebarMenuButton({
  render,
  isActive = false,
  className,
  ...props
}: useRender.ComponentProps<'button'> & React.ComponentProps<'button'> & { isActive?: boolean }) {
  const { setOpenMobile } = useSidebar()
  return useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      {
        className: cn(MENU_BUTTON, className),
        onClick: () => setOpenMobile(false),
      },
      props
    ),
    render,
    state: { slot: 'sidebar-menu-button', active: isActive },
  })
}
