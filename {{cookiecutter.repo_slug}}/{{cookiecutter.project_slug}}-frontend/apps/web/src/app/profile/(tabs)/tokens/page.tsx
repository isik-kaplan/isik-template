import { notFound } from 'next/navigation'

import { PersonalAccessTokensList } from '@/components/app-auth/PersonalAccessTokensList'

import { personalAccessTokensAreOn } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

export default async function ProfileTokensPage() {
  if (!personalAccessTokensAreOn()) notFound()
  // Gating already happened one level up, in profile/layout.tsx.
  const api = await serverApi()
  const [tokens, scopes, settings] = await Promise.all([
    api.personalAccessTokens(),
    api.personalAccessTokenScopes(),
    api.settings(),
  ])
  const longest = settings.data?.find(({ name }) => name === 'token_lifetime_days')?.value as number | null | undefined

  return (
    <PersonalAccessTokensList initialTokens={tokens.data?.results ?? []} scopes={scopes.data ?? []} longest={longest} />
  )
}
