# Workshop Flow

Web app to manage work orders for a single workshop. Internal use only (no customer access in v1).

## Status

- `api/`: Express API with JWT auth, temporary-password change flow, admin user management, and create/list work orders.
- `web/`: not started (Next.js planned).

## Stack

- API: Node.js, Express, TypeScript, Prisma, PostgreSQL, Socket.IO.
- Web: Next.js (planned).

## Requirements

- Node.js
- PostgreSQL

## Setup

1. Create `api/.env`:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/workshop_flow?schema=public"
DATABASE_URL_TEST="postgresql://USER:PASSWORD@HOST:5432/workshop_flow_test?schema=public"
JWT_SECRET="change-me"
SEED_ADMIN_USERNAME="admin"
SEED_ADMIN_PASSWORD="change-me-123"
```

2. Install dependencies:

```bash
cd api
npm install
```

3. Apply migrations:

```bash
cd api
npx prisma migrate deploy
npx prisma generate
```

4. Seed the first admin (temporary password, must be changed on first login):

```bash
cd api
npm run seed
```

## Run

```bash
cd api
npm run dev
```

API: `http://localhost:3001` (`GET /health`).

## Tests

```bash
cd api
npm test
```

Uses `DATABASE_URL_TEST` and runs `tests/*.test.ts` serially.

## Project structure

- `api/src/routes/` - HTTP routes
- `api/src/middlewares/` - auth and role guards
- `api/src/lib/` - Prisma client and auth helpers
- `api/src/scripts/` - maintenance scripts (admin seed)
- `api/prisma/` - Prisma schema and migrations
- `api/tests/` - integration tests (`node:test`)
- `docs/spec.md` - product spec (Spanish)

## Notes

- Do not commit `.env` or `node_modules/`.
- Code, names, and commits in English; UI text in Spanish.
