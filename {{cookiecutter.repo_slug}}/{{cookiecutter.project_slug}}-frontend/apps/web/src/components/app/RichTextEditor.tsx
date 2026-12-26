'use client'

import { useState } from 'react'
import type React from 'react'

import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  type LucideIcon,
  Quote,
  SquareCode,
} from 'lucide-react'

import { type FindLibraryImages, LibraryPicker } from '@/components/app/LibraryPicker'
import {
  ReferenceChip,
  ReferenceSuggestions,
  ReferencesContext,
  type RichTextReferences,
  focusReferenceFilter,
} from '@/components/app/ReferenceChip'
import {
  type Asking,
  type RichTextVariable,
  VariableChip,
  VariableShelf,
  VariableSuggestions,
  VariablesContext,
  variableSuggestion,
} from '@/components/app/VariableChip'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { richTextExtensions } from '@/lib/richTextExtensions'
import { cn } from '@/lib/utils'

import { type ReferenceAsking, ReferencePicker } from '@isikk/core/richtext/picker'
import { createReferenceSearch } from '@isikk/core/richtext/references'
import type { Editor, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'

type Tool = {
  name: string
  label: string
  icon: LucideIcon
  run: (editor: Editor) => void
  active: (editor: Editor) => boolean
}

function tool(
  name: string,
  label: string,
  icon: LucideIcon,
  run: (editor: Editor) => void,
  active: (editor: Editor) => boolean = (editor) => editor.isActive(name)
): Tool {
  return { name, label, icon, run, active }
}

/**
 * A rich text document on a page of its own, in the schema the backend checks (lib/richTextExtensions.ts): a
 * toolbar along its top, `actions` along its foot. With `uploadImage`, the toolbar stores an image and puts it in at
 * the cursor: `uploadImage` answers the attachment's id and URL. Read only, it is the page alone.
 */
export function RichTextEditor({
  content,
  onChange,
  uploadImage,
  pickImage,
  editable = true,
  label,
  actions,
  className,
  variables,
  references,
  onReady = () => {},
}: {
  content: JSONContent
  onChange?: (doc: JSONContent) => void
  uploadImage?: (file: File) => Promise<{ id: string; url: string } | null>
  // Finds images already in the libraries this field may show; without it, there's no "From library".
  pickImage?: FindLibraryImages
  editable?: boolean
  label: string
  actions?: React.ReactNode
  className?: string
  // What the field may name, with values: shown on each chip, offered above the text and on typing two braces.
  variables?: RichTextVariable[]
  // The rows it may name, searched where one's opening is typed: @ for a document.
  references?: RichTextReferences
  // The editor once it exists, for a page that puts content in from outside it.
  onReady?: (editor: Editor) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const groups: Tool[][] = [
    [
      tool('bold', t('auth:richTextBold'), Bold, (e) => e.chain().focus().toggleBold().run()),
      tool('italic', t('auth:richTextItalic'), Italic, (e) => e.chain().focus().toggleItalic().run()),
    ],
    ([1, 2, 3] as const).map((level) =>
      tool(
        `heading${level}`,
        t('auth:richTextHeading', { level }),
        [Heading1, Heading2, Heading3][level - 1],
        (e) => e.chain().focus().toggleHeading({ level }).run(),
        (e) => e.isActive('heading', { level })
      )
    ),
    [
      tool('bulletList', t('auth:richTextBulletList'), List, (e) => e.chain().focus().toggleBulletList().run()),
      tool('orderedList', t('auth:richTextOrderedList'), ListOrdered, (e) =>
        e.chain().focus().toggleOrderedList().run()
      ),
      tool('blockquote', t('auth:richTextQuote'), Quote, (e) => e.chain().focus().toggleBlockquote().run()),
    ],
    [
      tool('link', t('auth:richTextLink'), Link, setLink),
      tool('code', t('auth:richTextCode'), Code, (e) => e.chain().focus().toggleCode().run()),
      tool('codeBlock', t('auth:richTextCodeBlock'), SquareCode, (e) => e.chain().focus().toggleCodeBlock().run()),
    ],
  ]

  const [asking, setAsking] = useState<Asking | null>(null)
  const naming = editable && Boolean(variables?.length)
  const [referring, setReferring] = useState<ReferenceAsking | null>(null)
  // One for the editor's whole life, as the picker keeps what it searched.
  const [search] = useState(() => (editable && references ? createReferenceSearch(references.find) : null))
  const editor = useEditor({
    extensions: [
      ...richTextExtensions.map((each) => {
        if (each.name === 'variable') return VariableChip
        return each.name === 'reference' ? ReferenceChip : each
      }),
      // Only where there is something to name: elsewhere two braces are just text.
      ...(naming ? [variableSuggestion(setAsking)] : []),
      ...(references
        ? [
            ReferencePicker.configure({
              search,
              onAsking: setReferring,
              onResolved: references.onNamed,
              onFilterInput: focusReferenceFilter,
            }),
          ]
        : []),
    ],
    content,
    editable,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange?.(editor.getJSON()),
    onCreate: ({ editor }) => onReady(editor),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: cn('prose max-w-none min-h-96 px-8 py-6 focus:outline-none', className),
      },
    },
  })
  // Re-read on every change, so a pressed button says what is on at the cursor.
  const pressed = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor && Object.fromEntries(groups.flat().map((each) => [each.name, each.active(editor)])),
  })

  function setLink(editor: Editor) {
    const url = window.prompt(t('auth:richTextLinkPrompt'), editor.getAttributes('link').href ?? '')
    if (url === null) return
    const chain = editor.chain().focus().extendMarkRange('link')
    if (url === '') chain.unsetLink().run()
    else chain.setLink({ href: url }).run()
  }

  async function insertImage(upload: (file: File) => Promise<{ id: string; url: string } | null>, file: File) {
    const stored = await upload(file)
    if (stored && editor) {
      editor
        .chain()
        .focus()
        .insertContent({ type: 'image', attrs: { src: stored.url, alt: file.name, attachment: stored.id } })
        .run()
    }
  }

  return (
    <div className="flex flex-col border border-border bg-card">
      {editable && editor && (
        // Stays in view down a long document, where the buttons are needed most.
        <div
          role="toolbar"
          aria-label={t('auth:richTextToolbar')}
          className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-border bg-card px-2 py-1.5"
        >
          {groups.map((group, index) => (
            <div key={index} className="flex items-center gap-0.5">
              {index > 0 && <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />}
              {group.map((each) => (
                <Button
                  key={each.name}
                  type="button"
                  variant={pressed?.[each.name] ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  aria-label={each.label}
                  aria-pressed={Boolean(pressed?.[each.name])}
                  onClick={() => each.run(editor)}
                >
                  <each.icon className="size-3.5" />
                </Button>
              ))}
            </div>
          ))}
          {(uploadImage || pickImage) && <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />}
          {uploadImage && (
            <>
              <label
                className="inline-flex size-8 cursor-pointer items-center justify-center hover:bg-accent"
                title={t('auth:richTextAddImage')}
              >
                <ImagePlus className="size-3.5" aria-hidden="true" />
                <input
                  type="file"
                  aria-label={t('auth:richTextAddImage')}
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    // uploadImage answers null for a failure it has said itself; nothing else may go unhandled.
                    if (file) insertImage(uploadImage, file).catch(() => undefined)
                  }}
                />
              </label>
            </>
          )}
          {pickImage && (
            <LibraryPicker
              find={pickImage}
              onPick={(image) =>
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: 'image',
                    attrs: { src: image.url, alt: image.alt || image.name, attachment: image.id },
                  })
                  .run()
              }
            />
          )}
        </div>
      )}
      {naming && editor && (
        <VariableShelf
          variables={variables!}
          onPick={(name) => editor.chain().focus().insertContent({ type: 'variable', attrs: { name } }).run()}
        />
      )}
      {/* Afresh for each query, so the first match is the one marked. */}
      {asking && <VariableSuggestions key={asking.query} asking={asking} variables={variables!} />}
      {referring && search && editor && <ReferenceSuggestions asking={referring} search={search} editor={editor} />}
      <VariablesContext.Provider value={variables ?? []}>
        <ReferencesContext.Provider value={references?.resolved ?? []}>
          <EditorContent editor={editor} />
        </ReferencesContext.Provider>
      </VariablesContext.Provider>
      {actions && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">{actions}</div>
      )}
    </div>
  )
}
