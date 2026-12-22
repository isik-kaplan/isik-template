import { ScheduledTaskAbout } from '@/components/app-admin/ScheduledTaskAbout'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

type Task = Parameters<typeof ScheduledTaskAbout>[0]['task']

const task = (title: string | null, description: string | null, lastError: string | null = null) =>
  ({ name: 'users.tasks.clear_expired_tokens', title, description, last_error: lastError }) as unknown as Task

describe('ScheduledTaskAbout', () => {
  it('shows the title alone, and opens what the task does and the name it runs as', async () => {
    render(<ScheduledTaskAbout task={task('Clear expired tokens', 'Deletes expired tokens.')} />)

    expect(screen.queryByText('Deletes expired tokens.')).toBeNull()
    expect(screen.queryByText('users.tasks.clear_expired_tokens')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Clear expired tokens' }))

    const dialog = await screen.findByRole('dialog', { name: 'Clear expired tokens' })
    expect(dialog.textContent).toContain('Deletes expired tokens.')
    expect(screen.getByText('Runs as').nextElementSibling?.textContent).toBe('users.tasks.clear_expired_tokens')
    expect(screen.getByRole('link', { name: 'Its page and history' }).getAttribute('href')).toBe(
      '/scheduled-tasks/users.tasks.clear_expired_tokens'
    )
  })

  it('opens on the name for a task with a description but no title', async () => {
    render(<ScheduledTaskAbout task={task(null, 'Deletes expired tokens.')} />)
    await userEvent.click(screen.getByRole('button', { name: 'users.tasks.clear_expired_tokens' }))
    expect((await screen.findByRole('dialog')).textContent).toContain('Deletes expired tokens.')
  })

  it('opens nothing for a task that says nothing more than its name, which links to its page', () => {
    render(<ScheduledTaskAbout task={task(null, null)} />)

    expect(screen.queryByRole('button')).toBeNull()
    const link = screen.getByRole('link', { name: 'users.tasks.clear_expired_tokens' })
    expect(link.getAttribute('href')).toBe('/scheduled-tasks/users.tasks.clear_expired_tokens')
    expect(link.className).toContain('font-medium')
  })

  it('leaves out the description for a titled task without one', async () => {
    render(<ScheduledTaskAbout task={task('Clear expired tokens', null)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear expired tokens' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.querySelectorAll('p')).toHaveLength(0)
  })

  it('shows the error the last run ended in, and opens on it even for a task that says nothing else', async () => {
    render(<ScheduledTaskAbout task={task(null, null, 'OperationalError: connection refused')} />)

    await userEvent.click(screen.getByRole('button', { name: 'users.tasks.clear_expired_tokens' }))

    const error = (await screen.findByText('Last error')).nextElementSibling!
    expect(error.textContent).toBe('OperationalError: connection refused')
    expect(error.querySelector('pre')!.className).toContain('font-mono')
  })
})
