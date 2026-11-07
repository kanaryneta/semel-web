/**
 * Starting the server's data: `npm run db:seed`
 *
 * Puts the demo school in the database (if it isn't there yet) and prints a temporary password
 * for the inclusion coordinator: she signs in with it, chooses her own, and resets the others' passwords.
 * `npm run db:seed -- --all`: a temporary password for everyone on the staff (to try the demo in every role).
 * It resets the passwords it prints (development only).
 *
 * They are printed here only; the database keeps their hash.
 */
import type { User } from '../src/types';
import { resetPassword } from '../server/accounts';
import { newCode } from '../server/secrets';
import { prisma } from '../server/db';
import { schoolData } from '../server/school';
import { hasRole } from '../src/config/demoSchool';

async function main() {
  const school = await schoolData();
  const users = (school.users as User[]) ?? [];
  const who = process.argv.includes('--all') ? users : users.filter((u) => hasRole(u, 'hachala'));
  if (!who.length) throw new Error('אין רכזת הכלה ברשימת הצוות');
  console.log('סיסמאות זמניות (בתוקף 7 ימים, לכניסה אחת, ואז בוחרים סיסמה):');
  for (const u of who) {
    const temp = newCode();
    const r = await resetPassword(u.tz, temp);
    console.log(`  ${u.name.padEnd(14)} ת״ז ${u.tz}  ${'error' in r ? r.error : temp}`);
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
