import { json, sameOrigin, fail } from '../../../../server/http';
import { audit, currentTz, endSession } from '../../../../server/session';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (tz) await audit(req, tz, 'logout');
  return json({ ok: true }, 200, { 'Set-Cookie': await endSession(req) });
}
