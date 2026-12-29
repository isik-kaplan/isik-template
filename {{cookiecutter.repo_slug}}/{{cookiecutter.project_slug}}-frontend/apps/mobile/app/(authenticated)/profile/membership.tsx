import { Button, ErrorText, Heading, ListRow, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { soldElsewhere, store } from '@/lib/purchases'
import { useMembership } from '@/lib/useMembership'

/** What they subscribe to, as the store last told the backend, and the store's plans to buy or restore. */
export default function Membership() {
  const { t } = useTranslation()
  const { buy, restore, subscriptions, offers, busy, said } = useMembership()
  if (subscriptions === undefined || offers === undefined)
    return (
      <Screen testID="membership-loading" back>
        {null}
      </Screen>
    )

  const current = subscriptions[0]
  const elsewhere = current && soldElsewhere(current.store)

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
          {current && !elsewhere && (
            <Button testID="membership-manage" onPress={() => store.manage()} label={t('membershipManage')} />
          )}
          {elsewhere && <Text testID="membership-manage-elsewhere">{t(elsewhere)}</Text>}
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
