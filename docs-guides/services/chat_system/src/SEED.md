# Seed chat database (dev only)

Seed file: `services/chat_system/src/prisma/seed.ts`
No guard in the file. Never run against production.

## Prerequisites

- Postgres container up (`db_container`)
- Schema migrated
- `chat_user` granted
- Prisma client generated
- `npm ci` done in `services/chat_system/src`

## 1. Start Postgres

```bash
cd ~/goinfre/or
docker ps | grep db_container
# not running:
./shared/database/db.sh up
```

## 2. Migrate

```bash
cd ~/goinfre/or
./shared/database/db.sh migrate
```

Runs `migrate deploy` + `generate` for all services.

Chat only:

```bash
set -a; . ./.env; set +a
export SERVICE=chat
npx --no-install prisma migrate deploy --config prisma/prisma.config.ts
npx --no-install prisma generate --config prisma/prisma.config.ts
```

## 3. Grants (once per fresh schema)

```bash
docker exec -it db_container psql -U postgres -d app -c "
GRANT USAGE ON SCHEMA chat TO chat_user;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA chat TO chat_user;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA chat TO chat_user;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA chat GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO chat_user;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA chat GRANT USAGE,SELECT ON SEQUENCES TO chat_user;
"
```

## 4. Install deps

```bash
cd ~/goinfre/or/services/chat_system/src
npm ci
```

## 5. Run seed

```bash
cd ~/goinfre/or/services/chat_system/src
set -a; . ../../../.env; set +a
npx tsx prisma/seed.ts
```

Expected:

```
Seeded 24 users, 2 guilds, 4 rooms, 10 room messages, 3 DM messages, 2 friendships.
Sara tag: 0101...01
Omar tag: 0202...02
DM channel id: 5
```

Idempotent. Re-run safe.

## 6. Verify

```bash
docker exec -it db_container psql -U chat_user -d app -c "
SELECT 'room' k, channel_id FROM chat.channel
UNION ALL SELECT 'dm', channel_id FROM chat.direct_channel ORDER BY 2;"
```

Expect rooms 1-4, DM 5. No shared ids.

## Reset data (keep tables)

```bash
docker exec -it db_container psql -U postgres -d app -c 'TRUNCATE chat."user" RESTART IDENTITY CASCADE;'
cd ~/goinfre/or/services/chat_system/src
set -a; . ../../../.env; set +a
npx tsx prisma/seed.ts
```

`RESTART IDENTITY` -> Sara id 1, Omar id 2.

## Full reset (drop tables)

```bash
docker exec -it db_container psql -U postgres -d app -c "DROP SCHEMA chat CASCADE; CREATE SCHEMA chat AUTHORIZATION migrator;"
```

Then steps 2, 3, 5.

## Test users

| User | Tag |
|------|-----|
| Sara Benali | `01` x32 |
| Omar Tazi | `02` x32 |
| Lina Haddad | `03` x32 |
| Youssef Amrani | `04` x32 |
| Student 05..24 | `05`..`24` x32 |

Header: `x-user-tag: <tag>`

```bash
curl -s -H "x-user-tag: $(printf '01%.0s' {1..32})" localhost:3010/api/dms
```

## Errors

| Error | Cause | Fix |
|-------|-------|-----|
| `Cannot find module '@prisma/adapter-pg'` | no `node_modules` | `npm ci` |
| `Cannot read properties of undefined` | stale client | regenerate (step 2) |
| `column ... does not exist` | migration not applied | step 2 |
| `permission denied` | missing grants | step 3 |
| `relation "user" does not exist` | schema not set | check `{ schema: 'chat' }` in `PrismaPg` |
| `CHAT_DATABASE_URL ... must be set` | env not loaded | `set -a; . ../../../.env; set +a` |
| `ECONNREFUSED` | port not published | publish `5432:5432` on the postgres service |
