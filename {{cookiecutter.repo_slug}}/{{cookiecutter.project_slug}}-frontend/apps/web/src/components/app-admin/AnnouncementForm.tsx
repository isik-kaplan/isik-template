'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { FIELD_CLASS } from '@/components/app-applications/fieldClass'
import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { channelLabel } from '@/lib/announcements'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { type Audience, audienceKey } from '@/lib/peopleFilters'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Channel = ApiType<'OneOffReach'>['channels'][number]
type Reaching = 'willing' | 'forced' | 'marketing'

function reachingOf(draft?: ApiType<'OneOffNotice'>): Reaching {
  if (draft?.forced) return 'forced'
  return draft?.marketing ? 'marketing' : 'willing'
}

/** A one-off notice as it is written: saved as a draft, then sent. Who it is for is the page's filters, `audience`;
 *  with `draft`, changes, sends and deletes that one, against `etag`. */
export function AnnouncementForm({
  audience,
  people,
  channels,
  mayForce,
  draft,
  etag = null,
}: {
  audience: Audience
  /** How many the audience is, or undefined when it couldn't be counted. */
  people?: number
  channels: Channel[]
  mayForce: boolean
  draft?: ApiType<'OneOffNotice'>
  etag?: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const sending = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const [title, setTitle] = useState(draft?.title ?? '')
  const [body, setBody] = useState(draft?.body ?? '')
  const [on, setOn] = useState<Channel[]>(draft?.channels ?? channels.filter((channel) => channel === 'inbox'))
  const [reaching, setReaching] = useState(() => reachingOf(draft))
  const [open, setOpen] = useState(false)
  const api = () => createApi(apiOrigin())

  const written = {
    title,
    body,
    audience,
    channels: channels.filter((channel) => on.includes(channel)),
    forced: reaching === 'forced',
    marketing: reaching === 'marketing',
  }
  // What is sent is what was saved, so a change waits for its own save first.
  const unsaved =
    title !== draft?.title ||
    body !== draft.body ||
    reaching !== reachingOf(draft) ||
    written.channels.join() !== draft.channels.join() ||
    audienceKey(audience) !== audienceKey(draft.audience ?? {})

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const settled = { success: t('auth:announcementSaved'), failure: t('auth:announcementSaveError') }
    if (draft) {
      await submit(
        (headers) => api().updateOneOffNotice(draft.id, written, { ...headers, ...saving.headerFor(written) }),
        {
          ...settled,
          etag,
          onStale: () => router.refresh(),
          onSuccess: () => {
            saving.used()
            router.refresh()
          },
        }
      )
    } else {
      await submit(() => api().createOneOffNotice(written, saving.keyFor(written)), {
        ...settled,
        leavesOnSuccess: true,
        onSuccess: ({ data }) => {
          saving.used()
          router.push(`/announcements/${data.id}`)
        },
      })
    }
  }

  // Resumes on the way back from proving who's sending it, against the version shown when it was asked.
  const send = useResumableAct('announcement:send', ({ id, version }: { id: string; version: string | null }) =>
    submit((headers) => api().sendOneOffNotice(id, { ...headers, ...sending.headerFor(id) }), {
      success: t('auth:announcementSent'),
      failure: t('auth:announcementSendError'),
      etag: version,
      onStale: () => router.refresh(),
      onSuccess: () => {
        sending.used()
        setOpen(false)
        router.refresh()
      },
    })
  )

  const remove = (id: string) =>
    submit((headers) => api().deleteOneOffNotice(id, { ...headers, ...deleting.headerFor(null) }), {
      success: t('auth:announcementDeleted'),
      failure: t('auth:announcementDeleteError'),
      etag,
      leavesOnSuccess: true,
      onStale: () => router.refresh(),
      onSuccess: () => {
        deleting.used()
        router.push('/announcements')
      },
    })

  const choices: [Reaching, string, string][] = [
    ['willing', t('auth:announcementWilling'), t('auth:announcementWillingHint')],
    ['marketing', t('auth:announcementMarketing'), t('auth:announcementMarketingHint')],
    ...(mayForce || reaching === 'forced'
      ? [
          ['forced', t('auth:announcementForced'), t('auth:announcementForcedHint')] satisfies [
            Reaching,
            string,
            string,
          ],
        ]
      : []),
  ]

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="announcement_title">{t('auth:announcementTitleLabel')}</Label>
        <Input
          id="announcement_title"
          name="title"
          required
          maxLength={150}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="announcement_body">{t('auth:announcementBodyLabel')}</Label>
        <textarea
          id="announcement_body"
          name="body"
          rows={8}
          required
          maxLength={5000}
          className={FIELD_CLASS}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('auth:announcementChannelsLabel')}</legend>
        {channels.map((channel) => (
          <label key={channel} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="channels"
              value={channel}
              className="size-4 accent-primary"
              checked={on.includes(channel)}
              onChange={(event) =>
                setOn((held) => (event.target.checked ? [...held, channel] : held.filter((each) => each !== channel)))
              }
            />
            {channelLabel(channel, t)}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">{t('auth:announcementReachingLabel')}</legend>
        {choices.map(([value, label, hint]) => (
          <label key={value} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="reaching"
              value={value}
              className="mt-0.5 size-4 accent-primary"
              checked={reaching === value}
              onChange={() => setReaching(value)}
            />
            <span className="flex flex-col">
              {label}
              <span className="text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={draft ? 'outline' : 'default'} disabled={isSubmitting || on.length === 0}>
          {t('auth:announcementSave')}
        </Button>
        {draft && (
          <>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger render={<Button type="button" disabled={isSubmitting || unsaved || !people} />}>
                {t('auth:announcementSend')}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('auth:announcementSendTitle', { count: people })}</DialogTitle>
                  <DialogDescription>{t('auth:announcementSendExplained')}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button type="button" disabled={isSubmitting} onClick={() => send({ id: draft.id, version: etag })}>
                    {t('auth:announcementSend')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button type="button" variant="destructive" disabled={isSubmitting} onClick={() => remove(draft.id)}>
              {t('auth:announcementDelete')}
            </Button>
          </>
        )}
      </div>
      {draft && unsaved && <p className="text-sm text-muted-foreground">{t('auth:announcementUnsaved')}</p>}
    </form>
  )
}
