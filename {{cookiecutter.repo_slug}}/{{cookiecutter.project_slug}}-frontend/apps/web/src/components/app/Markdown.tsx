import { Card, CardContent } from '@/components/base/card'

import { cn } from '@/lib/utils'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Markdown in a styled card; urlTransform, when given, decides every link's and image's URL. */
export function Markdown({
  children,
  className,
  urlTransform,
}: {
  children: string
  className?: string
  urlTransform?: (url: string) => string
}) {
  return (
    <Card className={cn('prose dark:prose-invert max-w-none', className)}>
      <CardContent>
        <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={urlTransform}>
          {children}
        </ReactMarkdown>
      </CardContent>
    </Card>
  )
}
