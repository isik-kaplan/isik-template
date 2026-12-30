import { OneTimeSecret } from '@/components/app/OneTimeSecret'

import { hiddenSecret } from '@{{ cookiecutter.repo_slug }}/api'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

describe('OneTimeSecret', () => {
  it('copies what it shows, and says so', async () => {
    const user = userEvent.setup()
    render(<OneTimeSecret value="s3cret" label="Client secret" />)
    const box = screen.getByLabelText('Client secret')
    expect(box.textContent).toBe(hiddenSecret('s3cret'))
    expect(box.className).toContain('select-none')

    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('s3cret')
    expect(screen.getByRole('button', { name: 'Copied' }).querySelector('svg.lucide-check')).toBeTruthy()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('copies at a click on it, lighting up, and holds what stands beside its button', async () => {
    const user = userEvent.setup()
    render(
      <OneTimeSecret value="s3cret">
        <button>Done</button>
      </OneTimeSecret>
    )
    expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Copy', 'Show', 'Done'])
    expect(screen.getByText(hiddenSecret('s3cret')).className).toContain('border-muted-foreground')

    await user.click(screen.getByText(hiddenSecret('s3cret')))
    expect(await navigator.clipboard.readText()).toBe('s3cret')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy()
    expect(screen.getByText(hiddenSecret('s3cret')).className).toContain('bg-muted')
  })

  it('shows it when asked to, and hides it again', async () => {
    const user = userEvent.setup()
    render(<OneTimeSecret value="s3cret" />)
    expect(screen.getByRole('button', { name: 'Show' }).querySelector('svg.lucide-eye')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Show' }))
    expect(screen.getByText('s3cret').className).toContain('select-all')
    expect(screen.getByRole('button', { name: 'Hide' }).querySelector('svg.lucide-eye-off')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryByText('s3cret')).toBeNull()
  })

  it('says when it could not, and how to copy it then', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    render(<OneTimeSecret value="s3cret" />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't copy it. Select it and copy it yourself.")
    expect(screen.getByRole('button', { name: 'Copy' }).querySelector('svg.lucide-copy')).toBeTruthy()
    // To select it, they have to see it.
    expect(screen.getByText('s3cret')).toBeTruthy()
  })
})
