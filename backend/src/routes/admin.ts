import { Router, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { parse as parseCsv } from 'csv-parse/sync';
import { prisma } from '../db.js';
import { AuthenticatedRequest, requirePlatformAdmin } from './auth.js';

export const adminRouter = Router();
adminRouter.use(requirePlatformAdmin);

const STORAGE_ROOT = path.resolve(process.env.STORAGE_ROOT || process.cwd());
const UPLOAD_DIR = path.join(STORAGE_ROOT, 'uploads', 'players');
const CACHE_DIR = path.join(STORAGE_ROOT, 'cache', 'images');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 5 * 1024 * 1024 },
});

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function toIntOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function toFloatOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

adminRouter.post('/players', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const b = req.body;
    if (!b.fullName || !b.country || !b.primaryCategory) {
      res.status(400).json({ error: 'fullName, country, and primaryCategory are required.' });
      return;
    }

    const slug = b.slug ? slugify(String(b.slug)) : slugify(String(b.fullName));
    const existing = await prisma.player.findUnique({ where: { slug } });
    if (existing) {
      res.status(409).json({ error: `Duplicate player slug "${slug}" already exists.` });
      return;
    }

    const imageUrl = b.imageUrl ? String(b.imageUrl).trim() : null;
    const player = await prisma.player.create({
      data: {
        slug,
        fullName: String(b.fullName).trim(),
        country: String(b.country).trim(),
        countryCode: String(b.countryCode || b.country.slice(0, 3).toUpperCase()),
        countryFlag: String(b.countryFlag || '🏏'),
        primaryCategory: String(b.primaryCategory).toUpperCase(),
        secondaryRole: b.secondaryRole ? String(b.secondaryRole) : null,
        battingStyle: b.battingStyle ? String(b.battingStyle) : null,
        bowlingStyle: b.bowlingStyle ? String(b.bowlingStyle) : null,
        activeStatus: String(b.activeStatus || 'UNKNOWN').toUpperCase(),
        cricketEra: String(b.cricketEra || 'MODERN').toUpperCase(),
        dateOfBirth: b.dateOfBirth ? String(b.dateOfBirth) : null,
        internationalDebut: b.internationalDebut ? String(b.internationalDebut) : null,
        rarity: String(b.rarity || 'RARE').toUpperCase(),
        specialTag: b.specialTag ? String(b.specialTag) : null,
        isActiveInPool: b.isActiveInPool !== false,
        image: {
          create: {
            imageUrl,
            imageSource: b.imageSource || (imageUrl ? 'Administrator Provided' : null),
            imageAttribution: b.imageAttribution || null,
            status: imageUrl ? 'AVAILABLE' : 'UNAVAILABLE',
          },
        },
        stats: {
          create: {
            overallRating: Number(b.overallRating) || 78,
            battingRating: Number(b.battingRating) || 75,
            bowlingRating: Number(b.bowlingRating) || 60,
            fieldingRating: Number(b.fieldingRating) || 75,
            strikeRate: toFloatOrNull(b.strikeRate),
            economyRate: toFloatOrNull(b.economyRate),
            testMatches: toIntOrNull(b.testMatches),
            testRuns: toIntOrNull(b.testRuns),
            testBatAvg: toFloatOrNull(b.testBatAvg),
            testWickets: toIntOrNull(b.testWickets),
            testBowlAvg: toFloatOrNull(b.testBowlAvg),
            odiMatches: toIntOrNull(b.odiMatches),
            odiRuns: toIntOrNull(b.odiRuns),
            odiBatAvg: toFloatOrNull(b.odiBatAvg),
            odiWickets: toIntOrNull(b.odiWickets),
            odiBowlAvg: toFloatOrNull(b.odiBowlAvg),
            t20iMatches: toIntOrNull(b.t20iMatches),
            t20iRuns: toIntOrNull(b.t20iRuns),
            t20iBatAvg: toFloatOrNull(b.t20iBatAvg),
            t20iWickets: toIntOrNull(b.t20iWickets),
            t20iBowlAvg: toFloatOrNull(b.t20iBowlAvg),
            statsSource: b.statsSource || 'Admin Entry',
          },
        },
      },
      include: { image: true, stats: true },
    });

    res.status(201).json({ player });
  } catch (err) {
    console.error('Admin create player error:', err);
    res.status(500).json({ error: 'Failed to create player.' });
  }
});

