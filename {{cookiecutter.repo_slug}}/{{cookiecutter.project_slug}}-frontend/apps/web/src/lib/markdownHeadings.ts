export type Heading = { level: 2 | 3; text: string; id: string }

/** A heading's text as an anchor: lower case, accents dropped, anything else a single dash. Turkish ı has no accent
 *  to drop, so it is spelled as i. */
function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replaceAll('ı', 'i')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'section'
  )
}

/** The second- and third-level headings of Markdown as the API writes it, in order, each with an anchor of its
 *  own: a repeated heading gets -2, -3. Code blocks are skipped, so a `## ` inside one is not a heading. */
export function markdownHeadings(markdown: string): Heading[] {
  const seen = new Map<string, number>()
  const headings: Heading[] = []
  let fenced = false
  for (const line of markdown.split('\n')) {
    if (/^(```|~~~)/.test(line)) fenced = !fenced
    const match = fenced ? null : /^(#{2,3}) +(.+?) *#*$/.exec(line)
    if (!match) continue
    const text = match[2]
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`]/g, '')
      .replace(/\\(.)/g, '$1')
    const base = slug(text)
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    headings.push({ level: match[1].length as 2 | 3, text, id: count === 1 ? base : `${base}-${count}` })
  }
  return headings
}
