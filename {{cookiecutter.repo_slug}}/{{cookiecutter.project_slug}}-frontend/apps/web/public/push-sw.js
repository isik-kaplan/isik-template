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
