import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

if (process.env.DATABASE_URL?.startsWith('file:')) {
  prisma
    .$executeRawUnsafe('PRAGMA journal_mode = WAL;')
    .then(() => prisma.$executeRawUnsafe('PRAGMA busy_timeout = 5000;'))
    .catch(() => {});
}
