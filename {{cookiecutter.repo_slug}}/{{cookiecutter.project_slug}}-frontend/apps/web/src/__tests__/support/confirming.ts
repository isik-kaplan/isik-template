import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect } from 'vitest'

/** Presses `button`, which asks `question` first, and says yes to what can't be taken back, as its colour says. */
export async function confirming(button: HTMLElement, question?: string) {
  await userEvent.click(button)
  const dialog = await screen.findByRole('dialog')
  if (question) expect(dialog.textContent).toContain(question)
  const yes = within(dialog).getAllByRole('button')[0]
  expect(yes.className).toContain('bg-destructive')
  await userEvent.click(yes)
}

/** Presses `button`, and says yes where it asks first. */
export async function pressing(button: HTMLElement) {
  await userEvent.click(button)
  const dialog = screen.queryByRole('dialog')
  if (dialog) await userEvent.click(within(dialog).getAllByRole('button')[0])
}
