import { ScopeChecklist } from '@/components/app-applications/ScopeChecklist'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const SCOPES = [
  { name: 'a:read:x', label: 'Read x' },
  { name: 'b:write:x', label: 'Write x' },
  { name: 'c:delete:x', label: 'Delete x' },
]

describe('ScopeChecklist', () => {
  it('shows nothing when there is nothing to choose', () => {
    const { container } = render(<ScopeChecklist legend="Pick" scopes={[]} value={[]} onChange={vi.fn()} />)

    expect(container.innerHTML).toBe('')
  })

  it('words each scope and names it, ticking what is chosen', () => {
    render(<ScopeChecklist legend="Pick" scopes={SCOPES} value={['b:write:x']} onChange={vi.fn()} />)

    expect(screen.getByRole('group', { name: 'Pick' })).toBeTruthy()
    expect(screen.getByText('a:read:x')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: /Read x/ }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('checkbox', { name: /Write x/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('adds a ticked scope in name order', async () => {
    const onChange = vi.fn()
    render(<ScopeChecklist legend="Pick" scopes={SCOPES} value={['c:delete:x']} onChange={onChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: /Read x/ }))

    expect(onChange).toHaveBeenCalledWith(['a:read:x', 'c:delete:x'])
  })

  it('drops an unticked scope and keeps the others', async () => {
    const onChange = vi.fn()
    render(<ScopeChecklist legend="Pick" scopes={SCOPES} value={['a:read:x', 'b:write:x']} onChange={onChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: /Read x/ }))

    expect(onChange).toHaveBeenCalledWith(['b:write:x'])
  })

  it('groups scopes by what they are about, each area titled, a known one in words and any other by its name', () => {
    const scopes = [
      { name: 'users:manage:user', label: 'Manage people' },
      { name: 'users:grant:rights', label: 'Grant rights' },
      { name: 'features:grant:feature', label: 'Grant' },
      { name: 'reports:read:report', label: 'Read reports' },
      { name: 'openid', label: 'Sign in' },
    ]
    render(<ScopeChecklist legend="Pick" scopes={scopes} value={[]} onChange={vi.fn()} />)

    const people = screen.getByRole('group', { name: 'People' })
    expect(
      within(people)
        .getAllByRole('checkbox')
        .map((box) => box.closest('label')!.textContent)
    ).toEqual(['Manage peopleusers:manage:user', 'Grant rightsusers:grant:rights'])
    expect(within(screen.getByRole('group', { name: 'Features' })).getByRole('checkbox', { name: /Grant/ }))
    expect(within(screen.getByRole('group', { name: 'reports' })).getByRole('checkbox', { name: /Read reports/ }))
    expect(within(screen.getByRole('group', { name: 'Other' })).getByRole('checkbox', { name: /Sign in/ }))
  })

  it('titles every area the template knows in words', () => {
    const areas = ['attachments', 'documents', 'features', 'notifications', 'scheduling', 'users']
    const scopes = areas.map((area) => ({ name: `${area}:do:thing`, label: `Do ${area}` }))
    render(<ScopeChecklist legend="Pick" scopes={scopes} value={[]} onChange={vi.fn()} />)

    expect(
      screen
        .getAllByRole('group')
        .slice(1)
        .map((group) => group.querySelector('legend')!.textContent)
    ).toEqual(['Images', 'Legal documents', 'Features', 'Notifications', 'Scheduled tasks', 'People'])
  })

{%- if cookiecutter.invitations != "excluded" %}

  it('titles the invitations area in words', () => {
    const scopes = [
      { name: 'invitations:issue:invitation', label: 'Invite' },
      { name: 'users:manage:user', label: 'Manage people' },
    ]
    render(<ScopeChecklist legend="Pick" scopes={scopes} value={[]} onChange={vi.fn()} />)

    expect(within(screen.getByRole('group', { name: 'Invitations' })).getByRole('checkbox', { name: /Invite/ }))
  })
{%- endif %}

  it('titles no area when every scope is about the same thing', () => {
    render(<ScopeChecklist legend="Pick" scopes={SCOPES.slice(0, 1)} value={[]} onChange={vi.fn()} />)

    expect(screen.getAllByRole('group')).toHaveLength(1)
  })
})
