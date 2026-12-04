# Abide — Operator portal

Login + well-inventory portal for Alberta upstream operators.

Multi-tenant Next.js 15 app. In Phase 1 you can:

- Sign in (stub mode for local dev, WorkOS AuthKit for staging/prod).
- See a dashboard of your well counts and operator-entered liability totals.
- Browse your well inventory — filtered by tenant, server-side only.

The four-figure cost model is preserved: **AER-official**, **AER-derived**,
**operator-assumption**, **model** are separate columns. The scaffold never
populates AER figures from thin air — they stay empty until a reconciliation
run against the AER Well Licence List produces them.

Abide is a product of Hopatoo Innovation.

---

## Local setup

Requires: Node 20+, Docker (for the local Postgres), npm.

```bash
# 1. Install
npm install

# 2. Start Postgres (pgvector/pgvector:pg16)
docker compose up -d

# 3. Env — copy the template, no edits needed for stub mode
cp .env.example .env.local

# 4. Generate Prisma client + create tables
npx prisma generate
npx prisma db push

# 5. Run
npm run dev
```

Then open **http://localhost:3000**:

- Click **Sign in**.
- Pick any email, a tenant slug (e.g. `demo-operator`), and a role, then submit.
- You land on `/dashboard`. The first login for a given tenant slug seeds a
  dozen demo wells so you can see the inventory view immediately.

Different tenant slugs are isolated: log in as `acme@test` with slug
`acme-energy`, you only see Acme's wells; switch slug to `demo-operator` and
you only see that tenant's wells.

## Auth modes

Set `AUTH_MODE` in `.env.local`:

- `stub` (default) — local-only form login. Writes a signed cookie. Only
  active when `AUTH_MODE=stub`; the `/login` form 404s otherwise.
- `workos` — real [WorkOS AuthKit](https://workos.com/docs/user-management).
  Fill in `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_COOKIE_PASSWORD`
  (`openssl rand -base64 32`), and `WORKOS_REDIRECT_URI`. Tenant resolution
  happens via WorkOS org id → `Tenant.workosOrgId` lookup.

The `/login` form, the stub cookie, and `setStubSession()` all throw in
`workos` mode. Nothing in `src/lib/auth.ts` or `src/lib/tenant.ts` reads a
tenant id from a client header, query, or body — ever. Those modules are
marked `"server-only"` so they cannot be imported into a client bundle.

## Routes

| Route         | Who                   | Purpose                                   |
| ------------- | --------------------- | ----------------------------------------- |
| `/`           | public                | Marketing landing                         |
| `/login`      | public                | Stub form (dev) or WorkOS redirect        |
| `/dashboard`  | signed-in             | Well counts + operator liability totals   |
| `/inventory`  | signed-in             | Your well list, tenant-filtered           |
| `/closure`    | signed-in             | Scenario planner (Phase 2)                |
| `/assistant`  | signed-in             | Grounded Q&A over AER directives (Phase 2)|
| `/settings`   | signed-in             | Tenant + session info                     |

## Data model

See [`prisma/schema.prisma`](prisma/schema.prisma). Key invariants:

- Every data-bearing model has a `tenantId` column and a tenant index.
- `Well` has four distinct cost columns, one per source.
- `CostSource` enum appears on `ClosurePlanLine` so every planned figure
  carries its own provenance.
- `Directive` + `DirectiveSection` are reserved for the RAG assistant; a
  `vector(1536)` column will be added via a migration once embeddings land.

## Scripts

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Next.js dev server                  |
| `npm run build`     | Production build                    |
| `npm run typecheck` | `tsc --noEmit`                      |
| `npm run db:up`     | `docker compose up -d`              |
| `npm run db:push`   | `prisma db push`                    |
| `npm run db:generate` | `prisma generate`                 |

## Deployment (Vercel + Neon)

Production target: **www.abideregulatory.com**.

1. **Create the Vercel project**
   - Go to [vercel.com/new](https://vercel.com/new) → **Import Git Repository** → pick `tarsenault/abideregulatory`.
   - Framework preset: Next.js (auto-detected).
   - Root dir: `./`.
   - Build command: leave as default — our `package.json` already runs `prisma generate && next build`.

2. **Env vars** (Project Settings → Environment Variables → Production)

   | Name                   | Value                                                                 |
   | ---------------------- | --------------------------------------------------------------------- |
   | `DATABASE_URL`         | Neon **pooled** URL (hostname contains `-pooler.`)                    |
   | `DIRECT_URL`           | Neon **direct** URL (same hostname minus `-pooler`)                   |
   | `AUTH_MODE`            | `stub` (dev-demo) or `workos` (real sign-in)                          |
   | `NEXT_PUBLIC_APP_URL`  | `https://www.abideregulatory.com`                                     |
   | `WORKOS_API_KEY`       | from WorkOS dashboard (only if `AUTH_MODE=workos`)                    |
   | `WORKOS_CLIENT_ID`     | from WorkOS dashboard                                                 |
   | `WORKOS_COOKIE_PASSWORD` | `openssl rand -base64 32`                                           |
   | `WORKOS_REDIRECT_URI` | `https://www.abideregulatory.com/api/auth/callback`                   |

3. **First-run DB setup** (once, from your laptop pointing at prod Neon)
   ```bash
   DATABASE_URL="<neon direct url>" DIRECT_URL="<neon direct url>" \
     npx prisma@6 db push
   ```
   Prisma will create tables + enable pgvector/pgcrypto extensions on Neon.

4. **Custom domain**
   - Vercel → Project → **Settings → Domains** → add `www.abideregulatory.com` and `abideregulatory.com`.
   - Vercel will show the DNS records. At your registrar:
     - `www` → **CNAME** → `cname.vercel-dns.com`
     - apex (`@`) → **A** → `76.76.21.21`
   - Wait for propagation (a few minutes). Vercel issues an SSL cert automatically.

5. **Push to deploy.** Every `git push origin main` triggers a Vercel build.

## Non-negotiables (from CLAUDE.md)

- **Never invent regulatory data.** If a figure is not in the AER's published
  file, it is not AER-official.
- **Never silently substitute estimates for official figures.** The four
  columns stay distinct, and the UI labels each one.
- **Tenant isolation is server-resolved.** Client input is never trusted.
- **No secrets in git.** `.env*` files are gitignored; `.env.example` holds
  empty templates only.
