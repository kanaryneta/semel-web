/**
 * Notifications to the phone, in the browser: the permission, the service worker (public/sw.js) and the
 * subscription the server sends to (server/push.ts, app/api/push).
 */
import { api } from './remote';

/** iPhone or iPad (an iPad says it is a Mac, but has a touch screen). */
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
/** opened from the home screen, as an app */
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Why notifications can't be turned on in this browser, or null when they can. */
export function pushBlocker(): string | null {
  if (typeof window === 'undefined') return null;
  if (isIOS() && !installed()) return 'באייפון ההתראות עובדות רק כשהאתר נפתח ממסך הבית: בספארי לוחצים על כפתור השיתוף, ״הוספה למסך הבית״, ופותחים את סמ״ל משם.';
  if (!supported()) return 'הדפדפן הזה לא תומך בהתראות. נסו בכרום, באדג׳ או בספארי עדכני.';
  if (Notification.permission === 'denied') return 'ההתראות לאתר הזה חסומות בדפדפן. אפשר לאשר אותן בהגדרות האתר בדפדפן, ואז להפעיל שוב.';
  return null;
}

/** A short line under the switch: what to know in this browser. */
export function pushHint(): string {
  if (typeof window === 'undefined') return '';
  if (isIOS() && !installed()) return 'באייפון: קודם מוסיפים את האתר למסך הבית';
  if (!supported()) return 'הדפדפן הזה לא תומך בהתראות';
  return 'גם כשהאתר סגור';
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b = atob(base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

/** Turns notifications on for this device. Returns an error to show, or null. */
export async function enablePush(): Promise<string | null> {
  const blocked = pushBlocker();
  if (blocked) return blocked;
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') return 'לא ניתן אישור להתראות. אפשר לנסות שוב, ולבחור ״אישור״ כשהדפדפן שואל.';
  const key = await api<{ key: string }>('/api/push');
  if (!key.ok) return key.error;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    // a subscription made with another key (the server's key changed) can't be used
    const old = sub?.options.applicationServerKey;
    if (sub && old && btoa(String.fromCharCode(...new Uint8Array(old))) !== btoa(String.fromCharCode(...keyBytes(key.data.key)))) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.data.key) });
    const r = await api('/api/push', { body: sub.toJSON() });
    return r.ok ? null : r.error;
  } catch {
    return 'לא הצלחנו להפעיל התראות בדפדפן הזה. נסו שוב בעוד רגע.';
  }
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  try { return supported() ? await navigator.serviceWorker.getRegistration('/sw.js') : undefined; } catch { return undefined; }
}

/** This device's push address, when it has one (asks nothing of the person). */
export async function deviceEndpoint(): Promise<string | null> {
  try { return (await (await registration())?.pushManager.getSubscription())?.endpoint ?? null; } catch { return null; }
}

/**
 * Whether this device gets the signed-in person's notifications. When it got someone else's
 * (they didn't sign out on purpose), the server stops that, and the answer is false.
 */
export async function pushOnHere(): Promise<boolean> {
  if (typeof window === 'undefined' || !supported() || Notification.permission !== 'granted') return false;
  const endpoint = await deviceEndpoint();
  if (!endpoint) return false;
  const r = await api<{ state: 'mine' | 'none' | 'other' }>('/api/push/state', { body: { endpoint } });
  return r.ok && r.data.state === 'mine';
}

/** Turns notifications off on this device (her other devices keep getting them). */
export async function disablePush(): Promise<string | null> {
  const endpoint = await deviceEndpoint();
  if (!endpoint) return null;
  const r = await api('/api/push', { method: 'DELETE', body: { endpoint } });
  if (!r.ok) return r.error;
  try { await (await (await registration())?.pushManager.getSubscription())?.unsubscribe(); } catch { /* the server no longer sends: enough */ }
  return null;
}

/**
 * The bell as it is now, for the phone: the number on the app's icon, and the notifications on the screen
 * that were read already (here or elsewhere) are closed.
 */
export async function showBell(unread: string[]) {
  if (typeof window === 'undefined') return;
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try { await (unread.length ? nav.setAppBadge?.(unread.length) : nav.clearAppBadge?.()); } catch { /* no badges here */ }
  (await registration())?.active?.postMessage({ type: 'bell', open: unread, badge: unread.length });
}

/** A tap on a notification while the site is open: `open` gets the notification's id. Returns the way to stop listening. */
export function onNotifTap(open: (id: string) => void): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const f = (e: MessageEvent) => { if (e.data?.type === 'open-notif' && typeof e.data.id === 'string') open(e.data.id); };
  navigator.serviceWorker.addEventListener('message', f);
  return () => navigator.serviceWorker.removeEventListener('message', f);
}

/** The site opened from a tap on a notification (/?n=<id>): its id, once; the address goes back to /. */
export function takeTappedNotif(): string | null {
  if (typeof window === 'undefined') return null;
  const u = new URL(location.href);
  const id = u.searchParams.get('n');
  if (!id) return null;
  u.searchParams.delete('n');
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  return id;
}
