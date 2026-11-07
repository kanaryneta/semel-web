/**
 * Starting the server's data: `npm run db:seed`
 *
 * Puts the demo school in the database (if it isn't there yet) and prints a one-time sign-in code
 * for the inclusion coordinator: she signs in with it, chooses a password, and gives the others their codes.
 * `npm run db:seed -- --all`: a code for everyone on the staff (to try the demo in every role).
 *
 * The codes are printed here only; the database keeps their hash.
 */
import type { User } from '../src/types';
import { issueCode } from '../server/accounts';
import { prisma } from '../server/db';
import { schoolData } from '../server/school';

async function main() {
  const school = await schoolData();
  const users = (school.users as User[]) ?? [];
  const who = process.argv.includes('--all') ? users : users.filter((u) => u.role === 'hachala');
  if (!who.length) throw new Error('אין רכזת הכלה ברשימת הצוות');
  console.log('קודי כניסה (בתוקף 7 ימים, לשימוש אחד):');
  for (const u of who) {
    const { code } = await issueCode(u.tz);
    console.log(`  ${u.name.padEnd(14)} ת״ז ${u.tz}  קוד ${code.slice(0, 4)} ${code.slice(4)}`);
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
