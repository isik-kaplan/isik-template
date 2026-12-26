// Shows each push the backend sends ({title, body, data, tag, badge}), and opens the inbox when one is clicked.
const INBOX = '/profile/notifications'

self.addEventListener('push', (event) => {
  const push = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(push.title ?? '', { body: push.body, tag: push.tag, data: push.data })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const tab = open.find((client) => new URL(client.url).pathname === INBOX)
      return tab ? tab.focus() : self.clients.openWindow(INBOX)
    })
  )
})
{%- if cookiecutter.offline != "excluded" %}

// A page that can't be reached opens the offline page instead, stored by src/lib/offline.ts with its files.
const OFFLINE = '/offline'

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async (error) => {
        const page = await self.caches.match(OFFLINE)
        if (!page) throw error
        if (url.pathname === OFFLINE) return page
        return Response.redirect(`${OFFLINE}?from=${encodeURIComponent(url.pathname + url.search)}`)
      })
    )
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      fetch(request).catch(async (error) => {
        const file = await self.caches.match(request)
        if (!file) throw error
        return file
      })
    )
  }
})
{%- endif %}
