'use client'

import { createContext, useContext } from 'react'

import { Braces } from 'lucide-react'

import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/base/dialog'

import { useClientTranslation } from '@/i18n/client'

import { Variable } from '@isikk/core/richtext/tiptap'
import { Extension, InputRule } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'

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

/** Typing two opening braces asks for a variable, through `onAsk`, instead of writing them. */
export function variableTrigger(onAsk: () => void) {
  return Extension.create({
    name: 'variableTrigger',
    addInputRules() {
      return [
        new InputRule({
          find: new RegExp('\\{\\{$'),
          handler: ({ range, chain }) => {
            chain().deleteRange(range).run()
            onAsk()
          },
        }),
      ]
    },
  })
}

/** Lists what a field may name, each with its value or source; picking one puts it in at the cursor. */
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
  const { t } = useClientTranslation(['auth'])
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t('auth:richTextVariable')}
        title={t('auth:richTextVariable')}
        onClick={() => onOpenChange(true)}
      >
        <Braces className="size-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('auth:richTextVariableTitle')}</DialogTitle>
            <DialogDescription>{t('auth:richTextVariableHint')}</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col divide-y divide-border border border-border">
            {variables.map((each) => (
              <li key={each.name}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    onPick(each.name)
                    onOpenChange(false)
                  }}
                >
                  <span className="font-medium">{each.label}</span>
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {variableShown(each.name, each)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
