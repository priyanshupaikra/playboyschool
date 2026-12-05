# Xorbay Play School — Backend (NestJS + Fastify + Prisma + PostgreSQL RLS)

Multi-tenant SaaS & Embedded Fintech API (`/api/v1`) powering the Admin, Teacher/Staff, Family/Student, and Front-Desk Kiosk portals.

## Tech Stack
- **Framework:** NestJS 10 with `@nestjs/platform-fastify`
- **Database:** PostgreSQL with Prisma ORM (`prisma/schema.prisma`) & Row-Level Security (`prisma/rls.sql`)
- **Cache / Sessions / Idempotency:** Redis (`ioredis`) with automatic in-memory fallback in local/test environments
- **Validation:** Zod (`ZodValidationPipe`) + canonical `{ error: { code, message, details } }` envelope (`ApiExceptionFilter`)
- **Realtime:** Server-Sent Events (`GET /api/v1/stream`)

## Prerequisites
- Node.js 20+
- PostgreSQL 15+
- Redis 7+ (optional for local dev; falls back to memory)

## Environment Setup
Copy `.env.example` to `.env` and configure your local database and secrets:
```zsh
cp .env.example .env
```

Example `.env`:
```env
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3001

DATABASE_URL=postgresql://xorbay_app:xorbay_pass@localhost:5432/xorbay_playschool
REDIS_URL=redis://localhost:6379

JWT_SECRET=change-me-in-local-env
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN=30d

REGION_PACK=IN
DEFAULT_TIMEZONE=Asia/Kolkata
```

## Database Migration, RLS & Seed
```zsh
npm install
npx prisma generate
npx prisma migrate dev --name init
psql "$DATABASE_URL" -f prisma/rls.sql
npm run prisma:seed
```

## Running the Backend
```zsh
# Development (watch mode on port 3000)
npm run start:dev

# Production build & start
npm run build
npm run start:prod
```

Health check:
```zsh
curl http://localhost:3000/api/v1/health
```

## Running Tests
```zsh
npm test
```

## Implemented API Modules (`/api/v1`)
- **Auth & Identity:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/otp`, `POST /auth/accept-invite`, `POST /auth/staff-pin`, `GET/PATCH /me`, `POST /devices`
- **Admin & Admissions:** `GET /admin/ratios`, `GET /admin/activities/summary`, `GET /admin/students/birthdays`, `/admissions/*`
- **Workforce & Payroll:** `/staff/*`, `GET /schedules/mine`, `POST /time/clock-in`, `POST /time/clock-out`, `/time/timecards*`, `POST /time-off`, `GET /credentials/mine`, `GET /payroll/export`
- **Teacher & Attendance:** `/teacher/bootstrap`, `/teacher/changes`, `/teacher/sync`, `/teacher/rooms*`, `/attendance/*`, `POST /pickups/verify`
- **Classroom & Safety:** `/activities*`, `/media/*`, `POST /milestones`, `/students/:id/allergies`, `/students/:id/medications`, `/incidents*`, `/lesson-plans`, `GET /menus/today`
- **Billing & Webhooks:** `/billing/*`, `POST /webhooks/:provider` (Stripe / Razorpay HMAC verified)
- **Messaging, Family, Student & SSE:** `/messages/*`, `/announcements`, `/newsletters`, `/messaging/settings`, `/family/*`, `/student/*`, `GET /stream`
