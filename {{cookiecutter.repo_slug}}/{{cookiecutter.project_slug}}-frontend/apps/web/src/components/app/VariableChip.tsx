'use client'

import { createContext, useContext, useEffect, useState } from 'react'

import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/base/dialog'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import { Variable } from '@isikk/core/richtext/tiptap'
import { Extension } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Suggestion, type SuggestionProps } from '@tiptap/suggestion'
import { createPortal } from 'react-dom'

/** A variable a field declares, as the API gives it: its value, else where the value comes from. */
export type RichTextVariable = {
  name: string
  label: string
  snapshot: boolean
  value: unknown
  source: string | null
  frozen_at: string | null
}

// Two braces spelled apart: the project template would read a literal pair as its own.
const OPEN = '{' + '{'
const CLOSE = '}' + '}'

/** A variable's name as it reads in Markdown: between two pairs of braces. */
export function variableToken(name: string): string {
  return OPEN + name + CLOSE
}

/** How a variable reads in a document: its value, else its source, else its name in braces. */
export function variableShown(name: string, known: RichTextVariable | undefined): string {
  if (known?.value !== null && known?.value !== undefined) return String(known.value)
  return known?.source ?? variableToken(name)
}

export const VariablesContext = createContext<RichTextVariable[]>([])

function Chip({ node, selected }: NodeViewProps) {
  const variables = useContext(VariablesContext)
  const name = String(node.attrs.name)
  const known = variables.find((each) => each.name === name)
  return (
    <NodeViewWrapper
      as="span"
      data-variable={name}
      title={known?.label ?? name}
      className={
        selected
          ? 'mx-0.5 bg-primary/15 px-1 font-mono text-[0.85em] ring-1 ring-ring'
          : 'mx-0.5 bg-muted px-1 font-mono text-[0.85em]'
      }
    >
      {variableShown(name, known)}
    </NodeViewWrapper>
  )
}

/** The shared variable node, drawn as a chip showing its value. */
export const VariableChip = Variable.extend({
  addNodeView() {
    return ReactNodeViewRenderer(Chip)
  },
})

/** The variables whose label or name holds `query`, any case, in the order the field declares them. */
export function variablesMatching(variables: RichTextVariable[], query: string): RichTextVariable[] {
  const wanted = query.toLowerCase()
  return variables.filter(
    (each) => each.name.toLowerCase().includes(wanted) || each.label.toLowerCase().includes(wanted)
  )
}

export type Asking = SuggestionProps<RichTextVariable, RichTextVariable>

/** Typing two opening braces asks for a variable at the cursor: `listen` hears the asking start, change as more is
 *  typed, and end. Picking through it puts the variable in the braces' place. */
export function variableSuggestion(listen: (asking: Asking | null) => void) {
  return Extension.create({
    name: 'variableSuggestion',
    addProseMirrorPlugins() {
      return [
        Suggestion<RichTextVariable, RichTextVariable>({
          editor: this.editor,
          pluginKey: new PluginKey('variableSuggestion'),
          char: OPEN,
          // After a letter too: the two braces ask wherever they are typed.
          allowedPrefixes: null,
          command: ({ editor, range, props }) =>
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({ type: 'variable', attrs: { name: props.name } })
              .run(),
          render: () => ({ onStart: listen, onUpdate: listen, onExit: () => listen(null) }),
        }),
      ]
    },
  })
}

/** What the braces asked for, at the cursor: the variables matching what follows them. The arrows move through
 *  it, round at either end; Enter or Tab puts in the one marked, a click the one clicked. */
