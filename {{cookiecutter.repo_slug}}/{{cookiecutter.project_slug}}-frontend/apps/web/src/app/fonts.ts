import { Geist, Newsreader } from 'next/font/google'

// Read by the Next compiler at build, not executed, so tests stand in for the module; excluded from coverage and
// mutation for that. Not preloaded: only the admin wears them, and every other page would fetch them for nothing.
export const geist = Geist({ variable: '--font-geist', subsets: ['latin'], preload: false })

export const newsreader = Newsreader({ variable: '--font-newsreader', subsets: ['latin'], preload: false })
