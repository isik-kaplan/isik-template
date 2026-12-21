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

type Selection = {
  ids: string[]
  chosen: Set<string>
  toggle: (id: string) => void
  toggleAll: () => void
  clear: () => void
}

const SelectionContext = createContext<Selection | null>(null)

function useSelection(): Selection {
  const selection = useContext(SelectionContext)
  if (!selection) throw new Error('Inside a BulkSelection only.')
  return selection
}

/** The rows of one listing page that may be picked for a bulk action; a new page starts with none picked. */
export function BulkSelection({ ids, children }: { ids: string[]; children: React.ReactNode }) {
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  // Rows gone from the page - acted on, or filtered away - are no longer picked.
  const picked = new Set(ids.filter((id) => chosen.has(id)))
  const selection: Selection = {
    ids,
    chosen: picked,
    toggle: (id) => {
      const next = new Set(picked)
      if (!next.delete(id)) next.add(id)
      setChosen(next)
    },
    toggleAll: () => setChosen(picked.size === ids.length ? new Set() : new Set(ids)),
    clear: () => setChosen(new Set()),
  }
  return <SelectionContext.Provider value={selection}>{children}</SelectionContext.Provider>
}

const BOX = 'size-4 accent-primary'

/** The header's box: picks every row on the page, or none. */
export function SelectAllBox({ label }: { label: string }) {
  const { ids, chosen, toggleAll } = useSelection()
  return (
    <input
      type="checkbox"
      aria-label={label}
      className={BOX}
      checked={ids.length > 0 && chosen.size === ids.length}
      ref={(box) => {
        if (box) box.indeterminate = chosen.size > 0 && chosen.size < ids.length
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
  run: (ids: string[]) => Promise<unknown>
}

/** What may be done to the picked rows, shown once any is picked, each confirmed first in a dialog naming how many. */
export function BulkActions({ count, actions }: { count: (picked: number) => string; actions: BulkAction[] }) {
  const { chosen, clear } = useSelection()
  const [asking, setAsking] = useState<BulkAction | null>(null)
  const [running, setRunning] = useState(false)
  if (chosen.size === 0) return null

  async function go(action: BulkAction) {
    setRunning(true)
    await action.run([...chosen])
    setRunning(false)
    setAsking(null)
    clear()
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
