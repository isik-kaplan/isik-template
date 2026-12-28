'use client'

import { useRouter } from 'next/navigation'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableForm } from '@/lib/pendingAct'
import { useValidatedFormState } from '@/lib/submit'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { z } from 'zod'

export type Kind = ApiType<'NoticeKind'>
// The secret is readable only in the answer that made it, so it is held here until the page is left.
type Issued = { id: string; secret: string | null; rotated: boolean }

/** The webhook endpoints: registering one, the secret just issued, and what can be done to each. */
export function useWebhookEndpoints({ kinds }: { kinds: Kind[] }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [issued, setIssued] = useState<Issued | null>(null)
  const schema = useMemo(
    () =>
      z.object({
        url: z.url(t('auth:webhooksUrlInvalid')),
        kinds: z.array(z.string()).min(1, t('auth:webhooksKindsRequired')),
      }),
    [t]
  )
  const form = useValidatedFormState(schema, { url: '', kinds: [] as string[] })
  const { formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting, resetFormState, submit } =
    form
  // An endpoint may ask only for kinds that go out by webhook; the backend refuses the rest. Every kind names
  // the webhook, as it names every channel turned on.
  const choices = kinds
    .filter((kind) => kind.channels.webhook.policy === 'mandatory')
    .map((kind) => ({ name: kind.kind, label: kind.label ?? kind.kind }))
  const labelOf = (name: string) => kinds.find((kind) => kind.kind === name)?.label ?? name
  const api = () => createApi(apiOrigin())

  // Resumes on the way back from proving who's acting, with the form as filled in.
  const registerIt = useResumableForm('webhooks:register', form, () =>
    submit(
      ({ url, kinds: wanted }, idempotencyKey) =>
        api().registerNotificationEndpoint({ url, kinds: wanted.map((kind) => ({ kind })) }, idempotencyKey),
      {
        failure: t('auth:webhooksRegisterError'),
        onSuccess: ({ data }) => {
          setIssued({ id: data.id, secret: data.secret, rotated: false })
          resetFormState()
          router.refresh()
        },
      }
    )
  )
  // The list carries no version per row, so a change is made against whatever is current.
  const change = { version: () => '*', said: () => ({ failed: t('auth:webhooksActionError') }) }
  const toggling = usePageAct(
    'webhooks:toggle',
    (api, { id, is_active }: { id: string; is_active: boolean }, { headers }) =>
      api.updateNotificationEndpoint(id, { is_active }, headers),
    change
  )
  const moving = usePageAct(
    'webhooks:move-version',
    (api, { id, version }: { id: string; version: number }, { headers }) =>
      api.updateNotificationEndpoint(id, { webhook_version: version }, headers),
    {
      ...change,
      said: ({ version }) => ({
        done: t('auth:webhooksVersionMoved', { version }),
        failed: t('auth:webhooksActionError'),
      }),
    }
  )
  const unparking = usePageAct(
    'webhooks:unpark',
    (api, id: string, { headers }) => api.unparkNotificationEndpoint(id, headers),
    change
  )
  const rotating = usePageAct(
    'webhooks:rotate-secret',
    (api, id: string, { headers }) => api.rotateNotificationEndpointSecret(id, headers),
    { ...change, onDone: ({ secret }, id) => setIssued({ id, secret, rotated: true }) }
  )
  const finishing = usePageAct(
    'webhooks:finish-rotation',
    (api, id: string, { headers }) => api.finishNotificationEndpointRotation(id, headers),
    { ...change, onDone: () => setIssued((held) => held && { ...held, rotated: false }) }
  )
  const deleting = usePageAct(
    'webhooks:delete',
    (api, id: string, { headers }) => api.deleteNotificationEndpoint(id, headers),
    { ...change, said: () => ({ failed: t('auth:webhooksDeleteError') }) }
  )
  const isActing = [toggling, moving, unparking, rotating, finishing, deleting].some(({ isRunning }) => isRunning)

  async function register(event: React.FormEvent) {
    event.preventDefault()
    await registerIt()
  }

  return {
    choices,
    labelOf,
    toggling,
    moving,
    unparking,
    rotating,
    finishing,
    deleting,
    isActing,
    register,
    issued,
    formState,
    formErrors,
    handleFormStateEvent,
    handleFormStateValue,
    isSubmitting,
  }
}
