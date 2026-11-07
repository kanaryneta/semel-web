/**
 * The files in the students' folders (scans and uploads), kept in Vercel Blob as private files:
 * nobody can open them by address. They are opened only through /api/files, which checks who asks.
 *
 * A file's id is its place in Blob: semel/<environment>/<student number>/<page>/<random name>, so the server knows
 * from the id alone which student and page it belongs to, and checks the same permissions as for that page.
 * Each environment has its own folder (the live site, the Previews, development): they share one Blob store,
 * and the demo reset of a Preview must never touch the live site's files.
 */
import type { SectionKey } from '../src/types';
import { SECTIONS } from '../src/config/tik';

const ENV = process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview' ? process.env.VERCEL_ENV : 'development';
/** this environment's folder: the app puts its files there (it gets it with the data) */
export const PREFIX = `semel/${ENV}/`;
/** a bigger file is refused (as in the app) */
export const MAX_BYTES = 20 * 1024 * 1024;
/** what may be uploaded: photos, PDF, Word */
export const TYPES = [
  'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp', 'image/gif',
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** The student and page of a file id, or null for an id that isn't one of ours. */
export function placeOf(id: unknown): { sid: number; sec: SectionKey } | null {
  if (typeof id !== 'string' || !id.startsWith(PREFIX)) return null;
  const m = /^(\d{1,5})\/([a-zA-Z]{1,20})\/[\w.-]{1,120}$/.exec(id.slice(PREFIX.length));
  if (!m || !(m[2] in SECTIONS)) return null;
  return { sid: Number(m[1]), sec: m[2] as SectionKey };
}

export const blobReady = () => !!process.env.BLOB_READ_WRITE_TOKEN;
