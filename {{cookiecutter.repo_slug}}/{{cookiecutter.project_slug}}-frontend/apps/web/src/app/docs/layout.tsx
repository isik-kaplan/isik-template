import Link from 'next/link'

import type React from 'react'
{%- if cookiecutter.legal_documents != "excluded" %}

import { LegalTabsList } from '@/components/app-legal/LegalTabsList'
{%- endif %}

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const { t } = await sUseTranslation(['legal'])
{%- if cookiecutter.legal_documents != "excluded" %}
  const documents = await legalDocuments()
{%- endif %}

  return (
    <main className="flex w-full flex-1 justify-center p-6">
      <div className="flex w-full max-w-5xl flex-col gap-6">
{%- if cookiecutter.legal_documents != "excluded" %}
        {/* With no documents, the storage list is the only page: a strip of one tab says nothing. */}
        {documents.length > 0 && <LegalTabsList documents={documents} />}
{%- endif %}
        {children}
        <Link href="/" className="text-primary self-center text-sm underline underline-offset-4">
          {t('legal:backHome')}
        </Link>
      </div>
    </main>
  )
}
