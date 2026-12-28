import { kind } from '@/components/app-admin/pages/resource'

import { maySeeFeatures } from '@/lib/access'

export const features = kind({
  one: async (api, name) => {
    const { data, response } = await api.declaredFeatures()
    return { data: data?.find((feature) => feature.name === name), response }
  },
  path: '/features',
  see: maySeeFeatures,
  named: (feature) => feature.label,
  words: (t) => ({ back: t('auth:featuresBack') }),
})
