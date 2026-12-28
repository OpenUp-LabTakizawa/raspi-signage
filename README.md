<div align="center">
  <h1>raspi-signage</h1>

  <a href="https://www.raspberrypi.com/"><img src="https://img.shields.io/badge/raspberry%20pi-A22846?labelColor=000000&logo=raspberrypi&style=for-the-badge" alt="Raspberry Pi" /></a>
  <a href="https://bun.sh/"><img src="https://img.shields.io/badge/bun-FBF0DF?labelColor=000000&logo=bun&style=for-the-badge" alt="Bun" /></a>
  <a href="https://www.docker.com/"><img src="https://img.shields.io/badge/docker-2496ED?labelColor=000000&logo=docker&style=for-the-badge" alt="Docker" /></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/next.js-000000?labelColor=000000&logo=nextdotjs&style=for-the-badge" alt="Next.js" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/react-61DAFB?labelColor=000000&logo=react&style=for-the-badge" alt="React" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?labelColor=000000&logo=typescript&style=for-the-badge" alt="TypeScript" /></a>
  <a href="https://mui.com/"><img src="https://img.shields.io/badge/mui-007FFF?labelColor=000000&logo=mui&style=for-the-badge" alt="MUI" /></a>
  <a href="https://emotion.sh/"><img src="https://img.shields.io/badge/emotion-D26AC2?labelColor=000000&logo=emotion&style=for-the-badge" alt="Emotion" /></a>
  <a href="https://www.better-auth.com/"><img src="https://img.shields.io/badge/better%20auth-1E1E2E?labelColor=000000&logo=auth0&style=for-the-badge" alt="Better Auth" /></a>
  <a href="https://neon.tech/"><img src="https://img.shields.io/badge/neon-00E599?labelColor=000000&logo=postgresql&logoColor=white&style=for-the-badge" alt="Neon" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/postgres-4169E1?labelColor=000000&logo=postgresql&logoColor=white&style=for-the-badge" alt="Postgres" /></a>
  <a href="https://vercel.com/docs/storage/vercel-blob"><img src="https://img.shields.io/badge/vercel%20blob-000000?labelColor=000000&logo=vercel&style=for-the-badge" alt="Vercel Blob" /></a>
  <a href="https://rustfs.com/"><img src="https://img.shields.io/badge/rustfs-CE412B?labelColor=000000&logo=rust&style=for-the-badge" alt="RustFS" /></a>
  <a href="https://biomejs.dev/"><img src="https://img.shields.io/badge/biome-60A5FA?labelColor=000000&logo=biome&style=for-the-badge" alt="Biome" /></a>
  <a href="https://playwright.dev/"><img src="https://img.shields.io/badge/playwright-2EAD33?labelColor=000000&logo=playwright&style=for-the-badge" alt="Playwright" /></a>
  <a href="https://mise.jdx.dev/"><img src="https://img.shields.io/badge/mise-FA8072?labelColor=000000&logo=mise&style=for-the-badge" alt="mise" /></a>

  <p>
    Digital signage system for Raspberry Pi
  </p>
</div>

## Architecture

