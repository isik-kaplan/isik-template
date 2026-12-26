'use client'

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import type { MouseEvent } from 'react'

import { Check, ChevronRight, ListFilter } from 'lucide-react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import type { ReferenceAsking } from '@isikk/core/richtext/picker'
import {
  type ReferenceAttrs,
  type ReferenceFilter,
  type ReferenceFilterItem,
  type ReferenceGroupState,
  type ReferenceSearch,
  type ReferenceSearchOptions,
  type ReferenceSearchState,
  type ReferenceShowsState,
  type ResolvedReference,
  displayReference,
  referenceFilterId,
  referenceOptionId,
} from '@isikk/core/richtext/references'
import { Reference } from '@isikk/core/richtext/tiptap'
import type { Editor } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { createPortal } from 'react-dom'

/** What a rich text may name: where its editor searches, what the text's own show now, and one just put in. */
export type RichTextReferences = {
  find: Pick<ReferenceSearchOptions, 'kinds' | 'search' | 'target' | 'typed' | 'typedLimit'>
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

// Before the editor loses focus, so what was typed is still there to replace.
const pressed = (act: () => void) => (event: MouseEvent) => {
  event.preventDefault()
  event.stopPropagation()
  act()
}

const filterInputId = ({ kind, name }: { kind: string; name: string }) =>
  `${referenceFilterId({ kind, name, value: null })}:input`

/** Goes to the field of a filter that takes typing, once the keys chose it. */
export const focusReferenceFilter = (filter: { kind: string; name: string }) =>
  document.getElementById(filterInputId(filter))!.focus()

// One that picks a row comes without choices, and nobody types a row's id.
const settable = ({ type, choices }: ReferenceFilter) => type !== 'choice' || Boolean(choices?.length)

/** One filter of a kind: its values to turn on and off, or a field where it takes any. */
function Filter({
  group,
  filter,
  items,
  active,
  search,
  editor,
}: {
  group: ReferenceGroupState
  filter: ReferenceFilter
  items: ReferenceFilterItem[]
  active: string | null
  search: ReferenceSearch
  editor: Editor
}) {
  const { t } = useClientTranslation(['auth'])
  const { kind } = group
  const { name } = filter
  const label = `${group.label}: ${filter.label}`
  const on = group.values[name] ?? []
  const words = { true: t('auth:richTextReferenceFilterYes'), false: t('auth:richTextReferenceFilterNo') }
  return (
    <ul role="group" aria-label={label}>
      <li role="presentation" className="px-3 pt-2 text-xs text-muted-foreground">
        {label}
      </li>
      {items.map((item) => {
        const { value } = item
        const id = referenceFilterId(item)
        const marked = id === active && 'bg-muted'
        if (value === null)
          return (
            <li key="input" role="presentation" className={cn('flex items-center gap-3 px-3 py-2', marked)}>
              <span
                id={id}
                role="option"
                aria-selected={id === active}
                // Its field is taller, and has to come into view with it.
                className="scroll-my-3"
                onMouseDown={pressed(() => focusReferenceFilter(item))}
              >
                {t('auth:richTextReferenceFilterValue')}
              </span>
              <Input
                id={filterInputId(item)}
                aria-label={label}
                autoComplete="off"
                tabIndex={-1}
                className="h-8"
                value={on[0] ?? ''}
                onChange={({ target }) => search.setFilter(kind, name, target.value ? [target.value] : [])}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return
                  event.preventDefault()
                  event.stopPropagation()
                  editor.view.focus()
                }}
              />
            </li>
          )
        const chosen = on.includes(value)
        return (
          <li
            key={value}
            id={id}
            role="option"
            aria-selected={id === active}
            aria-checked={chosen}
            className={cn(OPTION, marked)}
            onMouseDown={pressed(() => search.toggleFilter(item))}
          >
            {item.label ?? words[value as 'true' | 'false']}
            {chosen && <Check className="size-3.5" aria-hidden="true" />}
          </li>
        )
      })}
    </ul>
  )
}

/** What narrows the results, for the kinds that can be: a button saying how much is on, and the filters once open. */
function Filters({ state, search, editor }: { state: ReferenceSearchState; search: ReferenceSearch; editor: Editor }) {
  const { t } = useClientTranslation(['auth'])
  const offered = state.groups.flatMap((group) => group.filters.filter(settable).map((filter) => ({ group, filter })))
  if (offered.length === 0) return null
  const { filters } = state
  const number = state.groups.flatMap(({ values }) => Object.values(values).flat()).length
  return (
    <div role="presentation" className="border-b border-border">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        tabIndex={-1}
        aria-expanded={filters !== null}
        aria-keyshortcuts="Alt+ArrowDown"
        className="w-full justify-start"
        onMouseDown={pressed(() => search.closeFilters() || search.openFilters())}
      >
        <ListFilter className="size-3.5" aria-hidden="true" />
        {number > 0 ? t('auth:richTextReferenceFiltersOn', { number }) : t('auth:richTextReferenceFilters')}
        <kbd aria-hidden="true" className="ml-auto text-xs text-muted-foreground">
          Alt ↓
        </kbd>
      </Button>
      {filters &&
        offered.map(({ group, filter }) => (
          <Filter
            key={referenceFilterId({ kind: group.kind, name: filter.name, value: null })}
            group={group}
            filter={filter}
            items={filters.items.filter(({ kind, name }) => kind === group.kind && name === filter.name)}
            active={state.activeId}
            search={search}
            editor={editor}
          />
        ))}
    </div>
  )
}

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
    if (state.activeId) {
      text.setAttribute('aria-activedescendant', state.activeId)
      document.getElementById(state.activeId)!.scrollIntoView({ block: 'nearest' })
    }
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
      <Filters state={state} search={search} editor={editor} />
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