adminRouter.patch('/players/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const b = req.body;
    const existing = await prisma.player.findUnique({ where: { id }, include: { stats: true, image: true } });
    if (!existing) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const updated = await prisma.player.update({
      where: { id },
      data: {
        fullName: b.fullName ?? existing.fullName,
        country: b.country ?? existing.country,
        countryCode: b.countryCode ?? existing.countryCode,
        countryFlag: b.countryFlag ?? existing.countryFlag,
        primaryCategory: b.primaryCategory ? String(b.primaryCategory).toUpperCase() : existing.primaryCategory,
        secondaryRole: b.secondaryRole !== undefined ? b.secondaryRole : existing.secondaryRole,
        battingStyle: b.battingStyle !== undefined ? b.battingStyle : existing.battingStyle,
        bowlingStyle: b.bowlingStyle !== undefined ? b.bowlingStyle : existing.bowlingStyle,
        activeStatus: b.activeStatus ? String(b.activeStatus).toUpperCase() : existing.activeStatus,
        cricketEra: b.cricketEra ? String(b.cricketEra).toUpperCase() : existing.cricketEra,
        rarity: b.rarity ? String(b.rarity).toUpperCase() : existing.rarity,
        specialTag: b.specialTag !== undefined ? b.specialTag : existing.specialTag,
        isActiveInPool: b.isActiveInPool !== undefined ? Boolean(b.isActiveInPool) : existing.isActiveInPool,
        stats: existing.stats && b.stats
          ? {
              update: {
                overallRating: b.stats.overallRating ?? existing.stats.overallRating,
                battingRating: b.stats.battingRating ?? existing.stats.battingRating,
                bowlingRating: b.stats.bowlingRating ?? existing.stats.bowlingRating,
                fieldingRating: b.stats.fieldingRating ?? existing.stats.fieldingRating,
              },
            }
          : undefined,
      },
      include: { image: true, stats: true },
    });

    res.json({ player: updated });
  } catch (err) {
    console.error('Admin update player error:', err);
    res.status(500).json({ error: 'Failed to update player.' });
  }
});

adminRouter.post('/players/:id/photo', upload.single('photo'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const player = await prisma.player.findUnique({ where: { id } });
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    let imageUrl = typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim() ? req.body.imageUrl.trim() : null;
    let localAssetPath: string | null = null;

    if (req.file) {
      const ext = path.extname(req.file.originalname) || '.jpg';
      const targetName = `${id}${ext}`;
      const targetPath = path.join(UPLOAD_DIR, targetName);
      fs.renameSync(req.file.path, targetPath);
      localAssetPath = path.relative(STORAGE_ROOT, targetPath);
      imageUrl = `/api/players/image/${id}`;
    }

    // Clear cached remote file if any
    const cacheFile = path.join(CACHE_DIR, `${id}.img`);
    const cacheMeta = path.join(CACHE_DIR, `${id}.meta.json`);
    if (fs.existsSync(cacheFile)) fs.unlinkSync(cacheFile);
    if (fs.existsSync(cacheMeta)) fs.unlinkSync(cacheMeta);

    const status = imageUrl || localAssetPath ? 'AVAILABLE' : 'UNAVAILABLE';
    const image = await prisma.playerImage.upsert({
      where: { playerId: id },
      update: {
        imageUrl,
        localAssetPath,
        imageSource: req.body?.imageSource || (localAssetPath ? 'Administrator Upload' : 'Updated URL'),
        imageAttribution: req.body?.imageAttribution || null,
        status,
      },
      create: {
        playerId: id,
        imageUrl,
        localAssetPath,
        imageSource: req.body?.imageSource || (localAssetPath ? 'Administrator Upload' : 'Updated URL'),
        imageAttribution: req.body?.imageAttribution || null,
        status,
      },
    });

    res.json({ image });
  } catch (err) {
    console.error('Photo update error:', err);
    res.status(500).json({ error: 'Failed to update player photograph.' });
  }
});

adminRouter.delete('/players/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const hard = req.query.hard === 'true';
    if (hard) {
      await prisma.player.delete({ where: { id } });
      res.json({ deleted: true, mode: 'hard' });
    } else {
      const updated = await prisma.player.update({
        where: { id },
        data: { isActiveInPool: false },
      });
      res.json({ player: updated, mode: 'deactivated' });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete or deactivate player.' });
  }
});

