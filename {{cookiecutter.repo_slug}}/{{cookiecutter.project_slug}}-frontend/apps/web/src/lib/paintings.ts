import { PAINTINGS } from '@/config/paintings'
import { SEASON_NAMES, Season, type SeasonChoice } from '@/lib/paint/seasons'

/** Written by the browser and read by the server, so named in a file of neither. */
export const PAINTINGS_COOKIE_NAME = 'paintings'

/** What a person chose for the paintings on their pages. */
export type Paintings = { on: boolean; season: SeasonChoice; brush: boolean; wash: boolean }

/** Every season to pick from, any of them first. */
export const SEASON_CHOICES: readonly SeasonChoice[] = [Season.RANDOM, ...SEASON_NAMES]

/** The cookie's words, such as `off.dusk.brush`; one it doesn't know changes nothing. */
export function readPaintings(cookie: string | undefined): Paintings {
  const words = (cookie ?? '').split('.')
  return {
    on: !words.includes('off'),
    season: SEASON_CHOICES.find((season) => words.includes(season)) ?? PAINTINGS.season,
    brush: words.includes('brush'),
    wash: words.includes('wash'),
  }
}

export function writtenPaintings({ on, season, brush, wash }: Paintings): string {
  return [on ? 'on' : 'off', season, ...(brush ? ['brush'] : []), ...(wash ? ['wash'] : [])].join('.')
}
