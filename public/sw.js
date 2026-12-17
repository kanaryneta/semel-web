/*
 * The site's service worker: only for notifications to the phone (server/push.ts sends them).
 * It keeps nothing in a cache: the site always loads from the server.
 *
 * A notification arrives with:
 * - title, body, tag (the bell's notification id), url (what a tap opens: /?n=<id>, the notification in the app);
 * - badge: how many are unread in the bell, for the number on the app's icon;
 * - open: the unread ids; the ones on the screen that are not among them were read elsewhere, and are closed.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function setBadge(n) {
  try {
    if (typeof n !== 'number') return;
    if (n > 0) await self.navigator.setAppBadge?.(n);
    else await self.navigator.clearAppBadge?.();
  } catch { /* no badges on this device */ }
}

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(p.title || 'מערכת סמ״ל', {
      body: p.body || '',
      tag: p.tag,
      data: { url: p.url || '/' },
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      lang: 'he',
      dir: 'rtl',
    });
    // the ones already read (on the computer, say) leave the phone's screen
    if (Array.isArray(p.open)) {
      const keep = new Set([...p.open, p.tag, 'semel-many', 'semel-on']);
      for (const n of await self.registration.getNotifications()) if (!keep.has(n.tag)) n.close();
    }
    await setBadge(p.badge);
  })());
});

// the app, open on the phone, tells what was read: those leave the screen, and the icon's number follows
self.addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.type !== 'bell') return;
  e.waitUntil((async () => {
    const open = new Set(m.open || []);
    for (const n of await self.registration.getNotifications()) if (n.tag !== 'semel-on' && !open.has(n.tag)) n.close();
    await setBadge(m.badge);
  })());
});

// a tap on the notification: the open site shows it (the student's file, when it is about one); otherwise the site opens there
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin);
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (open) {
      open.postMessage({ type: 'open-notif', id: url.searchParams.get('n') });
      return open.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
