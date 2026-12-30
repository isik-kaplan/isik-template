/** A language named in itself, as somebody who reads it looks for it: English, Türkçe. */
export function languageName(code: string): string {
  try {
    // String(), not "?? code": .of() only returns undefined with fallback: "none".
    return String(new Intl.DisplayNames([code], { type: 'language' }).of(code))
  } catch {
    // Not a language's code, as an old row of the activity log may hold.
    return code
  }
}
