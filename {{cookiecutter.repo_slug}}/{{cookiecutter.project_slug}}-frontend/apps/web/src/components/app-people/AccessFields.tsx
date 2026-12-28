'use client'

import { type Scope, ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import type { RemoteOption } from '@/components/app/RemoteCombobox'
import { RemoteMultiPicker } from '@/components/app/RemoteMultiPicker'
import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'

/** What a picker of many says while it's searched. */
export const pickerWords = (t: Translate) => ({
  placeholder: t('auth:adminPickPlaceholder'),
  searching: t('auth:adminPickSearching'),
  empty: t('auth:adminPickEmpty'),
  more: t('auth:adminPickMore'),
})

export type Rank = 'staff' | 'superuser'
export type Access = { ranks: Record<Rank, boolean>; permissions: string[]; groups: RemoteOption[] }

/** As shown and sent: a superuser is staff too, since the admin lets either in. */
export const isStaff = ({ ranks }: Access) => ranks.staff || ranks.superuser

/** Somebody's rank, permissions and groups. `flags` names the ranks as the API does, and `children` are switches
 *  shown before them. */
export function AccessFields({
  legend,
  flags,
  scopes,
  access,
  onAccess,
  children,
}: {
  legend: string
  flags: Record<Rank, string>
  scopes: Scope[]
  access: Access
  onAccess: (access: Access) => void
  children?: React.ReactNode
}) {
  const { t } = useClientTranslation(['auth'])
  const { ranks, permissions, groups } = access
  const rank = (name: Rank, label: string, shown: boolean, disabled: boolean) => (
    <label className="flex items-center gap-3 text-sm">
      <Switch
        name={flags[name]}
        checked={shown}
        disabled={disabled}
        onChange={(event) => onAccess({ ...access, ranks: { ...ranks, [name]: event.target.checked } })}
      />
      {label}
    </label>
  )

  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{legend}</legend>
        {children}
        {/* Staff comes with superuser, so it can't be turned off while that is on. */}
        {rank('staff', t('auth:peopleIsStaff'), isStaff(access), ranks.superuser)}
        {rank('superuser', t('auth:peopleIsSuperuser'), ranks.superuser, false)}
      </fieldset>
      {/* Kept as they are while superuser is on, and back in reach when it goes off. */}
      <fieldset disabled={ranks.superuser} className="flex flex-col gap-4 disabled:opacity-60">
        {ranks.superuser && <p className="text-sm text-muted-foreground">{t('auth:peopleSuperuserHasAll')}</p>}
        <ScopeChecklist
          legend={t('auth:peoplePermissionsLegend')}
          scopes={scopes}
          value={permissions}
          onChange={(picked) => onAccess({ ...access, permissions: picked })}
        />
        <RemoteMultiPicker
          label={t('auth:peopleGroupsLegend')}
          chosen={groups}
          onChange={(picked) => onAccess({ ...access, groups: picked })}
          search={REMOTE_SOURCES.groups}
          addLabel={t('auth:peopleGroupsAdd')}
          removeLabel={(name) => t('auth:peopleGroupsRemove', { name })}
          labels={pickerWords(t)}
        />
      </fieldset>
    </>
  )
}
