{% if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" -%}
import { headers } from 'next/headers'
{% endif -%}
import Link from 'next/link'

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
import { detailPage } from '@/components/app-admin/pages/detailPage'
import type { Me } from '@/components/app-admin/pages/resource'
import { ManageUserForm } from '@/components/app-people/ManageUserForm'
{%- if cookiecutter.profile_photo != "excluded" %}
import { PersonPhoto } from '@/components/app/PersonPhoto'
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
import { When } from '@/components/app/When'
{%- endif %}
import { Badge } from '@/components/base/badge'

{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
import type { Translate } from '@/i18n/config'
{% set rights = ["mayDeletePerson"]
  + (["mayExportFor"] if cookiecutter.data_export != "excluded" else [])
  + ["mayGrantFeatures"]
  + (["mayImpersonate"] if cookiecutter.impersonation != "excluded" else [])
  + (["mayRemovePhoto"] if cookiecutter.profile_photo != "excluded" else [])
  + ["maySeeFeatures", "maySeeTaskRuns", "mfaIsOn"] %}{% set one_line = "import { " ~ rights|join(", ") ~ " } from '@/lib/access'" %}{% if one_line|length <= 120 %}{{ one_line }}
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
import { HERE } from '@/lib/when'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { people } from '../resource'

// Somebody in more groups than this shows the first of them; the picker finds the rest.
const GROUPS_SHOWN = 100

type Person = ApiType<'ManagedUser'>

/** Whoever manages accounts, for any but their own. */
const manages = (me: Me, person: Person) => me.permissions.includes('users:manage:user') && person.id !== me.id

function requirement(factor: ApiType<'SecondFactor'>, t: Translate, language: string) {
  if (!factor.required) return t('auth:peopleSecondFactorOptional')
  if (!factor.required_from) return t('auth:peopleSecondFactorRequired')
  return t('auth:peopleSecondFactorRequiredFrom', { date: formatDay(factor.required_from, language) })
}

function ageAnswer(person: Person, t: Translate, language: string) {
  if (person.age_checked_on) {
    const date = formatDay(person.age_checked_on, language, 'medium')
    return t('auth:peopleAgeChecked', { age: person.age_checked_against, date })
  }
  return (
    person.age_asked_from && t('auth:peopleAgeAsked', { date: formatDay(person.age_asked_from, language, 'medium') })
  )
}

/** One account, and - for whoever manages accounts - what they may do. */
export default detailPage(people, {
  load: async ({ api, me, id, row: person }) => {
    const seesFeatures = maySeeFeatures(me)
    const [permissions, factor, groups, labels, grants, declared, settings, deletion] = await Promise.all([
      api.permissions(),
      mfaIsOn() ? api.secondFactorOf(id) : undefined,
      // Only the groups they are in, named; the picker searches for the others.
      person.groups?.length ? api.groups({ id__in: person.groups, page_size: GROUPS_SHOWN }) : undefined,
      manages(me, person) ? api.labels({ page_size: 1 }) : undefined,
      // What they may use and how their settings stand, for whoever reads the features.
      seesFeatures ? api.featureGrants({ holder: id }) : undefined,
      seesFeatures ? api.declaredFeatures() : undefined,
      seesFeatures ? api.featureSettings(id) : undefined,
      // The dialog says whether it erases or anonymizes, which only the backend knows.
      mayDeletePerson(me, person) ? api.accountDeletion() : undefined,
    ])
    return {
      permissions: permissions.data ?? [],
      factor: factor?.data,
      groups: groups?.data?.results ?? [],
      // Nothing to pick from before staff have made a label.
      mayLabel: !!labels?.data?.count,
      features: seesFeatures && {
        grants: grants?.data?.results ?? [],
        declared: declared?.data ?? [],
        settings: settings?.data ?? [],
      },
      deletion: deletion?.data,
{%- if cookiecutter.profile_photo != "excluded" %}
      photo: await photoUrl(person.photo),
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" %}
      // The site itself, beside this admin host.
      site: siblingOrigin(requestOrigin(await headers()), null),
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
      titles: new Map((await legalDocuments()).map(({ key, title }) => [key, title])),
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
      // Whatever the switch says: staff answer somebody who asked some other way.
      copy: mayExportFor(me, person) ? (await api.dataExportOf(id)).data : undefined,
{%- endif %}
    }
  },
{%- if cookiecutter.profile_photo != "excluded" %}
  title: ({ row: person, more }) => (
    <span className="flex items-center gap-3">
      <PersonPhoto name={personLabel(person)} photo={more.photo} size="lg" />
      {personLabel(person)}
    </span>
  ),
{%- endif %}
  hint: ({ row }) => row.email,
  actions: ({ me, row: person{% if cookiecutter.profile_photo != "excluded" %}, etag{% endif %}, more }) => {
    const shown = { id: person.id, name: personLabel(person) }
    return (
      <>
        {/* Only with something to reset; the backend asks for a proof before it does. */}
        {manages(me, person) && more.factor?.has && <ResetSecondFactorButton person={shown} />}
{%- if cookiecutter.profile_photo != "excluded" %}
        {person.photo && etag && mayRemovePhoto(me, person) && <RemovePersonPhotoButton person={shown} etag={etag} />}
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
        {/* Shown where the backend would let them start; whom they may not sign in as it refuses before asking for proof. */}
        {mayImpersonate(me, person) && <ImpersonateButton person={shown} appHref={more.site} />}
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
        {more.copy && !more.copy.next_at && !(more.copy.latest && isBeingPrepared(more.copy.latest)) && (
          <ExportDataButton person={shown} />
        )}
{%- endif %}
        {more.deletion && <DeleteAccountButton person={shown} mode={more.deletion.deletion_mode} />}
      </>
    )
  },
  fields: (show, { me, t, language, row: person, more }) => {
    const confirmed = (value: string, is?: boolean) =>
      is ? t('auth:peopleConfirmed', { value }) : t('auth:peopleNotConfirmed', { value })
    const age = ageAnswer(person, t, language)
    return [
      show.text(({ email, email_confirmed }) => confirmed(email, email_confirmed), t('auth:adminColumnEmail')),
      person.email_refused_at && {
        label: t('auth:peopleEmailRefused'),
        cell: () => (
          <div className="flex flex-col items-start gap-2">
            <span>
              {show.on(person.email_refused_at!, t('auth:peopleEmailRefusedAt', { when: HERE }))}{' '}
              <span className="text-muted-foreground">{person.email_refused_reason}</span>
            </span>
            {manages(me, person) && <TryEmailAgainButton person={person.id} />}
          </div>
        ),
      },
{%- if cookiecutter.phone != "excluded" %}
      phoneRequirement() !== 'none' &&
        show.text(
          ({ phone, phone_verified }) => (phone ? confirmed(phone, phone_verified) : t('auth:peopleNoPhone')),
          t('auth:peoplePhone')
        ),
{%- endif %}
      person.username && show.text('username', t('auth:peopleUsername')),
      show.text(
        (each) => (each.language ? languageName(each.language) : t('auth:peopleLanguageBrowser')),
        t('auth:peopleLanguage')
      ),
      show.day('created_at', t('auth:peopleJoined')),
      show.day('last_login', t('auth:adminColumnLastLogin'), t('auth:peopleNeverSignedIn')),
      show.text(({ last_used_on }) => formatDay(last_used_on, language, 'medium'), t('auth:peopleLastUsed')),
      age && show.text(() => age, t('auth:peopleAge')),
{%- if cookiecutter.legal_documents != "excluded" %}
      {
        label: t('auth:peopleTermsVersion'),
        cell: () =>
          person.acceptances.length === 0 ? (
            t('auth:peopleTermsNone')
          ) : (
            <ul>
              {person.acceptances.map((acceptance) => (
                <li key={`${acceptance.document}-${acceptance.label}`}>
                  <a
                    href={`${more.site}/docs/legal/${acceptance.document}/v${acceptance.label}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {show.on(
                      acceptance.accepted_at,
                      t('auth:peopleTermsAcceptance', {
                        document: more.titles.get(acceptance.document) ?? acceptance.document,
                        label: acceptance.label,
                        language: languageName(acceptance.language),
                        when: HERE,
                      })
                    )}
                  </a>
                </li>
              ))}
            </ul>
          ),
      },
{%- endif %}
      person.labellings.length > 0 && {
        label: t('auth:adminLabels'),
        cell: () => (
          <ul className="flex flex-col gap-2">
            {person.labellings.map((each) => (
              <li key={each.label}>
                <Badge variant="outline">{each.name}</Badge> {each.reason && <span>{each.reason} </span>}
                <span className="text-muted-foreground">
                  {show.on(
                    each.created_at,
                    each.added_by
                      ? t('auth:peopleLabelAddedBy', { who: each.added_by, date: HERE })
                      : t('auth:peopleLabelAdded', { date: HERE })
                  )}
                </span>
              </li>
            ))}
          </ul>
        ),
      },
      more.factor &&
        show.text(
          () => (more.factor!.has ? t('auth:peopleSecondFactorSet') : t('auth:peopleSecondFactorUnset')),
          t('auth:peopleSecondFactor')
        ),
      more.factor && show.text(() => requirement(more.factor!, t, language), t('auth:peopleSecondFactorRequirement')),
{%- if cookiecutter.data_export != "excluded" %}
      more.copy && show.text(() => <When {...standingOf(more.copy!.latest, t)} />, t('auth:personExportLabel')),
{%- endif %}
      maySeeTaskRuns(me) && {
        label: t('auth:peopleTasks'),
        cell: ({ id }) => (
          <Link href={`/task-runs?person=${id}`} className="underline underline-offset-4">
            {t('auth:peopleTasksSee')}
          </Link>
        ),
      },
    ]
  },
  children: ({ me, t, row: person, etag, more: { features, permissions, groups, mayLabel } }) => (
    <>
      {features && (
        <>
          <PersonFeatures
            holder={person.id}
            grants={features.grants}
            declared={features.declared}
            mayGrant={mayGrantFeatures(me)}
          />
          <PersonSettings holder={person.id} settings={features.settings} mayForce={mayGrantFeatures(me)} />
        </>
      )}
      {/* The form keyed on the version, so a refresh after somebody else's save shows theirs, not its own. */}
      {manages(me, person) ? (
        <ManageUserForm
          key={etag}
          user={person}
          etag={etag}
          permissions={permissions}
          groups={groups.map((group) => ({ value: group.id, label: group.name }))}
          mayLabel={mayLabel}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {person.id === me.id ? t('auth:peopleYourself') : t('auth:peopleReadOnly')}
        </p>
      )}
    </>
  ),
})
