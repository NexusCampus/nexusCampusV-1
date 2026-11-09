# Nexus Campus: Database Architecture & Developer Guide

Scope: shared PostgreSQL, one Postgres schema per service, one global Prisma 7 setup, per-service migrations, isolation tests, CI/CD rules.

## 1. Concepts

- **Database**: one Postgres DB (`app`) shared by all services.
- **Postgres schema**: namespace inside a DB. `chat.user` and `study.user` do not collide.
- **Role**: Postgres login identity. Holds privileges.
- **Owner role (`migrator`)**: owns all schemas. Runs DDL (CREATE/ALTER/DROP). Used by CLI and CI only.
- **Runtime role (`chat_user`, `study_user`, ...)**: used by the running service. DML only (SELECT/INSERT/UPDATE/DELETE). No DDL.
- **Prisma schema file** (`schema.prisma`): model definitions for one service.
- **Prisma config** (`prisma.config.ts`): tells the CLI which schema, migrations folder, and DB URL to use. Prisma 7: datasource URL lives here, not in `schema.prisma`.
- **Migration**: versioned SQL file. Immutable once applied.
- **`migrate dev`**: creates a migration from schema diff. Dev only. Needs shadow DB.
- **`migrate deploy`**: applies committed migrations. No diff, no prompts. Safe for CI/prod.
- **`db push`**: syncs schema without migration files. Prototype only. Never prod.
- **Drift**: DB state differs from migration history. `migrate dev` refuses to continue.
- **Driver adapter**: Prisma 7 runtime requires one (`@prisma/adapter-pg`).
- **Init script**: SQL in `shared/database/init/`. Creates roles, schemas, grants. Runs once, on an empty volume only.
- **Isolation**: a service role cannot read or write another service's schema.

## 2. Architecture

```
                 Postgres (db `app`)
  +---------------+---------------+---------------+
  | schema chat   | schema study  | schema fake   |   owner: migrator
  +-------^-------+-------^-------+-------^-------+
          | DML only      | DML only      | DML only
     chat_user       study_user     fake_service_user
          ^               ^               ^
    chat service    study service   fake service

  CLI / CI (migrator, DDL) -> prisma/prisma.config.ts -> SERVICE=<name>
```

Flow: init scripts create roles+schemas -> `prisma migrate` (as `migrator`) creates tables -> services connect as their own role.

## 3. Benefits

- **Isolation**: privilege-enforced. Proven by `tools/test-isolation.sh`.
- **Least privilege**: services cannot alter tables. A compromised service cannot drop schemas.
- **Independent migrations**: each service has its own history and `_prisma_migrations` table. One service migrating does not touch another.
- **One infra**: one container, one backup, one connection endpoint. Cheaper than DB-per-service.
- **One Prisma toolchain**: single pinned version. No per-service drift.
- **Reproducible**: `db.sh reset` rebuilds everything from the repo.
- **Easy split later**: a schema can move to its own DB. Services only see their `DATABASE_URL`.

Trade-offs:

- Shared DB = shared resources (connections, CPU). Use `connection_limit` per service.
- No cross-schema foreign keys. Cross-service data goes through APIs/events, not joins.
- Init scripts are not idempotent (see section 8).

## 4. Repository layout

```
.env                          git-ignored, single source of DB config
.env.example                  committed, no secrets
docker-compose.yml            postgres + services
prisma/
  prisma.config.ts            global config, selects service via SERVICE
  schema/<svc>/schema.prisma  one folder per service
  migrations/<svc>/           generated, COMMITTED
shared/database/
  db.sh                       up|down|reset|logs|psql|migrate|status
  auto_migration.sh           migrates all services
  init/NN-<svc>.sh            roles, schemas, grants
tools/test-isolation.sh       isolation proof
services/<svc>/               code only, no prisma folder
  src/generated/prisma        generated client, git-ignored
```

Rule: services never contain `schema.prisma`, `prisma.config.ts`, or migrations.

## 5. Naming rules

