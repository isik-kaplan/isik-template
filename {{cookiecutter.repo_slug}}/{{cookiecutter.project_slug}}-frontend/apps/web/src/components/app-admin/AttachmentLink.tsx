import Link from 'next/link'

import { attachmentUrl } from '@/lib/attachmentUrls'
import { isImage } from '@/lib/attachments'

type Linked = { id: string; name: string; content_type: string }

/** A file in an admin table: its thumbnail, or a blank square, and its name, leading to its page. `files` is the
 *  origin the API serves files from. */
export function AttachmentLink({ attachment, files }: { attachment: Linked; files: string }) {
  return (
    <Link href={`/attachments/${attachment.id}`} className="flex items-center gap-3 hover:underline">
      {isImage(attachment.content_type) ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API, sized here.
        <img
          src={attachmentUrl(files, attachment.id)}
          alt=""
          className="size-9 shrink-0 border border-border object-cover"
        />
      ) : (
        <span className="size-9 shrink-0 border border-border bg-muted" aria-hidden="true" />
      )}
      <span className="font-medium">{attachment.name}</span>
    </Link>
  )
}
