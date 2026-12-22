/**
 * A check of the server's permissions, role by role, against the development database only (semel_dev):
 *   npx tsx --env-file=.env scripts/test-access.ts
 * It reads as each demo teacher, and tries changes she may and may not make; what it changes it puts back.
 */
import { Denied, load, save } from '../server/data';
import { prisma } from '../server/db';
import { schoolData } from '../server/school';
import { STUDENTS } from '../src/config/demoSchool';
import type { StudentRecord, User } from '../src/types';

const PRIVATE = ['personal', 'development'] as const;
let failed = 0;
const check = (name: string, ok: boolean, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more ? `  (${more})` : ''}`); if (!ok) failed++; };
async function refused(fn: () => Promise<unknown>) { try { await fn(); return false; } catch (e) { return e instanceof Denied; } }

const filled = (r: StudentRecord) => Object.keys(r.cur).length + Object.values(r.form).filter((f) => Object.keys(f ?? {}).length).length + Object.values(r.lists).flat().length;
const hasPrivate = (r: StudentRecord) => PRIVATE.some((k) => Object.keys(r.form[k] ?? {}).length > 0) || r.lists.diagnoses.length > 0;

async function main() {
  if (!/semel_dev/.test(process.env.DATABASE_URL ?? '')) throw new Error('only on semel_dev');
  const users = (await schoolData()).users as User[];
  const by = (role: string) => users.find((u) => u.role === role)!;
  const coord = by('hachala'), english = by('english'), shiluv = by('shiluv');
  const homeroom = users.find((u) => u.name === 'רונית לוי')!;

  // the coordinator sees everything
  const all = await load(coord.tz, null);
  const allRecs = all.recs as Record<string, StudentRecord>;
  const busy = Object.entries(allRecs).filter(([, r]) => filled(r) > 0).length;
  check('coordinator: gets every file', busy > 0 && Object.values(allRecs).some(hasPrivate), `${busy} files with data`);
  check('coordinator: sees the staff ID numbers', (all.school!.users as User[]).every((u) => /^\d{9}$/.test(u.tz)));

  // the English teacher: her students' ratings, no private pages, no other students
  const en = await load(english.tz, null);
  const enRecs = en.recs as Record<string, StudentRecord>;
  const enSeen = Object.entries(enRecs).filter(([, r]) => filled(r) > 0).map(([sid]) => +sid);
  check('English teacher: sees some files', enSeen.length > 0, `${enSeen.length}`);
  check('English teacher: fewer files than the coordinator', enSeen.length < busy);
  check('English teacher: no private page in any file', !Object.values(enRecs).some(hasPrivate));
  check('English teacher: no one else\'s ID number', (en.school!.users as User[]).filter((u) => u.tz !== english.tz).every((u) => u.tz.startsWith('hidden-')));
  check('coordinator: gets the staff phone numbers', JSON.stringify((all.school!.users as User[]).map((u) => u.phone)) === JSON.stringify(users.map((u) => u.phone)));
  check('English teacher: no one else\'s phone number', (en.school!.users as User[]).filter((u) => u.tz !== english.tz).every((u) => !u.phone));

  // the grade coordinator: phone numbers of the teachers in her grade only
  const rakezet = by('rakezet');
  const rkUsers = (await load(rakezet.tz, null)).school!.users as User[];
  const inGrade = new Set((all.school!.assign as { cls: string; who: string }[]).filter((a) => a.cls.startsWith(rakezet.grades!.rakezet![0])).map((a) => a.who));
  check('grade coordinator: phone numbers of her grade\'s teachers', [...inGrade].every((n) => rkUsers.find((u) => u.name === n)?.phone === users.find((u) => u.name === n)?.phone));
  const others = rkUsers.filter((u) => u.tz !== rakezet.tz && !inGrade.has(u.name) && !['matal', 'yoetzet'].some((r) => u.role === r || u.also?.includes(r as User['role'])));
  check('grade coordinator: no phone numbers of the other teachers', others.length > 0 && others.every((u) => !u.phone), `${others.length} others`);
  check('English teacher: no messages sent to others', ((en.school!.msgs as { to: string[]; from: string }[]) ?? []).every((m) => m.to.includes(english.name) || m.from === english.name));

  // a student of hers, and one who isn't
  const mine = enSeen.find((sid) => allRecs[sid].cur.english !== undefined || true)!;
  const notMine = Object.keys(allRecs).map(Number).find((sid) => !enSeen.includes(sid) && filled(allRecs[sid]) > 0)!;
  const was = allRecs[mine].cur.english?.[0];
  const r1 = await save(english.tz, { recs: { [mine]: [{ p: ['cur', 'english', '0'], v: was === 3 ? 4 : 3 }] } });
  check('English teacher: rates English for her student', (r1.recs![mine] as StudentRecord).cur.english?.[0] === (was === 3 ? 4 : 3));
  await save(english.tz, { recs: { [mine]: [was === undefined ? { p: ['cur', 'english', '0'], d: 1 } : { p: ['cur', 'english', '0'], v: was }] } });
  check('English teacher: can\'t write the development page', await refused(() => save(english.tz, { recs: { [mine]: [{ p: ['form', 'development', 'x'], v: 'y' }] } })));
  check('English teacher: can\'t rate maths', await refused(() => save(english.tz, { recs: { [mine]: [{ p: ['cur', 'math', '0'], v: 1 }] } })));
  check(`English teacher: can't touch a student who isn't hers (${STUDENTS[notMine].cls})`, await refused(() => save(english.tz, { recs: { [notMine]: [{ p: ['cur', 'english', '0'], v: 1 }] } })));
  check('English teacher: can\'t change the assignments', await refused(() => save(english.tz, { school: { assign: [] } })));
  check('English teacher: can\'t change the staff', await refused(() => save(english.tz, { school: { users: [] } })));
  check('English teacher: can\'t move the school up a year', await refused(() => save(english.tz, { school: { rolled: { on: 'x' } } })));
  check('English teacher: can\'t take a student off the list', await refused(() => save(english.tz, { school: { semel: [] } })));
  check('English teacher: can\'t replace the alerts of other pages', await (async () => {
    const before = allRecs[mine].alerts.filter((a) => a.d !== 'english');
    const r = await save(english.tz, { recs: { [mine]: [{ p: ['alerts'], v: [] }] } });
    void r;
    const after = ((await prisma.studentFile.findUniqueOrThrow({ where: { school_sid: { school: 'main', sid: mine } } })).data as unknown as StudentRecord).alerts.filter((a) => a.d !== 'english');
    // put back her own page's alerts as they were
    await save(coord.tz, { recs: { [mine]: [{ p: ['alerts'], v: allRecs[mine].alerts }] } });
    return JSON.stringify(before) === JSON.stringify(after);
  })());

  // the homeroom teacher: private pages of her own class only
  const hr = await load(homeroom.tz, null);
  const hrRecs = hr.recs as Record<string, StudentRecord>;
  const hrClass = STUDENTS.filter((st) => (all.school!.assign as { cls: string; hat: string; who: string }[]).some((a) => a.hat === 'homeroom' && a.who === homeroom.name && a.cls === st.cls)).map((st) => st.i);
  const privOutside = Object.entries(hrRecs).filter(([sid, r]) => hasPrivate(r) && !hrClass.includes(+sid));
  check('homeroom teacher: private pages of her own class', Object.entries(hrRecs).some(([sid, r]) => hasPrivate(r) && hrClass.includes(+sid)));
  check('homeroom teacher: no private pages outside her class', privOutside.length === 0, privOutside.map(([sid]) => STUDENTS[+sid].cls).join(','));

  // the integration teacher: only her own pages
  const sh = await load(shiluv.tz, null);
  const shRecs = Object.values(sh.recs as Record<string, StudentRecord>);
  check('integration teacher: sees some files', shRecs.some((r) => filled(r) > 0));
  check('integration teacher: no ratings outside her pages', shRecs.every((r) => Object.keys(r.cur).every((d) => ['attention', 'motivation', 'emotional', 'social', 'behavior'].includes(d))));

  // a change from others reaches her in the next "since"
  const t0 = new Date(Date.now() - 1000);
  await save(coord.tz, { recs: { [mine]: [{ p: ['notes', 'english', '0'], v: 'בדיקה' }] } });
  const pulled = await load(english.tz, t0);
  check('English teacher: gets the coordinator\'s note in the next update', (pulled.recs?.[mine] as StudentRecord | undefined)?.notes.english?.[0] === 'בדיקה');
  await save(coord.tz, { recs: { [mine]: [{ p: ['notes', 'english', '0'], d: 1 }] } });

  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => prisma.$disconnect());
