# Shared Database Access Guide: PgBouncer, Roles, Seeder

For: backend teammates. Covers service roles through PgBouncer, migrations, and the seeder (`migrator`). Updated 2026-11-04.

## 1. Architecture

```
service (chat / study / auth / fake) -> pgbouncer:6432 -> postgres:5432   transaction pooling
seeder (role migrator)               -> pgbouncer:6432 -> postgres:5432   transaction pooling
migration job (Prisma Migrate)       -> postgres:5432                     direct, no pooler
```

- One database `app`. One schema per service: `chat`, `fake`, `study`, `auth`.
- One role per service, limited to its own schema.
- PgBouncer multiplexes many client connections onto few Postgres connections. One pool per `(database, role)`.
- Postgres `max_connections` = 100. PgBouncer hard cap = 85. The remainder is for admin and direct migration connections.
- Postgres port is published on `127.0.0.1` only. PgBouncer is not published; it is reachable only on the compose network.

## 2. Roles

| Role | Schema | Used by | Pool size | Access |
|---|---|---|---|---|
| `chat_user` | `chat` | chat-system | 30 | SELECT, INSERT, UPDATE, DELETE on all `chat` tables; USAGE, SELECT on `chat` sequences |
| `fake_service_user` | `fake` | fake service | 10 | SELECT, INSERT, UPDATE, DELETE on all `fake` tables; USAGE, SELECT on `fake` sequences |
| `study_user` | `study` | study-service | 10 | SELECT, INSERT, UPDATE, DELETE on all `study` tables; USAGE, SELECT on `study` sequences |
| `auth_user` | `auth` | auth service | 10 | SELECT, INSERT, UPDATE, DELETE on all `auth` tables; USAGE, SELECT on `auth` sequences |
| `migrator` | all (owner) | migration job, seeder | 5 | DDL + DML on all schemas |
| `pgbouncer_auth` | none | PgBouncer password lookup | 2 | Infra only. Never use. |

- Passwords come from `.env`: `CHAT_DB_PASSWORD`, `FAKE_DB_PASSWORD`, `STUDY_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `MIGRATOR_PASSWORD`. Never commit them.
- Cross-schema access fails with `permission denied for schema X`. This is intended.
- Schema resolution is set on the role (`ALTER ROLE ... SET search_path`). Do not set `search_path` in the app.

## 3. Connecting as a service role

URL format:

```
postgresql://<role>:<password>@pgbouncer:6432/app?schema=<schema>&pgbouncer=true&connection_limit=10
```

| Service | URL role | `schema` |
|---|---|---|
| chat-system | `chat_user` | `chat` |
| study-service | `study_user` | `study` |
| auth | `auth_user` | `auth` |
| fake | `fake_service_user` | `fake` |

- Host is `pgbouncer`, port `6432`. Not `postgres:5432`.
- Prisma 6 and below: keep `pgbouncer=true`. It disables prepared statements, which break in transaction mode.
- Prisma 7 with the `pg` driver adapter: drop the `pgbouncer=true` flag.
- `connection_limit`: Prisma pool size per app instance. Keep (instances x connection_limit) near the role pool size. Chat: 3 instances x 10 = 30.
- Unqualified table names resolve to the role's own schema. `public` stays in `search_path` only for the `pg_trgm` extension.

Quick check from the repo root:

```
set -a; . ./.env; set +a
docker compose exec -T -e PGPASSWORD=$CHAT_DB_PASSWORD pgbouncer psql -h 127.0.0.1 -p 6432 -U chat_user app -c 'select current_user, current_schema()'
```

Expected: `chat_user | chat`.

## 4. Transaction-mode rules

A server connection is held only for the duration of a transaction. The next transaction can land on a different connection. Session state does not persist.

| Feature | Status | Use instead |
|---|---|---|
| Plain queries, `BEGIN ... COMMIT` | OK | |
| Prisma `$transaction` (interactive) | OK | One transaction = one server connection |
| Prepared statements | Prisma 6-: disabled by `pgbouncer=true`. Other drivers: protocol-level supported, 100 per client | |
| `SET` / `SET search_path` | Breaks | `SET LOCAL` inside a transaction |
| `pg_advisory_lock` | Breaks | `pg_advisory_xact_lock` inside a transaction, or connect direct |
| `LISTEN` / `NOTIFY` | Breaks | Kafka (already deployed), or connect direct |
| Temp tables, `WITH HOLD` cursors | Breaks | `ON COMMIT DROP` temp tables inside one transaction |
| Long idle transactions | Holds a server connection | Keep transactions short. No HTTP or Kafka calls inside a transaction. |

## 5. Migrations

- Run Prisma Migrate as `migrator`, direct to Postgres. Never through PgBouncer: it takes advisory locks.
- From the host: `postgresql://migrator:<MIGRATOR_PASSWORD>@127.0.0.1:5432/app?schema=<schema>`.
- From a container on the compose network: host `postgres`, port `5432`.
- Tables are created and owned by `migrator`. Default privileges then grant the service role SELECT/INSERT/UPDATE/DELETE on tables and USAGE/SELECT on sequences. No manual grant needed.
- New table not accessible to the service role: check `\ddp` in `psql`, and confirm the table was created by `migrator`.
- `migrator` has `CREATEDB` for the Prisma shadow database. Dev only. Revoke in production.
- Migrations must be idempotent. They re-run on every deploy.

