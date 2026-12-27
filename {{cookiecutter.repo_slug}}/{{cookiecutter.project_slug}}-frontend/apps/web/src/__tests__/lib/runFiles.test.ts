import { runFiles } from '@/lib/runFiles'

import { expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))
vi.mock('@/config/server', () => ({ serverConfig: () => ({ TLS: { TERMINATION: 'self' } }) }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'admin.example.test:8443', 'x-forwarded-proto': 'https' }),
}))

it("is on the API's own origin, port and all, from the admin", async () => {
  expect((await runFiles())('r1')).toBe('https://api.example.test:8443/v0/task-runs/r1/download/')
})