One name `<svc>` is used everywhere. It must be lowercase `[a-z0-9_]` (no hyphens).

- Schema folder: `prisma/schema/<svc>/`
- Migrations folder: `prisma/migrations/<svc>/`
- Postgres schema: `<svc>`
- Owner URL var: `<SVC>_MIGRATE_URL` (config derives it via `toUpperCase()`)
- Runtime URL var: `<SVC>_DATABASE_URL`
- Password var: `<SVC>_DB_PASSWORD`
- Runtime role: `<svc>_user`
- Init script: `NN-<svc>.sh`

Directory name of a service under `services/` may differ (`study-service`). Only the generator `output` path links them.

## 6. Environment variables

`.env` (never committed):

```
POSTGRES_USER=postgres
POSTGRES_PASSWORD=...
POSTGRES_DB=app
POSTGRES_PORT=5432

MIGRATOR_PASSWORD=...
CHAT_DB_PASSWORD=...
STUDY_DB_PASSWORD=...

CHAT_MIGRATE_URL=postgresql://migrator:<pw>@localhost:5432/app?schema=chat
STUDY_MIGRATE_URL=postgresql://migrator:<pw>@localhost:5432/app?schema=study

CHAT_DATABASE_URL="postgresql://chat_user:<pw>@localhost:5432/app?schema=chat&connection_limit=5"
STUDY_DATABASE_URL="postgresql://study_user:<pw>@localhost:5432/app?schema=study&connection_limit=5"
```

Rules:

- **Quote any value containing `&`.** `db.sh` and scripts `source` this file; unquoted `&` backgrounds the command and drops the variable.
- Host is `localhost` on the host machine, `postgres` inside the compose network.
- Service-local `.env` files hold no DB variables. Compose injects `DATABASE_URL`.
- Secrets (API keys) live in the owning service's env only. Rotate on exposure.
- Keep `.env.example` in sync with every new variable.

## 7. Global Prisma config

`prisma/prisma.config.ts`:

```ts
import 'dotenv/config'
import { defineConfig } from 'prisma/config'

const svc = process.env.SERVICE
if (!svc) throw new Error('SERVICE not set')
const url = process.env[`${svc.toUpperCase()}_MIGRATE_URL`]
if (!url) throw new Error(`${svc.toUpperCase()}_MIGRATE_URL not set`)

export default defineConfig({
  schema: `schema/${svc}/schema.prisma`,
  migrations: { path: `migrations/${svc}` },
  datasource: { url },
})
```

All CLI calls: `SERVICE=<svc> npx --no-install prisma <cmd> --config prisma/prisma.config.ts`, run from repo root.

`schema.prisma` header (per service):

```prisma
generator client {
  provider            = "prisma-client"
  output              = "../../../services/<service-dir>/src/generated/prisma"
  moduleFormat        = "cjs"
  importFileExtension = ""
}

datasource db {
  provider = "postgresql"
  schemas  = ["<svc>"]
}
```

Rules:

- No `url` in `datasource` (Prisma 7).
- `output` is relative to the schema file and must point into the real service folder.
- If `schemas = [...]` is used, every `model` and `enum` needs `@@schema("<svc>")`. A missing one is a validation error.
- Current state: chat and fake use `schemas` + `@@schema`; study relies on `?schema=` only. Both work. Standardize on one in a follow-up; new services copy the chat template.
- Pin `prisma`, `@prisma/client`, `@prisma/adapter-pg` to the same 7.x version.

## 8. Init scripts

Location: `shared/database/init/`. Mounted to `/docker-entrypoint-initdb.d`. Executed in filename order, **only when the data volume is empty**.

Numbering: `01` platform (owner role, extensions, revokes), `10-19` chat, `20-29` fake, `30-39` study. Each new service takes the next free block of ten.

Template `NN-<svc>.sh`:

