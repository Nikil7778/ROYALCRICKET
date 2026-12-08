import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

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

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('ERROR: DATABASE_URL environment variable is not set.');
    process.exit(1);
  }

  process.env.DIRECT_URL = resolveIpv4DirectUrl(process.env.DATABASE_URL, process.env.DIRECT_URL);

  if (process.env.DATABASE_URL.startsWith('postgres')) {
    console.log('Running Prisma PostgreSQL migrations...');
    const prismaCli = path.resolve(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(
      process.execPath,
      [prismaCli, 'migrate', 'deploy', '--schema=prisma/schema.postgres.prisma'],
      { stdio: 'inherit', env: process.env }
    );

    const { seedIfEmpty } = await import('../dist/seedRunner.js');
    await seedIfEmpty();
  }

  console.log('Launching Royal Cricket Draft Arena backend...');
  await import('../dist/index.js');
}

main().catch((err) => {
  console.error('Production startup failed:', err);
  process.exit(1);
});
