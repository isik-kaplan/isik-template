'use client'

import { buttonVariants } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { richTextExtensions } from '@/lib/richTextExtensions'
import { cn } from '@/lib/utils'

import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'

/**
 * A rich text document in the schema the backend checks (lib/richTextExtensions.ts). With `uploadImage`, a
 * toolbar button stores an image and puts it in at the cursor: `uploadImage` answers the attachment's id and URL.
 */
export function RichTextEditor({
  content,
  onChange,
  uploadImage,
  editable = true,
  label,
  className,
}: {
  content: JSONContent
  onChange?: (doc: JSONContent) => void
  uploadImage?: (file: File) => Promise<{ id: string; url: string } | null>
  editable?: boolean
  label: string
  className?: string
}) {
  const { t } = useClientTranslation(['auth'])
  const editor = useEditor({
    extensions: richTextExtensions,
    content,
    editable,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange?.(editor.getJSON()),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        // border-border: Tailwind v4 has no default border color, so a bare border draws dark.
        class: cn(
          'prose dark:prose-invert max-w-none min-h-48 rounded-md border border-border p-3 focus:outline-none',
          className
        ),
      },
    },
  })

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
    <div className="flex flex-col gap-2">
      {editable && uploadImage && (
        <div>
          <label className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('auth:richTextAddImage')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void insertImage(uploadImage, file)
              }}
            />
          </label>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  )
}