```sh
#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v dbname="$POSTGRES_DB" \
    -v svc_pw="$<SVC>_DB_PASSWORD" <<'EOSQL'

CREATE ROLE <svc>_user LOGIN PASSWORD :'svc_pw';
GRANT CONNECT ON DATABASE :"dbname" TO <svc>_user;
GRANT USAGE ON SCHEMA public TO <svc>_user;

CREATE SCHEMA <svc> AUTHORIZATION migrator;
GRANT USAGE ON SCHEMA <svc> TO <svc>_user;

ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA <svc>
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO <svc>_user;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA <svc>
    GRANT USAGE, SELECT ON SEQUENCES TO <svc>_user;

EOSQL
```

Why default privileges: tables are created later by `migrator`. Without `ALTER DEFAULT PRIVILEGES`, the runtime role would have no access to them.

Rules:

- File must be `chmod +x`, LF line endings, shebang `#!/bin/sh`.
- Password passed as psql variable (`:'svc_pw'`), never interpolated into SQL text.
- Scripts never grant anything on another service's schema.
- Compose must pass `<SVC>_DB_PASSWORD` under `postgres.environment`.
- **Existing database (staging/prod):** init scripts do not re-run. Apply the new script manually once: `docker compose exec -T -e POSTGRES_USER -e POSTGRES_DB -e <SVC>_DB_PASSWORD postgres sh /docker-entrypoint-initdb.d/NN-<svc>.sh` Only for a new, non-conflicting service. Never re-run old scripts (`CREATE ROLE` fails on existing roles).

## 9. Adding a new service schema (checklist)

Example: new service `billing`.

1. Create `prisma/schema/billing/schema.prisma` with the header from section 7. `output` points to `services/billing-service/src/generated/prisma`.
2. Add `shared/database/init/40-billing.sh` from the template. `chmod +x`.
3. `.env` and `.env.example`: add `BILLING_DB_PASSWORD`, `BILLING_MIGRATE_URL`, `BILLING_DATABASE_URL` (quoted).
4. `docker-compose.yml`: add `BILLING_DB_PASSWORD: ${BILLING_DB_PASSWORD}` to `postgres.environment`.
5. `shared/database/auto_migration.sh`: add `billing` to `SERVICES`.
6. `tools/test-isolation.sh`: add `billing:billing_user` to the role list and schema list.
7. Rebuild local DB: `shared/database/db.sh down && docker volume rm shared_db_shared_pgdata && shared/database/db.sh up`.
8. Create first migration: `MODE=dev NAME=init shared/database/auto_migration.sh`. Commit `prisma/migrations/billing/`.
9. Run `tools/test-isolation.sh`. All PASS required.
10. Service code: wire client (section 11).
11. Open PR. CI must pass (section 13).

## 10. Changing a schema (daily workflow)

Local:

1. Edit `prisma/schema/<svc>/schema.prisma`.
2. `SERVICE=<svc> npx --no-install prisma migrate dev --config prisma/prisma.config.ts --name <change>` (or `MODE=dev NAME=<change> shared/database/auto_migration.sh` for all services).
3. Review the generated `migration.sql`. Commit it with the schema change.
4. Client regenerates into the service folder (also runs inside the script).

Teammates pulling the change:

```
git pull
shared/database/auto_migration.sh        # MODE=deploy by default: applies new migrations + regenerates clients
```

Full rebuild (wipes data): `shared/database/db.sh reset`.

Rules:

- Never edit or delete an applied migration. Add a new one.
- `migration_lock.toml` is committed.
- Only one person owns a given `<svc>` schema. Cross-schema edits need a PR review from the owner.
- Drift error on `migrate dev`: DB was built by `push` or manual SQL. Run `db.sh reset` locally. Never reset a shared DB.
- Destructive changes (drop column/table) need a two-step rollout: stop using it, then drop it in a later migration.

## 11. Service runtime (Prisma 7)

Install per service: `npm i @prisma/client@7 @prisma/adapter-pg pg`.

```ts
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client'

export const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString: process.env.DATABASE_URL },
    { schema: '<svc>' },
  ),
})
```

