import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../db.js';

export const authRouter = Router();

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    displayName: string;
    avatarSeed: string;
    sessionToken: string;
    isAdmin: boolean;
  };
}

export function extractSessionToken(req: Request): string | null {
  const headerToken = req.headers['x-session-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.rcda_session;
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export async function attachUser(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractSessionToken(req);
  if (token) {
    const user = await prisma.user.findUnique({ where: { sessionToken: token } });
    if (user) {
      req.user = user;
    }
  }
  next();
}

export function requireUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please initialize a session first.' });
    return;
  }
  next();
}

function getExpectedAdminKey(): string | null {
  if (process.env.ADMIN_KEY && process.env.ADMIN_KEY.trim()) {
    return process.env.ADMIN_KEY.trim();
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'royal-arena-admin-2026';
  }
  return null;
}

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: false,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    secure: isProd,
    maxAge: 1000 * 60 * 60 * 24 * 30,
  };
}

export function requirePlatformAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const adminKey = req.headers['x-admin-key'];
  const expected = getExpectedAdminKey();
  if ((expected && adminKey === expected) || req.user?.isAdmin) {
    next();
    return;
  }
  res.status(403).json({ error: 'Platform administrator authorization required.' });
}

authRouter.post('/session', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { displayName, avatarSeed, adminKey } = req.body || {};
    const existingToken = extractSessionToken(req);
    const expectedAdmin = getExpectedAdminKey();
    const isAdminGrant = Boolean(expectedAdmin && adminKey && adminKey === expectedAdmin);

    if (existingToken) {
      const existing = await prisma.user.findUnique({ where: { sessionToken: existingToken } });
      if (existing) {
        const updated = await prisma.user.update({
          where: { id: existing.id },
          data: {
            displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 28) : existing.displayName,
            avatarSeed: typeof avatarSeed === 'string' && avatarSeed.trim() ? avatarSeed.trim() : existing.avatarSeed,
            isAdmin: existing.isAdmin || isAdminGrant,
          },
        });
        res.cookie('rcda_session', updated.sessionToken, getCookieOptions());
        res.json({ user: updated });
        return;
      }
    }

    const cleanName = typeof displayName === 'string' && displayName.trim()
      ? displayName.trim().slice(0, 28)
      : `Commander ${Math.floor(100 + Math.random() * 900)}`;

    const user = await prisma.user.create({
      data: {
        displayName: cleanName,
        avatarSeed: typeof avatarSeed === 'string' && avatarSeed.trim() ? avatarSeed.trim() : uuidv4().slice(0, 8),
        sessionToken: uuidv4(),
        isAdmin: isAdminGrant,
      },
    });

    res.cookie('rcda_session', user.sessionToken, getCookieOptions());
    res.status(201).json({ user });
  } catch (err) {
    console.error('Session error:', err);
    res.status(500).json({ error: 'Failed to create or restore session.' });
  }
});

authRouter.get('/me', attachUser, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: 'No active session' });
    return;
  }
  res.json({ user: req.user });
});

