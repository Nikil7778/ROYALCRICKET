import { Router, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../db.js';

export const playersRouter = Router();

const STORAGE_ROOT = path.resolve(process.env.STORAGE_ROOT || process.cwd());
const CACHE_DIR = path.join(STORAGE_ROOT, 'cache', 'images');
fs.mkdirSync(CACHE_DIR, { recursive: true });

playersRouter.get('/meta', async (_req: Request, res: Response) => {
  try {
    const [total, byCategory, byCountry, byEra, byStatus] = await Promise.all([
      prisma.player.count({ where: { isActiveInPool: true } }),
      prisma.player.groupBy({ by: ['primaryCategory'], where: { isActiveInPool: true }, _count: true }),
      prisma.player.groupBy({ by: ['country', 'countryCode', 'countryFlag'], where: { isActiveInPool: true }, _count: true }),
      prisma.player.groupBy({ by: ['cricketEra'], where: { isActiveInPool: true }, _count: true }),
      prisma.player.groupBy({ by: ['activeStatus'], where: { isActiveInPool: true }, _count: true }),
    ]);

    res.json({
      total,
      categories: byCategory.map((c) => ({ category: c.primaryCategory, count: c._count })),
      countries: byCountry.map((c) => ({ country: c.country, code: c.countryCode, flag: c.countryFlag, count: c._count })).sort((a, b) => b.count - a.count),
      eras: byEra.map((e) => ({ era: e.cricketEra, count: e._count })),
      statuses: byStatus.map((s) => ({ status: s.activeStatus, count: s._count })),
    });
  } catch (err) {
    console.error('Error fetching player meta:', err);
    res.status(500).json({ error: 'Failed to load player metadata' });
  }
});

playersRouter.get('/', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const country = typeof req.query.country === 'string' ? req.query.country.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const activeStatus = typeof req.query.activeStatus === 'string' ? req.query.activeStatus.trim() : '';
    const era = typeof req.query.era === 'string' ? req.query.era.trim() : '';
    const format = typeof req.query.format === 'string' ? req.query.format.trim().toUpperCase() : '';
    const rarity = typeof req.query.rarity === 'string' ? req.query.rarity.trim().toUpperCase() : '';
    const includeInactive = req.query.includeInactive === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 36));
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'rating';

    const where: any = {};
    if (!includeInactive) {
      where.isActiveInPool = true;
    }
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { country: { contains: search } },
        { secondaryRole: { contains: search } },
      ];
    }
    if (country && country !== 'ALL') {
      where.country = { in: country.split(',').map((s) => s.trim()) };
    }
    if (category && category !== 'ALL') {
      where.primaryCategory = { in: category.split(',').map((s) => s.trim()) };
    }
    if (activeStatus && activeStatus !== 'ALL') {
      where.activeStatus = activeStatus;
    }
    if (era && era !== 'ALL') {
      where.cricketEra = { in: era.split(',').map((s) => s.trim()) };
    }
    if (rarity && rarity !== 'ALL') {
      where.rarity = rarity;
    }
    if (format === 'TEST') {
      where.stats = { testMatches: { gt: 0 } };
    } else if (format === 'ODI') {
      where.stats = { odiMatches: { gt: 0 } };
    } else if (format === 'T20I') {
      where.stats = { t20iMatches: { gt: 0 } };
    }

    const orderBy: any =
      sortBy === 'name'
        ? { fullName: 'asc' }
        : sortBy === 'debut'
          ? { internationalDebut: 'asc' }
          : { stats: { overallRating: 'desc' } };

    const [total, players] = await Promise.all([
      prisma.player.count({ where }),
      prisma.player.findMany({
        where,
        include: { image: true, stats: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      players,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('Error listing players:', err);
    res.status(500).json({ error: 'Failed to query players' });
  }
});

playersRouter.get('/image/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const imgRecord = await prisma.playerImage.findUnique({ where: { playerId: id } });
    if (!imgRecord || imgRecord.status !== 'AVAILABLE') {
      res.status(404).json({ error: 'Image unavailable' });
      return;
    }

    // Serve uploaded local asset if set
    if (imgRecord.localAssetPath) {
      const resolved = path.isAbsolute(imgRecord.localAssetPath)
        ? imgRecord.localAssetPath
        : path.resolve(STORAGE_ROOT, imgRecord.localAssetPath);
      if (fs.existsSync(resolved)) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.sendFile(resolved);
        return;
      }
    }

    if (!imgRecord.imageUrl) {
      res.status(404).json({ error: 'Image unavailable' });
      return;
    }

    const cacheFile = path.join(CACHE_DIR, `${id}.img`);
    const cacheMeta = path.join(CACHE_DIR, `${id}.meta.json`);
    if (fs.existsSync(cacheFile) && fs.existsSync(cacheMeta)) {
      const meta = JSON.parse(fs.readFileSync(cacheMeta, 'utf-8'));
      if (meta.url === imgRecord.imageUrl) {
        res.setHeader('Content-Type', meta.contentType || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.sendFile(cacheFile);
        return;
      }
    }

    const upstream = await fetch(imgRecord.imageUrl, {
      headers: {
        'User-Agent': 'RoyalCricketDraftArena/1.0 (https://github.com/local/royal-cricket)',
      },
    });

    if (!upstream.ok) {
      if (imgRecord.imageUrl.startsWith('https://')) {
        res.redirect(302, imgRecord.imageUrl);
        return;
      }
      res.status(404).json({ error: 'Upstream image fetch failed' });
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await upstream.arrayBuffer());
    try {
      fs.writeFileSync(cacheFile, buf);
      fs.writeFileSync(cacheMeta, JSON.stringify({ url: imgRecord.imageUrl, contentType }));
    } catch {
      // Non-fatal if cache directory is read-only
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.send(buf);
  } catch (err) {
    res.status(404).json({ error: 'Image unavailable' });
  }
});

playersRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const player = await prisma.player.findUnique({
      where: { id: String(req.params.id) },
      include: { image: true, stats: true },
    });
    if (!player) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    res.json({ player });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load player' });
  }
});

