import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { SiteSettingsForm } from '@/components/app-admin/SiteSettingsForm'
import { TablePanel } from '@/components/app/TablePanel'

import { sUseTranslation } from '@/i18n'
import { mayChangeSiteSettings, maySeeSiteSettings } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** The site-wide settings, for now who may sign in at all: staff read them, holders of the permission change them. */
export default async function SiteSettingsPage() {
  const api = await serverApi()
  const [{ data: me }, { data: settings, response }] = await Promise.all([api.me(), api.siteSettings()])
  if (!me || !settings || !maySeeSiteSettings(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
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
    </AdminPage>
  )
}
