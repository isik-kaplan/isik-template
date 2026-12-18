'use client'

import { Input } from '@/components/base/input'

/** The link to share, read-only and selected whole on focus so it copies in one go. */
export function JoinLinkUrl({ url, label }: { url: string; label: string }) {
  return (
    <Input
      readOnly
      aria-label={label}
      value={url}
      onFocus={(event) => event.currentTarget.select()}
      className="min-w-64"
    />
  )
}
