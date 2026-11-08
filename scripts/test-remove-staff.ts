/**
 * A check of taking a teacher off the staff (Store.removeUser, and the server's rule in server/access.ts), with no database:
 *   npx tsx scripts/test-remove-staff.ts
 * (On the server, the teacher's password is also deleted when the staff list is saved: server/data.ts.)
 */
import { Store, type Persisted } from '../src/store';
import { BASE_SCHOOL, ROLES, SEED_ASSIGN, SEED_REMOVED, SEED_SEMEL, SEED_USERS, applySchool, gradesOf, hasRole } from '../src/config/demoSchool';
import { seed } from '../src/lib/seed';
import { accessFor, Denied } from '../server/access';
import type { User } from '../src/types';

let failed = 0;
const check = (name: string, ok: boolean, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !more ? '' : `  (${more})`}`); if (!ok) failed++; };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function store(as: string) {
  applySchool(BASE_SCHOOL);
  const data = { school: clone(BASE_SCHOOL), recs: seed(), scale: 1, myTags: {}, users: clone(SEED_USERS), assign: clone(SEED_ASSIGN), semel: clone(SEED_SEMEL), removed: clone(SEED_REMOVED) } as Persisted;
  const s = new Store(data);
  s.ui.user = as;
  s.toast = () => {};
  return s;
}
const coord = ROLES.hachala.id;

// a homeroom teacher who left: her class passes to another teacher
let s = store(coord);
const hr = SEED_ASSIGN.find((a) => a.cls === 'ח׳1' && a.hat === 'homeroom')!.who;
const spare = SEED_USERS.find((u) => u.name === 'עדי מור')!;
check('a homeroom teacher can be removed', s.cantRemove(hr) === null);
check('removed, her class goes to the teacher chosen', s.removeUser(hr, spare.name) === null && !s.userByName(hr) && s.assigned('ח׳1', 'homeroom') === spare.name && hasRole(s.userByName(spare.name), 'mechanech'));

// left empty
s = store(coord);
const places = s.assignsOf(ROLES.english.name).length;
check('removed with her places left empty', places > 0 && s.removeUser(ROLES.english.name, null) === null && s.assignsOf(ROLES.english.name).length === 0 && !s.data.assign.some((a) => a.who === ROLES.english.name));

// the counsellor: her grade goes with the one who takes over
s = store(coord);
const counsellor = SEED_USERS.find((u) => hasRole(u, 'yoetzet'))!;
const grades = gradesOf(counsellor, 'yoetzet');
s.removeUser(counsellor.name, spare.name);
check('the counsellor\'s grade passes to the one who takes over', gradesOf(s.userByName(spare.name), 'yoetzet').join() === grades.join());

// what she can't do
s = store(coord);
check('not herself', !!s.cantRemove(ROLES.hachala.name) && s.removeUser(ROLES.hachala.name, null) !== null && !!s.userByName(ROLES.hachala.name));
check('only the inclusion coordinator', !!store(ROLES.mechanech.id).cantRemove(ROLES.english.name));

// the server: the coordinator can't take herself off, and an inclusion coordinator always stays
applySchool(BASE_SCHOOL);
const school: Record<string, unknown> = { school: BASE_SCHOOL, users: SEED_USERS, assign: SEED_ASSIGN, semel: SEED_SEMEL, removed: SEED_REMOVED };
const a = accessFor(school, seed(), coord);
const refused = (users: User[]) => { try { a.checkSchool(school, { users }); return false; } catch (e) { return e instanceof Denied; } };
check('server: removing a teacher is allowed', !refused(SEED_USERS.filter((u) => u.name !== hr)));
check('server: removing herself is refused', refused(SEED_USERS.filter((u) => u.tz !== coord)));
const t = accessFor(school, seed(), ROLES.mechanech.id);
check('server: a teacher can\'t remove anyone', (() => { try { t.checkSchool(school, { users: SEED_USERS.slice(1) }); return false; } catch (e) { return e instanceof Denied; } })());

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