## 6. Seeder with `migrator`

Purpose: write data across all schemas through one REST call. Example: auth creates user `claude`; the seeder inserts the user row in `auth`, `chat`, `study` and `fake`. This replaces one REST call per service.

Connection:

```
postgresql://migrator:<MIGRATOR_PASSWORD>@pgbouncer:6432/app?pgbouncer=true&connection_limit=5
```

- Through PgBouncer, role `migrator`, pool size 5. Keep `connection_limit` at 5 or below.
- No `schema` parameter. `migrator` has no `search_path`.

**Permissions:** the seeder connects as `migrator`, which owns every table in every schema. It has full privileges on all tables in the database: SELECT, INSERT, UPDATE, DELETE, TRUNCATE and DDL. Nothing in Postgres restricts it. The rules below are conventions, not enforced limits.

### Rules

1. Schema-qualify every table: `chat.users`, never `users`.
2. One transaction per logical change. All schemas in the same transaction. Same database, so atomic.
3. Idempotent writes: `INSERT ... ON CONFLICT DO UPDATE`. A retry is safe.
4. DML by convention. The role also permits DDL, but schema changes belong to the migration job.
5. No session features (section 4). Use `SET LOCAL` and `pg_advisory_xact_lock` if needed.
6. Short transactions. Do external calls before or after, never inside.
7. Use the same user id across schemas so rows correlate.
8. Pool of 5 is small. Measure before raising. See section 8.
9. Seeder API: internal network only, callable by the auth service only, with service-to-service auth. An unauthenticated seeder is global write access.
10. A seeder change that touches a schema needs that service's owner to review. The seeder knows each schema's tables.

### Example: create a user everywhere

Table and column names below are examples. Use the real ones.

```sql
BEGIN;
INSERT INTO auth.users (id, name) VALUES ($1, $2)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
INSERT INTO chat.users (id, name) VALUES ($1, $2)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
INSERT INTO study.users (id, name) VALUES ($1, $2)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
COMMIT;
```

Prisma, same operation:

```ts
await prisma.$transaction(async (tx) => {
  await tx.$executeRaw`
    INSERT INTO auth.users (id, name) VALUES (${id}, ${name})
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`;
  await tx.$executeRaw`
    INSERT INTO chat.users (id, name) VALUES (${id}, ${name})
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`;
  await tx.$executeRaw`
    INSERT INTO study.users (id, name) VALUES (${id}, ${name})
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`;
});
```

