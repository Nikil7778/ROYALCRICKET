import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const seedPath = path.resolve(process.cwd(), 'prisma', 'seed-players.json');
  if (!fs.existsSync(seedPath)) {
    throw new Error(`Seed file not found at ${seedPath}. Run scripts/fetch_players.py first.`);
  }

  const raw = fs.readFileSync(seedPath, 'utf-8');
  const players = JSON.parse(raw) as any[];
  console.log(`Seeding ${players.length} verified international cricketers...`);

  let created = 0;
  let updated = 0;

  for (const p of players) {
    const existing = await prisma.player.findUnique({ where: { slug: p.slug } });
    if (existing) {
      await prisma.player.update({
        where: { id: existing.id },
        data: {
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
          stats: {
            upsert: {
              update: {
                overallRating: p.stats.overallRating,
                battingRating: p.stats.battingRating,
                bowlingRating: p.stats.bowlingRating,
                fieldingRating: p.stats.fieldingRating,
                testBatAvg: p.stats.testBatAvg ?? null,
                testBowlAvg: p.stats.testBowlAvg ?? null,
                odiBatAvg: p.stats.odiBatAvg ?? null,
                odiBowlAvg: p.stats.odiBowlAvg ?? null,
                t20iBatAvg: p.stats.t20iBatAvg ?? null,
                t20iBowlAvg: p.stats.t20iBowlAvg ?? null,
              },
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
        },
      });
      updated++;
    } else {
      await prisma.player.create({
        data: {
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
  }

  console.log(`Seed complete: ${created} created, ${updated} updated.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

