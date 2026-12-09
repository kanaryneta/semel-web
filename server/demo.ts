/**
 * The demo server (SEMEL_DEMO=1): a site with made-up people and students only, to show the system
 * (to a visitor, or in a CV). The real school's site never has SEMEL_DEMO, and then nothing here works:
 * every route checks isDemo() on the server, not in the page.
 *
 * - Quick sign-in: a visitor picks one of the demo's made-up staff and is in, without a password.
 * - Daily reset: on a quick sign-in, when the last reset is more than a day old and nobody is signed in,
 *   everything goes back to the start (the school, the student files, the settings and the uploaded files).
 */
import { del, list } from '@vercel/blob';
import { ROLE_ORDER, SEED_ASSIGN, SEED_USERS, titleOf } from '../src/config/demoSchool';
import { prisma } from './db';
import { PREFIX, blobReady } from './files';
import { resetDemo } from './school';
import { IDLE_MS } from './session';

export const isDemo = () => process.env.SEMEL_DEMO === '1';

/** not in the sample list (the user's choice) */
const LEFT_OUT = ['דוד כהן', 'יעל שושן'];

/**
 * The demo's people for the sign-in page (name, role, ID number): the made-up staff from the code, in the roles' order.
 * Never whoever was added in the system: they may be real.
 */
export function demoPeople() {
  return SEED_USERS.filter((u) => u.demo && !LEFT_OUT.includes(u.name))
    .sort((x, y) => ROLE_ORDER.indexOf(x.role) - ROLE_ORDER.indexOf(y.role))
    .map((u) => ({ name: u.name, title: titleOf(u, SEED_ASSIGN), tz: u.tz }));
}

/** Back to the demo's start, for everyone: the data, and this environment's uploaded files. */
export async function resetAll(by: string) {
  await resetDemo(by);
  if (!blobReady()) return;
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
    if (page.blobs.length) await del(page.blobs.map((b) => b.url));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}

const RESETS = ['demo-reset', 'demo-reset-daily'];
const DAY_MS = 24 * 3600_000;

/**
 * Resets the demo when the last reset is more than a day old and nobody is using it now
 * (so nobody's work disappears in the middle). Returns true when it did.
 */
export async function dailyReset(): Promise<boolean> {
  const last = await prisma.auditLog.findFirst({ where: { action: { in: RESETS } }, orderBy: { at: 'desc' }, select: { at: true } });
  if (last && Date.now() - last.at.getTime() < DAY_MS) return false;
  const busy = await prisma.session.count({ where: { lastSeen: { gt: new Date(Date.now() - IDLE_MS) } } });
  if (busy) return false;
  await resetAll('demo');
  await prisma.auditLog.create({ data: { action: 'demo-reset-daily' } });
  return true;
}

/** In the demo, uploaded files are smaller (the real site takes up to 20 MB). */
export const DEMO_MAX_BYTES = 5 * 1024 * 1024;
/** and at most this many uploads from one network address in an hour */
export const DEMO_MAX_UPLOADS = 20;
