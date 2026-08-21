# RentalEscrow — Setup & Run Instructions

This zip contains the full monorepo: a Next.js web app (`apps/web`), an
Express/TypeScript API (`services/api`) with a Prisma/PostgreSQL schema, and
the full git history on branch `claude/rental-escrow-mvp-production-ovngzm`
so you can push it to GitHub yourself once your connector issue is sorted
(`git remote add origin <your-repo-url> && git push -u origin claude/rental-escrow-mvp-production-ovngzm`).

## What works out of the box vs. what needs real credentials

- **Works with zero setup beyond a database**: browsing items, signup/login,
  listing items, creating rentals, the full rental status lifecycle, the
  dashboard, realtime updates (Socket.IO), damage claims — all of the core
  app logic and UI.
- **Needs real third-party credentials to fully complete** (the app still
  runs and fails gracefully without them, but these specific actions won't
  work end-to-end):
  - **Supabase** — user auth and file storage (item photos, inspection
    videos). Without it, signup/login and any upload will fail.
  - **Razorpay** — paying for a rental, refunds, and owner payouts.
  - **Google Gemini** — AI review of the initial inspection video and the
    pickup-vs-return damage comparison.

You need all three configured for the complete flow to work, but you can get
the app running and click through the UI with just a database.

## 1. Prerequisites

- **Node.js 22+** (this was built and tested on Node v22)
- **pnpm 10+** (`corepack enable` will pick up the pinned version automatically,
  or `npm install -g pnpm`)
- **PostgreSQL 16** running locally, or any reachable Postgres instance
- Optional: **Docker + Docker Compose**, if you'd rather not install Postgres/Node locally

## 2. Get accounts & keys (skip any you don't need yet)

1. **Supabase** — create a free project at https://supabase.com
   - Under Project Settings → API, copy the **Project URL** and the
     **service_role key** (not the anon key).
   - Under Storage, create two buckets: `equipment-images` and
     `inspection-videos`. They can be private — the API generates signed
     URLs for access.
2. **Razorpay** — create a test-mode account at https://dashboard.razorpay.com
   - Under Settings → API Keys, generate a test Key ID/Secret.
   - Under Settings → Webhooks, add a webhook pointing at
     `https://<your-public-url>/payments/webhook` (locally, use
     `ngrok http 5000` to get a public URL) subscribed to at least
     `payment.captured`, `payment.failed`, and the `transfer.*` events.
     Copy the **webhook secret** shown when you create it.
3. **Google Gemini** — get an API key at https://aistudio.google.com/apikey

## 3. Configure environment variables

**API** (`services/api/.env`) — copy the root example and fill it in:

```bash
cp .env.example services/api/.env
```

Then edit `services/api/.env` with your `DATABASE_URL`, Razorpay, Supabase,
and Gemini values. See the comments in that file for what each one does and
which are strictly required to boot (the app validates env vars on startup
in `services/api/src/lib/env.ts` and will refuse to start if a required one
is missing).

**Web** (`apps/web/.env.local`):

```bash
cp apps/web/.env.example apps/web/.env.local
```

`NEXT_PUBLIC_RAZORPAY_KEY_ID` should be the **same** Key ID as the API's
`RAZORPAY_KEY_ID` (it's the public/publishable half of the pair).

## 4. Running locally (without Docker)

Install dependencies and set up the database:

```bash
# from the repo root
corepack enable   # or: npm install -g pnpm

# API
cd services/api
pnpm install
pnpm db:generate          # generates the Prisma client
pnpm db:migrate:deploy    # applies all migrations to DATABASE_URL
pnpm dev                  # starts the API on http://localhost:5000
```

In a second terminal:

```bash
# Web (note: apps/web has its own nested pnpm workspace — install from inside it)
cd apps/web
pnpm install
pnpm dev                  # starts the web app on http://localhost:3000
```

Open http://localhost:3000. Sign up as an **owner** to list an item, or as a
**renter** to browse and request rentals.

### Running the API test suite

```bash
cd services/api
pnpm test          # 10 suites / 87 tests, uses jest-mock-extended, no live DB needed
pnpm typecheck
```

## 5. Running with Docker Compose (alternative)

A `docker-compose.yml` is included at the repo root with three services:
`db` (Postgres 16), `api`, and `web`. It reads the same variables from a
`.env` file next to it:

```bash
# repo root
cp .env.example .env
# edit .env: fill in RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET,
# RAZORPAY_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
# GEMINI_API_KEY

docker compose up --build
```

This builds both Dockerfiles (multi-stage, production-only runtime images),
starts Postgres with a healthcheck gate, and brings up the API on `:5000`
and web on `:3000`. Compose does **not** run migrations automatically — after
the first `up`, run once:

```bash
docker compose exec api pnpm db:migrate:deploy
```

## 6. Design notes

The UI (built this session, all under `apps/web`) uses a warm, modern
marketplace aesthetic (cream background, a burnt-orange accent, soft
card shadows) with `framer-motion` for page transitions, staggered list
entrances, hover/tap feedback, and animated toasts — added as the final
step after the full app was verified working end-to-end with a real
headless-browser pass (login, item creation with inspection upload, rental
lifecycle, realtime status push between two browser sessions).

I could not actually open the Mobbin reference link you shared — this
environment's network egress blocks `mobbin.com` — so the visual direction
is my own interpretation of a premium rental-marketplace look rather than a
faithful match to that specific design. If you can share screenshots
instead, I can adjust the styling to match more closely.

## 7. Known limitations

- Frontend doesn't yet expose every backend capability as UI (e.g. owner
  payout-account linking for Razorpay Route is API-only for now).
- Payment and AI features are stubbed gracefully but won't functionally
  complete without real Supabase/Razorpay/Gemini credentials, as noted above.
- Local webhook delivery from Razorpay requires a public URL (ngrok or
  similar) since it can't reach `localhost` directly.
