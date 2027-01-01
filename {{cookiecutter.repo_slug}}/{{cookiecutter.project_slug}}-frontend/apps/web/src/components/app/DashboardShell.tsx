'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import type React from 'react'

import { ArrowLeft } from 'lucide-react'

import { PaintedPage } from '@/components/app/PaintedPage'
import { SessionWatcher } from '@/components/app/SessionWatcher'
import { TopBar } from '@/components/app/TopBar'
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
} from '@/components/base/sidebar'

import { type NavItem, litHref, navGroups } from '@/lib/navGroups'

export type DashboardNavItem = NavItem

export type DashboardShellProps = {
  brandName: string
  segment: string
  navItems: DashboardNavItem[]
  // Kept in the sidebar's footer, apart from the sections.
  settings?: DashboardNavItem
  // Where the sidebar's foot leads back to: for the admin, the app, which is another host, so a plain link.
  app: { href: string; label: string }
  // Where the avatar leads: the person's profile.
  profileHref: string
  userName: string
{%- if cookiecutter.profile_photo != "excluded" %}
  // Where their photo is, if they have one.
  photo?: string
{%- endif %}
  labels: { navigation: string; toggleSidebar: string; account: string }
  sidebarOpen: boolean
  // The groups left folded, by name.
  sidebarFolded?: readonly string[]
  // The pages with nothing at their top right, where a painted branch can hang in.
  hangs?: readonly string[]
  children: React.ReactNode
}

/** Entries under their group's title, which folds them, or with none on their own. */
function Group({ name, lit, children }: { name: string | undefined; lit: boolean; children: React.ReactNode }) {
  if (name)
    return (
      <SidebarFoldingGroup name={name} lit={lit}>
        {children}
      </SidebarFoldingGroup>
    )
  return (
    <SidebarGroup>
      <SidebarMenu>{children}</SidebarMenu>
    </SidebarGroup>
  )
}

/** The dashboard shell: a top bar over a collapsible sidebar and the page. The admin sits in it; the profile
 *  shares its top bar. */
export function DashboardShell({
  brandName,
  segment,
  navItems,
  settings,
  app,
  profileHref,
  userName,
{%- if cookiecutter.profile_photo != "excluded" %}
  photo,
{%- endif %}
  labels,
  sidebarOpen,
  sidebarFolded,
  hangs = [],
  children,
}: DashboardShellProps) {
  const pathname = usePathname()
  const lit = litHref(
    pathname,
    (settings ? [...navItems, settings] : navItems).map((item) => item.href)
  )

  return (
    // Around the top bar too: its trigger needs the sidebar's context.
    <SidebarProvider defaultOpen={sidebarOpen} defaultFolded={sidebarFolded} className="h-svh flex-col">
      <SessionWatcher />
      <TopBar
        brandName={brandName}
        segment={segment}
        profileHref={profileHref}
        userName={userName}
{%- if cookiecutter.profile_photo != "excluded" %}
        photo={photo}
{%- endif %}
        accountLabel={labels.account}
        // A narrow screen only, where the sidebar is a drawer with no edge to grab.
        leading={<SidebarTrigger label={labels.toggleSidebar} className="md:hidden" />}
      />
      {/* The transform makes this the fixed sidebar's containing block, so it starts below the top bar. */}
      <div className="relative flex min-h-0 flex-1 [transform:translateZ(0)]">
        <Sidebar label={labels.navigation} className="h-full">
          <SidebarRail label={labels.toggleSidebar} />
          <SidebarContent>
            <nav aria-label={labels.navigation}>
              {navGroups(navItems).map(({ name, items }) => (
                <Group key={name ?? ''} name={name} lit={items.some(({ href }) => href === lit)}>
                  {items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={item.href === lit}
                        render={
                          <Link href={item.href} aria-current={item.href === lit ? 'page' : undefined}>
                            {item.icon}
                            <span>{item.label}</span>
                          </Link>
                        }
                      />
                    </SidebarMenuItem>
                  ))}
                </Group>
              ))}
            </nav>
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              {settings && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={settings.href === lit}
                    render={
                      <Link href={settings.href} aria-current={settings.href === lit ? 'page' : undefined}>
                        {settings.icon}
                        <span>{settings.label}</span>
                      </Link>
                    }
                  />
                </SidebarMenuItem>
              )}
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={
                    <a href={app.href}>
                      <ArrowLeft />
                      <span>{app.label}</span>
                    </a>
                  }
                />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="min-h-0 overflow-y-auto">
          {/* As tall as the page, so the paint lies at its foot and not at the window's. */}
          <div className="relative isolate flex flex-1 flex-col">
            <PaintedPage hangs={hangs} />
            <div className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col gap-4 px-4 pt-6 pb-48 md:px-10">
              {children}
            </div>
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  )
}
