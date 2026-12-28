/** The last second of a day picked, in the picker's own time; nothing picked is no end. */
export const endOfDay = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null)
