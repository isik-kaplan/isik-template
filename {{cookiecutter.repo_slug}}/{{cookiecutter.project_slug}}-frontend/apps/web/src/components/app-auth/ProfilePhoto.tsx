'use client'

import { useRouter } from 'next/navigation'

import { useRef, useState } from 'react'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/base/avatar'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { personLabel } from '@/lib/names'
import { getInitials } from '@/lib/utils'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import type { ProfileUser } from './ProfileNameForm'
import { etagOf, freshIdempotencyKey, ifMatch, isPreconditionFailed } from '@isikk/core'
import { toast } from 'sonner'

// The backend's MAXIMUM_BYTES (apps/users/profile_photo.py). Asked here too: far past it nginx refuses the upload
// with an answer the page can't read.
export const MAXIMUM_BYTES = 10 * 1024 * 1024

type Refusal = { photo?: { code: string }[]; current?: ApiType<'User'> | null }
type Change = Parameters<ReturnType<typeof createApi>['removePhoto']>[0]

/** The signed-in person's photo, and changing it. Saved on its own, at once, under the version the names are saved
 *  under too, so `onSaved` hands on the new one. */
export function ProfilePhoto({
  user,
  etag,
  photo,
  onSaved,
}: {
  user: ProfileUser
  etag: string
  photo?: string
  onSaved: (user: ProfileUser) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const picker = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(photo)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const name = personLabel(user)

  function show(person: ApiType<'User'>, response: Response) {
    setShown(person.photo ? `${apiOrigin()}${person.photo}` : undefined)
    onSaved({ ...person, etag: etagOf(response) })
    // The top bar shows it too.
    router.refresh()
  }

  async function save(
    change: (headers: Change) => ReturnType<ReturnType<typeof createApi>['removePhoto']>,
    done: string
  ) {
    setBusy(true)
    setProblem(null)
    const answer = await change({ ...ifMatch(etag), ...freshIdempotencyKey() }).catch(() => undefined)
    setBusy(false)
    // No answer at all: offline, or refused on the way.
    if (!answer) {
      setProblem(t('auth:photoError'))
      return
    }
    const { data, error, response } = answer
    if (data) {
      show(data, response)
      toast.success(done)
      return
    }
    const refusal = error as Refusal | undefined
    if (isPreconditionFailed(response) && refusal?.current) {
      show(refusal.current, response)
      setProblem(t('auth:photoChangedElsewhere'))
      return
    }
    const reasons: Record<string, string | undefined> = {
      too_big: t('auth:photoTooBig'),
      too_many_pixels: t('auth:photoTooManyPixels'),
      not_an_image: t('auth:photoNotAnImage'),
    }
    setProblem(reasons[String(refusal?.photo?.[0].code)] ?? t('auth:photoError'))
  }

  function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > MAXIMUM_BYTES) setProblem(t('auth:photoTooBig'))
    else void save((headers) => createApi(apiOrigin()).setPhoto(file, headers), t('auth:photoSaved'))
    // So picking the same file again is a change too.
    event.target.value = ''
  }

  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4">
      <Avatar className="size-16">
        {shown && <AvatarImage src={shown} alt={t('auth:photoAlt', { name })} />}
        <AvatarFallback className="text-lg">{getInitials(name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {/* Never shown: the button opens it, from the keyboard too. */}
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t('auth:photoPick')}
            hidden
            onChange={pick}
          />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => picker.current?.click()}>
            {shown ? t('auth:photoChange') : t('auth:photoAdd')}
          </Button>
          {shown && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => save((headers) => createApi(apiOrigin()).removePhoto(headers), t('auth:photoRemoved'))}
            >
              {t('auth:photoRemove')}
            </Button>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{t('auth:photoHint')}</p>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
      </div>
    </div>
  )
}
