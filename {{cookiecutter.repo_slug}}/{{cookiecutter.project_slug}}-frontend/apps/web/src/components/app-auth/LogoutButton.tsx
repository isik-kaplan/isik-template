'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'

{% if cookiecutter.offline != "excluded" -%}
import { useOffline } from '@/components/app/OfflineProvider'
{% endif -%}
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { forgetBrowserPush } from '@/lib/browserPush'
import { broadcastSessionCleared } from '@/lib/sessionChannel'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

export type LogoutButtonProps = Omit<React.ComponentProps<typeof Button>, 'onClick'>

export function LogoutButton({ children, ...props }: LogoutButtonProps) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
{%- if cookiecutter.offline != "excluded" %}
  const { letGo } = useOffline()
{%- endif %}

  async function handleLogout() {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await letGo())) return
{%- endif %}
    await forgetBrowserPush()
    await new AuthApi(authOrigin()).logout()
    // Only this tab knows; siblings show stale content until their next request.
    broadcastSessionCleared()
    router.push('/')
    router.refresh()
  }

  return (
    <Button variant="outline" onClick={handleLogout} aria-label={t('auth:logoutButton')} {...props}>
      {children ?? t('auth:logoutButton')}
    </Button>
  )
}
