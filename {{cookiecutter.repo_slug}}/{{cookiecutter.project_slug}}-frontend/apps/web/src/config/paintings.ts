import { Season, type SeasonChoice } from '@/lib/paint/seasons'

/** Whether the profile and the admin are painted on at all, and the season they start in: one of them, or any, each page
 *  its own. Each person may turn it off or pick another. */
export const PAINTINGS: { on: boolean; season: SeasonChoice } = { on: true, season: Season.RANDOM }
