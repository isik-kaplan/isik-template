import ProfileTokensPage from '@/app/profile/(tabs)/tokens/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const tokensOn = vi.hoisted(() => ({ current: true }))
vi.mock('@/lib/access', () => ({ personalAccessTokensAreOn: () => tokensOn.current }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const personalAccessTokens = vi.fn()
const personalAccessTokenScopes = vi.fn()
const settings = vi.fn()
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({ personalAccessTokens, personalAccessTokenScopes, settings }),
}))
vi.mock('@/components/app-auth/PersonalAccessTokensList', () => ({
  PersonalAccessTokensList: ({
    initialTokens,
    scopes,
    longest,
  }: {
    initialTokens: { name: string }[]
    scopes: unknown[]
    longest?: number | null
  }) => (
    <>
      <p>tokens: {initialTokens.map((token) => token.name).join(',')}</p>
      <p>{initialTokens.length} tokens</p>
      <p>longest: {String(longest)}</p>
      <p>scopes: {JSON.stringify(scopes)}</p>
    </>
  ),
}))

describe('ProfileTokensPage', () => {
  beforeEach(() => {
    tokensOn.current = true
    personalAccessTokens.mockResolvedValue({ data: { results: [{ name: 'CI' }, { name: 'Cron' }] } })
    settings.mockResolvedValue({
      data: [
        { name: 'theme', value: 'dark' },
        { name: 'token_lifetime_days', value: 45 },
      ],
    })
    personalAccessTokenScopes.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
  })

  it('lists their tokens with what they may give one', async () => {
    render(await ProfileTokensPage())

    expect(screen.getByText('tokens: CI,Cron')).toBeTruthy()
    expect(screen.getByText('longest: 45')).toBeTruthy()
    expect(screen.getByText('scopes: [{"name":"users:manage:user","label":"Manage people"}]')).toBeTruthy()
  })

  it('still renders when nothing could be read', async () => {
    personalAccessTokens.mockResolvedValue({ data: undefined })
    personalAccessTokenScopes.mockResolvedValue({ data: undefined })
    settings.mockResolvedValue({ data: undefined })

    render(await ProfileTokensPage())

    expect(screen.getByText('0 tokens')).toBeTruthy()
    expect(screen.getByText('longest: undefined')).toBeTruthy()
    expect(screen.getByText('scopes: []')).toBeTruthy()
  })

  it('is not found while tokens are switched off, without asking the API', async () => {
    tokensOn.current = false
    personalAccessTokens.mockClear()

    await expect(ProfileTokensPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(personalAccessTokens).not.toHaveBeenCalled()
  })
})
