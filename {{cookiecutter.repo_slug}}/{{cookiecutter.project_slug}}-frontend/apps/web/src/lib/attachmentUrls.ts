import { defaultUrlTransform } from 'react-markdown'

const ATTACHMENT = 'attachment:'

/** Where the API serves an attachment's bytes, by its id. */
export function attachmentUrl(apiOrigin: string, id: string): string {
  return `${apiOrigin}/v0/attachments/${encodeURIComponent(id)}/file/`
}

/** A Markdown link's URL as served: the backend writes an image of an attachment as attachment:<id>. */
export function richTextUrls(apiOrigin: string): (url: string) => string {
  return (url) =>
    url.startsWith(ATTACHMENT) ? attachmentUrl(apiOrigin, url.slice(ATTACHMENT.length)) : defaultUrlTransform(url)
}
