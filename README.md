# Royal Cricket Draft Arena

**Tagline:** *Draft Your Legends. Build Your Legacy.*

A real-time multiplayer international cricket collectible card drafting and team-building platform built with React, TypeScript, Tailwind CSS, Framer Motion, Node.js, Express, Socket.IO, and Prisma ORM.

## Architecture

- **`frontend/`**: Vite + React 19 + TypeScript + Tailwind CSS + Framer Motion + Socket.IO Client
- **`backend/`**: Node.js + Express + Socket.IO + Prisma ORM (SQLite local dev default; switchable to PostgreSQL via `DATABASE_URL`)
- **`scripts/`**: Wikipedia / Wikimedia Commons verified international cricketer extraction pipeline (`fetch_players.py`)
- **`tests/`**: Automated multi-user Socket.IO & REST verification suite (`run-all.mjs`)

## Local Setup & Run

1. **Install dependencies** (already installed if bootstrapped):
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. **Configure environment (`backend/.env`)**:
   ```env
   DATABASE_URL="file:./dev.db"
   PORT=4000
   CORS_ORIGIN="http://localhost:5173"
   ADMIN_KEY="royal-arena-admin-2026"
   ```
   *(To use PostgreSQL in production, update `provider = "postgresql"` in `backend/prisma/schema.prisma` and set `DATABASE_URL` to your Postgres connection string.)*

3. **Initialize database & seed verified international cricketers**:
   ```bash
   npm --prefix backend run prisma:push
   npm run seed
   ```

4. **Start Backend & Frontend**:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   Open `http://localhost:5173`.

## Card Stack Formula

For $U$ joined participants ($2 \le U \le 10$):
- **Batters**: $U \times 12$
- **All-Rounders**: $U \times 12$
- **Bowlers**: $U \times 12$
- **Wicketkeepers**: $U \times 5$
- **Total (at 10 users)**: `410` unique international cricketer cards.

## Automated Verification Suite

With the backend running on port `4000`:
```bash
npm test
```
Covers all 8 mandatory test scenarios: 2-user full lifecycle, 10-user 410-card stack & turn rotation, pass limits & category resets, Next Set synchronization, duplicate pick prevention, browser refresh & Socket.IO reconnection, Playing XI composition validation, and Admin console security.

