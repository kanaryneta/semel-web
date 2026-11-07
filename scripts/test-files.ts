/**
 * A check of the students' files on the server, against the development database only (semel_dev):
 *   npx tsx --env-file=.env scripts/test-files.ts <file id>
 * The id is of a file already uploaded in a student's "files" page.
 */
import { head } from '@vercel/blob';
import { accessOf } from '../server/data';
import { prisma } from '../server/db';
import { placeOf } from '../server/files';
import { schoolData } from '../server/school';
import type { User } from '../src/types';

let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; };

async function main() {
  if (!/semel_dev/.test(process.env.DATABASE_URL ?? '')) throw new Error('only on semel_dev');
  const id = process.argv[2];
  const at = placeOf(id);
  check('the id names a student and a page', !!at);
  if (!at) return;
  const users = (await schoolData()).users as User[];

  // the file itself: private, no one opens it by its address
  const b = await head(id);
  const direct = await fetch(b.url);
  check(`the file can't be opened by its address (${direct.status})`, direct.status === 401 || direct.status === 403);

  // who may open and delete it
  let seeing = 0, notSeeing = 0, editing = 0;
  for (const u of users) {
    const a = await accessOf(u.tz);
    if (a.seesPage(at.sid, at.sec)) seeing++; else notSeeing++;
    if (a.edits(at.sid, at.sec)) editing++;
    if (!a.sees(at.sid) && a.seesPage(at.sid, at.sec)) check(`${u.name}: page without the student`, false);
  }
  console.log(`  ${seeing} of the staff may open it, ${notSeeing} may not, ${editing} may delete it`);
  check('some of the staff may not open it', notSeeing > 0);
  check('fewer may delete it than open it', editing <= seeing && editing > 0);
  check('an id of another environment is refused', placeOf(id.replace('/development/', '/production/')) === null);
  check('an id with a path trick is refused', placeOf(`${id.split('/').slice(0, 2).join('/')}/../x`) === null);

  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => prisma.$disconnect());
