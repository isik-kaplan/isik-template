'use client'

import { useState } from 'react'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { RichTextEditor } from '@/components/app/RichTextEditor'
import { Unfold } from '@/components/app/Unfold'
import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'
import { Label } from '@/components/base/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/base/tabs'

import { useClientTranslation } from '@/i18n/client'
import { languageName } from '@/lib/languageName'
import { type EditedVersion, useLegalVersion } from '@/lib/useLegalVersion'

/** A version's texts, a tab per language over a page each, and the version itself beside them; while a draft, the
 *  permission's holders save, publish or delete it. */
export function LegalVersionEditor({ mayManage, ...edited }: EditedVersion & { mayManage: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const { languages, texts } = edited
  const editor = useLegalVersion(edited)
  const [writing, setWriting] = useState(languages[0])
  const [markdown, setMarkdown] = useState<Record<string, string>>({})
  // The language whose Markdown import is open, shut once what it read is saved.
  const [importing, setImporting] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState(false)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Tabs value={writing} onValueChange={(value) => setWriting(value as string)} className="min-w-0 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            {languages.map((language) => (
              <TabsTrigger key={language} value={language}>
                {languageName(language)}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* Only where there is something to write: read only, the text already shows as it reads. */}
          {mayManage && (
            <div role="group" aria-label={t('auth:documentsViewLabel')} className="flex border border-border">
              {[false, true].map((preview) => (
                <Button
                  key={String(preview)}
                  variant={previewing === preview ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={previewing === preview}
                  onClick={() => setPreviewing(preview)}
                >
                  {preview ? t('auth:documentsPreview') : t('auth:documentsWrite')}
                </Button>
              ))}
            </div>
          )}
        </div>
        {languages.map((language) => (
          // Kept mounted, so switching tabs keeps each text's unsaved changes and its undo history.
          <TabsContent key={language} value={language} keepMounted>
            {/* Mounted afresh each time, so it shows the text as it stands, unsaved changes and all, in the editor's
                place and at its width. */}
            {previewing && (
              <RichTextEditor
                content={editor.docs[language]}
                editable={false}
                label={t('auth:documentsPreviewLabel', { language: languageName(language) })}
                variables={editor.variables}
                references={editor.references}
              />
            )}
            {/* Hidden rather than unmounted, so the undo history outlasts a look at the preview. */}
            <div hidden={previewing}>
              {mayManage && (
                <div className="mb-2 flex flex-wrap justify-end gap-2">
                  <Unfold
                    label={t('auth:documentsImportOpen')}
                    title={t('auth:documentsImportOpen')}
                    open={importing === language}
                    onOpenChange={(open) => setImporting(open ? language : null)}
                    submit={
                      <Button
                        disabled={editor.isSubmitting || !markdown[language]?.trim()}
                        onClick={async () => {
                          if (await editor.saveText(language, { markdown: markdown[language] })) setImporting(null)
                        }}
                      >
                        {t('auth:documentsImport')}
                      </Button>
                    }
                  >
                    <div className="flex flex-col gap-2">
                      <Label htmlFor={`markdown_${language}`}>
                        {t('auth:documentsImportLabel', { language: languageName(language) })}
                      </Label>
                      <textarea
                        id={`markdown_${language}`}
                        className="min-h-48 border border-border bg-background p-3 font-mono text-sm"
                        value={markdown[language] ?? ''}
                        onChange={(event) => setMarkdown((current) => ({ ...current, [language]: event.target.value }))}
                      />
                    </div>
                  </Unfold>
                </div>
              )}
              <RichTextEditor
                content={editor.docs[language]}
                editable={mayManage}
                label={t('auth:documentsTextLabel', { language: languageName(language) })}
                onChange={(doc) => editor.write(language, doc)}
                uploadImage={mayManage ? editor.uploadImage : undefined}
                pickImage={mayManage ? editor.findLibraryImages : undefined}
                variables={mayManage ? editor.variables : undefined}
                references={editor.references}
                onReady={mayManage ? (mounted) => editor.holdEditor(language, mounted) : undefined}
                actions={
                  mayManage && (
                    <>
                      <Button
                        size="sm"
                        disabled={editor.isSubmitting}
                        onClick={() =>
                          void editor.saveText(language, { body: { format: 'tiptap', doc: editor.docs[language] } })
                        }
                      >
                        {t('auth:documentsSave')}
                      </Button>
                    </>
                  )
                }
              />
            </div>
          </TabsContent>
        ))}
      </Tabs>
      <div className="flex flex-col gap-6 self-start">
        <aside
          aria-label={t('auth:documentsVersionPanel')}
          className="flex flex-col gap-4 self-start border border-border bg-card p-4"
        >
          <h2 className="font-heading text-sm font-semibold">{t('auth:documentsVersionPanel')}</h2>
          <TextField
            id="version_note"
            label={t('auth:documentsNoteLabel')}
            value={editor.note}
            disabled={!mayManage}
            onValue={editor.setNote}
          />
          <TextField
            id="version_effective_at"
            type="datetime-local"
            label={t('auth:documentsEffectiveAtLabel')}
            value={editor.effectiveAt}
            disabled={!mayManage}
            onValue={editor.setEffectiveAt}
          />
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-px"
              checked={editor.reaccept}
              disabled={!mayManage}
              onChange={(event) => editor.setReaccept(event.target.checked)}
            />
            {t('auth:documentsReacceptanceField')}
          </label>
          {mayManage && (
            <>
              <Button variant="outline" disabled={editor.isSubmitting} onClick={() => void editor.saveVersion()}>
                {t('auth:documentsSave')}
              </Button>
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <Button
                  disabled={editor.isSubmitting || texts.length === 0 || editor.publishWaits !== null}
                  aria-describedby={editor.publishWaits ? 'publish_waits' : undefined}
                  onClick={() => void editor.publish()}
                >
                  {t('auth:documentsPublish')}
                </Button>
                {editor.publishWaits && (
                  <p id="publish_waits" className="text-xs text-muted-foreground">
                    {editor.publishWaits}
                  </p>
                )}
                <ConfirmButton
                  label={t('auth:documentsDelete')}
                  title={t('auth:draftDeleteTitle')}
                  hint={t('auth:draftDeleteHint')}
                  variant="destructive"
                  size="default"
                  destructive
                  disabled={editor.isSubmitting}
                  onConfirm={() => void editor.remove()}
                />
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
