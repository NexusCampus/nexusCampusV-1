# nexusCampus — Visual Architecture (current, nginx era)

This is the replacement for the pre-nginx notes in `ARCHITECTURE.md`. It describes the architecture: one browser origin, an nginx TLS edge, six application services, one PostgreSQL cluster split into six schemas behind PgBouncer, Kafka for fan-out, Redis for presence, and a Go user-seeder that projects identity into the other schemas.

Every diagram is Mermaid and renders on GitHub, GitLab, VS Code (Markdown Preview Mermaid), Obsidian, or <https://mermaid.live>. If a viewer strips Mermaid, paste the block into mermaid.live — no external assets are required.

**Contents**

1. [The one-paragraph model](#1-the-one-paragraph-model)
2. [System at a glance](#2-system-at-a-glance)
3. [Edge: nginx, TLS, routing, limits](#3-edge-nginx-tls-routing-limits)
4. [Docker networks, ports, volumes](#4-docker-networks-ports-volumes)
5. [Generic end-to-end request lifecycle](#5-generic-end-to-end-request-lifecycle)
6. [PostgreSQL, schemas, roles, grants](#6-postgresql-schemas-roles-grants)
7. [PgBouncer: the pool in front of Postgres](#7-pgbouncer-the-pool-in-front-of-postgres)
8. [Migrator: how the schemas come to exist](#8-migrator-how-the-schemas-come-to-exist)
9. [Identity: auth, sessions, OAuth, 2FA, seeding](#9-identity-auth-sessions-oauth-2fa-seeding)
10. [Kafka and Redis](#10-kafka-and-redis)
11. [Chat realtime: HTTP write → Kafka → WebSocket](#11-chat-realtime-http-write--kafka--websocket)
12. [Per-service end-to-end walkthroughs](#12-per-service-end-to-end-walkthroughs)
13. [Startup order and health gates](#13-startup-order-and-health-gates)
14. [Failure and debugging map](#14-failure-and-debugging-map)
15. [Security boundaries](#15-security-boundaries)
16. [Known gaps](#16-known-gaps)
17. [File map](#17-file-map)

---

## 1. The one-paragraph model

The browser talks to **one origin**: `https://localhost:8443`. Plain HTTP is not published at all. nginx terminates TLS, applies rate limits and security headers, verifies the session cookie with an internal `auth_request` to `auth-service`, and injects the resulting user tag before choosing the backend by path. `/api/auth/*` goes to `auth-service`, `/api/study/*` to `study-service`, `/api/schedule/*` to `hassan-service` (after rewriting to `/schedule/*`), `/api/settings` and `/api/dashboard` to `dashboard-settings`, everything else under `/api/` to `chat-system` port 3000, `/gateway` is upgraded to a WebSocket and sent to `chat-system` port 3001, and `/` is the Vite frontend. Every service reaches the database through **one** PgBouncer endpoint at `pgbouncer:6432`, authenticated per role; PgBouncer forwards to `postgres:5432` inside an internal-only network. Each service owns one schema (`auth`, `chat`, `study`, `schedule`, `settings`, plus an unused `fake`), and only its own role can read/write it. Chat writes the message to Postgres, publishes an event to Kafka, and every gateway instance consumes that event and pushes it to the sockets it holds. Presence lives in Redis with a TTL. A Go seeder receives identity projections from `auth-service` and upserts the user row into the other schemas so joins/handles work without cross-schema SQL.

---

## 2. System at a glance

```mermaid
flowchart LR
    User["Browser<br/>React 19 SPA + native WebSocket"]

    subgraph Edge["Edge · published ports"]
        Nginx["nginx gateway<br/>:8443 HTTPS (self-signed)<br/>routing · TLS · rate limit · gzip"]
    end

    subgraph App["nexus-net bridge"]
        FE["frontend<br/>Vite dev server :5173"]
        AUTH["auth-service<br/>NestJS :3333"]
        STUDY["study-service<br/>NestJS :3000"]
        SCHED["hassan-service<br/>NestJS :3002"]
        SET["dashboard-settings<br/>NestJS :3005"]
        CHAT["chat-system HTTP<br/>NestJS :3000"]
        WS["chat-system gateway<br/>WebSocket :3001"]
        SEED["user-seeder<br/>Go Fiber :6969"]
        KAFKA[("Kafka 3.9<br/>KRaft :29092")]
        REDIS[("Redis 7<br/>presence TTL")]
    end

    subgraph Data["db-net · internal"]
        PGB["PgBouncer<br/>:6432 · transaction pooling"]
        PG[("PostgreSQL 16<br/>schemas: auth chat study<br/>schedule settings fake")]
    end

    User -->|"HTTPS / WSS"| Nginx
    Nginx -->|"/"| FE
    Nginx -->|"/api/auth/*"| AUTH
    Nginx -->|"/api/study/*"| STUDY
    Nginx -->|"/api/schedule/*"| SCHED
    Nginx -->|"/api/settings · /api/dashboard"| SET
    Nginx -->|"/api/*"| CHAT
    Nginx -->|"/gateway upgrade"| WS

    AUTH -->|SQL| PGB
    STUDY -->|SQL| PGB
    SCHED -->|SQL| PGB
    SET -->|SQL| PGB
    CHAT -->|SQL| PGB
    WS -->|"session lookup"| PGB
    SEED -->|"projection SQL"| PGB
    PGB --> PG

    CHAT -->|"publish messages / membership / voice"| KAFKA
    WS -->|"consume all topics (unique group)"| KAFKA
    WS -->|"presence SET/EXPIRE/GET"| REDIS
    AUTH -->|"seed outbox drain (HTTP)"| SEED
    SET -->|"read/patch user (HTTP)"| SEED
```

**Runtime truth:** `chat-system` is **one container running two Node processes** (`dist/apps/chatsystem/main.js` on 3000 and `dist/apps/gateway/main.js` on 3001) under one CMD. They share only the Kafka/Redis/Postgres backing services, not memory. That is why chat state is in Postgres and fan-out is in Kafka.

---

## 3. Edge: nginx, TLS, routing, limits

### 3.1 What the edge is responsible for

- Terminate TLS with a self-signed certificate generated at image build (`services/gateway/Dockerfile`) for `CN=nexuscampus.local`, SAN `localhost`, `nexuscampus.local`, `127.0.0.1`.
- Keep plain HTTP inside the container only for the `/healthz` probe; the host publishes **only** HTTPS (`${GATEWAY_HTTPS_PORT}`, default 8443).
- Route by longest-prefix `location`, rewrite only where a service has no global prefix.
- HTTP/1.1 + keepalive to upstreams; add real client IP, scheme, host, `X-Request-Id`, and preserve `Host`.
- WebSocket upgrade for `/gateway` (chat) and `/` (Vite HMR).
- Two rate-limit buckets: credentials (`auth_zone`, 10 req/min, burst 5 on signup/signin) and general API (`api_zone`, 20 req/s, burst 60). 429 on exhaustion.
- Security headers, 25 MB body cap, gzip for text/JSON.
- Re-resolve upstream names every 10 s via Docker DNS (`resolver 127.0.0.11` + `resolve` + zones), so recreating a backend does not leave nginx pinned to a dead IP.

### 3.2 Route table (source of truth: `services/gateway/snippets/`)

| Public path | Upstream | Rewrite | Special handling |
|---|---|---|---|
| `/healthz` | — | — | `200 ok`, no access log |
| `/` (HTTPS) | `frontend:5173` | — | WS upgrade headers for Vite HMR, buffering off, 1 h read timeout |
| `= /api/health` | `auth-service:3333` | — | no access log |
| `= /api/auth/signup` | `auth-service:3333` | — | `auth_zone` burst 5 |
| `= /api/auth/signin` | `auth-service:3333` | — | `auth_zone` burst 5 |
| `/api/auth/` | `auth-service:3333` | — | general bucket |
| `/api/study/aicopilot` | `study-service:3000` | — | buffering/cache off, 300 s timeout (SSE) |
| `/api/study/` | `study-service:3000` | — | general bucket |
| `/api/schedule` | `hassan-service:3002` | `/api/schedule/*` → `/schedule/*` | controller has no global prefix |
| `/api/settings` | `dashboard-settings:3005` | — | controller also maps `api/settings` |
| `/api/dashboard` | `dashboard-settings:3005` | `/api/dashboard/*` → `/dashboard/*` | controller is `dashboard` |
| `/api/` | `chat-system:3000` | — | catch-all; longest-prefix rules keep the others first |
| `/gateway` | `chat-system:3001` | — | WS upgrade, 1 h read/send timeout, buffering off |

### 3.3 HTTPS request sequence

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as nginx :8443
    participant S as Service (auth/study/chat/…)
    participant P as PgBouncer :6432
    participant D as PostgreSQL :5432

    B->>N: TLS ClientHello (self-signed cert warning)
    N-->>B: TLS handshake
    B->>N: GET /api/... (Cookie: session=…)
    N->>N: location match, limit_req, add X-Real-IP / X-Forwarded-* / X-Request-Id
    N->>S: HTTP/1.1 keepalive request
    S->>S: DTO validation, identity check, business logic
    S->>P: SQL (role=chat_user, password)
    P->>P: auth_query → pgbouncer.get_auth(user)
    P->>D: pooled server connection (transaction mode)
    D-->>P: rows
    P-->>S: rows
    S-->>N: JSON / stream
    N-->>B: JSON (+ security headers, gzip)
```

### 3.4 Why a gateway exists here

Without it, the browser would need five origins and ports, CORS on every service, TLS on every service, and the chat WebSocket would expose an internal port. The edge makes the app same-origin: cookies are same-site, there is one certificate, one place for rate limiting, and services can stay on a private bridge with no published ports. It also solves HMR: the Vite client dials `wss://<page-host>:8443` (via `VITE_HMR_PORT`/`VITE_HMR_PROTOCOL`) and nginx upgrades `/` to `frontend:5173`.

---

## 4. Docker networks, ports, volumes

### 4.1 Networks

```mermaid
flowchart TB
    subgraph HOST["Host"]
        P8443["0.0.0.0:8443 → nginx:443"]
        P5432["127.0.0.1:5432 → postgres:5432<br/>(dev only)"]
    end

    subgraph DB["db-net · internal:true"]
        PG[("postgres")]
        MIG["migrate (job)"]
        PGB["pgbouncer"]
    end

    subgraph APP["nexus-net · bridge"]
        NGINX["nginx"]
        FRONT["frontend"]
        AUTH["auth-service"]
        STUDY["study-service"]
        SCHED["hassan-service"]
        SET["dashboard-settings"]
        CHAT["chat-system"]
        SEED["user-seeder"]
        KAF["kafka"]
        RED["redis"]
    end

    subgraph DEV["dev-host · bridge (dev only)"]
        PG
    end

    P8443 --> NGINX
    P5432 --> PG
    MIG --> PG
    PGB --> PG
    NGINX --> APP
    AUTH --> PGB
    STUDY --> PGB
    SCHED --> PGB
    SET --> PGB
    CHAT --> PGB
    SEED --> PGB
    PGB --- DB
    PGB --- APP
```

- `db-net` is `internal: true`: containers on it can reach Postgres, but it has no route to the outside.
- `nexus-net` is a normal bridge. All app containers and PgBouncer join it; service DNS names resolve here.
- `dev-host` exists only so Postgres can publish to host loopback for Prisma Studio/the migrator dev workflow. Remove the `ports:` line and this network for a strict deployment.
- PgBouncer is intentionally on **both** `db-net` and `nexus-net`: it is the only application path to the database.

### 4.2 Port matrix

| Component | Container port | Published | Reachable by |
|---|---:|---|---|
| nginx | 80, 443 | `8443` only | browser over HTTPS; port 80 is container-internal |
| frontend (Vite) | 5173 | no | `nexus-net` only (browser reaches it through nginx) |
| study-service | 3000 | no | `nexus-net` only (edge-enforced) |
| auth-service | 3333 | no | `nexus-net` only |
| chat HTTP | 3000 | no | `nexus-net` only |
| chat WS | 3001 | no | `nexus-net` only |
| hassan-service | 3002 | no | `nexus-net` only |
| dashboard-settings | 3005 | no | `nexus-net` only |
| user-seeder | 6969 | no | `nexus-net` only |
| PgBouncer | 6432 | no | `nexus-net` (+ `db-net`) |
| PostgreSQL | 5432 | `127.0.0.1:5432` | host loopback + `db-net` |
| Redis | 6379 | no | `nexus-net` only |
| Kafka | 29092 internal, 9092 external, 9093 controller | no | `nexus-net` only |

### 4.3 Volumes

| Volume | Mount | Survives `down`? | Survives `down -v`? |
|---|---|---|---|
| `shared_pgdata` | `/var/lib/postgresql/data` | yes | no |

There is **no volume for chat uploads** (`/app/data/uploads` inside `chat-system`). This is a known data-loss bug.
# BUG-Chat — Chat file uploads are ephemeral and leak on delete (Medium)
Files/services: services/chat_system/src/apps/chatsystem/src/chat.service.ts:75,497,548, docker-compose.yml (chat-system).

Uploads are written to UPLOAD_DIR ?? <cwd>/data/uploads inside the container.
chat-system has no volume for that directory. docker compose down/recreate, or a new image deploy, silently loses every previously uploaded file while the chat.file rows remain in Postgres and still render in history.
deleteMessage() deletes the DB row (cascade removes chat.file) but never unlinks the file from disk, so deleted attachments stay on disk forever.
Why it matters: the file-upload module requires secure storage and the ability to delete files; a reviewer who restarts the stack and opens an old image sees broken attachments.



---

## 5. Generic end-to-end request lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (React)
    participant N as nginx
    participant A as auth-service
    participant S as Microservice
    participant P as PgBouncer
    participant D as Postgres schema

    B->>N: fetch /api/<service>/<route> with session cookie
    N->>N: TLS, route, rate limit, proxy headers
    N->>A: auth_request /api/auth/verify (Cookie)
    A-->>N: 200 + X-User-Tag (or 401)
    N->>S: HTTP request with server-derived x-user-tag
    S->>S: ValidationPipe (whitelist, forbid unknown fields)
    S->>S: resolve identity from the edge-injected x-user-tag
    S->>P: parameterised SQL via Prisma
    P->>D: transaction-pooled connection
    D-->>P: result
    P-->>S: result
    S-->>N: JSON (or SSE stream)
    N-->>B: response
```

The **response path is symmetrical**; nginx does not buffer the AI-copilot stream, so tokens arrive as the model emits them. For normal JSON, connections are keep-alive and reused.

---

## 6. PostgreSQL, schemas, roles, grants

One database (`app`), one PostgreSQL cluster, six logical schemas. Isolation is by **role + `GRANT`**, not by separate servers.

```mermaid
erDiagram
    AUTH_USER ||--o{ AUTH_SESSION : has
    AUTH_USER ||--o{ AUTH_ACCOUNT : oauth
    AUTH_USER ||--o| AUTH_TWO_FACTOR : enables
    AUTH_USER ||--o{ AUTH_SEED_OUTBOX : emits

    CHAT_USER ||--o{ CHAT_MESSAGE : writes
    CHAT_CHANNEL ||--o{ CHAT_MESSAGE : holds
    CHAT_MESSAGE ||--o{ CHAT_FILE : attaches
    CHAT_MESSAGE ||--o{ CHAT_REACTION : has
    CHAT_USER ||--o{ CHAT_MEMBERSHIP : joins
    CHAT_GUILD ||--o{ CHAT_CHANNEL : contains
    CHAT_USER ||--o{ CHAT_FRIENDSHIP : friends
    CHAT_GUILD ||--o{ CHAT_INVITE : invites
    CHAT_USER ||--o{ CHAT_DM_MEMBER : dms

    STUDY_USER ||--o{ STUDY_FOLDER : owns
    STUDY_USER ||--o{ STUDY_NOTE : owns
    STUDY_FOLDER ||--o{ STUDY_NOTE : contains
    STUDY_NOTE ||--o{ STUDY_LINK : links

    SCHEDULE_USER ||--o{ SCHEDULE_ITEM : owns
    SETTINGS_USER ||--o| SETTINGS_ROW : has
```

*(Logical names; actual Prisma models are `User`, `Session`, `Account`, `TwoFactor`, `SeedOutbox`, `Guild`, `Channel`, `Member`, `Message`, `File`, `Reaction`, `Friendship`, `Invite`, `DirectChannel`, `DirectChannelMember`, `Folder`, `Note`, `NoteLink`, `Schedule`, `Settings`.)*

### 6.1 Roles and schema ownership

| Schema | Schema owner | App role | Password env |
|---|---|---|---|
| `auth` | `migrator` | `auth_user` | `AUTH_DB_PASSWORD` |
| `chat` | `migrator` | `chat_user` | `CHAT_DB_PASSWORD` |
| `study` | `migrator` | `study_user` | `STUDY_DB_PASSWORD` |
| `schedule` | `migrator` | `schedule_user` | `SCHEDULE_DB_PASSWORD` |
| `settings` | `migrator` | `settings_user` | `SETTINGS_DB_PASSWORD` |
| `fake` | `migrator` | `fake_service_user` | `FAKE_DB_PASSWORD` (unused) |
| `seeder` (audit) | `migrator` | `seeder_user` | `SEEDER_DB_PASSWORD` |

- `migrator` owns every schema and runs DDL. It is the only role with `CREATE` on `public` (where `_prisma_migrations` and `_migrate_flag` live).
- Each service role is created with `ALTER ROLE ... SET search_path TO <own schema>, public`.
- `10-services.sql` grants each role DML only on its own schema, plus default privileges for future tables created by `migrator`.
- `20-seeder.sql` grants `seeder_user` DML on all six schemas, because it projects identity into each one.
- `20-seeder-audit.sql` creates `seeder.audit` and grants only `SELECT, INSERT` plus sequence use.
- `PUBLIC` is revoked from the database and `public` schema; `pg_trgm` is installed for text search.

The role `search_path` matters more than it looks: PgBouncer is configured with `ignore_startup_parameters = ...,search_path`, so Prisma's `?schema=chat` startup parameter is dropped by the pooler. Without the `ALTER ROLE ... search_path`, unqualified `"User"` would resolve in `public` and fail. The role default is what keeps each service inside its schema.

### 6.2 Identity is copied, not joined

There is no cross-schema foreign key from `chat.User` to `auth.User`. Each schema carries a local `User` row keyed by `user_tag_id` (plus `username`, `email`, `avatarUrl`). `auth-service` is the source of truth, and the **seeder** projects changes. That is the price paid for hard schema isolation; it also means a seed failure produces a "ghost" user (see §9.4).

---

## 7. PgBouncer: the pool in front of Postgres

```mermaid
flowchart LR
    subgraph Clients
        A["auth_user"]
        C["chat_user"]
        S1["study_user"]
        H["schedule_user"]
        ST["settings_user"]
        SE["seeder_user"]
    end

    subgraph PGB["pgbouncer :6432 · pool_mode=transaction"]
        AL["auth_query:<br/>SELECT usename, passwd<br/>FROM pgbouncer.get_auth($1)"]
        POOLS["pools per (db, user)<br/>chat 30 · others 10<br/>migrator 5 · pgbouncer_auth 2"]
        CAP["max_db_connections = 85<br/>max_client_conn = 1000<br/>default_pool_size = 10"]
    end

    PG[("postgres:5432<br/>max_connections ≈ 100")]

    A --> AL
    C --> AL
    S1 --> AL
    H --> AL
    ST --> AL
    SE --> AL
    AL --> POOLS
    POOLS --> CAP
    CAP --> PG
```

### 7.1 Configuration that matters

| Setting | Value | Consequence |
|---|---|---|
| `pool_mode` | `transaction` | A server connection is returned after each transaction, not each session. Highest reuse; **no session state** (advisory locks, `SET`, temp tables, LISTEN) across statements. |
| `max_db_connections` | 85 | Hard cap on PgBouncer→Postgres, leaving headroom under Postgres's ~100. |
| `max_client_conn` | 1000 | Front-door limit; the back end is the real constraint. |
| `default_pool_size` | 10 | Per (database, user) pair. |
| `[users]` | `chat_user=30`, others 10, `migrator=5` | Chat is the hot path; its pool is deliberately larger. |
| `auth_type` | `scram-sha-256` | Client passwords are SCRAM, no plaintext on the wire. |
| `auth_file` | only `pgbouncer_auth` | App roles are *not* stored in `userlist.txt`; they are validated through `auth_query`. |
| `auth_query` | `pgbouncer.get_auth($1)` | `SECURITY DEFINER` function reading `pg_authid`, executable only by `pgbouncer_auth`. |
| `ignore_startup_parameters` | `extra_float_digits, options, search_path` | Prisma startup params don't break pooling; role `search_path` does the schema routing. |
| `max_prepared_statements` | 100 | Prisma's prepared statements work in transaction mode. |
| `query_wait_timeout` | 120 s | A request waits for a free server connection rather than failing instantly. |

### 7.2 Authentication sequence

```mermaid
sequenceDiagram
    autonumber
    participant S as Service (e.g. chat_user)
    participant P as PgBouncer
    participant A as pgbouncer_auth
    participant D as Postgres

    S->>P: startup(user=chat_user, db=app, SCRAM)
    P->>A: auth_query get_auth('chat_user')
    A->>D: SELECT rolname, rolpassword FROM pg_authid
    D-->>A: SCRAM verifier
    A-->>P: verifier
    P->>P: verify client SCRAM proof
    P->>D: open server conn as chat_user (cached in pool)
    P-->>S: auth ok
    S->>P: BEGIN, SELECT …, COMMIT
    P->>D: forward on pooled conn
    D-->>P: rows
    P-->>S: rows
    Note over P: server conn returns to pool at COMMIT
```

**Why this exists:** six services × Prisma connection pools would otherwise open hundreds of Postgres backends. PgBouncer multiplexes them into ≤85. It also centralises credential verification so app roles never need a static `userlist.txt` entry.

---

## 8. Migrator: how the schemas come to exist

```mermaid
sequenceDiagram
    autonumber
    participant PG as postgres
    participant Init as initdb scripts
    participant M as migrate job
    participant D as Postgres

    PG->>Init: 01-platform.sh (migrator role, revoke PUBLIC, pg_trgm)
    PG->>Init: 10-roles.sh (6 schema roles + seeder_user, schemas owned by migrator)
    PG->>Init: 20-pgbouncer.sh (pgbouncer_auth + get_auth)
    Init-->>PG: ready
    M->>D: CREATE _migrate_flag if missing
    M->>D: SELECT hash FROM _migrate_flag WHERE id=1
    alt hash matches current files and FORCE_MIGRATE != 1
        M-->>M: skip
    else new/changed
        loop chat, study, fake, auth, schedule, settings
            M->>D: prisma migrate deploy --schema <schema>
        end
        M->>D: apply database/grants/*.sql as superuser
        M->>D: UPSERT _migrate_flag(id=1, hash)
    end
```

- Init scripts run **only when the volume is empty**. On an existing volume they must be re-run explicitly (`docker compose exec postgres sh /docker-entrypoint-initdb.d/20-pgbouncer.sh`); the migrator's hash includes `database/init` and `database/grants` so grant changes are reapplied on `make migrate` even when Prisma migrations are unchanged.
- `pgbouncer`, `auth-service`, `user-seeder`, and all data services wait for `migrate` to complete successfully, so no service queries a half-migrated schema.
- The `migrate` container exits; it is a job, not a daemon.

---

## 9. Identity: auth, sessions, OAuth, 2FA, seeding

### 9.1 Credentials and sessions

- Password hashing: Node `crypto.scrypt`, encoded as PHC `$scrypt$ln=17,r=8,p=1$salt$hash` (N=2¹⁷, r=8, p=1), salt 16 bytes, comparison in constant time (`@nestjs/authentication`'s `PasswordHasher`).
- Session token: 32 random bytes, URL-safe; the database stores only `sha256(token)`, never the token.
- Cookie: `session`, `HttpOnly`, `Secure` when `NODE_ENV=production`, `SameSite=Lax`, `Path=/`, 24 h. `trust proxy = 1` makes the recorded client IP the real one from `X-Forwarded-For`.
- Sign-out deletes the session row and clears the cookie.

### 9.2 Sign-up / sign-in end to end

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as nginx
    participant A as auth-service
    participant P as PgBouncer
    participant D as auth schema
    participant O as SeedOutbox
    participant W as seed worker
    participant S as user-seeder

    B->>N: POST /api/auth/signup {email, username, password}
    N->>N: auth_zone 10/min burst 5
    N->>A: POST /api/auth/signup
    A->>A: class-validator DTO + scrypt hash
    A->>P: INSERT auth.user + auth.session
    P->>D: committed
    A->>O: enqueue 'created' (same transaction)
    A-->>N: 201 + Set-Cookie session=…
    N-->>B: 201 JSON user
    loop every 2 s, batch 20
        W->>O: SELECT pending
        W->>S: POST /seed?schemas=chat,study,schedule,settings
        S->>P: upsert local User rows (4 schemas)
        S-->>W: {created, updated}
        W->>O: mark sent (or retry with backoff, 8 attempts)
    end
```

Sign-in is the same minus user creation, and can branch into 2FA:

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as auth-service
    participant P as Postgres

    B->>A: POST /api/auth/signin
    A->>P: load user by email/username
    A->>A: scrypt verify
    alt 2FA enabled
        A-->>B: {isTwoFactorRequired:true} + pending_2fa cookie (5 min, path /api/auth/2fa)
        B->>A: POST /api/auth/2fa/authenticate {code}
        A->>A: decrypt TOTP secret, verify window
        A-->>B: Set-Cookie session=… (real session)
    else no 2FA
        A-->>B: Set-Cookie session=…
    end
    B->>A: GET /api/auth/session
    A->>P: SELECT session WHERE token_hash = sha256(cookie)
    A->>P: load user/profile
    A-->>B: {user}
```

### 9.3 OAuth 2.0

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as nginx
    participant A as auth-service
    participant Provider as GitHub / Google / 42

    B->>N: GET /api/auth/github
    N->>A: proxy
    A-->>B: 302 to provider consent
    B->>Provider: user authorizes
    Provider-->>B: 302 /api/auth/github/callback?code=…
    B->>N: callback
    N->>A: proxy
    A->>Provider: exchange code, fetch profile
    A->>A: find/create local user by provider id/email
    A-->>B: 302 FRONTEND_REDIRECT_URL + Set-Cookie session
```

`loginWithOAuth` maps provider profiles to `Account`, handles email conflicts as `oauth_conflict`, and can still require 2FA (`?2fa=required`). Client IDs/secrets come from env; the repo ships placeholders, so a real demo needs real credentials.

### 9.4 Seed fan-out (identity projection)

- `auth.seed_outbox` rows: `event` (`created`/`updated`), `status` (`pending`/`sent`/`failed`), `attempts`, `nextRetryAt`, `lastError`.
- Worker: every 2 s, batch 20, max 8 attempts, exponential backoff; a 4xx is terminal, 5xx/429/404 `no_user_tables` is retryable.
- Endpoint: `POST http://user-seeder:6969/seed?schemas=chat,study,schedule,settings` with `x-seeder-key`.
- User-seeder discovers every table with both `user_tag_id` and `username`, filters to requested schemas, and upserts in one transaction, writing `seeder.audit`.
- If the seeder is down, users still exist in `auth`; chat/notes/schedule/settings will not know them until the outbox drains. That is the main failure mode of this design.

---

## 10. Kafka and Redis

### 10.1 Kafka topology

```mermaid
flowchart LR
    subgraph Broker["apache/kafka:3.9.0 · single node KRaft"]
        C["controller :9093"]
        I["INTERNAL :29092"]
        E["EXTERNAL :9092<br/>(advertised localhost, not published)"]
    end

    CHAT["chat-system producer"] -->|"key = channel:<id>"| I
    CHAT -->|"key = user:<id>"| I
    CHAT -->|"key = guild:<id>"| I
    GW1["gateway instance A<br/>group gateway-<uuid>"] -->|"consume all"| I
    GW2["gateway instance B<br/>group gateway-<uuid>"] -->|"consume all"| I
    I --> T1[("messages")]
    I --> T2[("presence")]
    I --> T3[("voice_state")]
    I --> T4[("membership")]
    T1 --> GW1
    T1 --> GW2
    T2 --> GW1
    T2 --> GW2
```

| Topic | Produced by | Consumed by | Key | Payload purpose |
|---|---|---|---|---|
| `messages` | chat HTTP | every gateway | `channel:<id>` | create/update/delete message; ordering per channel |
| `presence` | gateway (`PresenceService.set`) and chat (`setPresence`) | every gateway | `user:<id>` | online/idle/dnd/offline transitions |
| `membership` | chat HTTP | every gateway | `user:<id>` | guild/channel/friend set changed → refresh session |
| `voice_state` | chat HTTP | every gateway | `guild:<id>` | join/leave voice, mute/deaf state |

- `KAFKA_NUM_PARTITIONS=3`, replication factor 1 (single broker, dev/academic scale).
- Every gateway uses a **unique consumer group** (`gateway-${randomUUID()}`) so all instances receive all events. This is deliberate; a shared group would split events and some sockets would never see them.
- Chat's `KafkaService` is a producer; it logs a warning and does **not** fail the HTTP request if publishing fails (`void this.kafka.publish(...)`).
- The broker is only on `nexus-net`; the external listener is not published, so host tools cannot connect by default.

### 10.2 Redis

Presence only, not a queue and not a cache of messages:

- Key: `user:<user_id>:presence`
- Value: `{"user_id":…,"status":"online|idle|dnd","timestamp":…}`
- TTL: 300 s (`PRESENCE_TTL_S`), refreshed on heartbeat; `offline` deletes the key.
- `mget` on connect fills `READY.friends_online`.
- Because all gateways share Redis, a friend's status is visible across instances. Redis is on `nexus-net`, no persistence configured (presence is allowed to vanish).

---

## 11. Chat realtime: HTTP write → Kafka → WebSocket

### 11.1 Write path (HTTP)

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as nginx
    participant C as chat HTTP :3000
    participant P as PgBouncer
    participant D as chat schema
    participant K as Kafka messages

    B->>N: POST /api/rooms/42/messages (multipart text+files + session cookie)
    N->>N: api_zone, 25 MB body cap
    N->>C: proxy
    C->>C: UserTag → requireUser (chat.user by user_tag_id)
    C->>C: assertCanReadChannel + validate text/files
    C->>C: write files to disk, validate ext/size
    C->>P: INSERT message (+ file rows)
    P->>D: commit
    C->>K: publish messages key=channel:42 (fire-and-forget)
    C-->>N: 201 shaped message
    N-->>B: JSON

    K-->>GW: MESSAGE_CREATE (every gateway instance)
    GW->>GW: registry.toChannel('42', frame)
    GW-->>B: WS frame {op:0,t:"MESSAGE_CREATE",d:{…}}
```

The REST response is authoritative and returns immediately; recipients get the event from Kafka. If Kafka is down, the sender still sees their message but nobody else receives it live until a reload (history comes from Postgres). The key `channel:<id>` guarantees per-channel ordering because Kafka preserves order within a partition.

### 11.2 WebSocket path (identify, heartbeat, fan-out)

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as nginx
    participant G as chat gateway :3001
    participant D as chat schema
    participant R as Redis
    participant K as Kafka

    B->>N: WS /gateway (wss://host:8443/gateway)
    N->>N: Upgrade + Connection headers
    N->>G: upgraded socket
    G-->>B: {op:10 HELLO, heartbeat_interval:41250}
    B->>G: {op:2 IDENTIFY, d:{user_tag_id}}
    G->>D: SELECT user by user_tag_id
    G->>D: load guilds, channels, friends, DM memberships
    G->>R: MGET presence(friendIds)
    G->>G: registry.add(session) · rebuild indices
    G-->>B: {op:0 READY, d:{friends_online,…}}
    G->>K: publish presence "online"
    loop every 41.25 s
        B->>G: {op:1 HEARTBEAT}
        G->>R: EXPIRE presence 300 s
        G-->>B: {op:12 HEARTBEAT_ACK}
    end

    K-->>G: MESSAGE_CREATE / PRESENCE_UPDATE / VOICE_STATE_UPDATE
    G->>G: registry lookup (channel → users, guild → users, friend watchers)
    G->>G: serialize once, share the string
    G-->>B: WS frames

    B->>G: close / connection lost
    G->>G: registry.remove
    alt last local session for this user
        G->>R: DEL presence
        G->>K: publish offline
    end
```

### 11.3 Protocol and guarantees

| Op | Name | Direction | Meaning |
|---:|---|---|---|
| 0 | DISPATCH | server → client | event with `t` (READY, MESSAGE_CREATE, …) |
| 1 | HEARTBEAT | client → server | keepalive; server replies 12 |
| 2 | IDENTIFY | client → server | `user_tag_id`, triggers session load |
| 3 | PRESENCE | client → server | set online/idle/dnd |
| 8 | TYPING | client → server | `channel_id`, 5 s cooldown per channel |
| 10 | HELLO | server → client | heartbeat interval |
| 11 | ACK | client → server | last message id per channel (replay window) |
| 12 | HEARTBEAT_ACK | server → client | explicit liveness proof |

Close codes: 4001 not authenticated, 4002 decode error, 4003 already identified, 4004 auth failed (client stops retrying), 4008 slow consumer, 4009 heartbeat timeout, 4010 identify timeout.

- Registry indices: `user → sessions`, `channel → users`, `guild → users`, `friend watcher → watchers`, plus a per-channel replay buffer of the last 100 frames and per-session ACK cursors.
- Slow consumers: if `ws.bufferedAmount > 1 MB`, the socket is dropped rather than letting memory grow.
- Heartbeat sweeper runs every 5 s; a connection silent longer than interval + 10 s is terminated.
- Typing is **local to the gateway instance** (no Kafka topic). With one container there is one instance, so it works; horizontal scaling would need a Kafka topic or Redis pub/sub.

---

## 12. Per-service end-to-end walkthroughs

### 12.1 nginx gateway (`services/gateway`)

**Owns:** TLS, URL space, rate limits, security headers, WebSocket upgrades, request IDs, upstream discovery.

**End-to-end:** browser :8443 → TLS → `location` → upstream group (`auth_upstream`, `study_upstream`, `chat_upstream`, `chat_ws_upstream`, `schedule_upstream`, `settings_upstream`, `frontend_upstream`) → proxy headers → response → browser. Plain HTTP is not published to the host.

**Operational details:** `nginx.conf` includes `conf.d/upstreams.conf` (resolver + zones + maps + limit zones) and `conf.d/security.conf` before the templated server blocks. `GATEWAY_HTTPS_PORT` is injected by the official image's envsubst entrypoint, restricted by `NGINX_ENVSUBST_FILTER` so ordinary nginx variables are not expanded.

### 12.2 Frontend (`frontend`)

**Owns:** SPA routes, auth context, API clients, chat UI, note editor, schedule UI, settings UI.

Routes: `/auth`, `/`, `/schedule`, `/settings`, `/ai-roadmap`, `/notes`, `/help-and-documentation`, `/Live-Study-Rooms` (+ lowercase alias), plus the three to-be-removed routes. `/privacy` and `/terms` are linked but **not routed** fixed.

**End-to-end (page load):** browser → nginx `/` → Vite dev server → `index.html` → JS → `AuthProvider` calls `GET /api/auth/session` → nginx → auth → returns user or `{user:null}`. `ProtectedRoute` blocks the application shell when there is no session. Every domain API call goes to nginx, which verifies the cookie with `/_auth_session`, derives `x-user-tag`, and overwrites any client-supplied value before proxying to study/schedule/settings/chat. Live Study Rooms opens a WS to `/gateway`; the same `auth_request` runs on the handshake, the gateway reads the trusted tag, and the browser's `IDENTIFY` payload supplies only reconnect state. The browser never talks to a service or to Vite directly: the frontend has no published host port, and there is no Vite proxy layer. All browser traffic is HTTPS to nginx, which forwards internally over HTTP.

### 12.3 auth-service (`services/auth-service`)

**Owns:** `auth` schema (`User`, `Account`, `Session`, `TwoFactor`, `TwoFactorChallenge`, `SeedOutbox`), credentials, OAuth, 2FA, admin bootstrap, seed events.

**Endpoints (global prefix `/api`):**

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | create user + session, enqueue seed |
| POST | `/api/auth/signin` | password login, optional 2FA challenge |
| GET | `/api/auth/session` | current user profile or `{user:null}` |
| POST | `/api/auth/signout` | delete session, clear cookie |
| GET | `/api/auth/profile` | session-guarded profile |
| GET | `/api/auth/github` · `/github/callback` | GitHub OAuth |
| GET | `/api/auth/google` · `/google/callback` | Google OAuth |
| GET | `/api/auth/intra42` · `/intra42/callback` | 42 OAuth |
| POST | `/api/auth/2fa/generate` | create TOTP secret/QR |
| POST | `/api/auth/2fa/turn-on` | confirm code, enable 2FA |
| POST | `/api/auth/2fa/authenticate` | exchange pending cookie + code for session |
| GET | `/api/health` | liveness JSON |

**End-to-end:** browser → nginx `/api/auth/*` → auth → Prisma → PgBouncer → `auth` schema; seed side-effect → outbox → worker → user-seeder. Global throttle 100/min; nginx adds stricter credential buckets. Prisma exception filter maps unique/FK errors to clean HTTP responses.

### 12.4 study-service (`services/study-service`)

**Owns:** `study` schema (`User`, `Folder`, `Note`, `NoteLink`) and the AI copilot adapter.

**Endpoints (global prefix `/api/study`):**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/study/notes` | list notes/folders for `x-user-tag` |
| POST | `/api/study/notes` | create folder/note |
| PUT | `/api/study/notes/:id` | update note/folder |
| DELETE | `/api/study/notes/:id?type=` | delete note/folder |
| POST | `/api/study/aicopilot` | streaming chat completion (SSE/UI message stream) |

**End-to-end (notes):** browser → nginx `/api/study/` (session verified, `x-user-tag` injected) → study → Prisma → PgBouncer → `study` schema. Identity from the edge-injected tag, user existence checked locally (seeded). **End-to-end (AI):** browser → nginx `/api/study/aicopilot` (buffering off) → study → OpenRouter `https://openrouter.ai/api/v1` using `OPENROUTER_API_KEY`/`OPENAI_API_KEY` and `AI_MODEL` → streamed tokens back through the same socket. This path is pending delivery (BUG).

### 12.5 hassan-service (`services/hassan-service`)

**Owns:** `schedule` schema (`User`, `Schedule`, status enum).

**Endpoints (no global prefix; public path rewritten by nginx):**

| Public | Internal | Purpose |
|---|---|---|
| GET `/api/schedule` | GET `/schedule` | list events/tasks for tag |
| POST `/api/schedule` | POST `/schedule` | create |
| GET `/api/schedule/:id` | GET `/schedule/:id` | read |
| PATCH `/api/schedule/:id` | PATCH `/schedule/:id` | update |
| DELETE `/api/schedule/:id` | DELETE `/schedule/:id` | delete |
| GET `/api/schedule/user` | GET `/schedule/user` | resolve user |
| GET `/api/schedule/user/by-tag/:tag` | GET `/schedule/user/by-tag/:tag` | tag lookup (used by the frontend gate) |

**End-to-end:** browser → nginx (rewrite) → hassan → Prisma → PgBouncer → `schedule` schema. The service enables CORS for `FRONTEND_ORIGINS`; through the gateway it is same-origin, so this is only relevant to direct dev access.

### 12.6 dashboard-settings (`services/dashboard-settings`)

**Owns:** `settings` schema (`User`, `Settings`), plus a boilerplate `dashboard` controller.

**Endpoints:**

| Method | Path | Purpose |
|---|---|---|
| GET/PUT | `/api/settings` (also `/settings`, `/api/settings`) | read/update profile + preferences |
| GET/POST/PATCH/DELETE | `/api/dashboard…` | **stub** scaffold, not a real feature |

**End-to-end (settings read):** browser → nginx `/api/settings` → settings → Prisma `settings.user` → if missing, HTTP `GET user-seeder:6969/user` with `X-Seeder-Key` → upsert local user → return profile+settings. **Write:** update local user, `PATCH user-seeder:6969/user` to fan out to other schemas, upsert `settings.settings`. Failure handling currently masks errors (BUGz).

### 12.7 chat-system HTTP (`services/chat_system`, app `chatsystem`)

**Owns:** `chat` schema (`User`, `Guild`, `Channel`, `Member`, `Role`, `Message`, `Reaction`, `File`, `Friendship`, `Invite`, `DirectChannel`, `DirectChannelMember`) and attachment bytes on disk.

**Endpoints (controller `@Controller('api')`):** `GET /api/me`, `GET/PATCH /api/users[/:id]`, `PATCH /api/users/me/presence`, guild/collective CRUD (`/api/collectives…`), room CRUD, invites, members, message history/send/edit/delete, reactions, file download, voice join/leave, DMs and read state, add/remove friend.

**End-to-end:** browser → nginx `/api/` → chat :3000 → `requireUser(x-user-tag)` → channel/DM access check → Prisma → PgBouncer → `chat` schema. A successful message write also publishes to Kafka; a membership change publishes `membership` so connected gateways reload that user's session. Attachments are written under `data/uploads` before the DB row, so a crash between the two leaves an orphan file (and the reverse is possible on delete — BUG).

### 12.8 chat-system gateway (`services/chat_system`, app `gateway`)

**Owns:** live sockets, per-instance registry, session loading, presence, Kafka fan-out, replay buffers, metrics (`/gateway/stats` with `x-user-tag`).

**End-to-end:** browser `wss://host:8443/gateway` → nginx upgrade → gateway :3001 → `handleConnection` sends HELLO → IDENTIFY → load session from `chat` schema via PgBouncer → add to registry → READY with friend presence from Redis → heartbeat loop → events from Kafka fan out by channel/guild/friend index. `POST /gateway/url` returns the configured public URL. The HTTP root route is only a health/hello scaffold.
z
### 12.9 user-seeder (`services/UserSeeder`)

**Owns:** identity projection + audit, not business data.

**Endpoints:**

| Method | Path | Auth header | Purpose |
|---|---|---|---|
| POST | `/seed?schemas=…&tables=…` | `X-Seeder-Key` | upsert user rows in selected schemas |
| GET | `/user?userTagId=…&fields=…` | `X-Seeder-Key` | read projected user |
| PATCH | `/user` | `X-Seeder-Key` | update username/email/avatar across schemas |
| DELETE | `/user` | `X-Seeder-Admin-Key` | remove projections |

**End-to-end:** auth worker → seeder → `seeder_user` via PgBouncer → discovers table pairs (`user_tag_id`, `username`) → upserts in one transaction → `seeder.audit` row. `SEEDER_DATABASE_URL` is mandatory at startup (no hardcoded fallback) and the DSN is logged with the password masked. Settings also calls `GET/PATCH /user` on the read/update path.

### 12.10 PgBouncer / Postgres / Kafka / Redis

Covered in §6–§10. The one-sentence versions: PgBouncer is the only database door; Postgres isolates tenants by schema+role; Kafka carries chat fan-out; Redis carries presence TTLs.

---

## 13. Startup order and health gates

```mermaid
flowchart TD
    PG["postgres<br/>pg_isready"] --> INIT["initdb scripts<br/>roles · schemas · pgbouncer auth"]
    INIT --> MIG["migrate<br/>prisma deploy + grants"]
    MIG --> PGB["pgbouncer<br/>pg_isready :6432"]
    PGB --> AUTH["auth-service<br/>GET /api/health"]
    PGB --> STUDY["study-service<br/>started"]
    PGB --> SCHED["hassan-service<br/>started"]
    PGB --> SET["dashboard-settings<br/>started"]
    PGB --> SEED["user-seeder<br/>pidof"]
    PGB --> CHAT["chat-system<br/>started"]
    REDIS["redis<br/>PING"] --> CHAT
    KAFKA["kafka<br/>broker-api-versions"] --> CHAT
    AUTH --> FE["frontend<br/>started"]
    STUDY --> FE
    SCHED --> FE
    SET --> FE
    CHAT --> FE
    FE --> NGINX["nginx<br/>/healthz"]
    AUTH --> NGINX
    STUDY --> NGINX
    SCHED --> NGINX
    SET --> NGINX
    CHAT --> NGINX
```

`make all` = `docker compose build && docker compose up -d --wait && bash tools/verify_db.sh`. `up --wait` blocks on healthchecks; the auth healthcheck has a 90 s start period because it may bootstrap the admin account and Prisma. `auth-service` currently does **not** list `pgbouncer` in `depends_on` (BUG), so a cold start can race despite the restart policy.

---

## 14. Failure and debugging map

| Symptom | First place to look | Likely cause |
|---|---|---|
| 502 from nginx, all services | `docker compose ps`, `docker compose logs nginx` | upstream recreated and nginx cached an old IP; `resolve` should handle it, otherwise restart nginx |
| 502 only on `/api/*` | `docker compose logs chat-system` | chat HTTP crashed (Prisma/Kafka/Redis dependency, port 3000 conflict) |
| 502 only on `/gateway` | gateway app logs inside `chat-system` | WS process not started; CMD starts both, check `dist/apps/gateway/main.js` |
| 429 immediately | nginx access log | hit `auth_zone` (10/min) or `api_zone` (20/s) |
| Login "works" then session is null | browser cookie jar, auth logs, `FRONTEND_URL` | Secure cookie set over http; wrong origin; `trust proxy` missing |
| All domain APIs 401 | edge identity check | session cookie missing/expired, or the user tag is not seeded into that schema |
| User exists in auth but not chat/study | auth logs "seed attempt … failed", seeder logs | seeder down, wrong `SEEDER_SHARED_SECRET`, missing grants, `no_user_tables` |
| Chat sends but nobody receives | `docker compose logs chat-system`, Kafka topic | Kafka down (publish is fire-and-forget), gateway consumer rebalancing |
| Presence stuck online | Redis keys, heartbeat logs | browser tab frozen without close; TTL 300 s should expire |
| Notes/DB queries hit the wrong schema | `SHOW search_path` as the role | role default missing; PgBouncer ignores startup `search_path` |
| AI copilot 500 | study logs, env | missing `OPENROUTER_API_KEY`; model name wrong; no rate limit protection |
| `up --wait` never becomes healthy | `docker inspect --format '{{.State.Health.Status}}'` | auth started before PgBouncer, or migrate failed |
| DB "too many connections" | PgBouncer `SHOW POOLS` | per-role pool exhausted; `query_wait_timeout` 120 s |

Useful one-liners:

```bash
docker compose ps
docker compose logs -f --tail=100 auth-service chat-system nginx pgbouncer
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c '\dn+'
docker compose exec pgbouncer psql -p 6432 -U pgbouncer_auth -d app -c 'SHOW POOLS;'
docker compose exec pgbouncer psql -p 6432 -U pgbouncer_auth -d app -c 'SHOW STATS;'
docker compose exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list
docker compose logs auth-service | grep seed
```

---

## 15. Security boundaries

```mermaid
flowchart LR
    Internet["Browser / network"]
    subgraph Edge["Trust boundary 1: edge"]
        TLS["TLS + security headers<br/>rate limits + body cap"]
    end
    subgraph App["Trust boundary 2: app network"]
        Services["services<br/>no published ports (except study 3000)"]
    end
    subgraph DB["Trust boundary 3: database"]
        Roles["schema-scoped roles<br/>PgBouncer auth_query"]
    end
    Internet --> TLS --> Services --> Roles
```

- **What is protected:** Postgres is not publicly exposed (loopback only) and **no application service publishes a host port**; only nginx is reachable from the host. nginx verifies the session cookie and derives `x-user-tag` server-side, so a client cannot choose another identity through the public edge. Each role can only touch its schema. Passwords are scrypt, sessions are hashed, cookies HttpOnly/Secure/SameSite. PgBouncer admin functions are `SECURITY DEFINER` with execute revoked from PUBLIC. Seeder endpoints are key-protected. Security headers are applied at the edge.
- **What is not:** uploads are unencrypted local files without a volume, and the AI copilot is not wired or rate-limited. 
- **Residual trust boundary:** domain services still read `x-user-tag`; they rely on being internal-only and on nginx replacing the header. A future hardening step is a signed internal token or mTLS between nginx and each service.
- **TLS caveat:** the certificate is self-signed and generated at image build, so reviewers see a browser warning. For the rubric's "secure connections", the browser address bar is still HTTPS after accepting the exception, but a trusted certificate (mkcert or a real domain) is a safer demo.

---

## 16. Known gaps

This document describes what exists; it does not hide the gaps.

1. No root `README.md` (rubric blocker; `/privacy` and `/terms` are now implemented).
2. Uploads are not persisted; AI copilot is not wired/rate-limited.
3. No volume for chat files; no backups/DR/monitoring/ELK.
4. Test suites are broken/no-op (study/hassan DI, chat Jest TS parse, auth no unit tests).
5. Domain services still trust the edge-injected `x-user-tag`; keep them internal-only (no published ports).


Module scoring and the path to a safe margin live in `MODULES.md`.

---

## 17. File map

| Concern | Files |
|---|---|
| Edge | `services/gateway/nginx.conf`, `conf.d/{upstreams,security}.conf`, `templates/default.conf.template`, `snippets/*.conf`, `Dockerfile` |
| Compose/topology | `docker-compose.yml`, `Makefile`, `.env.example`, `tools/verify_db.sh`, `tools/test-isolation.sh` |
| DB init/migrations | `shared/database/init/*.sh`, `shared/database/grants/*.sql`, `services/migrator/*`, `prisma/schema/*/schema.prisma`, `prisma/migrations/*` |
| Pooling | `services/pgbouncer/pgbouncer.ini.tmpl`, `entrypoint.sh` |
| Auth | `services/auth-service/src/auth/*`, `seeding/*`, `prisma/*`, `health.controller.ts`, `main.ts` |
| Chat HTTP | `services/chat_system/src/apps/chatsystem/src/*` |
| Chat WS | `services/chat_system/src/apps/gateway/src/app/*` |
| Kafka/Redis | `services/chat_system/src/apps/*/src/kafka.service.ts`, `apps/gateway/src/app/{kafka,presence,redis}.service.ts` |
| Study | `services/study-service/src/{notes,aicopilot}/*` |
| Schedule | `services/hassan-service/src/schedule/*` |
| Settings | `services/dashboard-settings/src/{settings,dashboard}/*` |
| Seeder | `services/UserSeeder/main.go`, `services/auth-service/src/seeding/*` |
| Frontend | `frontend/src/App.tsx`, `layouts/`, `Pages/`, `api/`, `context/auth/`, `vite.config.ts` |
| Historical design notes | `ARCHITECTURE.md`, `services/gateway/*.md`, `services/chat_system/src/system-design-discord.md`, `pgbouncer.md`, `db_dev.md` |
