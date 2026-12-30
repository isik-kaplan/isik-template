import { IssuedSecret } from '@/components/app-applications/IssuedSecret'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

describe('IssuedSecret', () => {
  it('shows the client id and the secret, saying it is shown once', async () => {
    render(<IssuedSecret clientId="the-client" secret="the-secret" />)

    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText('Copy the client secret now')).toBeTruthy()
    expect(screen.getByText(/shown this once/)).toBeTruthy()
    expect(screen.getByText('Client ID').nextElementSibling?.textContent).toBe('the-client')
    await userEvent.click(screen.getByRole('button', { name: 'Show' }))
    expect(screen.getByText('Client secret').nextElementSibling?.querySelector('code')?.textContent).toBe('the-secret')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
  })
})