- `DATABASE_URL` = the service's runtime URL (role `<svc>_user`). Never the `migrator` URL.
- `pg` ignores `?schema=`; pass `{ schema }` to the adapter.
- Import from `generated/prisma/client`, not `@prisma/client`.
- Service folder contains no `prisma/` directory and no `prisma.config.ts`.
- In compose, set `DATABASE_URL` with host `postgres` and join `nexus-net`.

## 12. Scripts and their contracts

**`shared/database/db.sh <cmd>`**

- `up`: start container, wait healthy.
- `down`: stop container. Volume kept.
- `reset`: remove volume, start, run init scripts, run `auto_migration.sh` (deploy). Destructive. Local only.
- `psql`: shell as `POSTGRES_USER`.
- `migrate`: run `auto_migration.sh`.
- `logs`, `status`.

**`shared/database/auto_migration.sh`**

- `MODE=deploy` (default): `migrate deploy` + `generate`.
- `MODE=dev NAME=<n>`: `migrate dev` + `generate`.
- `MODE=push`: `db push` + `generate`. Prototyping only.
- Loops over `SERVICES`. Skips a service whose schema folder is missing.

**`tools/test-isolation.sh`**

- Privilege checks per role: usage on own schema, no CREATE on `public`, no usage on other schemas.
- Runtime checks over TCP with each role's password: sees own tables, blind to others, can read own, denied on other (`permission denied for schema`).
- Exit non-zero on first failure.

### Script rules (mandatory for every new script)

1. Shebang + `set -euo pipefail` (init scripts: `set -eu` under `/bin/sh`).
2. Resolve paths from `git rev-parse --show-toplevel`. Never depend on the caller's cwd.
3. Load `.env` with `set -a; . "$ROOT/.env"; set +a`. No hardcoded credentials, DB names, or ports.
4. Use `npx --no-install prisma`. Fail instead of fetching another version.
5. Never use `--skip-generate` (removed in Prisma 7). `generate` is a separate step.
6. Pass the service via `SERVICE`, config via `--config prisma/prisma.config.ts`.
7. Never run `push`, `migrate dev`, `migrate reset`, or `db.sh reset` against shared/prod DBs.
8. Idempotent: running twice leaves the same state (`deploy` already is).
9. Print one line per step (`[+] <svc> (<mode>)`). Fail loudly, no swallowed errors.
10. No secrets in output. No `set -x` in CI.
11. Executable bit set (`chmod +x`), LF endings.
12. Owner URL (`migrator`) only in migration scripts. Runtime URL only for tests and services.

## 13. CI/CD

Principles:

- CI proves the design on every PR: build DB from scratch, apply migrations, run isolation tests.
- Deploy applies committed migrations only (`deploy`). Nothing generates SQL in CD.
- Migrate before releasing service code. Migrations must be backward compatible with the previous service version (expand, then contract).
- Migration runs as `migrator`. Services run as `<svc>_user`.
- Secrets from CI secret store, never the repo.

### Pipeline stages

1. **Install**: `npm ci` at root (pins Prisma 7).
2. **Validate**: `prisma validate` for every service folder.
3. **Drift check**: fresh DB + `deploy`, then `migrate diff` must be empty. Fails if a schema change lacks a migration.
4. **DB build**: `docker compose up -d --wait` (runs init scripts on empty volume).
5. **Migrate**: `MODE=deploy shared/database/auto_migration.sh`.
6. **Isolation tests**: `tools/test-isolation.sh`.
7. **Service tests / build**: per service, with generated client.
8. **Deploy (main only)**: migrate staging/prod DB with `deploy`, then roll out service images.

### Example (GitHub Actions)

