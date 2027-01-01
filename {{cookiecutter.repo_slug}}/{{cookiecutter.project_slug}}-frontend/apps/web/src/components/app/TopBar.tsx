'use client'

import type React from 'react'

import { LogOut } from 'lucide-react'

import { LanguageSwitcher } from '@/components/app-auth/LanguageSwitcher'
import { LogoutButton } from '@/components/app-auth/LogoutButton'
import { NotificationBell } from '@/components/app-auth/NotificationBell'
import { CommandPalette } from '@/components/app-search/CommandPalette'
import { PaintingsMenu } from '@/components/app/PaintingOptions'
import { ThemeToggle } from '@/components/app/ThemeToggle'
{%- if cookiecutter.offline != "excluded" %}
import { WaitingChanges } from '@/components/app/WaitingChanges'
{%- endif %}
import { Avatar, AvatarFallback{% if cookiecutter.profile_photo != "excluded" %}, AvatarImage{% endif %} } from '@/components/base/avatar'

import { getInitials } from '@/lib/utils'

/** The bar over the admin and the profile alike: the brand and where you are, then search, notices, language,
 *  paintings, theme, sign-out and the way to your profile. `leading` sits before the brand, as the admin's sidebar trigger does. */
export function TopBar({
  brandName,
  segment,
  profileHref,
  userName,
{%- if cookiecutter.profile_photo != "excluded" %}
  photo,
{%- endif %}
  accountLabel,
  leading,
}: {
  brandName: string
  segment: string
  profileHref: string
  userName: string
{%- if cookiecutter.profile_photo != "excluded" %}
  photo?: string
{%- endif %}
  accountLabel: string
  leading?: React.ReactNode
}) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-sidebar-border bg-sidebar px-4 text-sidebar-foreground">
      <div className="flex min-w-0 items-center gap-2">
        {leading}
        {/* eslint-disable-next-line @next/next/no-img-element -- the brand icon route, already sized. */}
        <img src="/icon/32" alt="" width={24} height={24} className="size-6 shrink-0" />
        <span className="truncate font-heading text-[1.375rem] font-semibold">{brandName}</span>
        <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
        <span className="max-w-48 truncate text-sm text-muted-foreground">{segment}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <CommandPalette />
{%- if cookiecutter.offline != "excluded" %}
        <WaitingChanges />
{%- endif %}
        <NotificationBell />
        <LanguageSwitcher />
        <PaintingsMenu />
        <ThemeToggle />
        <LogoutButton variant="ghost" size="icon-sm" className="text-muted-foreground">
          <LogOut className="size-4" />
        </LogoutButton>
        <a
          href={profileHref}
          aria-label={accountLabel}
          data-slot="profile-link"
          className="group/profile-link shrink-0"
        >
          <Avatar>
{%- if cookiecutter.profile_photo != "excluded" %}
            {/* No alt: the link already says whose. */}
            {photo && <AvatarImage src={photo} alt="" />}
{%- endif %}
            <AvatarFallback className="bg-primary/10 text-xs leading-none font-semibold text-primary-ink transition-colors group-hover/profile-link:bg-primary/15">
              {getInitials(userName)}
            </AvatarFallback>
          </Avatar>
        </a>
      </div>
    </header>
  )
}
