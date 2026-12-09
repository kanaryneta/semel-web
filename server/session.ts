/**
 * Who is signed in. The browser keeps a random token in a cookie that page scripts can't read (HttpOnly);
 * the database keeps its SHA-256, with when the session started and when it was last used.
 *
 * A session ends after 30 minutes without use (the app itself signs out after 15), and after 12 hours in any case.
 */
import { prisma } from './db';
import { ipOf } from './http';
import { newToken, sha256 } from './secrets';

const COOKIE = 'semel_session';
export const IDLE_MS = 30 * 60_000;
export const MAX_MS = 12 * 3600_000;

const secure = process.env.NODE_ENV === 'production';

function cookie(value: string, maxAge: number) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function tokenOf(req: Request): string | null {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=') || null;
  }
  return null;
}

/** Starts a session for this person; returns the Set-Cookie header. */
export async function startSession(tz: string): Promise<string> {
  const token = newToken();
  await prisma.session.create({ data: { id: sha256(token), tz } });
  // now and then, clear out old sessions
  if (Math.random() < 0.05) await prisma.session.deleteMany({ where: { OR: [{ lastSeen: { lt: new Date(Date.now() - IDLE_MS) } }, { createdAt: { lt: new Date(Date.now() - MAX_MS) } }] } });
  return cookie(token, MAX_MS / 1000);
}

/** The signed-in person's תעודת זהות, or null. Keeps the session alive. */
export async function currentTz(req: Request): Promise<string | null> {
  const token = tokenOf(req);
  if (!token) return null;
  const id = sha256(token);
  const s = await prisma.session.findUnique({ where: { id } });
  if (!s) return null;
  const now = Date.now();
  if (now - s.lastSeen.getTime() > IDLE_MS || now - s.createdAt.getTime() > MAX_MS) {
    await prisma.session.delete({ where: { id } }).catch(() => {});
    return null;
  }
  if (now - s.lastSeen.getTime() > 60_000) await prisma.session.update({ where: { id }, data: { lastSeen: new Date() } }).catch(() => {});
  return s.tz;
}

/** Ends this browser's session; returns the Set-Cookie header that clears the cookie. */
export async function endSession(req: Request): Promise<string> {
  const token = tokenOf(req);
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  return cookie('', 0);
}

/**
 * Many wrong sign-ins from one network address: someone trying passwords across many teachers' ID numbers
 * (each account locks by itself after 5, but that alone doesn't stop trying 4 on each of a hundred).
 * A school's teachers often share one address, so the bar is high: 30 wrong tries in 15 minutes.
 * Counted from the audit log, which already has every failed sign-in with its address.
 * Returns the minutes left to wait, or 0.
 */
export const IP_MAX_FAILS = 30;
export const IP_WINDOW_MS = 15 * 60_000;
const FAILS = ['login-failed', 'password-set-failed'];
export const ipBlocked = (req: Request) => ipWait(req, FAILS, IP_MAX_FAILS);

/** Password-reset requests from one network address: at most 5 in 15 minutes (so nobody floods the coordinator's bell). */
export const IP_MAX_ASKS = 5;
export const askBlocked = (req: Request) => ipWait(req, ['reset-asked'], IP_MAX_ASKS);

/** The minutes left until this address may try again, after `max` of these actions in `window` (15 minutes); 0 when it may. */
export async function ipWait(req: Request, actions: string[], max: number, window = IP_WINDOW_MS): Promise<number> {
  const ip = ipOf(req);
  if (!ip) return 0;
  const since = new Date(Date.now() - window);
  const rows = await prisma.auditLog.findMany({
    where: { ip, action: { in: actions }, at: { gt: since } },
    select: { at: true }, orderBy: { at: 'asc' }, take: max,
  });
  if (rows.length < max) return 0;
  // free again once the oldest of them is out of the window
  return Math.max(1, Math.ceil((rows[0].at.getTime() + window - Date.now()) / 60_000));
}

/** Writes a line in the audit log. Never fails the request. */
export async function audit(req: Request, tz: string | null, action: string, target?: string) {
  await prisma.auditLog.create({ data: { tz, action, target, ip: ipOf(req) } }).catch((e) => console.error('audit', e));
}
