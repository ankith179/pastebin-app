# Pastebin

A small Pastebin-like web app: store text, get a shareable link, and view the
content through that link. A paste can optionally expire **after a time
limit**, **after a number of views**, both, or never.

Built with **Next.js (App Router, TypeScript)** and **Neon Postgres**, ready
to deploy on **Vercel**.

## Features

- Create a paste with an optional title and get an unguessable share link
  (`/p/<id>`, 10 characters from a 62-symbol alphabet, CSPRNG-generated).
- Optional expiry by time: preset durations (10 minutes to 30 days) or a
  custom number of minutes.
- Optional expiry by views: a maximum view count, including a
  "burn after reading" (1 view) shortcut.
- View page shows the exact content (whitespace preserved), view count,
  remaining views and expiry time, with copy and raw-text actions.
- JSON API (below) with proper status codes: `201` created, `404` not found,
  `410` expired, `400`/`413` validation errors, `429` rate limited.
- Content is rendered as plain text (React escaping), so pasted HTML/JS can
  never execute. Pastes are unlisted and pages send `noindex` +
  `Referrer-Policy: no-referrer` so links do not leak.

## How expiry works (the interesting part)

Viewing a paste must check the time limit, check the view limit, and record
the view as **one atomic step**. If those were separate queries, two people
opening a "1 view left" link at the same moment could both succeed.

So a view is a single SQL statement:

```sql
UPDATE pastes
SET view_count = view_count + 1
WHERE id = $1
  AND (expires_at IS NULL OR expires_at > now())
  AND (max_views IS NULL OR view_count < max_views)
RETURNING *;
```

- A row comes back: the view is allowed and already counted.
- No row: a follow-up delete distinguishes "never existed" (`404`) from
  "existed but expired" (`410`) and removes the dead row so expired content
  does not linger in the database.

The view page is `force-dynamic` with no caching, and links to pastes are
plain anchors (no Next.js prefetch), so a view is only consumed when a human
actually opens the link. Creating a paste does **not** count as a view.

## API

Create a paste:

```http
POST /api/pastes
Content-Type: application/json

{
  "content": "hello world",        // required (aliases: text, body)
  "title": "Greeting",             // optional
  "expiresInMinutes": 60,          // optional (aliases: ttlMinutes, ...)
  "maxViews": 5                    // optional (aliases: viewLimit, ...)
}
```

Response `201`:

```json
{
  "id": "aB3xK9mQ2z",
  "url": "https://your-app.vercel.app/p/aB3xK9mQ2z",
  "path": "/p/aB3xK9mQ2z",
  "expiresAt": "2026-12-13T11:00:00.000Z",
  "maxViews": 5,
  "viewCount": 0,
  "remainingViews": 5
}
```

Fetch a paste (counts as one view): `GET /api/pastes/<id>`
(add `?format=raw`, or use `GET /raw/<id>`, for plain text).
Health check: `GET /api/health`.

Validation: content is required, max 100,000 characters; `maxViews` and the
expiry must be positive whole numbers; an absolute `expiresAt` in the future
is also accepted. Paste creation is rate limited per IP.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (validation, expiry, view counting)
npm run build      # production build
```

Without `DATABASE_URL` the app uses an in-memory store, which is convenient
for local development and tests. **In production set `DATABASE_URL`**:
serverless instances do not share memory, so in-memory pastes would randomly
disappear between requests.

## Deploy (Vercel + Neon, both free)

1. Create a free database at [neon.tech](https://neon.tech) and copy its
   connection string.
2. Push this folder to a GitHub repository (private is fine).
3. Import the repository at [vercel.com/new](https://vercel.com/new).
4. In the Vercel project, add an environment variable
   `DATABASE_URL` = the Neon connection string.
5. Deploy. The `pastes` table is created automatically on first use; no
   migration step is needed.
6. Verify: open the deployed URL, create a paste, open the link in a private
   window, and check `GET /api/health` reports `"storage": "postgres"`.

## Project structure

```
app/
  page.tsx               create-paste form (client component)
  p/[id]/page.tsx        view page (server component, consumes one view)
  raw/[id]/route.ts      plain-text view
  api/pastes/route.ts    POST create (validation + rate limit)
  api/pastes/[id]/route.ts  GET fetch (one view, 404/410 handling)
  api/health/route.ts    health check
lib/
  store.ts               PasteStore interface; Neon Postgres + in-memory impls
  validation.ts          request validation and field aliases
  id.ts                  unguessable id generation
  types.ts               shared types
tests/paste.test.ts      unit tests
```

## Design decisions worth explaining

- **One `PasteStore` interface, two implementations.** Postgres for
  production, in-memory for local dev/tests. The expiry rules live behind
  `consumeView()`, so the UI and API cannot accidentally implement them
  differently.
- **Atomic view consumption** (single `UPDATE ... WHERE ... RETURNING`)
  instead of read-then-write, which would race under concurrent viewers.
- **Lazy expiry + cleanup on access** instead of a cron job: an expired paste
  is rejected the moment anyone asks for it and deleted then. A periodic
  cleanup job would only be needed to reclaim space for pastes nobody ever
  opens again; the `expires_at` index makes that a cheap query to add.
- **Unguessable ids instead of accounts.** 62^10 possibilities with a CSPRNG
  makes link-sharing safe enough for this scope without auth complexity.
  There is deliberately no list/search endpoint.
- **Server-rendered view page** so the content is in the first HTML response
  (fast, works without JavaScript), while the create form is a client
  component for instant feedback and copy-to-clipboard.
- **What I would add next:** optional password protection (hash with
  scrypt/bcrypt), syntax highlighting by language, a cleanup cron for
  never-revisited expired pastes, and abuse controls (CAPTCHA / stricter
  rate limits) if it were public-facing.
