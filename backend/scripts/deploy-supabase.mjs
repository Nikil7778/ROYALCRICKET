import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import dotenv from 'dotenv';

const prodEnvPath = path.resolve(process.cwd(), '.env.production');
if (fs.existsSync(prodEnvPath)) {
  dotenv.config({ path: prodEnvPath, override: true });
}

if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.startsWith('postgres')) {
  console.error('Missing valid PostgreSQL DATABASE_URL in backend/.env.production or environment.');
  process.exit(1);
}

function resolveIpv4DirectUrl(dbUrl, directUrl) {
  try {
    const dbParsed = new URL(dbUrl);
    const dirParsed = directUrl ? new URL(directUrl) : null;
    if (
      dbParsed.hostname.includes('pooler.supabase.com') &&
      (!dirParsed || /^db\.[a-z0-9]+\.supabase\.co$/i.test(dirParsed.hostname))
    ) {
      const poolerSession = new URL(dbUrl);
      poolerSession.port = '5432';
      poolerSession.searchParams.delete('pgbouncer');
      return poolerSession.toString();
    }
  } catch {
    // ignore URL parse error
  }
  return directUrl || dbUrl;
}

process.env.DIRECT_URL = resolveIpv4DirectUrl(process.env.DATABASE_URL, process.env.DIRECT_URL);

const prismaCli = path.resolve(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');

console.log('1) Generating Prisma Client for PostgreSQL...');
execFileSync(process.execPath, [prismaCli, 'generate', '--schema=prisma/schema.postgres.prisma'], {
  stdio: 'inherit',
  env: process.env,
});

console.log('2) Applying non-destructive PostgreSQL migrations (prisma migrate deploy)...');
execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema=prisma/schema.postgres.prisma'], {
  stdio: 'inherit',
  env: process.env,
});

console.log('3) Checking player pool & seeding if empty...');
const { prisma } = await import('../dist/db.js');
const { seedIfEmpty } = await import('../dist/seedRunner.js');
await seedIfEmpty();

const counts = await prisma.player.groupBy({ by: ['primaryCategory'], _count: true });
const total = await prisma.player.count();
console.log('Supabase PostgreSQL verified. Total players:', total, 'Breakdown:', counts);
await prisma.$disconnect();
