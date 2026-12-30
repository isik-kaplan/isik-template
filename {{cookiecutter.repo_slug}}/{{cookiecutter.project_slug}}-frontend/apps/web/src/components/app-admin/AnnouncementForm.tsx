'use client'

import type React from 'react'
import { useState } from 'react'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { LinesField, TextField } from '@/components/app/fields'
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

import { useClientTranslation } from '@/i18n/client'
import { channelLabel } from '@/lib/announcements'
import { type Audience, audienceKey } from '@/lib/peopleFilters'
import { usePageAct } from '@/lib/usePageAct'
import { useRecord } from '@/lib/useRecord'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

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
  const [title, setTitle] = useState(draft?.title ?? '')
  const [body, setBody] = useState(draft?.body ?? '')
  const [on, setOn] = useState<Channel[]>(draft?.channels ?? channels.filter((channel) => channel === 'inbox'))
  const [reaching, setReaching] = useState(() => reachingOf(draft))
  const [open, setOpen] = useState(false)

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

  const record = useRecord(draft, etag, {
    name: 'announcements',
    path: '/announcements',
    create: (api, asked: typeof written, { key }) => api.createOneOffNotice(asked, key),
    update: (api, id, asked, { headers }) => api.updateOneOffNotice(id, asked, headers),
    remove: (api, id, { headers }) => api.deleteOneOffNotice(id, headers),
    made: ({ id }) => `/announcements/${id}`,
    said: {
      saved: t('auth:announcementSaved'),
      saveError: t('auth:announcementSaveError'),
      deleted: t('auth:announcementDeleted'),
      deleteError: t('auth:announcementDeleteError'),
    },
  })
  const sending = usePageAct(
    'announcement:send',
    (api, { id }: { id: string; version: string | null }, { headers }) => api.sendOneOffNotice(id, headers),
    {
      version: ({ version }) => version,
      said: () => ({ done: t('auth:announcementSent'), failed: t('auth:announcementSendError') }),
      onDone: () => setOpen(false),
    }
  )
  const isRunning = record.isBusy || sending.isRunning

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void record.save(written)
  }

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
      <TextField
        id="announcement_title"
        name="title"
        label={t('auth:announcementTitleLabel')}
        required
        maxLength={150}
        value={title}
        onValue={setTitle}
      />
      <LinesField
        id="announcement_body"
        name="body"
        label={t('auth:announcementBodyLabel')}
        rows={8}
        required
        maxLength={5000}
        value={body}
        onValue={setBody}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('auth:announcementChannelsLabel')}</legend>
        {channels.map((channel) => (
          <label key={channel} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="channels"
              value={channel}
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
              className="mt-px"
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
        <Button type="submit" variant={draft ? 'outline' : 'default'} disabled={isRunning || on.length === 0}>
          {t('auth:announcementSave')}
        </Button>
        {draft && (
          <>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger render={<Button type="button" disabled={isRunning || unsaved || !people} />}>
                {t('auth:announcementSend')}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('auth:announcementSendTitle', { count: people })}</DialogTitle>
                  <DialogDescription>{t('auth:announcementSendExplained')}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button
                    type="button"
                    disabled={isRunning}
                    onClick={() => sending.run({ id: draft.id, version: etag })}
                  >
                    {t('auth:announcementSend')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <ConfirmButton
              label={t('auth:announcementDelete')}
              title={t('auth:draftDeleteTitle')}
              hint={t('auth:draftDeleteHint')}
              variant="destructive"
              size="default"
              destructive
              disabled={isRunning}
              onConfirm={() => void record.remove?.()}
            />
          </>
        )}
      </div>
      {draft && unsaved && <p className="text-sm text-muted-foreground">{t('auth:announcementUnsaved')}</p>}
    </form>
  )
}
