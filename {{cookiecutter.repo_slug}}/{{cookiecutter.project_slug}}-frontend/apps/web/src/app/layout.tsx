import './globals.css'

import type { Metadata } from 'next'
import { headers } from 'next/headers'

import type React from 'react'

import { AgeBanner } from '@/components/app-auth/AgeBanner'
{% if cookiecutter.impersonation != "excluded" -%}
import { ImpersonationBanner } from '@/components/app-auth/ImpersonationBanner'
{% endif -%}
import { RefusedEmailBanner } from '@/components/app-auth/RefusedEmailBanner'
import { SecondFactorBanner } from '@/components/app-auth/SecondFactorBanner'
{%- if cookiecutter.legal_documents != "excluded" %}
import { AgreementGate } from '@/components/app-legal/AgreementGate'
{%- endif %}
import { CookieCard } from '@/components/app-legal/CookieCard'
import { SiteAnalytics } from '@/components/app-legal/SiteAnalytics'
import { SiteFooter } from '@/components/app-legal/SiteFooter'
import { ForgottenTheme } from '@/components/app/ForgottenTheme'
{%- if cookiecutter.offline != "excluded" %}
import { OfflineProvider } from '@/components/app/OfflineProvider'
{%- endif %}
import { SurfaceSync } from '@/components/app/SurfaceSync'
import { Toaster } from '@/components/base/sonner'
import { TooltipProvider } from '@/components/base/tooltip'

import { geist, newsreader } from '@/app/fonts'
import MonkeyPatches from '@/app/monkeypatches'
import { PublicConfigScript } from '@/config/public'
import { LanguageProvider } from '@/lib/LanguageContext'
import { PaintingsProvider } from '@/lib/PaintingsContext'
import { SessionProvider } from '@/lib/SessionContext'
import { TimeZoneProvider } from '@/lib/TimeZoneContext'
import { mfaIsOn } from '@/lib/access'
{%- if cookiecutter.legal_documents != "excluded" %}
import { DUE_NOW } from '@/lib/age'
{%- endif %}
import { analytics } from '@/lib/analytics'
import { type BrandTheme, brandThemeCss } from '@/lib/brandTheme'
import { getSession, getSessionState } from '@/lib/getSession'
import { isAdminHost{% if cookiecutter.impersonation != "excluded" %}, siblingOrigin{% endif %} } from '@/lib/hosts'
{%- if cookiecutter.impersonation != "excluded" %}
import { impersonation } from '@/lib/impersonation'
{%- endif %}
import { lastTimeZone } from '@/lib/lastTimeZone'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
import { legalDocumentsAreOn } from '@/lib/legalDocuments'
{%- endif %}
import { paintingsHere } from '@/lib/paintingsHere'
{%- if cookiecutter.impersonation != "excluded" %}
import { requestOrigin } from '@/lib/requestOrigin'
{%- endif %}
import { wearsTheShellsLook } from '@/lib/shellSurface'
import { storageItems } from '@/lib/storageDisclosure'
import { PATH_HEADER } from '@/lib/tooManyRequests'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'
import theme from '@{{ cookiecutter.repo_slug }}/brand/theme.json'

import { ThemeProvider } from 'next-themes'

