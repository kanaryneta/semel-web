import { fail, json } from '../../../../server/http';
import { pushNew } from '../../../../server/push';
import { sameSecret } from '../../../../server/secrets';

/**
 * Once a day (vercel.json → crons): what came into the bells without anyone changing anything,
 * like "7 days left to fill the files", goes to the phones too.
 * With CRON_SECRET set, only Vercel's scheduler may call it; either way it only sends what is in the bells.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && !sameSecret(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return fail(401, 'no');
  await pushNew(null);
  return json({ ok: true });
}
