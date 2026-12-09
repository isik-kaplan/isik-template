'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/base/dialog'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Library = ApiType<'AttachmentLibrary'>

/** Uploads a file into the libraries chosen, named and described as asked; each library's rules judge it. */
export function UploadAttachmentButton({ libraries }: { libraries: Library[] }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const uploading = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [alt, setAlt] = useState('')
  const [chosen, setChosen] = useState<string[]>(libraries[0] ? [libraries[0].key] : [])
  const toggle = (key: string) =>
    setChosen((current) => (current.includes(key) ? current.filter((each) => each !== key) : [...current, key]))
  const upload = (picked: File) => {
    const into = { libraries: chosen, name: name.trim() || undefined, alt: alt.trim() || undefined }
    return submit(() => createApi(apiOrigin()).uploadAttachment(picked, into, uploading.keyFor(picked.name)), {
      success: t('auth:attachmentsUploaded'),
      failure: t('auth:attachmentsUploadError'),
      onSuccess: () => {
        uploading.used()
        setOpen(false)
        router.refresh()
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>{t('auth:attachmentsUpload')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:attachmentsUpload')}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="attachment_file">{t('auth:attachmentsFileLabel')}</Label>
          <Input id="attachment_file" type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="attachment_name">{t('auth:attachmentNameLabel')}</Label>
          <Input
            id="attachment_name"
            value={name}
            placeholder={file?.name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="attachment_alt">{t('auth:attachmentAltLabel')}</Label>
          <Input id="attachment_alt" value={alt} onChange={(event) => setAlt(event.target.value)} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t('auth:attachmentsLibrariesLegend')}</legend>
          {libraries.map((library) => (
            <label key={library.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={chosen.includes(library.key)} onChange={() => toggle(library.key)} />
              {library.label}
            </label>
          ))}
        </fieldset>
        <DialogFooter>
          <Button disabled={isSubmitting || file === null} onClick={() => file && upload(file)}>
            {t('auth:attachmentsUploadAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