| Concern | Production | Local development |
| --- | --- | --- |
| Database | [Neon](https://neon.tech/) (Postgres) | [Postgres](https://www.postgresql.org/) via Docker |
| Authentication | [Better Auth](https://www.better-auth.com/) (email + password) | Better Auth against local Postgres |
| Image / video storage | [Vercel Blob](https://vercel.com/docs/storage/vercel-blob) | [RustFS](https://rustfs.com/) (S3-compatible) via Docker |
| Hosting | [Vercel](https://vercel.com/) | `bun dev` |

The app talks to the database and storage exclusively through Server Actions
(`src/services/*.ts` files marked with `"use server"`), so the browser bundle
contains no database driver or S3 client. Better Auth's REST endpoints are
mounted at `/api/auth/[...all]`.

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/)
- [mise](https://mise.jdx.dev/)

## Setup

### 1. Install tools and start local services

```bash
mise install
mise run local:up
```

PostgreSQL 19 uses a new `raspi-signage-pgdata-v19` volume mounted at
`/var/lib/postgresql`. The previous PostgreSQL 17 volume is left intact;
if you need its data, migrate it with a dump and restore.

`local:up` starts a Postgres container on `localhost:54322` and a RustFS
(S3-compatible) container on `localhost:9000` (console: `localhost:9001`), then
applies the schema and creates the bucket.

The containers run under pitchfork as the `db` daemon rather than detached, so
`mise daemons logs db` tails them and `mise run local:down` stops them. To bring
the dev server up with them, start the `web` daemon instead -- it depends on
`db`, so this does everything `local:up` does and then runs `bun dev`:

```bash
mise daemons start web
```

### 2. Environment variables

The local development values live in the `[env]` table of `mise.toml`, and mise
exports them into every shell opened inside the repository. That requires mise's
shell integration, which is also what puts `bun` on `PATH`. If `mise doctor`
reports it as missing, enable it once:

```bash
echo 'eval "$(mise activate bash)"' >> ~/.bashrc && exec bash
```

See [activate](https://mise.jdx.dev/cli/activate.html) for zsh, fish, and
friends. With it in place there is nothing to run, and `bun dev` and the
database commands below pick the values up on their own:

| Variable | Local default |
| --- | --- |
| `DATABASE_URL` | `postgres://raspi:raspi@127.0.0.1:54322/raspi_signage` |
| `BETTER_AUTH_SECRET` | development placeholder |
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
| `STORAGE_PROVIDER` | `s3` (use `vercel-blob` in production) |
| `S3_ENDPOINT` | `http://127.0.0.1:9000` |
| `S3_BUCKET` | `signage-contents` |
| `S3_PUBLIC_BASE_URL` | `http://127.0.0.1:9000/signage-contents` |

Each entry is a plain value, so mise sets it unconditionally: exporting a
variable in your shell does not override it, and per-checkout changes belong in
`mise.local.toml` below. `jdx/mise-action` exports the same values into CI,
which is why `playwright.yml` runs the stack from this repository's
`docker-compose.yml` rather than configuring its own. Vercel builds never read
`mise.toml` at all.

Secrets and personal overrides (`BLOB_READ_WRITE_TOKEN`, `SEED_ADMIN_*`, a
different port) go in `mise.local.toml`, which is gitignored and takes
precedence over `mise.toml`:

```toml
[env]
BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_..."
```

> **Note:** `mise.local.toml` and `.env*` are both in `.gitignore`. Do not
> commit secrets.

To run a one-off command without the shell integration, `mise exec -- <cmd>`
applies the same values.

In production, set `DATABASE_URL` to your Neon connection string,
`STORAGE_PROVIDER=vercel-blob`, and provide `BLOB_READ_WRITE_TOKEN` from the
Vercel Blob integration.

### 3. Apply the schema and seed data

```bash
mise run db:reset
```

This applies `src/db/schema.sql` to Postgres, ensures the RustFS bucket
exists with a public-read policy, and seeds:

| Account | Email | Password | Role |
| --- | --- | --- | --- |
| Admin | <admin@example.com> | password123 | Admin |
| User | <user@example.com> | password123 | General User |

Seed data includes 8 areas (関東, 関西, 北海道, 東北, 中部, 中国, 四国, 九州)
populated with public images from the Open Up Group corporate site so the
signage display has something to render out of the box.

`db:reset` starts the `db` daemon itself when the containers are down and reuses
them when they are up, so it also works as the first command in a fresh
checkout.

### 4. Install dependencies and start dev server

```bash
bun install
bun dev
```

Open <http://localhost:3000/dashboard/login> to access the dashboard.

## Pages

| URL | Description |
| --- | --- |
| `/` | Signage display (specify area with `?areaId=`) |
| `/dashboard/login` | Login |
| `/dashboard` | Dashboard (top page) |
| `/dashboard/manage-contents` | Content management |
| `/dashboard/view-position` | Display position adjustment |
| `/dashboard/area-management` | Area management |
| `/dashboard/user-account-management` | User account management |
| `/dashboard/account-setting-management` | Account settings |
| `/dashboard/password-reset` | Password reset |

## Common tasks

```bash
mise run local:up      # start Postgres + RustFS containers, apply schema, ensure bucket
mise run local:down    # stop the containers and the dev server (data persists in volumes)
mise daemons start web # the above plus `bun dev`
mise daemons logs db   # tail the container logs
mise run db:migrate    # apply src/db/schema.sql
mise run db:seed       # truncate + reseed via Better Auth (starts `db` if it is down)
mise run db:reset      # migrate + ensure bucket + seed (starts `db` if it is down)
bun run test:unit      # bun test (happy-dom)
mise run test:e2e      # Playwright E2E, bringing the stack and dev server up first
bun run test:e2e       # Playwright E2E against a stack that is already up
bun run fix            # Biome check (auto-fix)
```
