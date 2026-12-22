import Link from 'next/link'

import { LogoutButton } from '@/components/app-auth/LogoutButton'
import { Button } from '@/components/base/button'

import { sUseTranslation } from '@/i18n'
import { {% if cookiecutter.oauth_provider != "excluded" %}applicationsAreOn, {% endif %}mayEnterAdmin{% if cookiecutter.webhooks != "excluded" %}, maySeeWebhooks{% endif %} } from '@/lib/access'
import { getSession } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'
import { signupOpen } from '@/lib/signupOpen'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

export default async function HomePage() {
  const session = await getSession()
  const { t } = await sUseTranslation(['auth'])
  // Only asked of somebody signed in: it decides which of the pages beyond their own profile they reach.
  const me = session ? (await (await serverApi()).me()).data : undefined
  const open = !session && (await signupOpen())

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{brand.name}</h1>
      {session ? (
        <>
          <p className="text-muted-foreground">{t('auth:signedInAs', { name: session.user.display })}</p>
          <nav className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" render={<Link href="/profile" />}>
              {t('auth:homeProfileLink')}
            </Button>
{%- if cookiecutter.oauth_provider != "excluded" %}
            {applicationsAreOn(me) && (
              <Button variant="outline" render={<Link href="/applications" />}>
                {t('auth:homeApplicationsLink')}
              </Button>
            )}
{%- endif %}
            {me && mayEnterAdmin(me) && (
              // A plain link: the admin is another host, which /admin redirects to.
              <Button variant="outline" render={<a href="/admin" />}>
                {t('auth:homeAdminLink')}
              </Button>
            )}
{%- if cookiecutter.webhooks != "excluded" %}
            {me && maySeeWebhooks(me) && (
              <Button variant="outline" render={<Link href="/webhooks" />}>
                {t('auth:homeWebhooksLink')}
              </Button>
            )}
{%- endif %}
            <LogoutButton />
          </nav>
        </>
      ) : (
        <div className="flex gap-2">
          <Button render={<Link href="/auth/login" />}>{t('auth:loginLink')}</Button>
          {open && (
            <Button variant="outline" render={<Link href="/auth/signup" />}>
              {t('auth:signupLink')}
            </Button>
          )}
        </div>
      )}
    </main>
  )
}
