import { getAuthApi } from './session'

type Config = Awaited<ReturnType<ReturnType<typeof getAuthApi>['config']>>

let asking: Promise<Config> | undefined

/** What the server allows, asked once however many parts of a screen want it, and afresh for the next screen. */
export function authConfig(): Promise<Config> {
  asking ??= getAuthApi()
    .config()
    .finally(() => {
      asking = undefined
    })
  return asking
}
