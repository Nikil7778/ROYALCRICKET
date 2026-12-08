import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './db.js';

export async function seedIfEmpty() {
  const existingCount = await prisma.player.count();
  if (existingCount > 0) {
    console.log(`Database already has ${existingCount} players. Skipping initial seed.`);
    return { skipped: true, existingCount };
  }

  const seedPath = path.resolve(process.cwd(), 'prisma', 'seed-players.json');
  if (!fs.existsSync(seedPath)) {
    console.warn(`Seed file not found at ${seedPath}. Skipping seed.`);
    return { skipped: true, existingCount: 0 };
  }

  const players = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as any[];
  console.log(`Empty player pool detected. Seeding ${players.length} verified international cricketers...`);

  let created = 0;
  for (const p of players) {
    await prisma.player.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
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
        image: {
          create: {
            imageUrl: p.image?.imageUrl || null,
            imageSource: p.image?.imageSource || null,
            imageAttribution: p.image?.imageAttribution || null,
            status: p.image?.status || (p.image?.imageUrl ? 'AVAILABLE' : 'UNAVAILABLE'),
          },
        },
        stats: {
          create: {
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
          },
        },
      },
    });
    created++;
  }

  console.log(`Initial production seed complete: ${created} players inserted.`);
  return { skipped: false, created };
}

// Allow running directly as `node dist/seedRunner.js`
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
