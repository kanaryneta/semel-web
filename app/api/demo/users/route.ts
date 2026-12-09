import { demoPeople, isDemo } from '../../../../server/demo';
import { fail, json } from '../../../../server/http';

/**
 * The demo's people for the quick sign-in on the sign-in page (name, role, ID number).
 * Only on a demo server (SEMEL_DEMO=1), and only the demo's own made-up people from the code.
 */
export async function GET() {
  if (!isDemo()) return fail(404, 'לא נמצא.');
  return json(demoPeople());
}
