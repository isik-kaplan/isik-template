import type React from 'react'

import { Tree, TreeType } from '@/components/app/Tree'

import { cn } from '@/lib/utils'

/** What a place with nothing in it says, under a finished tree: nothing is loading, so nothing looks like it is. */
export function EmptyState({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-10', className)}>
      <Tree treeType={TreeType.RANDOM} className="h-40 w-40" />
      <p className="max-w-prose text-center text-sm text-muted-foreground">{children}</p>
    </div>
  )
}
