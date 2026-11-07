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

/** Writes a line in the audit log. Never fails the request. */
export async function audit(req: Request, tz: string | null, action: string, target?: string) {
  await prisma.auditLog.create({ data: { tz, action, target, ip: ipOf(req) } }).catch((e) => console.error('audit', e));
}
