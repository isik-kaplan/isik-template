import { AccountHistory } from '@/components/app-auth/AccountHistory'
{%- if cookiecutter.data_export != "excluded" %}
import { DataExport } from '@/components/app-auth/DataExport'
{%- endif %}
import { DeleteAccount } from '@/components/app-auth/DeleteAccount'
import { ProfileDetails } from '@/components/app-auth/ProfileDetails'
import type { Asked } from '@/components/app/Filters/filterSpec'

import { requireSession } from '@/lib/getSession'
{%- if cookiecutter.profile_photo != "excluded" %}
import { photoUrl } from '@/lib/photoUrl'
{%- endif %}
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

export default async function ProfileDetailsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const session = await requireSession()
  const api = await serverApi()
{%- if cookiecutter.data_export != "excluded" %}
  const [{ data: me, response }, { data: deletion }, { data: exports }] = await Promise.all([
    api.me(),
    api.accountDeletion(),
    api.dataExports(),
  ])
{%- else %}
  const [{ data: me, response }, { data: deletion }] = await Promise.all([api.me(), api.accountDeletion()])
{%- endif %}

  return (
    <div className="flex flex-col gap-6">
      {/* The session's copy when the API cannot answer; with no version, a save from it is refused. */}
      <ProfileDetails
        user={me ? { ...me, etag: etagOf(response) } : { ...session.user, first_name: '', last_name: '', etag: null }}
{%- if cookiecutter.profile_photo != "excluded" %}
        photosOn={me?.photos_on}
        photo={await photoUrl(me?.photo)}
{%- endif %}
      />
      <AccountHistory userId={session.user.id} asked={await searchParams} />
{%- if cookiecutter.data_export != "excluded" %}
      {/* Switched off, only one staff prepared for them. Refused while support is signed in as them. */}
      {exports && (exports.enabled || exports.exports.length > 0) && <DataExport standing={exports} />}
{%- endif %}
      {/* Without the API's answer there is nothing true to say about what deleting would do. */}
      {deletion?.self_deletion && (
        <div id="delete-account">
          <DeleteAccount deletion={deletion} />
        </div>
      )}
    </div>
  )
}
