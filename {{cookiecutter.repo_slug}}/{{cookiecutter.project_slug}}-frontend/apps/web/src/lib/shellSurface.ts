/** The app's pages in the dashboard shell - the profile and what hangs off it - which wear the admin's look. */
export const SHELL_ROOTS = ['/profile', '/applications', '/webhooks'] as const

/** Whether a path is one of the shell's roots or under one: /profilex is not. */
export function inTheShell(pathname: string): boolean {
  return SHELL_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`))
}

/** Whether a path wears the admin's look: the shell, and the legal pages, which are read outside it. */
export function wearsTheShellsLook(pathname: string): boolean {
  return inTheShell(pathname) || pathname.startsWith('/docs/')
}
