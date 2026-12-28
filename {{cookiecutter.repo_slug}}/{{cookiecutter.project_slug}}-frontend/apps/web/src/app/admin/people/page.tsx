import Link from 'next/link'

{% if cookiecutter.people_export != "excluded" -%}
import { LastExport } from '@/components/app-admin/LastExport'
{% endif -%}
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
{%- if cookiecutter.people_export != "excluded" %}
import { PeopleExport } from '@/components/app-admin/PeopleExport'
{%- endif %}
import { listPage } from '@/components/app-admin/pages/listPage'
{%- if cookiecutter.profile_photo != "excluded" %}
import { PersonPhoto } from '@/components/app/PersonPhoto'
{%- endif %}
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
{% set rights = ["mayDeletePeople"]
  + (["mayExportPeople"] if cookiecutter.people_export != "excluded" else [])
  + (["mayInvite"] if cookiecutter.invitations != "excluded" else [])
  + ["mayManagePeople", "maySendOneOffNotices"] %}{% set one_line = "import { " ~ rights|join(", ") ~ " } from '@/lib/access'" %}{% if one_line|length <= 120 %}{{ one_line }}
{% else %}import {
{% for right in rights %}  {{ right }},
{% endfor %}} from '@/lib/access'
{% endif %}{% if cookiecutter.profile_photo != "excluded" %}import { personLabel } from '@/lib/names'
{% endif %}{% if cookiecutter.people_export != "excluded" %}import { TASK, chosenIn } from '@/lib/peopleExport'
{% endif %}import { audienceFrom, audienceQuery, peopleFilters } from '@/lib/peopleFilters'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrls } from '@/lib/photoUrl'
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
import { runFiles } from '@/lib/runFiles'
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}

import type { Api, ApiType } from '@{{ cookiecutter.repo_slug }}/api'
{%- endif %}

import { people } from './resource'
{%- if cookiecutter.people_export != "excluded" %}

/** What the export button offers and what they exported last; nothing of it while exporting is switched off, when the
 *  task says it can't be started. */
async function exporting(api: Api, me: ApiType<'User'>) {
  if (!mayExportPeople(me)) return {}
  const [columns, task, runs, file] = await Promise.all([
    api.peopleColumns(),
    api.task(TASK),
    api.taskRuns({ task: TASK, person: me.id, page_size: 1 }),
    runFiles(),
  ])
  const run = runs.data?.results?.[0]
  return {
    groups: columns.data?.groups,
    keep: task.data?.keep_files_for,
    last: run && { run, file: file(run.id) },
  }
}
{%- endif %}

/** Everybody's account, for whoever reads them all - staff, and holders of `users:manage:user`. */
export default listPage(people, {
  load: async ({ api, me }) => ({
    // The dialog says whether deleting erases or anonymizes, which only the backend knows.
    deletion:
      mayManagePeople(me) && mayDeletePeople(me) ? (await api.accountDeletion()).data?.deletion_mode : undefined,
{%- if cookiecutter.profile_photo != "excluded" %}
    photoOf: await photoUrls(),
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    exported: await exporting(api, me),
{%- endif %}
  }),
{%- if cookiecutter.people_export != "excluded" %}
  actions: ({ me, t, specs, asked, more: { exported } }) => {
    const found = audienceQuery(audienceFrom(specs, asked)).toString()
    const { groups, keep, last } = exported
{%- else %}
  actions: ({ me, t, specs, asked }) => {
    const found = audienceQuery(audienceFrom(specs, asked)).toString()
{%- endif %}
    return (
      <>
{%- if cookiecutter.people_export != "excluded" %}
        {groups && keep && (
          <PeopleExport
            key={found}
            groups={groups}
            filters={found}
            keep={keep}
            last={last ? chosenIn(last.run.input, groups) : null}
          />
        )}
{%- endif %}
        {maySendOneOffNotices(me) && (
          <Button variant="outline" render={<Link href={`/announcements/new?${found}`} />}>
            {t('auth:announceToThese')}
          </Button>
        )}
{%- if cookiecutter.invitations != "excluded" %}
        {mayInvite(me) && <Button render={<Link href="/invitations/new" />}>{t('auth:invitationNew')}</Button>}
{%- endif %}
      </>
    )
  },
{%- if cookiecutter.people_export != "excluded" %}
  above: ({ t, more: { exported } }) => exported.last && <LastExport {...exported.last} t={t} />,
{%- endif %}
  filters: (_by, { api, t }) => peopleFilters(api, t),
  sort: ['username', 'email', 'created_at', 'last_login'],
{%- if cookiecutter.profile_photo != "excluded" %}
  fields: (show, { t, more: { photoOf } }) => {
    const name = show.own(people.named, t('auth:adminColumnName'))
    return [
      {
        ...name,
        name: 'username',
        cell: (person) => (
          <span className="flex items-center gap-2">
            <PersonPhoto name={personLabel(person)} photo={photoOf(person.photo)} size="sm" />
            {name.cell(person)}
          </span>
        ),
      },
{%- else %}
  fields: (show, { t }) => {
    return [
      { ...show.own(people.named, t('auth:adminColumnName')), name: 'username' },
{%- endif %}
      show.text('email', t('auth:adminColumnEmail')),
{%- if cookiecutter.phone != "excluded" %}
      phoneRequirement() !== 'none' && show.text('phone', t('auth:peoplePhone')),
{%- endif %}
      {
        label: t('auth:adminColumnStatus'),
        cell: (person) => (
          <div className="flex flex-wrap gap-1">
            {person.is_superuser && <Badge>{t('auth:peopleSuperuser')}</Badge>}
            {person.is_staff && <Badge variant="secondary">{t('auth:peopleStaff')}</Badge>}
            {!person.is_active && <Badge variant="outline">{t('auth:peopleInactive')}</Badge>}
            {person.email_refused_at && <Badge variant="destructive">{t('auth:peopleEmailRefusedBadge')}</Badge>}
            {person.labellings.map((each) => (
              <Badge key={each.label} variant="outline">
                {each.name}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        ...show.day('last_login', t('auth:adminColumnLastLogin'), t('auth:peopleNeverSignedIn')),
        className: 'text-muted-foreground',
      },
    ]
  },
  bulk: { may: mayManagePeople, acts: ({ more }) => <PeopleBulkActions deletion={more.deletion} /> },
})
