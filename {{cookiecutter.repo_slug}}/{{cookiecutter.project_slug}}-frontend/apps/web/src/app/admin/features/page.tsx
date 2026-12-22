import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'
import { GrantFeatureDialog } from '@/components/app-admin/GrantFeatureDialog'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayGrantFeatures, maySeeFeatures } from '@/lib/access'
import { grantSourceLabel, grantStatusLabel } from '@/lib/featureGrants'
import { serverApi } from '@/lib/serverApi'

// The newest grants, enough to see what's been happening; a person's own page lists all of theirs.
const RECENT = 50

/** The features the project declares, who holds each, and the latest grants - for staff. */
export default async function FeaturesPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeFeatures(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const [{ data: declared }, { data: recent }, { data: baseline }] = await Promise.all([
    api.declaredFeatures(),
    api.featureGrants({ page_size: RECENT }),
    api.featureChanges(),
  ])
  const features = declared ?? []
  const grants = recent?.results ?? []
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

  return (
    <AdminPage
      title={t('auth:featuresTitle')}
      description={t('auth:featuresHint')}
      actions={mayGrantFeatures(me) && <GrantFeatureDialog declared={features} />}
    >
      <TablePanel title={t('auth:featuresDeclaredTitle')}>
        <ListTable rows={features.length} empty={t('auth:featuresEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:featuresColumnFeature')}</TableHead>
              <TableHead className="text-right">{t('auth:featuresColumnHolders')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {features.map((feature) => (
              <TableRow key={feature.name}>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col gap-0.5">
                    <Link
                      href={`/features/${encodeURIComponent(feature.name)}`}
                      className="font-medium hover:underline"
                    >
                      {feature.label}
                    </Link>
                    {feature.description && <span className="text-muted-foreground">{feature.description}</span>}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{feature.holders}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {/* Only where the project has effects: without one, holding nothing gives nothing to tune. */}
      {baseline && baseline.effects.length > 0 && (
        <TablePanel title={t('auth:featureBaselineTitle')}>
          <FeatureChangesForm key={JSON.stringify(baseline)} changes={baseline} mayChange={mayGrantFeatures(me)} />
        </TablePanel>
      )}
      <TablePanel title={t('auth:featureGrantsTitle')}>
        <ListTable rows={grants.length} empty={t('auth:featureGrantsEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:featureGrantsColumnPerson')}</TableHead>
              <TableHead>{t('auth:featuresColumnFeature')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnSource')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnUntil')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnStatus')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grants.map((grant) => (
              <TableRow key={grant.id}>
                <TableCell>
                  <Link href={`/people/${grant.holder}`} className="font-medium hover:underline">
                    {grant.holder_email}
                  </Link>
                </TableCell>
                <TableCell>
                  {features.find((feature) => feature.name === grant.feature)?.label ?? grant.feature}
                </TableCell>
                <TableCell className="text-muted-foreground">{grantSourceLabel(grant.source, t)}</TableCell>
                <TableCell>
                  {grant.expires_at ? when.format(new Date(grant.expires_at)) : t('auth:featureGrantsForever')}
                </TableCell>
                <TableCell>
                  <Badge variant={grant.status === 'active' ? 'secondary' : 'outline'}>
                    {grantStatusLabel(grant.status, t)}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
    </AdminPage>
  )
}
