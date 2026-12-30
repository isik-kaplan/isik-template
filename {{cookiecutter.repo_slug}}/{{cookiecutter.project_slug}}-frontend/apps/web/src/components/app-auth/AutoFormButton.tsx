'use client'

import { Button } from '@/components/base/button'

import { postForm } from '@/lib/postForm'

export type AutoFormButtonProps = React.ComponentProps<typeof Button> & {
  // An absolute URL on auth.<domain>, computed server-side by the caller: window.location is
  // wrong during this component's server render.
  action: string
  payload?: Record<string, string>
  csrfCookieName?: string
}

/** A button that submits a form of its own (see postForm). */
export function AutoFormButton({
  action,
  payload = {},
  csrfCookieName,
  children,
  onClick,
  ...buttonProps
}: AutoFormButtonProps) {
  return (
    <Button
      {...buttonProps}
      onClick={(event) => {
        void postForm(action, payload, csrfCookieName)
        onClick?.(event)
      }}
    >
      {children}
    </Button>
  )
}
