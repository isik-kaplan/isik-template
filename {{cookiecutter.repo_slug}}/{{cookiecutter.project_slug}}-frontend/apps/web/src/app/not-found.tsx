import { headers } from 'next/headers'
import Link from 'next/link'

import { GoBack } from '@/components/app/GoBack'
import { PaintedTree } from '@/components/app/PaintedTree'
import { buttonVariants } from '@/components/base/button'

import { sUseTranslation } from '@/i18n'
import { PATH_HEADER } from '@/lib/tooManyRequests'

/** Every wrong address grows a tree of its own, whatever a person chose about the paintings in their profile. */
export default async function NotFound() {
  const { t } = await sUseTranslation(['notFound'])
  const address = (await headers()).get(PATH_HEADER) ?? undefined

  return (
    <main className="flex flex-1 flex-col items-center overflow-hidden px-6 pt-12 md:flex-row md:justify-between md:gap-10 md:px-[7vw] md:pt-6">
      <div className="flex max-w-md flex-col items-center gap-4 text-center md:items-start md:text-left">
        <h1 className="font-heading text-4xl font-semibold md:text-5xl">{t('notFound:title')}</h1>
        <p className="text-muted-foreground">{t('notFound:hint')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className={buttonVariants({ size: 'lg' })}>
            {t('notFound:backHome')}
          </Link>
          <GoBack>{t('notFound:goBack')}</GoBack>
        </div>
      </div>
      <PaintedTree
        seed={address}
        width={630}
        height={720}
        className="mt-auto -mb-3 h-auto max-h-[80svh] w-full max-w-sm object-contain object-bottom md:w-1/2 md:max-w-xl"
      />
    </main>
  )
}
