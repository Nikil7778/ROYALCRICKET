import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Server as SocketServer } from 'socket.io';
import { prisma } from './db.js';
import { attachUser, authRouter } from './routes/auth.js';
import { playersRouter } from './routes/players.js';
import { roomsRouter } from './routes/rooms.js';
import { adminRouter } from './routes/admin.js';
import { initSocketHandlers, stopSocketTimer } from './socket.js';

const PORT = Number(process.env.PORT) || 4000;
const IS_PROD = process.env.NODE_ENV === 'production';
const STORAGE_ROOT = path.resolve(process.env.STORAGE_ROOT || process.cwd());

const configuredOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    ...configuredOrigins,
    ...(IS_PROD ? [] : ['http://127.0.0.1:5173', 'http://localhost:4000', 'http://127.0.0.1:4000']),
  ])
);

const app = express();
app.set('trust proxy', 1);

const server = http.createServer(app);

const corsOptions: cors.CorsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes(normalized) || allowedOrigins.includes('*')) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
};

const io = new SocketServer(server, {
  cors: corsOptions,
});

app.use(cors(corsOptions));

// Security response headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

// Lightweight IP rate limiter for auth, room & admin routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down momentarily.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

app.use(express.json({ limit: '15mb' }));
app.use(cookieParser());
app.use(attachUser);

app.use('/uploads', express.static(path.join(STORAGE_ROOT, 'uploads')));

async function handleHealthCheck(_req: Request, res: Response) {
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    const playerCount = await prisma.player.count();
    res.json({
      status: 'ok',
      service: 'royal-cricket-draft-arena',
      environment: process.env.NODE_ENV || 'development',
      database: 'connected',
      playerCount,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  } catch (err) {
    console.error('Healthcheck failed:', err);
    res.status(503).json({
      status: 'degraded',
      service: 'royal-cricket-draft-arena',
      database: 'disconnected',
    });
  }
}

app.get('/health', handleHealthCheck);
app.get('/api/health', handleHealthCheck);

app.use('/api/auth', rateLimit(180, 60_000), authRouter);
app.use('/api/players', playersRouter);
app.use('/api/rooms', rateLimit(300, 60_000), roomsRouter);
app.use('/api/admin', rateLimit(120, 60_000), adminRouter);

// Serve built frontend bundle locally when not deployed separately
const frontendDist = path.resolve(process.cwd(), '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/socket.io') ||
      req.path.startsWith('/uploads') ||
      req.path === '/health'
    ) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      service: 'royal-cricket-draft-arena-api',
      status: 'running',
      health: '/health',
    });
  });
}

initSocketHandlers(io);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Royal Cricket Draft Arena server listening on port ${PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  stopSocketTimer();
  io.close();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(async () => {
    await prisma.$disconnect();
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
