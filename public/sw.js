/*
 * The site's service worker: only for notifications to the phone (server/push.ts sends them).
 * It keeps nothing in a cache: the site always loads from the server.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(p.title || 'מערכת סמ״ל', {
    body: p.body || '',
    tag: p.tag,
    data: { url: p.url || '/' },
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    lang: 'he',
    dir: 'rtl',
  }));
});

// a tap on the notification: back to the open site if there is one, otherwise open it
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
