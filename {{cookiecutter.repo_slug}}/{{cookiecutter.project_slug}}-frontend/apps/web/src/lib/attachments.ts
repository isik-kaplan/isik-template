/** A file's size in the reader's language, in the largest unit that keeps it above one: 512 B, 1.4 MB. */
export function fileSize(bytes: number, language: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const
  const step = Math.min(units.length - 1, bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(1024)) : 0)
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: units[step],
    unitDisplay: step === 0 ? 'narrow' : 'short',
    maximumFractionDigits: step === 0 ? 0 : 1,
  }).format(bytes / 1024 ** step)
}

/** Whether a content type is one a browser draws as a picture, so a preview is worth showing. */
export function isImage(contentType: string): boolean {
  return contentType.startsWith('image/')
}
