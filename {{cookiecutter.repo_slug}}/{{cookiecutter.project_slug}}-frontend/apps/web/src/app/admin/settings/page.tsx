import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { AskAgesForm } from '@/components/app-admin/AskAgesForm'
import { SiteSettingsForm } from '@/components/app-admin/SiteSettingsForm'
import { SiteSwitchesForm } from '@/components/app-admin/SiteSwitchesForm'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'

import { mayChangeSiteSettings, maySeeSiteSettings } from '@/lib/access'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** The site-wide settings: who may sign in and sign up, and what the environment hands to the admin - staff read them, holders of the permission change them. */
export default async function SiteSettingsPage() {
  const { api, me, t } = await visit(maySeeSiteSettings)
  const [{ data: settings, response }, { data: asking }] = await Promise.all([api.siteSettings(), api.ageAsking()])
  if (!settings) notFound()
  const etag = etagOf(response)

  return (
    <AdminPage title={t('auth:settingsTitle')} description={t('auth:settingsDescription')}>
      <TablePanel title={t('auth:settingsSignInTitle')}>
        <SiteSettingsForm
          key={etag}
          settings={settings}
          etag={etag}
          isSuperuser={me.is_superuser}
          mayChange={mayChangeSiteSettings(me)}
        />
      </TablePanel>
      <TablePanel title={t('auth:settingsSwitchesTitle')}>
        <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
          {t('auth:settingsSwitchesHint')}
        </p>
        <SiteSwitchesForm key={etag} settings={settings} etag={etag} mayChange={mayChangeSiteSettings(me)} />
      </TablePanel>
      {asking && asking.minimum_age > 0 && (
        <TablePanel title={t('auth:askAgesTitle')}>
          <AskAgesForm
            key={`${asking.minimum_age} ${asking.day}`}
            asking={asking}
            mayChange={mayChangeSiteSettings(me)}
          />
        </TablePanel>
      )}
    </AdminPage>
  )
}
