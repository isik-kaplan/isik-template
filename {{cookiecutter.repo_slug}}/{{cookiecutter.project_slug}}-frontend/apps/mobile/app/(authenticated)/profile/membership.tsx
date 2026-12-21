import { useCallback, useEffect, useRef, useState } from 'react'

import { Button, ErrorText, Heading, ListRow, Screen, Text } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { store, unlock } from '@/lib/purchases'
import { getAuthApi } from '@/lib/session'

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import type { Offer } from '@isikk/core/purchases'

type Subscription = components['schemas']['StoreSubscription']
type Said = 'bought' | 'restored' | 'nothing to restore' | 'failed' | null

/** What they subscribe to, as the store last told the backend, and the store's plans to buy or restore. */
export default function Membership() {
  const { t } = useTranslation()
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

  if (subscriptions === undefined || offers === undefined)
    return (
      <Screen testID="membership-loading" back>
        {null}
      </Screen>
    )

  const current = subscriptions[0]
  return (
    <Screen testID="membership" back>
      <Heading testID="membership-heading">{t('membershipHeading')}</Heading>
      {current ? (
        <ListRow testID="membership-current">
          <Text testID="membership-current-what">
            {current.in_trial ? t('membershipTrial') : t('membershipSubscribed', { product: current.product })}
          </Text>
          {current.expires_at && (
            <Text testID="membership-current-until">
              {t(current.renews ? 'membershipRenews' : 'membershipEnds', {
                on: new Date(current.expires_at).toLocaleDateString(),
              })}
            </Text>
          )}
          {current.billing_issue && (
            <ErrorText testID="membership-billing-issue">{t('membershipBillingIssue')}</ErrorText>
          )}
        </ListRow>
      ) : (
        <Text testID="membership-none">{t('membershipNone')}</Text>
      )}
      {offers === null ? (
        <Text testID="membership-not-sold">{t('membershipNotSold')}</Text>
      ) : (
        <>
          {!current &&
            offers.map((offer) => (
              <Button
                key={offer.period}
                testID={`membership-buy-${offer.period}`}
                disabled={busy}
                onPress={() => buy(offer)}
                label={t(offer.period === 'yearly' ? 'membershipBuyYearly' : 'membershipBuyMonthly', {
                  price: offer.price,
                })}
              />
            ))}
          <Button testID="membership-restore" disabled={busy} onPress={restore} label={t('membershipRestore')} />
          {current && (
            <Button testID="membership-manage" onPress={() => store.manage()} label={t('membershipManage')} />
          )}
        </>
      )}
      {said === 'failed' ? (
        <ErrorText testID="membership-failed">{t('membershipFailed')}</ErrorText>
      ) : (
        said && <Text testID="membership-said">{t(SAID[said])}</Text>
      )}
    </Screen>
  )
}

const SAID = {
  bought: 'membershipBought',
  restored: 'membershipRestored',
  'nothing to restore': 'membershipNothingToRestore',
} as const
