'use client'

import type React from 'react'
import { createContext, useContext, useState } from 'react'

import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/base/dialog'

import { useRowSelection } from '@isikk/core/hooks'

type Selection = ReturnType<typeof useRowSelection<string>>

const SelectionContext = createContext<Selection | null>(null)

function useSelection(): Selection {
  const selection = useContext(SelectionContext)
  if (!selection) throw new Error('Inside a BulkSelection only.')
  return selection
}

/** The rows of one listing page that may be picked for a bulk action; a new page starts with none picked. */
export function BulkSelection({ ids, children }: { ids: string[]; children: React.ReactNode }) {
  const selection = useRowSelection(ids)
  return <SelectionContext.Provider value={selection}>{children}</SelectionContext.Provider>
}

const BOX = 'size-4 accent-primary'

/** The header's box: picks every row on the page, or none. */
export function SelectAllBox({ label }: { label: string }) {
  const { all, some, toggleAll } = useSelection()
  return (
    <input
      type="checkbox"
      aria-label={label}
      className={BOX}
      checked={all}
      ref={(box) => {
        if (box) box.indeterminate = some
      }}
      onChange={toggleAll}
    />
  )
}

/** One row's box. */
export function RowBox({ id, label }: { id: string; label: string }) {
  const { chosen, toggle } = useSelection()
  return (
    <input type="checkbox" aria-label={label} className={BOX} checked={chosen.has(id)} onChange={() => toggle(id)} />
  )
}

export type BulkAction = {
  label: string
  // Asked before it runs: the title and what it does.
  confirm: { title: string; description: string }
  destructive?: boolean
  /** Answers whether it was done: refused, the rows stay picked to try again. */
  run: (ids: string[]) => Promise<boolean>
}

/** What may be done to the picked rows, shown once any is picked, each confirmed first in a dialog naming how many. */
export function BulkActions({ count, actions }: { count: (picked: number) => string; actions: BulkAction[] }) {
  const { chosen, clear } = useSelection()
  const [asking, setAsking] = useState<BulkAction | null>(null)
  const [running, setRunning] = useState(false)
  if (chosen.size === 0) return null

  async function go(action: BulkAction) {
    setRunning(true)
    const done = await action.run([...chosen])
    setRunning(false)
    setAsking(null)
    if (done) clear()
  }

  return (
    <div role="toolbar" className="flex flex-wrap items-center gap-2 border-b border-sidebar-border px-4 py-2 text-sm">
      <span className="text-muted-foreground">{count(chosen.size)}</span>
      {actions.map((action) => (
        <Button
          key={action.label}
          size="sm"
          variant={action.destructive ? 'destructive' : 'outline'}
          onClick={() => setAsking(action)}
        >
          {action.label}
        </Button>
      ))}
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{asking?.confirm.title}</DialogTitle>
            <DialogDescription>{asking?.confirm.description}</DialogDescription>
          </DialogHeader>
          {/* Said by every action, so none is confirmed without knowing how many it reaches. */}
          <p className="text-sm font-medium">{count(chosen.size)}</p>
          <DialogFooter>
            <Button
              variant={asking?.destructive ? 'destructive' : 'default'}
              disabled={running}
              onClick={() => asking && go(asking)}
            >
              {asking?.label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
