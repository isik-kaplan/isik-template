import type React from 'react'

import { markdownHeadings } from '@/lib/markdownHeadings'
import { cn } from '@/lib/utils'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Markdown in the site's prose styling; urlTransform, when given, decides every link's and image's URL. Its second-
 *  and third-level headings carry the anchors markdownHeadings() names, so a contents list can link to them. */
export function Markdown({
  children,
  className,
  urlTransform,
}: {
  children: string
  className?: string
  urlTransform?: (url: string) => string
}) {
  // React-markdown draws the headings in document order, which is the order markdownHeadings() reads them in.
  const ids = markdownHeadings(children).map(({ id }) => id)
  const components = {
    h2: function Heading2({ children: text }: { children?: React.ReactNode }) {
      return (
        <h2 id={ids.shift()} className="scroll-mt-6">
          {text}
        </h2>
      )
    },
    h3: function Heading3({ children: text }: { children?: React.ReactNode }) {
      return (
        <h3 id={ids.shift()} className="scroll-mt-6">
          {text}
        </h3>
      )
    },
  }
  return (
    <div className={cn('prose max-w-none', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={urlTransform} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