adminRouter.post('/players/import', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { format, data } = req.body || {};
    let rows: any[] = [];

    if (format === 'csv' && typeof data === 'string') {
      rows = parseCsv(data, { columns: true, skip_empty_lines: true, trim: true });
    } else if (Array.isArray(data)) {
      rows = data;
    } else if (typeof data === 'string') {
      rows = JSON.parse(data);
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No player records provided.' });
      return;
    }

    let imported = 0;
    const duplicates: string[] = [];
    const errors: string[] = [];

    for (const row of rows) {
      try {
        const fullName = String(row.fullName || row.full_name || '').trim();
        const country = String(row.country || '').trim();
        const primaryCategory = String(row.primaryCategory || row.primary_category || '').toUpperCase().trim();
        if (!fullName || !country || !['BATTER', 'ALL_ROUNDER', 'BOWLER', 'WICKETKEEPER'].includes(primaryCategory)) {
          errors.push(`Invalid record: ${fullName || 'Unnamed'}`);
          continue;
        }
        const slug = slugify(String(row.slug || fullName));
        const existing = await prisma.player.findUnique({ where: { slug } });
        if (existing) {
          duplicates.push(fullName);
          continue;
        }

        const imageUrl = row.imageUrl || row.image_url || row.image?.imageUrl || null;
        const statsObj = row.stats || row;

        await prisma.player.create({
          data: {
            slug,
            fullName,
            country,
            countryCode: String(row.countryCode || row.country_code || country.slice(0, 3).toUpperCase()),
            countryFlag: String(row.countryFlag || row.country_flag || '🏏'),
            primaryCategory,
            secondaryRole: row.secondaryRole || row.secondary_role || null,
            battingStyle: row.battingStyle || row.batting_style || null,
            bowlingStyle: row.bowlingStyle || row.bowling_style || null,
            activeStatus: String(row.activeStatus || row.active_status || 'UNKNOWN').toUpperCase(),
            cricketEra: String(row.cricketEra || row.cricket_era || 'MODERN').toUpperCase(),
            dateOfBirth: row.dateOfBirth || row.date_of_birth || null,
            internationalDebut: row.internationalDebut || row.international_debut || null,
            rarity: String(row.rarity || 'RARE').toUpperCase(),
            specialTag: row.specialTag || row.special_tag || null,
            image: {
              create: {
                imageUrl: imageUrl ? String(imageUrl) : null,
                imageSource: row.imageSource || row.image_source || row.image?.imageSource || null,
                imageAttribution: row.imageAttribution || row.image_attribution || row.image?.imageAttribution || null,
                status: imageUrl ? 'AVAILABLE' : 'UNAVAILABLE',
              },
            },
            stats: {
              create: {
                overallRating: Number(statsObj.overallRating ?? statsObj.overall_rating) || 78,
                battingRating: Number(statsObj.battingRating ?? statsObj.batting_rating) || 75,
                bowlingRating: Number(statsObj.bowlingRating ?? statsObj.bowling_rating) || 60,
                fieldingRating: Number(statsObj.fieldingRating ?? statsObj.fielding_rating) || 75,
                strikeRate: toFloatOrNull(statsObj.strikeRate ?? statsObj.strike_rate),
                economyRate: toFloatOrNull(statsObj.economyRate ?? statsObj.economy_rate),
                testMatches: toIntOrNull(statsObj.testMatches),
                testRuns: toIntOrNull(statsObj.testRuns),
                testBatAvg: toFloatOrNull(statsObj.testBatAvg),
                testWickets: toIntOrNull(statsObj.testWickets),
                testBowlAvg: toFloatOrNull(statsObj.testBowlAvg),
                odiMatches: toIntOrNull(statsObj.odiMatches),
                odiRuns: toIntOrNull(statsObj.odiRuns),
                odiBatAvg: toFloatOrNull(statsObj.odiBatAvg),
                odiWickets: toIntOrNull(statsObj.odiWickets),
                odiBowlAvg: toFloatOrNull(statsObj.odiBowlAvg),
                t20iMatches: toIntOrNull(statsObj.t20iMatches),
                t20iRuns: toIntOrNull(statsObj.t20iRuns),
                t20iBatAvg: toFloatOrNull(statsObj.t20iBatAvg),
                t20iWickets: toIntOrNull(statsObj.t20iWickets),
                t20iBowlAvg: toFloatOrNull(statsObj.t20iBowlAvg),
                statsSource: statsObj.statsSource || 'Batch Import',
              },
            },
          },
        });
        imported++;
      } catch (innerErr) {
        errors.push(`Failed row: ${String(innerErr)}`);
      }
    }

    res.json({ imported, duplicates, errors });
  } catch (err) {
    console.error('Import error:', err);
    res.status(500).json({ error: 'Import failed.' });
  }
});

adminRouter.get('/rooms', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const rooms = await prisma.room.findMany({
      include: {
        settings: true,
        participants: { select: { id: true, displayName: true, isAdmin: true, isReady: true, isConnected: true } },
        playingXIs: { select: { id: true, teamName: true, participantId: true, submittedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ rooms });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load rooms.' });
  }
});

adminRouter.delete('/rooms/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await prisma.room.delete({ where: { id: String(req.params.id) } });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete room.' });
  }
});

