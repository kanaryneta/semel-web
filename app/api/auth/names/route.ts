import { json } from '../../../../server/http';
import { schoolData } from '../../../../server/school';
import type { User } from '../../../../src/types';

/**
 * The staff's full names, for the "שם מלא" list on the sign-in page (type and the list narrows).
 * Names only: never ID numbers, roles or anything else, and the sign-in still checks the name against the ID number.
 */
export async function GET() {
  const users = ((await schoolData()).users as User[] | undefined) ?? [];
  const names = [...new Set(users.map((u) => u.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
  return json(names, 200, { 'Cache-Control': 'no-store' });
}
