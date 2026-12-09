// @vitest-environment node
// Node's FormData, as a browser's: jsdom's is one Node's Request can't send as multipart.
import { Api } from '../client'
import { idempotencyKey } from '@isikk/core'
import { describe, expect, it, vi } from 'vitest'

describe('Api.uploadAttachment', () => {
  it('uploads a file as a form, into the libraries and for the field given, under its idempotency key', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    const file = new File(['png'], 'logo.png', { type: 'image/png' })
    await new Api('https://api.example.test', { baseFetch }).uploadAttachment(
      file,
      { libraries: ['legal', 'shared'], field: 'documents.DocumentText.body' },
      idempotencyKey('the-key')['Idempotency-Key']
    )
    const request = baseFetch.mock.calls[0][0] as Request
    const form = await request.formData()
    expect([request.method, request.url]).toEqual(['POST', 'https://api.example.test/v0/attachments/'])
    expect(request.headers.get('Idempotency-Key')).toBe('the-key')
    expect(form.getAll('libraries')).toEqual(['legal', 'shared'])
    expect(form.get('field')).toBe('documents.DocumentText.body')
    expect((form.get('file') as File).name).toBe('logo.png')
  })

  it('names and describes the file where asked, and leaves the field out where none is given', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    await new Api('https://api.example.test', { baseFetch }).uploadAttachment(
      new File(['png'], 'scan.png', { type: 'image/png' }),
      { libraries: ['shared'], name: 'Company logo.png', alt: 'The logo' },
      idempotencyKey('the-key')['Idempotency-Key']
    )
    const form = await (baseFetch.mock.calls[0][0] as Request).formData()
    expect(form.has('field')).toBe(false)
    expect([form.get('name'), form.get('alt')]).toEqual(['Company logo.png', 'The logo'])
  })
})
