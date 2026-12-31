import { sUseTranslation } from '@/i18n'

import type { AwaitedCode } from '@{{ cookiecutter.repo_slug }}/auth-api'

/** On signup, whose invitation is being accepted, and the address it was sent to. */
export async function InvitedAsNotice({ invited: { email, invited_by } }: { invited: AwaitedCode }) {
  const { t } = await sUseTranslation(['auth'])
  return (
    <p className="text-muted-foreground text-sm">
      {invited_by
        ? t('auth:invitationSignUpFrom', { email, name: invited_by })
        : t('auth:invitationSignUpAs', { email })}
    </p>
  )
}
