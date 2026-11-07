import { ROLE_ORDER, SEED_ASSIGN, SEED_USERS, titleOf } from '../../../../src/config/demoSchool';
import { fail, json } from '../../../../server/http';

/** not in the sample list */
const LEFT_OUT = ['דוד כהן', 'יעל שושן'];

/**
 * The demo's people for "הצג משתמשים לדוגמה" on the sign-in page (name, role, ID number):
 * the browser demo's quick sign-in people, in the roles' order, without the second homeroom teacher
 * and the English teacher (the user's choice).
 * Only on a demo server (SEMEL_DEMO=1), and only the demo's own people from the code:
 * never whoever was added in the system (they may be real).
 */
export async function GET() {
  if (process.env.SEMEL_DEMO !== '1') return fail(404, 'לא נמצא.');
  const people = SEED_USERS.filter((u) => u.demo && !LEFT_OUT.includes(u.name)).sort((x, y) => ROLE_ORDER.indexOf(x.role) - ROLE_ORDER.indexOf(y.role));
  return json(people.map((u) => ({ name: u.name, title: titleOf(u, SEED_ASSIGN), tz: u.tz })));
}