### Example: update globally

```sql
BEGIN;
UPDATE auth.users  SET name = $2 WHERE id = $1;
UPDATE chat.users  SET name = $2 WHERE id = $1;
UPDATE study.users SET name = $2 WHERE id = $1;
COMMIT;
```

- Any statement fails: the whole transaction rolls back. Return a 5xx. The caller retries.
- Updates driven by events (for example `user.updated`): consume the event, then run the transaction above.

## 7. Adding a new service

1. Copy `shared/database/init/30-study.sh` to a new `NN-<name>.sh`. Set role, password variable, schema `AUTHORIZATION migrator`, default privileges.
2. Add `ALTER ROLE <role> SET search_path TO <schema>, public;` to `50-pgbouncer.sh`.
3. Add the password variable to the `postgres` environment in `docker-compose.yml` and to `.env`.
4. Add `<role> = pool_size=N` under `[users]` in `pgbouncer/pgbouncer.ini.tmpl`. Rebuild: `docker compose up -d --build pgbouncer`.
5. Keep sum(pool sizes) + reserve below 85.
6. Point the service `DATABASE_URL` at `pgbouncer:6432` with `pgbouncer=true`.
7. The seeder needs no new grant: tables are created by `migrator`, so it owns them.

`initdb.d` runs only on an empty volume. On an existing database, run the new SQL once by hand: `docker compose exec postgres sh /docker-entrypoint-initdb.d/<script>.sh`. The scripts are written to be re-runnable.

## 8. Monitoring

```
./tools/pgb.sh POOLS      # clients and servers per (db, role)
./tools/pgb.sh SERVERS    # each Postgres connection
./tools/pgb.sh CLIENTS    # each client connection
./tools/pgb.sh STATS      # queries/s, wait time
watch -n1 ./tools/pgb.sh POOLS
docker compose logs -f --tail 50 pgbouncer
```

| Signal | Meaning | Action |
|---|---|---|
| `cl_waiting` > 0 sustained | Pool too small | Raise `pool_size` for that role |
| `maxwait` growing | Clients queue | Same, or shorten transactions |
| `sv_active` = `pool_size` | Pool saturated | Same |
| `avg_wait_time` rising in `STATS` | Queuing over time | Same |

Pool changes: edit `[users]` in `pgbouncer/pgbouncer.ini.tmpl`, then `docker compose up -d --build pgbouncer`. Stay below the 85 cap.

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `password authentication failed` | Wrong password, or role missing from the `get_auth` lookup | Check `.env`. Check `\df pgbouncer.*` in `psql`. |
| `prepared statement ... does not exist` | Missing `pgbouncer=true`, or Prisma 7 | Add the flag (Prisma 6-). Drop it (Prisma 7). |
| `unsupported startup parameter: X` | Client sends a parameter PgBouncer rejects | Add `X` to `ignore_startup_parameters` |
| `permission denied for schema X` | Role outside its schema | Expected. Use the seeder for cross-schema writes. |
| `permission denied for table T` | Table not created by `migrator`, or default privileges missing | Check owner and `\ddp` |
| `no more connections allowed (max_db_connections)` | Sum of pools reached 85 | Inspect `POOLS`. Lower a pool, or raise the cap with `max_connections`. |
| `query_wait_timeout` | Pool saturated for over 120s | Raise `pool_size`. Find long transactions. |
| Advisory lock or `LISTEN` fails | Transaction mode | Connect direct, or see section 4 |

## 10. Security notes

- Services never connect as `postgres`.
- Service roles have no DDL and no `CREATEROLE`.
- `migrator` is the full-privilege role. The seeder's credential is as sensitive as the migration credential. Restrict seeder network exposure.
- Never log connection strings or passwords.
- Postgres is bound to `127.0.0.1` on the host. Do not republish it on `0.0.0.0`.
