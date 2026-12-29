import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import type React from 'react'

{% set icons = ["AppWindow", "AtSign", "Bell", "CalendarClock"]
  + (["FileText"] if cookiecutter.legal_documents != "excluded" else [])
  + (["Headset"] if cookiecutter.impersonation != "excluded" else [])
  + ["History"]
  + (["Images"] if cookiecutter.__attachments != "excluded" else [])
  + (["KeyRound"] if cookiecutter.personal_access_tokens != "excluded" else [])
  + (["Library"] if cookiecutter.__attachments != "excluded" else [])
  + (["Link"] if cookiecutter.invitations != "excluded" else [])
  + ["ListChecks"]
  + (["MailPlus"] if cookiecutter.invitations != "excluded" else [])
  + ["Megaphone"]
  + (["Receipt"] if cookiecutter.billing != "excluded" else [])
  + ["Settings", "Sparkles", "Tag", "Users", "UsersRound"]
  + (["Webhook"] if cookiecutter.webhooks != "excluded" else []) %}{% set one_line = "import { " ~ icons|join(", ") ~ " } from 'lucide-react'" %}{% if one_line|length <= 120 %}{{ one_line }}
{% else %}import {
{% for icon in icons %}  {{ icon }},
{% endfor %}} from 'lucide-react'
{% endif %}
import { DashboardShell } from '@/components/app/DashboardShell'

import { sUseTranslation } from '@/i18n'
import { type AdminSection, adminSections } from '@/lib/adminSections'
import { requireSession } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
import { personLabel } from '@/lib/names'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrl } from '@/lib/photoUrl'
{%- endif %}
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'
import { sidebarFoldedHere, sidebarOpenHere } from '@/lib/sidebarState'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

const ICONS: Record<AdminSection['href'], React.ReactNode> = {
  '/people': <Users />,
  '/groups': <UsersRound />,
  '/labels': <Tag />,
  '/email-domains': <AtSign />,
  '/app-approvals': <AppWindow />,
  '/settings': <Settings />,
  '/scheduled-tasks': <CalendarClock />,
  '/task-runs': <History />,
  '/tasks': <ListChecks />,
{%- if cookiecutter.legal_documents != "excluded" %}
  '/documents': <FileText />,
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
  '/attachments': <Images />,
  '/libraries': <Library />,
{%- endif %}
  '/features': <Sparkles />,
  '/notifications': <Bell />,
  '/announcements': <Megaphone />,
{%- if cookiecutter.invitations != "excluded" %}
  '/invitations': <MailPlus />,
  '/join-links': <Link />,
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  '/tokens': <KeyRound />,
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  '/support-sessions': <Headset />,
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
  '/webhooks': <Webhook />,
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  '/store-events': <Receipt />,
{%- endif %}
}

/** admin.<domain>, for whoever has a part of it to see; anybody else finds nothing here. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireSession()
  const { data: me } = await (await serverApi()).me()
  if (!me) notFound()
  const sections = adminSections(me)
  if (sections.length === 0) notFound()
  const { t } = await sUseTranslation(['auth'])
  // Settings sit in the sidebar's footer, apart from the sections.
  const groups: Record<AdminSection['group'], string> = {
    people: t('auth:adminGroupPeople'),
    access: t('auth:adminGroupAccess'),
    content: t('auth:adminGroupContent'),
    system: t('auth:adminGroupSystem'),
  }
  const items = sections.map((section) => ({
    href: section.href,
    label: t(section.labelKey),
    icon: ICONS[section.href],
    group: groups[section.group],
  }))
  const settings = items.find((item) => item.href === '/settings')
  const app = { href: siblingOrigin(requestOrigin(await headers()), null), label: t('auth:adminBackToApp') }
  const labels = {
    navigation: t('auth:adminNavLabel'),
    toggleSidebar: t('auth:adminToggleSidebar'),
    account: t('auth:adminAccount'),
  }

  return (
    <DashboardShell
      brandName={brand.name}
      segment={t('auth:adminNavLabel')}
      navItems={items.filter((item) => item !== settings)}
      settings={settings}
      app={app}
      profileHref={`${app.href}/profile`}
      userName={personLabel(me)}
{%- if cookiecutter.profile_photo != "excluded" %}
      photo={await photoUrl(me.photo)}
{%- endif %}
      labels={labels}
      sidebarOpen={await sidebarOpenHere()}
      sidebarFolded={await sidebarFoldedHere()}
    >
      {children}
    </DashboardShell>
  )
}
