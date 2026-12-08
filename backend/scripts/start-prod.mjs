import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('ERROR: DATABASE_URL environment variable is not set.');
    process.exit(1);
  }

  // Fallback DIRECT_URL to DATABASE_URL if user only configured DATABASE_URL
  if (!process.env.DIRECT_URL) {
    process.env.DIRECT_URL = process.env.DATABASE_URL;
  }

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
