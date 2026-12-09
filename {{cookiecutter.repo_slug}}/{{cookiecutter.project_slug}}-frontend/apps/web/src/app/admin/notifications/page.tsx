import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import type { Translate } from '@/i18n/config'
import { isStaff } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** Who gets a kind on a channel, in words. Spelled out per policy: i18next-parser only finds a literal key. */
function policyLabel(policy: string, t: Translate): string {
  if (policy === 'mandatory') return t('auth:noticePolicyMandatory')
  if (policy === 'default_on') return t('auth:noticePolicyDefaultOn')
  if (policy === 'default_off') return t('auth:noticePolicyDefaultOff')
  return t('auth:noticePolicyNever')
}

/** Every notification kind and its channel policies, for staff. Declared in code, so only read here. */
export default async function NotificationPoliciesPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !isStaff(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const { data } = await api.noticeKindPolicies()
  const kinds = data ?? []

  return (
    <AdminPage title={t('auth:noticePoliciesTitle')} description={t('auth:noticePoliciesHint')}>
      <TablePanel title={t('auth:noticePoliciesTitle')}>
        <ListTable rows={kinds.length} empty={t('auth:noticePoliciesEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:noticePoliciesColumnKind')}</TableHead>
              <TableHead>{t('auth:noticePoliciesColumnChannels')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {kinds.map((kind) => (
              <TableRow key={kind.name}>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{kind.label}</span>
                    {kind.description && <span className="text-muted-foreground">{kind.description}</span>}
                    <span className="font-mono text-2xs text-muted-foreground">{kind.name}</span>
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(kind.channels as Record<string, string>).map(([channel, policy]) => (
                      <Badge key={channel} variant={policy === 'mandatory' ? 'secondary' : 'outline'}>
                        {channel}: {policyLabel(policy, t)}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
    </AdminPage>
  )
}
