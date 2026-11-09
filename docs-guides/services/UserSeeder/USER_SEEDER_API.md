# UserSeeder API

Service that keeps one user in sync across every service schema (`chat`, `study`, `schedule`, ...).
Callers never name tables unless they want to. The service discovers tables that have a `user_tag_id` column.

## Setup

```bash
U=http://localhost:6969                 # from another container: http://user-seeder:6969
K='X-Seeder-Key: dev-key'               # seed / read / patch
A='X-Seeder-Admin-Key: dev-admin'       # delete only
J='Content-Type: application/json'
ID=$(uuidgen)                           # userTagId, immutable identity of the user
```

| Header | Required | Purpose |
|---|---|---|
| `X-Seeder-Key` | seed, read, patch | shared secret |
| `X-Seeder-Admin-Key` | delete | admin secret, different from the above |
| `X-Seeder-Caller` | optional | caller name, written to the audit log (`auth`, `settings`, `dashboard`, `admin`) |

Missing or wrong key: `401`.

## Endpoints

| Method | Path | Caller | Purpose |
|---|---|---|---|
| POST | `/seed` | auth | create or upsert the user in every user table |
| PATCH | `/user` | settings | update fields across tables |
| GET | `/user` | dashboard | read selected fields |
| DELETE | `/user` | admin | delete rows, with dry run |

All writes run in one transaction: all tables change or none. Every call is written to `seeder.audit`.

## Field targeting

Used by `PATCH` (JSON keys) and `GET` (`fields=`).

| Form | Example | Hits |
|---|---|---|
| bare column | `avatar_url` | every table that has the column |
| path | `study.users.avatar_url` | that one table |

Tables without the column are skipped, not an error. A column that exists nowhere returns `400 unknown_column`.

Narrow bare columns with `?schema=chat` or `?table=users` or `?table=study.users`. Both accept comma lists.

## 1. Create (auth service)

```bash
curl -s -XPOST $U/seed -H "$K" -H 'X-Seeder-Caller: auth' -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"username\":\"fahd\",\"email\":\"f@x.io\",\"avatarUrl\":\"a1.png\"}" | jq
```

- `201` with `created` per table. Same call again: `200` with `updated`.
- `userTagId` omitted: the service generates one and upserts by `username`. The generated id is returned in `userTagId`.
- `username` is required.

```json
{
  "code": "user_seeded",
  "userTagId": "b53b146d-...",
  "tables": {
    "total": 3, "created": 3, "updated": 0,
    "results": [
      {"schema": "chat", "table": "user", "status": "created"},
      {"schema": "schedule", "table": "users", "status": "created"},
      {"schema": "study", "table": "users", "status": "created"}
    ]
  }
}
```

## 2. Update (settings service)

Body: `userTagId` plus `fields`. Keys use the targeting forms above. Values use the column names of the database (`avatar_url`, not `avatarUrl`).

Global, every table with the column:

```bash
curl -s -XPATCH $U/user -H "$K" -H 'X-Seeder-Caller: settings' -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"fields\":{\"avatar_url\":\"a2.png\"}}" | jq
```

One table:

```bash
curl -s -XPATCH $U/user -H "$K" -H 'X-Seeder-Caller: settings' -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"fields\":{\"study.users.avatar_url\":\"a3.png\"}}" | jq
```

One schema:

```bash
curl -s -XPATCH "$U/user?schema=chat" -H "$K" -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"fields\":{\"avatar_url\":\"a4.png\"}}" | jq
```

Several fields at once:

```bash
curl -s -XPATCH $U/user -H "$K" -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"fields\":{\"avatar_url\":\"a5.png\",\"email\":\"new@x.io\"}}" | jq
```

JSONB column (a settings blob): an object value is merged into the existing JSON, other keys stay.

```bash
curl -s -XPATCH $U/user -H "$K" -H "$J" \
  -d "{\"userTagId\":\"$ID\",\"fields\":{\"schedule.users.preferences\":{\"theme\":\"dark\"}}}" | jq
```

Response lists each table with `updated: n`. `404 user_not_found` if no table has the user. `updated_at` is set automatically where the column exists.

## 3. Read (dashboard)

Only requested columns are returned, grouped by `schema.table`.

```bash
# bare columns, every table that has them
curl -s "$U/user?userTagId=$ID&fields=avatar_url,username" -H "$K" -H 'X-Seeder-Caller: dashboard' | jq

# one table, one column
curl -s "$U/user?userTagId=$ID&fields=study.users.email" -H "$K" | jq

# restricted to one schema
curl -s "$U/user?userTagId=$ID&fields=avatar_url&schema=chat" -H "$K" | jq
```

```json
{
  "code": "user_found",
  "tables": 3,
  "data": {
    "chat.user":      {"avatar_url": "a2.png", "username": "fahd"},
    "schedule.users": {"avatar_url": "a2.png", "username": "fahd"},
    "study.users":    {"avatar_url": "a3.png", "username": "fahd"}
  }
}
```

`fields` is required. Same field can differ between tables; the caller decides which one to use.

## 4. Delete (admin)

```bash
# preview, nothing deleted
curl -s -XDELETE "$U/user?userTagId=$ID&dryRun=true" -H "$A" -H 'X-Seeder-Caller: admin' | jq

# partial, one schema or table
curl -s -XDELETE "$U/user?userTagId=$ID&schema=chat" -H "$A" -H 'X-Seeder-Caller: admin' | jq

# global, every table
curl -s -XDELETE "$U/user?userTagId=$ID" -H "$A" -H 'X-Seeder-Caller: admin' | jq
```

- Dry run returns `would_delete: n` per table. Real delete returns `deleted: n`.
- Hard delete. No recovery except from the audit trail of what was touched, not the data.
- `404 user_not_found` if nothing was deleted.

## Errors

All errors: `{"status":"error","code":"...","message":"..."}`

| HTTP | code | Cause |
|---|---|---|
| 400 | `invalid_request` | missing `userTagId`, `fields`, or `username`; bad field format |
| 400 | `unknown_column` | column does not exist in any targeted table |
| 400 | `unknown_table` | path form names a table the service cannot see |
| 401 | `unauthorized` | missing or wrong key |
| 403 | `protected_column` | see below |
| 404 | `user_not_found` | no rows for this `userTagId` |
| 404 | `no_user_tables` | no table matches the schema/table filter |
| 500 | `database_operation_failed` | details are in the service log only |
| 503 | `database_unavailable` | database unreachable |

## Protected columns

| Columns | Read | Write |
|---|---|---|
| `password*`, `*_hash`, `*_token`, `*_secret` | denied | denied |
| `id`, `user_tag_id`, `created_at`, `updated_at` | allowed | denied |

## Rules for service developers

- `user_tag_id` is the only identity. Never send `username` or `email` as a key.
- Use database column names (snake_case) in `fields` and `fields=`.
- A table is visible to the seeder only if it has a `user_tag_id` column and `seeder_user` has a grant on it. New user table: add the grant in `shared/database/grants/10-seeder.sql`.
- New settings field: add the column in your Prisma schema and migrate. The service needs no change.
- The seeder skips tables without a requested column. Check the response `tables` list to see what changed.
- Never call the seeder from a browser. Services only; keys are secrets.

## Audit

```sql
SELECT ts, action, caller, row_counts
FROM seeder.audit WHERE user_tag_id = '<id>' ORDER BY id;
```

Actions: `seed`, `patch`, `delete`, `delete_dry_run`. Field names are logged, values are not.
