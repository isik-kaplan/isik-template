import { ConfirmButton } from '@/components/app/ConfirmButton'
import { buttonVariants } from '@/components/base/button'

import { cn } from '@/lib/utils'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const ASKS = { label: 'Remove', title: 'Remove “Laptop”?', hint: "You can't sign in with it." }

describe('ConfirmButton', () => {
  it('does nothing until told to, then closes by itself', async () => {
    const act = vi.fn()
    render(<ConfirmButton {...ASKS} name="Remove Laptop" destructive onConfirm={act} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove Laptop' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove “Laptop”?' })
    expect(within(dialog).getByText("You can't sign in with it.")).toBeTruthy()
    expect(act).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(act).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('does nothing when closed instead', async () => {
    const act = vi.fn()
    render(<ConfirmButton {...ASKS} onConfirm={act} />)

    const button = screen.getByRole('button', { name: 'Remove' })
    expect(button.className).toBe(cn(buttonVariants({ variant: 'outline', size: 'sm' })))
    fireEvent.click(button)
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(act).not.toHaveBeenCalled()
  })

  it('stays open for as long as whoever renders it says so', async () => {
    const change = vi.fn()
    render(<ConfirmButton {...ASKS} open isRunning onOpenChange={change} onConfirm={() => {}} />)

    const dialog = await screen.findByRole('dialog')
    expect((within(dialog).getByRole('button', { name: 'Remove' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(change.mock.calls[0][0]).toBe(false)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
