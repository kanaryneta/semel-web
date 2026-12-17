/**
 * Notifications to the phone (Web Push): what shows up in a person's bell is sent to the phones and browsers
 * where she turned on "התראות לטלפון", even when the site is closed.
 *
 * - The bell's list is the app's own (Store.notifications()): the server builds a Store for each person who
 *   turned it on, as the screens do (access.ts), so the phone gets exactly what the bell shows.
 * - After every change (a save, a password-reset request) and once a day (the filling deadline), each such person
 *   gets what is new in her bell since the last time. Changes she made herself are not sent to her.
 * - The key pair the push services require (VAPID) is made by the server on first use and kept in the database,
 *   so nothing has to be set up (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in the environment take its place).
 */
import webpush, { type PushSubscription } from 'web-push';
import type { StudentRecord } from '../src/types';
import type { Notif } from '../src/store';
import { accessFor } from './access';
import { prisma } from './db';
import type { Prisma } from './generated/prisma/client';
import { SCHOOL, ensureSeeded } from './school';

/** At most this many notifications one by one; more than that arrive as one. */
const ONE_BY_ONE = 3;
/** a lock number for pg_advisory_xact_lock: two changes at once don't send the same notification twice */
const LOCK = 7_406_221;

type Keys = { publicKey: string; privateKey: string };
let keys: Promise<Keys> | null = null;

/** The VAPID key pair: from the environment, or made once and kept in the database. */
export function vapidKeys(): Promise<Keys> {
  keys ??= (async () => {
    const env = { publicKey: process.env.VAPID_PUBLIC_KEY ?? '', privateKey: process.env.VAPID_PRIVATE_KEY ?? '' };
    if (env.publicKey && env.privateKey) return env;
    const fresh = webpush.generateVAPIDKeys();
    await prisma.serverKey.createMany({ data: [{ name: 'vapid', value: JSON.stringify(fresh) }], skipDuplicates: true });
    const row = await prisma.serverKey.findUniqueOrThrow({ where: { name: 'vapid' } });
    return JSON.parse(row.value) as Keys;
  })().catch((e) => { keys = null; throw e; });
  return keys;
}

type Payload = { title: string; body: string; tag: string; url: string };

async function send(sub: { endpoint: string; p256dh: string; auth: string }, p: Payload) {
  const { publicKey, privateKey } = await vapidKeys();
  const target: PushSubscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
  try {
    await webpush.sendNotification(target, JSON.stringify(p), {
      vapidDetails: { subject: process.env.VAPID_SUBJECT || 'https://semel-web.vercel.app', publicKey, privateKey },
      TTL: 24 * 3600,
      urgency: 'normal',
    });
  } catch (e) {
    // the phone turned notifications off, or the subscription expired: forget it
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await prisma.pushSub.deleteMany({ where: { endpoint: sub.endpoint } });
    else console.error('push failed', code ?? e);
  }
}

/** The school's data and every student's file, as they are now. */
async function everything() {
  await ensureSeeded();
  const [school, files] = await Promise.all([
    prisma.schoolDoc.findUniqueOrThrow({ where: { school: SCHOOL } }),
    prisma.studentFile.findMany({ where: { school: SCHOOL } }),
  ]);
  const recs: StudentRecord[] = [];
  files.forEach((f) => { recs[f.sid] = f.data as unknown as StudentRecord; });
  return { data: school.data as Record<string, unknown>, recs };
}

/** What is in this person's bell now; null when she is no longer on the staff. */
function bellOf(all: { data: Record<string, unknown>; recs: StudentRecord[] }, tz: string): Notif[] | null {
  try {
    return accessFor(all.data, all.recs, tz).s.notifications();
  } catch {
    return null;
  }
}

/** One notification as the phone shows it. */
const one = (n: Notif): Payload => ({ title: n.text, body: n.sub, tag: n.id, url: '/' });

/** Several at once: one notification that says how many, with the newest ones. */
function many(list: Notif[]): Payload {
  return {
    title: `${list.length} התראות חדשות במערכת סמ״ל`,
    body: list.slice(0, 3).map((n) => n.text).join('\n'),
    tag: 'semel-many',
    url: '/',
  };
}

/**
 * Sends each person who turned on notifications to the phone what is new in her bell.
 * `by`: who made the change, whose own changes are not sent back to her (they are marked as sent).
 */
export async function pushNew(by?: string | null) {
  const subs = await prisma.pushSub.findMany();
  if (!subs.length) return;
  const out: { tz: string; list: Notif[] }[] = [];
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK})`;
    const all = await everything();
    const tzs = [...new Set(subs.map((s) => s.tz))];
    const sent = new Map((await tx.pushSent.findMany({ where: { tz: { in: tzs } } })).map((r) => [r.tz, new Set(r.ids as string[])]));
    for (const tz of tzs) {
      const bell = bellOf(all, tz);
      if (!bell) { await tx.pushSub.deleteMany({ where: { tz } }); continue; }
      const had = sent.get(tz);
      // the first time (or after the demo's reset): what is already there counts as known
      const fresh = had && tz !== by ? bell.filter((n) => !had.has(n.id)) : [];
      // only what is in the bell now is kept: an old notification never comes back
      const ids = bell.map((n) => n.id);
      if (!had || fresh.length || ids.length !== had.size || ids.some((i) => !had.has(i))) {
        await tx.pushSent.upsert({ where: { tz }, create: { tz, ids: ids as Prisma.InputJsonValue }, update: { ids: ids as Prisma.InputJsonValue } });
      }
      if (fresh.length) out.push({ tz, list: fresh });
    }
  }, { timeout: 30_000, maxWait: 20_000 });

  await Promise.all(out.flatMap(({ tz, list }) => {
    const payloads = list.length > ONE_BY_ONE ? [many(list)] : list.map(one);
    return subs.filter((s) => s.tz === tz).flatMap((s) => payloads.map((p) => send(s, p)));
  }));
}

/** pushNew, without failing the request it runs after. */
export async function pushNewSafe(by?: string | null) {
  try { await pushNew(by); } catch (e) { console.error('pushNew', e); }
}

/** This device now gets this person's notifications; it gets a first one at once, to show that it works. */
export async function subscribe(tz: string, sub: { endpoint: string; p256dh: string; auth: string }) {
  await prisma.pushSub.upsert({ where: { endpoint: sub.endpoint }, create: { ...sub, tz }, update: { ...sub, tz } });
  // what is already in her bell is not sent now
  const bell = bellOf(await everything(), tz) ?? [];
  const ids = bell.map((n) => n.id) as Prisma.InputJsonValue;
  await prisma.pushSent.upsert({ where: { tz }, create: { tz, ids }, update: { ids } });
  await send(sub, {
    title: 'התראות לטלפון פועלות',
    body: 'מעכשיו כל התראה חדשה בפעמון תגיע גם לכאן.',
    tag: 'semel-on',
    url: '/',
  });
}

/** Notifications to the phone off, for this person: on every device. */
export async function unsubscribe(tz: string) {
  await prisma.$transaction([prisma.pushSub.deleteMany({ where: { tz } }), prisma.pushSent.deleteMany({ where: { tz } })]);
}
