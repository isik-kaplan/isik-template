import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
{%- if cookiecutter.people_export != "excluded" %}
import { LastExport } from '@/components/app-admin/LastExport'
{%- endif %}
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
{%- if cookiecutter.people_export != "excluded" %}
import { PeopleExport } from '@/components/app-admin/PeopleExport'
{%- endif %}
import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
{%- if cookiecutter.profile_photo != "excluded" %}
import { PersonPhoto } from '@/components/app/PersonPhoto'
{%- endif %}
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
import { sUseTranslation } from '@/i18n'
{% set rights = ["mayDeletePeople"]
  + (["mayExportPeople"] if cookiecutter.people_export != "excluded" else [])
  + (["mayInvite"] if cookiecutter.invitations != "excluded" else [])
  + ["mayManagePeople", "maySeePeople", "maySendOneOffNotices"] %}{% set one_line = "import { " ~ rights|join(", ") ~ " } from '@/lib/access'" %}{% if one_line|length <= 120 %}{{ one_line }}
{% else %}import {
{% for right in rights %}  {{ right }},
{% endfor %}} from '@/lib/access'
{% endif %}import { personLabel } from '@/lib/names'
{%- if cookiecutter.people_export != "excluded" %}
import { TASK, chosenIn } from '@/lib/peopleExport'
{%- endif %}
import { type PeopleQuery, audienceFrom, audienceQuery, peopleFilters } from '@/lib/peopleFilters'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrl } from '@/lib/photoUrl'
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
import { runFiles } from '@/lib/runFiles'
{%- endif %}
import { serverApi } from '@/lib/serverApi'

/** Everybody's account, for whoever reads them all - staff, and holders of `users:manage:user`. */
export default async function PeoplePage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeePeople(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const specs = [
    ...(await peopleFilters(api, t)),
    filtersFor<PeopleQuery>().ordering({ name: 'ordering', fields: ['username', 'email', 'created_at', 'last_login'] }),
  ]
  const asked = await searchParams
  const { data } = await api.users(pagedQueryFrom(specs, asked))
  const people = data?.results ?? []
{%- if cookiecutter.profile_photo != "excluded" %}
  const photos = await Promise.all(people.map(({ photo }) => photoUrl(photo)))
{%- endif %}
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const manages = mayManagePeople(me)
{%- if cookiecutter.phone != "excluded" %}
  const phones = phoneRequirement() !== 'none'
{%- endif %}
  const found = audienceQuery(audienceFrom(specs, asked))
  // The dialog says whether deleting erases or anonymizes, which only the backend knows.
  const deletion = manages && mayDeletePeople(me) ? (await api.accountDeletion()).data?.deletion_mode : undefined

{%- if cookiecutter.people_export != "excluded" %}
  // Nothing of it while exporting is switched off: the task then says it can't be started.
  const [columns, task, runs] = mayExportPeople(me)
    ? await Promise.all([
        api.peopleColumns(),
        api.task(TASK),
        api.taskRuns({ task: TASK, person: me.id, page_size: 1 }),
      ])
    : []
  const last = runs?.data?.results?.[0]
  const file = await runFiles()
  const groups = columns?.data?.groups
  const keep = task?.data?.keep_files_for
{%- endif %}

  return (
    <AdminPage
      title={t('auth:peopleTitle')}
      actions={
        <>
{%- if cookiecutter.people_export != "excluded" %}
          {groups && keep && (
            <PeopleExport
              key={found.toString()}
              groups={groups}
              filters={found.toString()}
              keep={keep}
              last={last ? chosenIn(last.input, groups) : null}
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
      }
    >
{%- if cookiecutter.people_export != "excluded" %}
      {last && <LastExport run={last} file={file(last.id)} t={t} />}
{%- endif %}
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:peopleTitle')}>
        <BulkSelection ids={manages ? people.map((person) => person.id) : []}>
          {manages && <PeopleBulkActions deletion={deletion} />}
          <ListTable
            rows={people.length}
            empty={emptyLine(specs, asked, t('auth:peopleEmpty'), t('auth:peopleNoMatches'))}
          >
            <TableHeader>
              <TableRow>
                {manages && (
                  <TableHead className="w-8">
                    <SelectAllBox label={t('auth:adminSelectAll')} />
                  </TableHead>
                )}
                <SortableHeader field="username" label={t('auth:adminColumnName')} />
                <SortableHeader field="email" label={t('auth:adminColumnEmail')} />
{%- if cookiecutter.phone != "excluded" %}
                {phones && <TableHead>{t('auth:peoplePhone')}</TableHead>}
{%- endif %}
                <TableHead>{t('auth:adminColumnStatus')}</TableHead>
                <SortableHeader field="last_login" label={t('auth:adminColumnLastLogin')} />
              </TableRow>
            </TableHeader>
            <TableBody>
{%- if cookiecutter.profile_photo != "excluded" %}
              {people.map((person, at) => (
{%- else %}
              {people.map((person) => (
{%- endif %}
                <TableRow key={person.id}>
                  {manages && (
                    <TableCell>
                      <RowBox id={person.id} label={t('auth:adminSelectRow', { name: personLabel(person) })} />
                    </TableCell>
                  )}
{%- if cookiecutter.profile_photo != "excluded" %}
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <PersonPhoto name={personLabel(person)} photo={photos[at]} size="sm" />
                      <Link href={`/people/${person.id}`} className="font-medium hover:underline">
                        {personLabel(person)}
                      </Link>
                    </span>
                  </TableCell>
{%- else %}
                  <TableCell>
                    <Link href={`/people/${person.id}`} className="font-medium hover:underline">
                      {personLabel(person)}
                    </Link>
                  </TableCell>
{%- endif %}
                  <TableCell>{person.email}</TableCell>
{%- if cookiecutter.phone != "excluded" %}
                  {phones && <TableCell>{person.phone}</TableCell>}
{%- endif %}
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {person.is_superuser && <Badge>{t('auth:peopleSuperuser')}</Badge>}
                      {person.is_staff && <Badge variant="secondary">{t('auth:peopleStaff')}</Badge>}
                      {!person.is_active && <Badge variant="outline">{t('auth:peopleInactive')}</Badge>}
                      {person.email_refused_at && (
                        <Badge variant="destructive">{t('auth:peopleEmailRefusedBadge')}</Badge>
                      )}
                      {person.labellings.map((each) => (
                        <Badge key={each.label} variant="outline">
                          {each.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {person.last_login ? when.format(new Date(person.last_login)) : t('auth:peopleNeverSignedIn')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        </BulkSelection>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
