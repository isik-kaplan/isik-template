import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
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
{%- if cookiecutter.invitations != "excluded" %}
import { Button } from '@/components/base/button'
{%- endif %}
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayDeletePeople, {% if cookiecutter.invitations != "excluded" %}mayInvite, {% endif %}mayManagePeople, maySeePeople } from '@/lib/access'
import { personLabel } from '@/lib/names'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrl } from '@/lib/photoUrl'
{%- endif %}
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type PeopleQuery = NonNullable<ApiQuery<'/v0/users/'>>

/** Everybody's account, for whoever reads them all - staff, and holders of `users:manage:user`. */
export default async function PeoplePage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeePeople(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const specs = [
    filtersFor<PeopleQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:peopleSearchPlaceholder'),
    }),
    filtersFor<PeopleQuery>().boolean({
      name: 'is_active',
      label: t('auth:peopleActiveFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      yes: t('auth:peopleActive'),
      no: t('auth:peopleInactive'),
    }),
    filtersFor<PeopleQuery>().boolean({
      name: 'is_staff',
      label: t('auth:peopleStaffFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      yes: t('auth:peopleStaff'),
      no: t('auth:peopleNotStaff'),
    }),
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
  // The dialog says whether deleting erases or anonymizes, which only the backend knows.
  const deletion = manages && mayDeletePeople(me) ? (await api.accountDeletion()).data?.deletion_mode : undefined

  return (
{%- if cookiecutter.invitations != "excluded" %}
    <AdminPage
      title={t('auth:peopleTitle')}
      actions={mayInvite(me) && <Button render={<Link href="/invitations/new" />}>{t('auth:invitationNew')}</Button>}
    >
{%- else %}
    <AdminPage title={t('auth:peopleTitle')}>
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
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {person.is_superuser && <Badge>{t('auth:peopleSuperuser')}</Badge>}
                      {person.is_staff && <Badge variant="secondary">{t('auth:peopleStaff')}</Badge>}
                      {!person.is_active && <Badge variant="outline">{t('auth:peopleInactive')}</Badge>}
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
