import { useCallback, useEffect, useRef, useState } from 'react'

import { getApi } from '@/lib/api'
import { store, unlock } from '@/lib/purchases'
import { getAuthApi } from '@/lib/session'

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import type { Offer } from '@isikk/core/purchases'

type Subscription = components['schemas']['StoreSubscription']
type Said = 'bought' | 'restored' | 'nothing to restore' | 'failed' | null

/** What this person pays for, and buying, restoring or managing it. */
export function useMembership() {
  const [subscriptions, setSubscriptions] = useState<Subscription[] | undefined>()
  // The store's plans: undefined while it is asked, null when this build sells nothing.
  const [offers, setOffers] = useState<Offer[] | null | undefined>()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said>(null)
  const isMounted = useIsMounted()

  const load = useCallback(async () => {
    const { data } = await getApi().subscriptions()
    if (isMounted()) setSubscriptions(data?.results ?? [])
  }, [isMounted])

  useEffect(() => {
    load()
    getAuthApi()
      .session()
      .then(async ({ data }) => {
        const user = data?.data.user.id
        const found = user !== undefined && (await store.configure(String(user))) ? await store.offers() : null
        if (isMounted()) setOffers(found)
      })
  }, [isMounted, load])

  // One store call at a time. A ref, not state: a second tap lands before the buttons re-render disabled, and the
  // store refuses it as a failed purchase while the first is still going through.
  const going = useRef(false)

  async function act(ask: () => Promise<Said>) {
    if (going.current) return
    going.current = true
    setBusy(true)
    setSaid(null)
    const outcome = await ask()
    // Nothing here opens by feature: waiting for the backend to hold what was bought shows its subscription below.
    if (outcome === 'bought' || outcome === 'restored') await unlock(() => {})
    await load()
    going.current = false
    if (isMounted()) {
      setSaid(outcome)
      setBusy(false)
    }
  }

  const buy = (offer: Offer) =>
    act(async () => {
      const outcome = await store.buy(offer)
      if (outcome === 'cancelled') return null
      return outcome === 'bought' ? 'bought' : 'failed'
    })

  const restore = () => act(async () => ((await store.restore()).length > 0 ? 'restored' : 'nothing to restore'))

  return { buy, restore, subscriptions, offers, busy, said }
}