```yaml
name: db
on: [pull_request]
jobs:
  database:
    runs-on: ubuntu-latest
    env:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ci_pass
      POSTGRES_DB: app
      POSTGRES_PORT: 5432
      MIGRATOR_PASSWORD: ci_mig
      CHAT_DB_PASSWORD: ci_chat
      STUDY_DB_PASSWORD: ci_study
      FAKE_DB_PASSWORD: ci_fake
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - name: Write .env
        run: |
          cat > .env <<EOF
          POSTGRES_USER=$POSTGRES_USER
          POSTGRES_PASSWORD=$POSTGRES_PASSWORD
          POSTGRES_DB=$POSTGRES_DB
          POSTGRES_PORT=$POSTGRES_PORT
          MIGRATOR_PASSWORD=$MIGRATOR_PASSWORD
          CHAT_DB_PASSWORD=$CHAT_DB_PASSWORD
          STUDY_DB_PASSWORD=$STUDY_DB_PASSWORD
          FAKE_DB_PASSWORD=$FAKE_DB_PASSWORD
          CHAT_MIGRATE_URL=postgresql://migrator:$MIGRATOR_PASSWORD@localhost:5432/app?schema=chat
          STUDY_MIGRATE_URL=postgresql://migrator:$MIGRATOR_PASSWORD@localhost:5432/app?schema=study
          FAKE_MIGRATE_URL=postgresql://migrator:$MIGRATOR_PASSWORD@localhost:5432/app?schema=fake
          EOF
      - run: docker compose up -d --wait
      - run: MODE=deploy shared/database/auto_migration.sh
      - run: tools/test-isolation.sh
```

In a real pipeline, store passwords in CI secrets, not literals. The `*_DATABASE_URL` values are required only if the isolation script reads them.

### Deploy rules

- Order: backup -> migrate (`deploy`) -> release services.
- A failed migration blocks the release. Fix forward with a new migration. Do not edit the failed file after it was applied anywhere.
- Never run init scripts on an existing prod DB except the new-service procedure in section 8.
- Rollback = new migration reverting the change, not editing history.
- Production DB: no published port; access via private network only.
- Prod passwords differ per role and per environment.

### PR checklist

- [ ] Schema change has a committed migration.
- [ ] `migration.sql` reviewed (no unintended drops).
- [ ] Naming rules (section 5) respected.
- [ ] `.env.example` updated.
- [ ] `tools/test-isolation.sh` updated for new service.
- [ ] No secret in diff. `.env` untracked.
- [ ] Service imports the generated client, not `@prisma/client`.

## 14. Isolation tests: what they prove

- Role has USAGE on own schema only.
- Role cannot create objects in `public`.
- Runtime connection sees only own tables in `information_schema`.
- Cross-schema query returns `permission denied for schema <other>`.
- Own-schema write works (constraint error, not permission error, on a bad insert).
- Dropping one schema leaves the others intact.
- `reset` -> `deploy` -> tests is reproducible from the repo alone.

## 15. Troubleshooting

- `Authentication failed ... migrator`: init scripts did not run (wrong mount path, empty volume rule), or port 5432 taken by another process.
- `skip <svc>`: `prisma/schema/<svc>` missing or misnamed.
- `<SVC>_MIGRATE_URL not set`: variable missing or folder name has a hyphen.
- `unbound variable` on a `*_DATABASE_URL`: value contains unquoted `&`.
- `unknown option --skip-generate`: old script; remove the flag.
- npx asks to install another prisma: use `npx --no-install`, install `prisma@7` at root.
- `Drift detected`: DB built with `push`; run `db.sh reset` locally.
- `permission denied for table` for a runtime role: table created before default privileges existed. Grant manually: `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA <svc> TO <svc>_user;`.
- Init script ignored: not executable, CRLF endings, or volume already initialized.

## 16. Open items

- Standardize `multiSchema` usage across all schema files.
- Add a runtime URL and runtime tests for `fake_service_user`.
- Migrate `study-service` to the generated client and adapter; remove its local `prisma/` and `prisma.config.ts`.
- Dockerfiles: build context = repo root; copy `prisma/`; run `prisma generate` with `SERVICE` build arg.
- Add the CI workflow to the repo.
- Rotate exposed secrets (`OPENROUTER_API_KEY`).
