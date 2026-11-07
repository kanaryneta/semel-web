import { SEED_ASSIGN, SEED_USERS, titleOf } from '../../../../src/config/demoSchool';
import { fail, json } from '../../../../server/http';

/**
 * The demo's made-up staff (name, role, ID number), for "הצג משתמשים לדוגמה" on the sign-in page.
 * Only on a demo server (SEMEL_DEMO=1), and only the demo's own people from the code:
 * never whoever was added in the system (they may be real).
 */
export async function GET() {
  if (process.env.SEMEL_DEMO !== '1') return fail(404, 'לא נמצא.');
  return json(SEED_USERS.map((u) => ({ name: u.name, title: titleOf(u, SEED_ASSIGN), tz: u.tz })));
}
