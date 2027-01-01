self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (_) {
    message = {};
  }

  const title = typeof message.title === 'string'
    ? message.title
    : 'Nova mensagem no Controle de Cliente';
  const options = {
    body: typeof message.body === 'string'
      ? message.body
      : 'Você recebeu uma nova mensagem. Toque para abrir a conversa.',
    icon: '/app/icons/Icon-192.png',
    badge: '/app/icons/Icon-192.png',
    tag: typeof message.tag === 'string'
      ? message.tag
      : 'controle-cliente-nova-mensagem',
    renotify: true,
    data: {
      url: typeof message.url === 'string' ? message.url : '/app/',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = new URL(
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : '/app/',
    self.location.origin
  ).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        if (typeof client.navigate === 'function') {
          await client.navigate(destination);
        }
        return client.focus();
      }
    }
    return self.clients.openWindow(destination);
  })());
});
