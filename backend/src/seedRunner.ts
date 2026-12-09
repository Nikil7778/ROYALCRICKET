import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './db.js';

export async function seedIfEmpty() {
  const existingCount = await prisma.player.count();
  const seedPath = path.resolve(process.cwd(), 'prisma', 'seed-players.json');
  if (!fs.existsSync(seedPath)) {
    console.warn(`Seed file not found at ${seedPath}. Skipping seed.`);
    return { skipped: true, existingCount };
  }

  const players = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as any[];
  if (existingCount >= players.length) {
    console.log(`Database already has ${existingCount} players. Skipping initial seed.`);
    return { skipped: true, existingCount };
  }

  console.log(`Database has ${existingCount}/${players.length} players. Running fast idempotent batch seed...`);

  const createManyOpts = (data: any[]): any =>
    process.env.DATABASE_URL?.startsWith('postgres') ? { skipDuplicates: true, data } : { data };

  // 1. Batch insert Players (skipDuplicates preserves any existing rows on Postgres)
  await prisma.player.createMany(
    createManyOpts(
      players.map((p) => ({
        slug: p.slug,
        fullName: p.fullName,
        country: p.country,
        countryCode: p.countryCode,
        countryFlag: p.countryFlag,
        primaryCategory: p.primaryCategory,
        secondaryRole: p.secondaryRole,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        activeStatus: p.activeStatus,
        cricketEra: p.cricketEra,
        dateOfBirth: p.dateOfBirth,
        internationalDebut: p.internationalDebut,
        rarity: p.rarity,
        specialTag: p.specialTag,
        isActiveInPool: true,
      }))
    )
  );

  // 2. Map slugs -> IDs
  const dbPlayers = await prisma.player.findMany({ select: { id: true, slug: true } });
  const idBySlug = new Map(dbPlayers.map((r) => [r.slug, r.id]));

  // 3. Batch insert PlayerImages & PlayerStats (skipDuplicates preserves existing rows)
  const imageRows: any[] = [];
  const statsRows: any[] = [];
  for (const p of players) {
    const playerId = idBySlug.get(p.slug);
    if (!playerId) continue;
    imageRows.push({
      playerId,
      imageUrl: p.image?.imageUrl || null,
      imageSource: p.image?.imageSource || null,
      imageAttribution: p.image?.imageAttribution || null,
      status: p.image?.status || (p.image?.imageUrl ? 'AVAILABLE' : 'UNAVAILABLE'),
    });
    statsRows.push({
      playerId,
      overallRating: p.stats.overallRating,
      battingRating: p.stats.battingRating,
      bowlingRating: p.stats.bowlingRating,
      fieldingRating: p.stats.fieldingRating,
      strikeRate: p.stats.strikeRate ?? null,
      economyRate: p.stats.economyRate ?? null,
      testMatches: p.stats.testMatches ?? null,
      testRuns: p.stats.testRuns ?? null,
      testBatAvg: p.stats.testBatAvg ?? null,
      testWickets: p.stats.testWickets ?? null,
      testBowlAvg: p.stats.testBowlAvg ?? null,
      odiMatches: p.stats.odiMatches ?? null,
      odiRuns: p.stats.odiRuns ?? null,
      odiBatAvg: p.stats.odiBatAvg ?? null,
      odiWickets: p.stats.odiWickets ?? null,
      odiBowlAvg: p.stats.odiBowlAvg ?? null,
      t20iMatches: p.stats.t20iMatches ?? null,
      t20iRuns: p.stats.t20iRuns ?? null,
      t20iBatAvg: p.stats.t20iBatAvg ?? null,
      t20iWickets: p.stats.t20iWickets ?? null,
      t20iBowlAvg: p.stats.t20iBowlAvg ?? null,
      statsSource: p.stats.statsSource || null,
    });
  }

  await prisma.playerImage.createMany(createManyOpts(imageRows));
  await prisma.playerStats.createMany(createManyOpts(statsRows));

  const finalCount = await prisma.player.count();
  console.log(`Production seed complete. Total players in database: ${finalCount}`);
  return { skipped: false, created: finalCount - existingCount, total: finalCount };
}

const isDirect = process.argv[1]?.endsWith('seedRunner.js') || process.argv[1]?.endsWith('seedRunner.ts');
if (isDirect) {
  seedIfEmpty()
    .then(() => prisma.$disconnect())
    .catch(async (err) => {
      console.error('Seed runner error:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
