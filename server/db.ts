import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

/**
 * One database client per server process. In development Next.js reloads modules on every change:
 * keeping the client on globalThis stops each reload from opening a new pool of connections.
 */
const g = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  const adapter = new PrismaPg({
    // the pooled connection (Neon's pooler): a serverless site may open many at once
    connectionString: process.env.DATABASE_URL,
    // from Israel, opening a connection to Frankfurt takes a moment: keep them longer while developing
    idleTimeoutMillis: process.env.NODE_ENV === 'production' ? 10_000 : 5 * 60_000,
  });
  return new PrismaClient({ adapter });
}

export const prisma = g.prisma ?? create();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;
