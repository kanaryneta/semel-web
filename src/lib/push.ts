/**
 * Notifications to the phone, in the browser: the permission, the service worker (public/sw.js) and the
 * subscription the server sends to (server/push.ts, app/api/push).
 */
import { api } from './remote';

/** iPhone or iPad (an iPad says it is a Mac, but has a touch screen). */
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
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

/** Turns notifications off: on the server for every device of this person, and here. */
export async function disablePush(): Promise<string | null> {
  const r = await api('/api/push', { method: 'DELETE', body: {} });
  try {
    const reg = supported() ? await navigator.serviceWorker.getRegistration('/sw.js') : undefined;
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch { /* the server no longer sends: enough */ }
  return r.ok ? null : r.error;
}
