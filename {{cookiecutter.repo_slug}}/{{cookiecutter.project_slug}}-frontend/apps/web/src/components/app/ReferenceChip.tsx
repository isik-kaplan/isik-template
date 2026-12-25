'use client'

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import type { MouseEvent } from 'react'

import { ChevronRight } from 'lucide-react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import type { ReferenceAsking } from '@isikk/core/richtext/picker'
import {
  type ReferenceAttrs,
  type ReferenceGroupState,
  type ReferenceSearch,
  type ReferenceSearchOptions,
  type ReferenceShowsState,
  type ResolvedReference,
  displayReference,
  referenceOptionId,
} from '@isikk/core/richtext/references'
import { Reference } from '@isikk/core/richtext/tiptap'
import type { Editor } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { createPortal } from 'react-dom'

/** What a rich text may name: where its editor searches, what the text's own show now, and one just put in. */
export type RichTextReferences = {
  find: Pick<ReferenceSearchOptions, 'kinds' | 'search' | 'target'>
  resolved: ResolvedReference[]
  onNamed: (reference: ResolvedReference) => void
}

export const ReferencesContext = createContext<ResolvedReference[]>([])

function Chip({ node, selected, editor }: NodeViewProps) {
  const { text, href } = displayReference(node.attrs as ReferenceAttrs, useContext(ReferencesContext))
  return (
    <NodeViewWrapper
      as="span"
      data-reference={node.attrs.kind}
      className={cn('mx-0.5 bg-muted px-1', selected && 'bg-primary/15 ring-1 ring-ring')}
    >
      {/* A link only to read: while writing, a click picks the chip. */}
      {href && !editor.isEditable ? (
        <a href={href} target="_blank" rel="noreferrer">
          {text}
        </a>
      ) : (
        text
      )}
    </NodeViewWrapper>
  )
}

/** The shared reference node, drawn as a chip showing what it names. */
export const ReferenceChip = Reference.extend({
  addNodeView() {
    return ReactNodeViewRenderer(Chip)
  },
})

const OPTION = 'flex cursor-pointer items-center justify-between gap-4 px-3 py-2'

/** The ways to show the option the writer opened. */
function Shows({ shows, asking }: { shows: ReferenceShowsState; asking: ReferenceAsking }) {
  const { t } = useClientTranslation(['auth'])
  return (
    <ul role="group" aria-label={t('auth:richTextReferenceShows')} className="border-l-2 border-border pl-2">
      {shows.items.map((show, index) => (
        <li
          key={show.key}
          id={referenceOptionId(shows.kind, shows.id, show.key)}
          role="option"
          aria-selected={index === shows.active}
          className={cn(OPTION, index === shows.active && 'bg-muted')}
          onMouseDown={(event) => {
            event.preventDefault()
            asking.insert({ kind: shows.kind, id: shows.id, show: show.key })
          }}
        >
          <span>{show.label}</span>
          <span className="truncate text-xs text-muted-foreground">{show.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** One kind's results, with its next page, and a retry in place of what couldn't be fetched. */
function Group({
  group,
  asking,
  search,
  active,
  shows,
}: {
  group: ReferenceGroupState
  asking: ReferenceAsking
  search: ReferenceSearch
  active: string | null
  shows: ReferenceShowsState | null
}) {
  const { t } = useClientTranslation(['auth'])
  // Before the editor loses focus, so what was typed is still there to replace.
  const pressed = (act: () => void) => (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    act()
  }
  return (
    <ul role="group" aria-label={group.label}>
      <li role="presentation" className="px-3 pt-2 text-xs text-muted-foreground">
        {group.label}
      </li>
      {group.results.map((option) => {
        const target = { kind: group.kind, id: option.id }
        const id = referenceOptionId(group.kind, option.id)
        const opened = shows?.kind === group.kind && shows.id === option.id ? shows : null
        return (
          <li key={option.id} role="presentation">
            <div
              id={id}
              role="option"
              aria-selected={id === active}
              className={cn(OPTION, id === active && 'bg-muted')}
              // Not on entering: a list opening under a pointer at rest would move the mark.
              onMouseMove={() => search.activate(target)}
              onMouseDown={pressed(() => asking.insert(target))}
            >
              <span className="font-medium">{option.text}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {option.hint}
                {group.shows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    tabIndex={-1}
                    aria-label={t('auth:richTextReferenceShowsOf', { name: option.text })}
                    onMouseDown={pressed(() => {
                      search.activate(target)
                      search.openShows()
                    })}
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                )}
              </span>
            </div>
            {opened && <Shows shows={opened} asking={asking} />}
          </li>
        )
      })}
      {group.status === 'ready' && group.results.length === 0 && (
        <li role="presentation" className="px-3 py-2 text-muted-foreground">
          {t('auth:richTextReferenceNone')}
        </li>
      )}
      {group.status === 'failed' && (
        <li role="presentation" className="flex items-center justify-between gap-2 px-3 py-2">
          {t('auth:richTextReferenceFailed')}
          <Button type="button" variant="outline" size="sm" onMouseDown={pressed(() => search.retry(group.kind))}>
            {t('auth:richTextReferenceRetry')}
          </Button>
        </li>
      )}
      {group.status === 'ready' && group.next && (
        <li role="presentation" className="px-3 py-2">
          <Button type="button" variant="ghost" size="sm" onMouseDown={pressed(() => search.loadMore(group.kind))}>
            {t('auth:richTextReferenceMore')}
          </Button>
        </li>
      )}
    </ul>
  )
}

/** What a mention asked for, at the cursor: each kind's rows matching what was typed after it. The keys are the
 *  editor's (isikk's ReferencePicker); a press puts in the one pressed, and one anywhere else closes it. */
export function ReferenceSuggestions({
  asking,
  search,
  editor,
}: {
  asking: ReferenceAsking
  search: ReferenceSearch
  editor: Editor
}) {
  const { t } = useClientTranslation(['auth'])
  const state = useSyncExternalStore(search.subscribe, search.getState, search.getState)
  useEffect(() => {
    const elsewhere = () => asking.dismiss()
    document.addEventListener('mousedown', elsewhere)
    return () => document.removeEventListener('mousedown', elsewhere)
  }, [asking])
  // Focus stays in the text, so the text says which option the keys are on.
  useEffect(() => {
    const text = editor.view.dom
    if (state.activeId) text.setAttribute('aria-activedescendant', state.activeId)
    return () => text.removeAttribute('aria-activedescendant')
  }, [editor, state.activeId])
  const at = asking.clientRect()
  const place = { left: at.left, top: at.bottom + 4 }
  return createPortal(
    <div
      role="listbox"
      aria-label={t('auth:richTextReferenceTitle')}
      style={place}
      className="fixed z-50 max-h-64 w-80 overflow-y-auto border border-border bg-popover text-sm shadow-md"
      onMouseDown={(event) => event.nativeEvent.stopImmediatePropagation()}
    >
      {state.groups.map((group) => (
        <Group
          key={group.kind}
          group={group}
          asking={asking}
          search={search}
          active={state.activeId}
          shows={state.shows}
        />
      ))}
    </div>,
    document.body
  )
}
