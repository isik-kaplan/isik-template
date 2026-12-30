'use client'

import { useEffect, useState } from 'react'

import { Images } from 'lucide-react'

import { EmptyState } from '@/components/app/EmptyState'
import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/base/dialog'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'

export type LibraryImage = { id: string; name: string; alt: string; url: string }

/** One page of the images a field may show, named like `search`. */
export type FindLibraryImages = (search: string, page: number) => Promise<{ images: LibraryImage[]; pages: number }>

/** Picks an image already in the libraries a field may show, searched by name, a page at a time; uploads nothing. */
export function LibraryPicker({ find, onPick }: { find: FindLibraryImages; onPick: (image: LibraryImage) => void }) {
  const { t } = useClientTranslation(['auth'])
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [found, setFound] = useState<{ images: LibraryImage[]; pages: number } | null>(null)

  useEffect(() => {
    if (!open) return
    let current = true
    void find(search, page).then((answer) => {
      // A slower answer to an older search mustn't replace a newer one.
      if (current) setFound(answer)
    })
    return () => {
      current = false
    }
  }, [find, open, search, page])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('auth:richTextFromLibrary')}
            title={t('auth:richTextFromLibrary')}
          />
        }
      >
        <Images className="size-3.5" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:richTextFromLibrary')}</DialogTitle>
        </DialogHeader>
        <Input
          aria-label={t('auth:libraryPickerSearch')}
          placeholder={t('auth:libraryPickerSearch')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
        />
        {found && found.images.length === 0 && <EmptyState>{t('auth:libraryPickerEmpty')}</EmptyState>}
        <ul className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto">
          {found?.images.map((image) => (
            <li key={image.id}>
              <button
                type="button"
                className="flex w-full cursor-pointer flex-col gap-1 border border-border p-1 text-left hover:bg-accent"
                onClick={() => {
                  onPick(image)
                  setOpen(false)
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, sized here. */}
                <img src={image.url} alt="" className="aspect-square w-full object-cover" />
                <span className="truncate text-xs">{image.name}</span>
              </button>
            </li>
          ))}
        </ul>
        {found && found.pages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('auth:libraryPickerPrevious')}
            </Button>
            <span className="text-muted-foreground">{t('auth:libraryPickerPage', { page, pages: found.pages })}</span>
            <Button variant="outline" size="sm" disabled={page >= found.pages} onClick={() => setPage(page + 1)}>
              {t('auth:libraryPickerNext')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