export const metadata: Metadata = {
  title: brand.name,
{#- Prettier's own quote choice: double quotes only when the text has an apostrophe (_validate.py bans '"'). #}
  description: {% if "'" in cookiecutter.description -%}
    "{{ cookiecutter.description }}"
  {%- else -%}
    '{{ cookiecutter.description }}'
  {%- endif %},
}

const THEME_CSS = brandThemeCss(theme as BrandTheme)

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  const { language, offeredLanguages } = await getSessionState()
  // The admin wears its own look (globals.css), and its shell fills the screen, so no footer under it.
  const requestHeaders = await headers()
  const admin = isAdminHost(requestHeaders.get('host'))
  // The profile's shell wears the admin's look too; the path is the proxy's, which every page request carries.
  const shell = wearsTheShellsLook((requestHeaders.get(PATH_HEADER) ?? '').split('?')[0])
{%- if cookiecutter.impersonation != "excluded" %}
  const impersonating = await impersonation()
{%- endif %}
  // Nobody is counted on the admin{% if cookiecutter.impersonation != "excluded" %}, nor support while signed in as somebody{% endif %}.
  const counting = admin{% if cookiecutter.impersonation != "excluded" %} || impersonating{% endif %} ? null : analytics()

{%- if cookiecutter.offline != "excluded" %}
{%- if cookiecutter.impersonation != "excluded" %}
  // Never support's browser: it would keep somebody else's data.
  const offlineDays = impersonating ? undefined : (session?.user.offline_days ?? null)
{%- else %}
  const offlineDays = session?.user.offline_days ?? null
{%- endif %}
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  // After the birth date, never on the admin{% if cookiecutter.impersonation != "excluded" %}, and never of support signed in as somebody{% endif %}.
  const agrees ={% if cookiecutter.impersonation != "excluded" %}
    legalDocumentsAreOn() && !admin && !impersonating{% else %} legalDocumentsAreOn() && !admin{% endif %} && session !== null && session.user.age_due !== DUE_NOW
{%- endif %}

  // Only what there is to choose: what the site needs is listed on the storage page.
  const choosable = storageItems({
    analytics: counting,
{%- if cookiecutter.offline != "excluded" %}
    offline: typeof offlineDays === 'number',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    impersonation: false,
{%- endif %}
  }).filter(({ choice }) => choice)

  const page = (
    <TooltipProvider>
      <SiteAnalytics analytics={counting} />
      {/* First on the page, so it is reached first by keyboard. */}
      {!admin && <CookieCard items={choosable} asks={counting?.tool === 'google'} />}
      {session?.user.email_refused && !admin{% if cookiecutter.impersonation != "excluded" %} && !impersonating{% endif %} && <RefusedEmailBanner email={session.user.email} />}
{%- if cookiecutter.legal_documents != "excluded" %}
      {agrees ? (
        <AgreementGate key={session.user.id}>{children}</AgreementGate>
      ) : (
        <div className="flex flex-1 flex-col">{children}</div>
      )}
{%- else %}
      <div className="flex flex-1 flex-col">{children}</div>
{%- endif %}
      {!admin && <SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={await legalDocuments()}{% endif %} asksConsent={counting?.tool === 'google'} />}
{%- if cookiecutter.impersonation != "excluded" %}
      {/* Support signed in as somebody is no one to remind; their own banner holds the spot. */}
      {session?.user.age_due && !impersonating && <AgeBanner due={session.user.age_due} />}
      {session && !session.user.age_due && mfaIsOn() && !impersonating && <SecondFactorBanner />}
{%- else %}
      {session?.user.age_due && <AgeBanner due={session.user.age_due} />}
      {session && !session.user.age_due && mfaIsOn() && <SecondFactorBanner />}
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
      {impersonating && (
        <ImpersonationBanner
          impersonation={impersonating}
          adminHref={siblingOrigin(requestOrigin(requestHeaders), 'admin')}
        />
      )}
{%- endif %}
      <Toaster />
    </TooltipProvider>
  )

  return (
    <html
      lang={language}
      data-surface={admin || shell ? 'admin' : undefined}
      className={`${geist.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
      <head>
        <MonkeyPatches />
        {THEME_CSS && <style dangerouslySetInnerHTML={% raw %}{{ __html: THEME_CSS }}{% endraw %} />}
      </head>
      {/* A column, so a page's flex-1 fills the screen above the footer. */}
      <body className="flex min-h-svh flex-col">
        <SurfaceSync admin={admin} />
        <PublicConfigScript />
        <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem>
          <ForgottenTheme />
          <SessionProvider session={session}>
            <LanguageProvider language={language} offered={offeredLanguages}>
{%- if cookiecutter.offline != "excluded" %}
              <TimeZoneProvider last={await lastTimeZone()}>
                <OfflineProvider days={offlineDays}>
                  <PaintingsProvider kept={await paintingsHere()}>{page}</PaintingsProvider>
                </OfflineProvider>
              </TimeZoneProvider>
{%- else %}
              <TimeZoneProvider last={await lastTimeZone()}>
                <PaintingsProvider kept={await paintingsHere()}>{page}</PaintingsProvider>
              </TimeZoneProvider>
{%- endif %}
            </LanguageProvider>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
