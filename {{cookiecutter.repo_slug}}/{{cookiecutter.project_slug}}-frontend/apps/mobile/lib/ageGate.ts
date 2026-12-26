import { AGE_ROUTE, DUE_NOW, TOO_YOUNG_ROUTE, noteTurnedAway } from './age'
import { getApi } from './api'
import { authConfig } from './authConfig'
{%- if cookiecutter.offline != "excluded" %}
import { forgetCopy } from './offline'
{%- endif %}
import { forgetPush } from './push'
import { getAuthApi } from './session'
import { type StoreAnswer, storeSays } from './storeAge'
import { router } from 'expo-router'

export const CONFIRM_AGE_ROUTE = '/confirm-age'

/** Signs this phone out and takes it off the list for pushes, in the order that needs: forgetting is asked for
 *  while still signed in. */
export async function leaveThisPhone(): Promise<void> {
  await forgetPush().catch(() => undefined)
  await getAuthApi().logout()
{%- if cookiecutter.offline != "excluded" %}
  await forgetCopy().catch(() => undefined)
{%- endif %}
}

/** Shows where the store's answer leads, and whether it led anywhere. `replacing` once signed in: there is no
 *  screen to come back to then. */
export function led(answer: StoreAnswer, replacing: boolean): boolean {
  if (answer === 'too_young') router.replace(TOO_YOUNG_ROUTE)
  else if (answer === 'withdrawn') router.replace({ pathname: TOO_YOUNG_ROUTE, params: { why: 'withdrawn' } })
  else if (answer === 'confirm_first') (replacing ? router.replace : router.push)(CONFIRM_AGE_ROUTE)
  else return false
  return true
}

async function ask(): Promise<void> {
  const { data } = await authConfig()
  const account = data?.data.account
  if (!account?.store_age_check) return
  const answer = await storeSays(account.minimum_age, account.store_age_regions)
  if (answer === 'too_young') {
    // Only ever this, never an age: the server deletes a new account on it.
    await getApi().tooYoungByStore()
    await noteTurnedAway()
  }
  if (answer === 'too_young' || answer === 'withdrawn') await leaveThisPhone()
  led(answer, true)
}

let asking: Promise<void> | undefined

/** For somebody signed in, on every start: the question their account waits for, and what this phone's store says. */
export async function meetAge(user: { age_due?: string; store_age_check?: boolean }): Promise<void> {
  if (user.age_due === DUE_NOW) router.replace(AGE_ROUTE)
  if (!user.store_age_check) return
  // Two screens may start at once, and the store's own prompt must come up once.
  asking ??= ask().finally(() => {
    asking = undefined
  })
  await asking
}