export function VariableSuggestions({ asking, variables }: { asking: Asking; variables: RichTextVariable[] }) {
  const { t } = useClientTranslation(['auth'])
  const [active, setActive] = useState(0)
  const items = variablesMatching(variables, asking.query)
  useEffect(() => {
    // Caught on the way down to the editor, so Enter picks rather than breaking the line.
    function keys(event: KeyboardEvent) {
      if (items.length === 0) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const step = event.key === 'ArrowDown' ? 1 : items.length - 1
        setActive((at) => (at + step) % items.length)
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        asking.command(items[active])
      } else return
      event.preventDefault()
      event.stopPropagation()
    }
    document.addEventListener('keydown', keys, true)
    return () => document.removeEventListener('keydown', keys, true)
  }, [asking, items, active])
  const at = asking.clientRect?.()
  const place = { left: at?.left ?? 0, top: (at?.bottom ?? 0) + 4 }
  // Drawn over everything, at the braces, wherever the editor sits.
  return createPortal(
    <ul
      role="listbox"
      aria-label={t('auth:richTextVariableTitle')}
      style={place}
      className="fixed z-50 flex max-h-64 w-72 flex-col overflow-y-auto border border-border bg-popover text-sm shadow-md"
    >
      {items.length === 0 ? (
        <li className="px-3 py-2 text-muted-foreground">{t('auth:richTextVariableNone')}</li>
      ) : (
        items.map((each, index) => (
          <li
            key={each.name}
            role="option"
            aria-selected={index === active}
            className={cn(
              'flex cursor-pointer items-center justify-between gap-4 px-3 py-2',
              index === active && 'bg-muted'
            )}
            // Before the editor loses focus, so the braces are still there to replace.
            onMouseDown={(event) => {
              event.preventDefault()
              asking.command(each)
            }}
          >
            <span className="font-medium">{each.label}</span>
            <span className="truncate font-mono text-xs text-muted-foreground">{variableShown(each.name, each)}</span>
          </li>
        ))
      )}
    </ul>,
    document.body
  )
}

// One click each, above the text; the rest through "All variables".
const PINNED = 8

/** The first variables as chips that put themselves in at the cursor, and the way to every one of them. */
export function VariableShelf({
  variables,
  onPick,
}: {
  variables: RichTextVariable[]
  onPick: (name: string) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const [open, setOpen] = useState(false)
  return (
    <div
      role="group"
      aria-label={t('auth:richTextVariables')}
      className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5"
    >
      {variables.slice(0, PINNED).map((each) => (
        <Button
          key={each.name}
          type="button"
          variant="outline"
          size="sm"
          title={variableShown(each.name, each)}
          onClick={() => onPick(each.name)}
        >
          {each.label}
        </Button>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t('auth:richTextAllVariables')}
      </Button>
      <VariablePicker variables={variables} open={open} onOpenChange={setOpen} onPick={onPick} />
    </div>
  )
}

/** Every variable a field may name, searchable: its label, name, whether it freezes, its value or source and when
 *  it froze. Picking one puts it in at the cursor. */
export function VariablePicker({
  variables,
  open,
  onOpenChange,
  onPick,
}: {
  variables: RichTextVariable[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (name: string) => void
}) {
  const { t, i18n } = useClientTranslation(['auth'])
  const [query, setQuery] = useState('')
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const shown = variablesMatching(variables, query)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:richTextVariableTitle')}</DialogTitle>
          <DialogDescription>{t('auth:richTextVariableHint')}</DialogDescription>
        </DialogHeader>
        <Input
          type="search"
          aria-label={t('auth:richTextVariableSearch')}
          placeholder={t('auth:richTextVariableSearch')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('auth:richTextVariableNone')}</p>
        ) : (
          <ul className="flex max-h-96 flex-col divide-y divide-border overflow-y-auto border border-border">
            {shown.map((each) => (
              <li key={each.name}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-col gap-1 px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    onPick(each.name)
                    onOpenChange(false)
                  }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{each.label}</span>
                    <Badge variant={each.snapshot ? 'secondary' : 'outline'}>
                      {each.snapshot ? t('auth:documentsVariableSnapshot') : t('auth:documentsVariableLive')}
                    </Badge>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">{variableToken(each.name)}</span>
                  <span className="break-all">{variableShown(each.name, each)}</span>
                  {each.frozen_at && (
                    <span className="text-xs text-muted-foreground">
                      {t('auth:documentsVariableFrozen', { when: when.format(new Date(each.frozen_at)) })}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
