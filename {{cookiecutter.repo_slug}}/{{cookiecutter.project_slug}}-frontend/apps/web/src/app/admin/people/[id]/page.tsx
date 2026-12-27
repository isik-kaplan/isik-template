{% if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" -%}
import { headers } from 'next/headers'
{% endif -%}
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { DeleteAccountButton } from '@/components/app-admin/DeleteAccountButton'
{%- if cookiecutter.data_export != "excluded" %}
import { ExportDataButton } from '@/components/app-admin/ExportDataButton'
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
import { ImpersonateButton } from '@/components/app-admin/ImpersonateButton'
{%- endif %}
import { PersonFeatures } from '@/components/app-admin/PersonFeatures'
import { PersonSettings } from '@/components/app-admin/PersonSettings'
{% if cookiecutter.profile_photo != "excluded" %}import { RemovePersonPhotoButton } from '@/components/app-admin/RemovePersonPhotoButton'
{% endif %}import { ResetSecondFactorButton } from '@/components/app-admin/ResetSecondFactorButton'
import { TryEmailAgainButton } from '@/components/app-admin/TryEmailAgainButton'
import { ManageUserForm } from '@/components/app-people/ManageUserForm'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
{%- if cookiecutter.profile_photo != "excluded" %}
import { PersonPhoto } from '@/components/app/PersonPhoto'
{%- endif %}
import { Badge } from '@/components/base/badge'

{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
import { sUseTranslation } from '@/i18n'
{% set rights = ["mayDeletePerson"]
  + (["mayExportFor"] if cookiecutter.data_export != "excluded" else [])
  + ["mayGrantFeatures"]
  + (["mayImpersonate"] if cookiecutter.impersonation != "excluded" else [])
  + (["mayRemovePhoto"] if cookiecutter.profile_photo != "excluded" else [])
  + ["maySeeFeatures", "maySeePeople", "maySeeTaskRuns", "mfaIsOn"] %}{% set one_line = "import { " ~ rights|join(", ") ~ " } from '@/lib/access'" %}{% if one_line|length <= 120 %}{{ one_line }}
{% else %}import {
{% for right in rights %}  {{ right }},
{% endfor %}} from '@/lib/access'
{% endif %}{% if cookiecutter.data_export != "excluded" %}import { isBeingPrepared, standingOf } from '@/lib/dataExport'
{% endif %}{% if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" %}import { siblingOrigin } from '@/lib/hosts'
{% endif %}import { languageName } from '@/lib/languageName'
{% if cookiecutter.legal_documents != "excluded" %}import { legalDocuments } from '@/lib/legalDocumentList'
{% endif %}import { personLabel } from '@/lib/names'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrl } from '@/lib/photoUrl'
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" %}
import { requestOrigin } from '@/lib/requestOrigin'
{%- endif %}
import { formatDay } from '@/lib/secondFactor'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

// Somebody in more groups than this shows the first of them; the picker finds the rest.
const GROUPS_SHOWN = 100

/** One account, and - for whoever manages accounts - what they may do. */
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: person, response }, { data: permissions }, { data: factor }] = await Promise.all([
    api.me(),
    api.user(id),
    api.permissions(),
    mfaIsOn() ? api.secondFactorOf(id) : { data: undefined },
  ])
  if (!me || !person || !maySeePeople(me)) notFound()
  // Only the groups they are in, named; the picker searches for the others.
  const memberOf = person.groups?.length
    ? ((await api.groups({ id__in: person.groups, page_size: GROUPS_SHOWN })).data?.results ?? [])
    : []
{%- if cookiecutter.legal_documents != "excluded" %}
  const { t, i18n } = await sUseTranslation(['auth', 'legal'])
  const titles = new Map((await legalDocuments()).map(({ key, title }) => [key, title]))
{%- else %}
  const { t, i18n } = await sUseTranslation(['auth'])
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" %}
  // The site itself, beside this admin host.
  const site = siblingOrigin(requestOrigin(await headers()), null)
{%- endif %}
  const etag = etagOf(response)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const manages = me.permissions.includes('users:manage:user') && person.id !== me.id
  // Nothing to pick from before staff have made a label.
  const mayLabel = manages && !!(await api.labels({ page_size: 1 })).data?.count
  // What they may use and how their settings stand, for whoever reads the features.
  const features = maySeeFeatures(me)
  const [grants, declared, settings] = features
    ? await Promise.all([
        api.featureGrants({ holder: person.id }),
        api.declaredFeatures(),
        api.featureSettings(person.id),
      ])
    : []

  const back = { href: '/people', label: t('auth:peopleBack') }
  let required = t('auth:peopleSecondFactorOptional')
  if (factor?.required && factor.required_from) {
    required = t('auth:peopleSecondFactorRequiredFrom', { date: formatDay(factor.required_from, i18n.language) })
  } else if (factor?.required) {
    required = t('auth:peopleSecondFactorRequired')
  }
  let age: string | undefined
  if (person.age_checked_on) {
    const date = formatDay(person.age_checked_on, i18n.language, 'medium')
    age = t('auth:peopleAgeChecked', { age: person.age_checked_against, date })
  } else if (person.age_asked_from) {
    age = t('auth:peopleAgeAsked', { date: formatDay(person.age_asked_from, i18n.language, 'medium') })
  }
{%- if cookiecutter.phone != "excluded" %}
  let phone = t('auth:peopleNoPhone')
  if (person.phone) {
    phone = person.phone_verified
      ? t('auth:peopleConfirmed', { value: person.phone })
      : t('auth:peopleNotConfirmed', { value: person.phone })
  }
{%- endif %}
  const shown = { id: person.id, name: personLabel(person) }
{%- if cookiecutter.profile_photo != "excluded" %}
  const title = (
    <span className="flex items-center gap-3">
      <PersonPhoto name={shown.name} photo={await photoUrl(person.photo)} size="lg" />
      {shown.name}
    </span>
  )
  const removePhoto = person.photo && etag && mayRemovePhoto(me, person) && (
    <RemovePersonPhotoButton person={shown} etag={etag} />
  )
{%- endif %}
  // Only with something to reset; the backend asks for a proof before it does.
  const resetSecondFactor = manages && factor?.has && <ResetSecondFactorButton person={shown} />
  // The dialog says whether it erases or anonymizes, which only the backend knows.
  const deletion = mayDeletePerson(me, person) ? (await api.accountDeletion()).data : undefined
  const deleteAccount = deletion && <DeleteAccountButton person={shown} mode={deletion.deletion_mode} />
{%- if cookiecutter.impersonation != "excluded" %}
  // Shown where the backend would let them start; whom they may not sign in as it refuses before asking for proof.
  const impersonate = mayImpersonate(me, person) && <ImpersonateButton person={shown} appHref={site} />
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
  // Whatever the switch says: staff answer somebody who asked some other way.
  const copy = mayExportFor(me, person) ? (await api.dataExportOf(person.id)).data : undefined
  const exportData = copy && !copy.next_at && !(copy.latest && isBeingPrepared(copy.latest)) && (
    <ExportDataButton person={shown} />
  )
{%- endif %}
  return (
{%- if cookiecutter.impersonation != "excluded" %}
    <AdminPage
{%- if cookiecutter.profile_photo != "excluded" %}
      title={title}
{%- else %}
      title={personLabel(person)}
{%- endif %}
      description={person.email}
      back={back}
      actions={
        <>
          {resetSecondFactor}
{%- if cookiecutter.profile_photo != "excluded" %}
          {removePhoto}
{%- endif %}
          {impersonate}
{%- if cookiecutter.data_export != "excluded" %}
          {exportData}
{%- endif %}
          {deleteAccount}
        </>
      }
    >
{%- else %}
    <AdminPage
{%- if cookiecutter.profile_photo != "excluded" %}
      title={title}
{%- else %}
      title={personLabel(person)}
{%- endif %}
      description={person.email}
      back={back}
      actions={
        <>
          {resetSecondFactor}
{%- if cookiecutter.profile_photo != "excluded" %}
          {removePhoto}
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
          {exportData}
{%- endif %}
          {deleteAccount}
        </>
      }
    >
{%- endif %}
      <DetailPanel>
        <DetailRow label={t('auth:adminColumnEmail')}>
          {person.email_confirmed
            ? t('auth:peopleConfirmed', { value: person.email })
            : t('auth:peopleNotConfirmed', { value: person.email })}
        </DetailRow>
        {person.email_refused_at && (
          <DetailRow label={t('auth:peopleEmailRefused')}>
            <div className="flex flex-col items-start gap-2">
              <span>
                {t('auth:peopleEmailRefusedAt', { when: when.format(new Date(person.email_refused_at)) })}{' '}
                <span className="text-muted-foreground">{person.email_refused_reason}</span>
              </span>
              {manages && <TryEmailAgainButton person={person.id} />}
            </div>
          </DetailRow>
        )}
{%- if cookiecutter.phone != "excluded" %}
        {phoneRequirement() !== 'none' && <DetailRow label={t('auth:peoplePhone')}>{phone}</DetailRow>}
{%- endif %}
        {person.username && <DetailRow label={t('auth:peopleUsername')}>{person.username}</DetailRow>}
        <DetailRow label={t('auth:peopleLanguage')}>
          {person.language ? languageName(person.language) : t('auth:peopleLanguageBrowser')}
        </DetailRow>
        <DetailRow label={t('auth:peopleJoined')}>{when.format(new Date(person.created_at))}</DetailRow>
        <DetailRow label={t('auth:adminColumnLastLogin')}>
          {person.last_login ? when.format(new Date(person.last_login)) : t('auth:peopleNeverSignedIn')}
        </DetailRow>
        <DetailRow label={t('auth:peopleLastUsed')}>
          {formatDay(person.last_used_on, i18n.language, 'medium')}
        </DetailRow>
        {age && <DetailRow label={t('auth:peopleAge')}>{age}</DetailRow>}
{%- if cookiecutter.legal_documents != "excluded" %}
        <DetailRow label={t('auth:peopleTermsVersion')}>
          {person.acceptances.length === 0 ? (
            t('auth:peopleTermsNone')
          ) : (
            <ul>
              {person.acceptances.map((acceptance) => (
                <li key={`${acceptance.document}-${acceptance.label}`}>
                  <a
                    href={`${site}/docs/legal/${acceptance.document}/v${acceptance.label}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {t('auth:peopleTermsAcceptance', {
                      document: titles.get(acceptance.document) ?? acceptance.document,
                      label: acceptance.label,
                      language: languageName(acceptance.language),
                      when: when.format(new Date(acceptance.accepted_at)),
                    })}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </DetailRow>
{%- endif %}
        {person.labellings.length > 0 && (
          <DetailRow label={t('auth:adminLabels')}>
            <ul className="flex flex-col gap-2">
              {person.labellings.map((each) => (
                <li key={each.label}>
                  <Badge variant="outline">{each.name}</Badge> {each.reason && <span>{each.reason} </span>}
                  <span className="text-muted-foreground">
                    {each.added_by
                      ? t('auth:peopleLabelAddedBy', {
                          who: each.added_by,
                          date: when.format(new Date(each.created_at)),
                        })
                      : t('auth:peopleLabelAdded', { date: when.format(new Date(each.created_at)) })}
                  </span>
                </li>
              ))}
            </ul>
          </DetailRow>
        )}
        {factor && (
          <>
            <DetailRow label={t('auth:peopleSecondFactor')}>
              {factor.has ? t('auth:peopleSecondFactorSet') : t('auth:peopleSecondFactorUnset')}
            </DetailRow>
            <DetailRow label={t('auth:peopleSecondFactorRequirement')}>{required}</DetailRow>
          </>
        )}
{%- if cookiecutter.data_export != "excluded" %}
        {copy && (
          <DetailRow label={t('auth:personExportLabel')}>
            {standingOf(
              copy.latest,
              t,
              new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
            )}
          </DetailRow>
        )}
{%- endif %}
        {maySeeTaskRuns(me) && (
          <DetailRow label={t('auth:peopleTasks')}>
            <Link href={`/task-runs?person=${person.id}`} className="underline underline-offset-4">
              {t('auth:peopleTasksSee')}
            </Link>
          </DetailRow>
        )}
      </DetailPanel>
      {features && (
        <>
          <PersonFeatures
            holder={person.id}
            grants={grants?.data?.results ?? []}
            declared={declared?.data ?? []}
            mayGrant={mayGrantFeatures(me)}
          />
          <PersonSettings holder={person.id} settings={settings?.data ?? []} mayForce={mayGrantFeatures(me)} />
        </>
      )}
      {/* The form keyed on the version, so a refresh after somebody else's save shows theirs, not its own. */}
      {manages ? (
        <ManageUserForm
          key={etag}
          user={person}
          etag={etag}
          permissions={permissions ?? []}
          groups={memberOf.map((group) => ({ value: group.id, label: group.name }))}
          mayLabel={mayLabel}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {person.id === me.id ? t('auth:peopleYourself') : t('auth:peopleReadOnly')}
        </p>
      )}
    </AdminPage>
  )
}
