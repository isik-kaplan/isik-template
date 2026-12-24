import { useCallback, useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import {
  type Application,
  type ApplicationForm,
  REDIRECT_GRANT,
  type Scope,
  formOf,
  missingFrom,
  redirectUrisFrom,
  refusalMessage,
} from '@/lib/applications'
import { keepDraft, takeDraft } from '@/lib/drafts'
import { useTranslation } from '@/lib/i18n'
import { REAUTHENTICATION_REQUIRED_HEADER } from '@/lib/session'

import { anyVersion, etagOf, ifMatch, isPreconditionFailed } from '@isikk/core'
import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

type Draft = { typed: Partial<ApplicationForm>; revokeTokens: boolean; etag: string | null }
type Answer<T> = { data?: T; error?: unknown; response: Response }

/** One application its owner registered: changing it, its secret, and switching it off, on or deleting it. */
export function useRegisteredApplication(id: number) {
  const { t } = useTranslation()
  const screen = `application-${id}`
  const [draft] = useState(() => takeDraft<Draft>(screen))
  const [read, setRead] = useState<{ application: Application; etag: string | null } | undefined>()
  const [scopes, setScopes] = useState<Scope[]>([])
  // Only what was changed, so only that is sent: the backend asks for a proof for some fields and not others.
  const [typed, setTyped] = useState<Partial<ApplicationForm>>(draft?.typed ?? {})
  const [revokeTokens, setRevokeTokens] = useState(draft?.revokeTokens ?? false)
  const [secret, setSecret] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  // One per act, so a retry after a lost answer is the same one rather than done twice.
  const saving = useIdempotencyKey()
  const rotating = useIdempotencyKey()
  const disabling = useIdempotencyKey()
  const restoring = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const isMounted = useIsMounted()

  /** With `asked`, an act still names the version it was first asked against, not one nobody has looked at. */
  const look = useCallback(
    async (asked?: string | null) => {
      const { data, error: refusal, response } = await getApi().oauthApplication(id)
      if (data) setRead({ application: data, etag: asked ?? etagOf(response) })
      else setError(refusalMessage(refusal, t('applicationLoadError')))
    },
    [id, t]
  )

  useEffect(() => {
    void look(draft?.etag)
    void getApi()
      .delegatableScopes()
      .then(({ data }) => setScopes(data ?? []))
  }, [look, draft])

  const etag = read?.etag ?? null
  const version = () => (etag ? ifMatch(etag) : anyVersion())

  async function act<T>(call: Promise<Answer<T>>, failure: string, done: (data: T) => Promise<void> | void) {
    setBusy(true)
    setError(undefined)
    setSaved(false)
    const { data, error: refusal, response } = await call
    if (response.ok) await done(data as T)
    else if (isPreconditionFailed(response)) {
      await look()
      setError(t('applicationChangedElsewhere'))
    } else {
      if (response.headers.has(REAUTHENTICATION_REQUIRED_HEADER)) keepDraft(screen, { typed, revokeTokens, etag })
      setError(refusalMessage(refusal, failure))
    }
    setBusy(false)
  }

  async function save(application: Application) {
    const form = { ...formOf(application), ...typed }
    const missing = missingFrom(form, application.authorization_grant_type ?? REDIRECT_GRANT, t)
    if (missing) {
      setSaved(false)
      setError(missing)
      return
    }
    const changes = {
      name: typed.name?.trim(),
      description: typed.description?.trim(),
      redirect_uris: typed.redirectUris === undefined ? undefined : redirectUrisFrom(typed.redirectUris),
      requested_scopes: typed.scopes,
    }
    await act(
      getApi().updateOAuthApplication(id, changes, { ...version(), ...saving.headerFor({ changes, etag }) }),
      t('applicationSaveError'),
      async () => {
        saving.used()
        setTyped({})
        await look()
        setSaved(true)
      }
    )
  }

  return {
    /** Undefined until the server said. */
    application: read?.application,
    form: read && { ...formOf(read.application), ...typed },
    change: (changed: Partial<ApplicationForm>) => setTyped((current) => ({ ...current, ...changed })),
    changed: Object.keys(typed).length > 0,
    scopes,
    revokeTokens,
    setRevokeTokens,
    /** The new secret: the only time it can be read. */
    secret,
    error,
    saved,
    /** An act is on its way: nothing may be pressed. */
    busy,
    save,
    rotate: () =>
      act(
        getApi().rotateOAuthApplicationSecret(id, revokeTokens, rotating.keyFor(revokeTokens)),
        t('applicationRotateError'),
        async (data) => {
          rotating.used()
          setSecret(data.client_secret)
          await look()
        }
      ),
    disable: () =>
      act(getApi().disableOAuthApplication(id, disabling.keyFor()), t('applicationDisableError'), () => {
        disabling.used()
        return look()
      }),
    restore: () =>
      act(getApi().restoreOAuthApplication(id, restoring.keyFor()), t('applicationRestoreError'), () => {
        restoring.used()
        return look()
      }),
    remove: () =>
      act(
        getApi().deleteOAuthApplication(id, { ...version(), ...deleting.headerFor(etag) }),
        t('applicationDeleteError'),
        () => {
          if (isMounted()) router.back()
        }
      ),
  }
}
