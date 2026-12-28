import { resource } from '@/components/app-admin/pages/resource'

import { mayReviewApplications } from '@/lib/access'

export const applicationReviews = resource({
  list: 'oauthApplicationReviews',
  one: (api, id) => api.oauthApplicationReview(Number(id)),
  path: '/app-approvals',
  see: mayReviewApplications,
  named: (application) => application.name,
  words: (t) => ({
    title: t('auth:applicationReviewsTitle'),
    hint: t('auth:applicationReviewsHint'),
    empty: t('auth:applicationReviewsEmpty'),
    noMatches: t('auth:applicationReviewsNoMatches'),
    search: t('auth:applicationsSearchPlaceholder'),
    back: t('auth:applicationReviewsBack'),
  }),
})
