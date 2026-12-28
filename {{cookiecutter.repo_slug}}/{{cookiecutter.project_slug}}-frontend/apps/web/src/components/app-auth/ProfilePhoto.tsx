'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/base/avatar'
import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useProfilePhoto } from '@/lib/useProfilePhoto'
import { getInitials } from '@/lib/utils'

import type { ProfileUser } from './ProfileNameForm'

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
  const { picker, name, save, pick, shown, busy, problem } = useProfilePhoto({ user, etag, photo, onSaved })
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
        <FieldError>{problem}</FieldError>
      </div>
    </div>
  )
}
