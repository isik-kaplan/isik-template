import { RegisterApplication } from '@/components/app-applications/RegisterApplication'
import { PageTitle } from '@/components/app/PageTitle'
import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'

import { sUseTranslation } from '@/i18n'
import { serverApi } from '@/lib/serverApi'

export default async function NewApplicationPage() {
  const { t } = await sUseTranslation(['auth'])
  const { data: scopes } = await (await serverApi()).delegatableScopes()

  const back = { href: '/applications', label: t('auth:applicationsBack') }
  return (
    <>
      <PageTitle description={t('auth:applicationsRegisterHint')} back={back}>
        {t('auth:applicationsRegister')}
      </PageTitle>
      <SettingsPanel title={t('auth:applicationsRegisterPanelTitle')}>
        <SettingsPanelBody>
          <RegisterApplication scopes={scopes ?? []} />
        </SettingsPanelBody>
      </SettingsPanel>
    </>
  )
}
