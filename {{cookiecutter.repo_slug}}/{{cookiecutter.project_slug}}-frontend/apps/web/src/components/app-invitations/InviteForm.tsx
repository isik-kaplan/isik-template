'use client'

import type React from 'react'
import { useState } from 'react'

import type { Scope } from '@/components/app-applications/ScopeChecklist'
import { type Access, AccessFields, isStaff } from '@/components/app-people/AccessFields'
import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'
import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'
import { endOfDay } from '@/lib/endOfDay'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { UnsentInvitation } from './UnsentInvitation'
import { toast } from 'sonner'

type Asked = ApiType<'IssueDirectInvitationRequest'>

const FLAGS = { staff: 'grants_is_staff', superuser: 'grants_is_superuser' }

/** Invites somebody by email with what they may do once in; the backend refuses more than the inviter may grant. Where no
 *  mail is sent, the link is shown here, once, instead of going on to the list. */
export function InviteForm({ permissions }: { permissions: Scope[] }) {
  const { t } = useClientTranslation(['auth'])
  const [email, setEmail] = useState('')
  const [expires, setExpires] = useState('')
  const [strict, setStrict] = useState(true)
  const [access, setAccess] = useState<Access>({
    ranks: { staff: false, superuser: false },
    permissions: [],
    groups: [],
  })
  const [unsent, setUnsent] = useState<{ email: string; link: string } | null>(null)

  const { run, isRunning } = usePageAct('invitations:send', (api, asked: Asked, { key }) => api.invite(asked, key), {
    said: () => ({ failed: t('auth:invitationSendError') }),
    leaves: true,
    onDone: (made, asked) => {
      // Answered only while mail goes to the backend's console, so nobody was told of it.
      if (made?.link) {
        setUnsent({ email: asked.email, link: made.link })
        return false
      }
      toast.success(t('auth:invitationSent', { email: asked.email }))
    },
    next: () => '/invitations',
  })

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const asked: Asked = {
      email,
      strict_to_email: strict,
      expires_at: endOfDay(expires),
      grants_is_staff: isStaff(access),
      grants_is_superuser: access.ranks.superuser,
      grants_permissions: access.permissions as NonNullable<Asked['grants_permissions']>,
      grants_groups: access.groups.map((group) => group.value),
    }
    void run(asked)
  }

  if (unsent) return <UnsentInvitation {...unsent} />

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation_email">{t('auth:invitationEmailLabel')}</Label>
        <Input
          id="invitation_email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label className="flex items-center gap-3 text-sm">
          <Switch name="strict_to_email" checked={strict} onChange={(event) => setStrict(event.target.checked)} />
          {t('auth:invitationStrictLabel')}
        </label>
      </div>
      <TextField
        id="invitation_expires"
        name="expires_at"
        type="date"
        label={t('auth:invitationExpiresLabel')}
        value={expires}
        onValue={setExpires}
      />
      <AccessFields
        legend={t('auth:invitationAccessLegend')}
        flags={FLAGS}
        scopes={permissions}
        access={access}
        onAccess={setAccess}
      />
      <Button type="submit" className="self-start" disabled={isRunning}>
        {t('auth:invitationSend')}
      </Button>
    </form>
  )
}
