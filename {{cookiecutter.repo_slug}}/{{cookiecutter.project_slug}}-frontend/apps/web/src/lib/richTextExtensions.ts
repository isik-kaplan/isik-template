import { Reference, Variable } from '@isikk/core/richtext/tiptap'
import Image from '@tiptap/extension-image'
import StarterKit from '@tiptap/starter-kit'

// Only packages here, no '@/' paths: scripts/tiptap-schema.ts runs this under plain node.
/**
 * What a rich text document may hold, and so the schema the backend checks every saved one against. Strike and
 * underline are left out: Markdown has no form for them, and every document must download as Markdown.
 */
export const richTextExtensions = [
  StarterKit.configure({ strike: false, underline: false }),
  // An image shows an attachment by id; the editor works out the URL it's served at when it draws one.
  Image.extend({
    addAttributes() {
      // Tiptap defaults an attribute to null, which is what an image showing no attachment holds.
      return { ...this.parent?.(), attachment: {} }
    },
  }),
  // A value the document names - the company, the version - which the backend fills in.
  Variable,
  // A row the document names, another document say: its kind, id and way to show it, never its address.
  Reference,
]
