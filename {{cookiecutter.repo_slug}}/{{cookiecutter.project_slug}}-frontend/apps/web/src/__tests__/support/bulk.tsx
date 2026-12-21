import type React from 'react'

import { BulkSelection, RowBox } from '@/components/app/BulkSelection'

import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'

/** Every request answered alike; the mock keeps what was sent. */
export function answering(status: number, body: string | null = '[]') {
  const fetchMock = vi.fn(async (_request: RequestInfo | URL) => new Response(body, { status }))
  globalThis.fetch = fetchMock
  return fetchMock
}

/** `actions` over two rows, `a` and `b`, both picked. */
export function picked(actions: React.ReactNode, ids = ['a', 'b']) {
  render(
    <BulkSelection ids={ids}>
      {actions}
      {ids.map((id) => (
        <RowBox key={id} id={id} label={`Pick ${id}`} />
      ))}
    </BulkSelection>
  )
  for (const id of ids) fireEvent.click(screen.getByRole('checkbox', { name: `Pick ${id}` }))
}

/** Opens the action named `name` and confirms it in its dialog. */
export async function confirm(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!)
}

/** The method and path of every request sent, in order. */
export function sentTo(fetchMock: ReturnType<typeof answering>) {
  return fetchMock.mock.calls.map(([request]) => {
    const sent = request as Request
    return `${sent.method} ${new URL(sent.url).pathname}`
  })
}
