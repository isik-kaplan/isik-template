import { GoBack } from '@/components/app/GoBack'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

const router = vi.hoisted(() => ({ back: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

afterEach(() => vi.restoreAllMocks())

it('goes to the page before, and home from a tab that has none', async () => {
  const pages = vi.spyOn(window.history, 'length', 'get').mockReturnValue(1)
  render(<GoBack>Go back</GoBack>)
  const button = screen.getByRole('button', { name: 'Go back' })

  await userEvent.click(button)
  expect([router.push.mock.calls, router.back.mock.calls]).toEqual([[['/']], []])

  pages.mockReturnValue(2)
  await userEvent.click(button)
  expect([router.push.mock.calls.length, router.back.mock.calls.length]).toEqual([1, 1])
})
