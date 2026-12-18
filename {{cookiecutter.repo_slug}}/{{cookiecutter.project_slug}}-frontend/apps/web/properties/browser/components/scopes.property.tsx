import { ScopeChecklist } from '@/components/app-applications/ScopeChecklist'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// Known areas and made-up ones, and names with no area at all, as applications' scopes can be.
const AREA = fc.constantFrom('users', 'invitations', 'reports', '')
const SCOPES = fc.uniqueArray(
  fc.record({ area: AREA, action: fc.stringMatching(/^[a-z]{1,6}$/) }).map(({ area, action }) => ({
    name: area ? `${area}:${action}:thing` : action,
    label: `Do ${area || 'plain'} ${action}`,
  })),
  { selector: (scope) => scope.name, minLength: 1, maxLength: 8 }
)
const TITLE: Record<string, string> = { users: 'People', invitations: 'Invitations', reports: 'reports', '': 'Other' }

describe('the scope checklist', () => {
  test.prop([SCOPES], {
    // One area alone, and every kind together, pinned: each is one draw in many.
    examples: [
      [[{ name: 'users:manage:thing', label: 'Do users manage' }]],
      [
        [
          { name: 'users:a:thing', label: 'Do users a' },
          { name: 'invitations:a:thing', label: 'Do invitations a' },
          { name: 'reports:a:thing', label: 'Do reports a' },
          { name: 'a', label: 'Do plain a' },
        ],
      ],
    ],
  })('lists every scope once, under its area once there is more than one', (scopes) => {
    freshDom()
    render(<ScopeChecklist legend="Pick" scopes={scopes} value={[]} onChange={vi.fn()} />)

    const areas = [...new Set(scopes.map((scope) => (scope.name.includes(':') ? scope.name.split(':')[0] : '')))]
    expect(screen.getAllByRole('checkbox')).toHaveLength(scopes.length)
    expect(screen.getAllByRole('group')).toHaveLength(areas.length > 1 ? areas.length + 1 : 1)
    if (areas.length > 1)
      for (const scope of scopes) {
        const area = scope.name.includes(':') ? scope.name.split(':')[0] : ''
        expect(
          within(screen.getByRole('group', { name: TITLE[area] })).getByRole('checkbox', {
            name: new RegExp(`^${scope.label}\\s*${scope.name}$`),
          })
        )
      }
  })
})
