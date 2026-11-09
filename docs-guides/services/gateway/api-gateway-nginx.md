# nginx API gateway — roadmap, architecture and team presentation

Status: **proposal / roadmap only.** No gateway code, compose service or nginx
config is added by this document. Read `docs/REPORT-cross-service-findings.md`
first: two of the items below (unsigned `x-user-tag`, published seeder port) are
the reason the gateway is worth doing now rather than later.

---

## 1. Why a gateway at all

Today the browser talks to five different origins, every service publishes its
own port on the host, and the only thing "protecting" the internal services is
that nobody knows the port:

| service | host port today | browser origin it implies |
| --- | --- | --- |
| frontend (Vite dev server) | 5173 | `http://localhost:5173` |
| auth-service | 3333 | `http://localhost:3333` |
| study-service | 3000 | `http://localhost:3000` |
| chat_system HTTP | 3010 | `http://localhost:3010` |
| chat_system gateway (ws) | 3011 | `ws://localhost:3011/gateway` |
| hassan-service (schedule) | 3002 | `http://localhost:3002` |
| user-seeder | 6969 | `http://localhost:6969` ← unauthenticated (report §2) |
| redis / kafka | 6380 / 9092 | infrastructure, also on the host |

Consequences we already pay for:

1. **Five CORS configurations instead of one origin.** `auth-service` builds its
   allow-list from `FRONTEND_REDIRECT_URL` (`services/auth-service/src/main.ts:16`),
   chat uses `FRONTEND_ORIGIN`, and every future service repeats the exercise.
2. **Cookies are cross-origin.** The session cookie works today only because the
   Vite dev server proxies `/api/*`; the moment a service is called directly the
   cookie is third-party and gets dropped. That is the same class of failure as
   the `Secure`-cookie 401 that was just fixed.
3. **Nothing terminates TLS**, so we cannot turn `Secure` on safely.
4. **No single place for rate limits, body limits, timeouts, request IDs or
   access logs.**
5. **Internal services are directly reachable** from the host network.

The gateway gives one origin (`https://<host>/`), one TLS endpoint, one place for
those policies, and — in phase 6 — a place to inject a *verifiable* identity
header instead of the current trust-the-caller `x-user-tag`.

---

## 2. Architecture as it is now

```mermaid
graph LR
  B[Browser]

  B -->|:5173| F[frontend<br/>Vite dev server]
  F -->|/api/auth/*, /api/health| A[auth-service :3333]
  F -->|/api/study/*| S[study-service :3000]
  F -->|/api/*| C[chat_system :3000]
  F -.->|"/api/schedule/* (unused path)"| H[hassan-service :3002]

  B -->|direct, cross-origin| A
  B -->|direct :3000| S
  B -->|direct :3010 / ws :3011| C
  B -->|direct :3002| H

  B -->|direct :6969| Z[user-seeder ⚠ no auth]

  A -->|POST /seed| Z
  A --> P[(pgbouncer → postgres)]
  S --> P
  C --> P
  H --> P
  C --> R[(redis)]
  C --> K[(kafka)]
```

Note the dashed edge: the Vite proxy key `/api/schedule` targets
`VITE_SCHEDULE_API_URL` (`frontend/vite.config.ts:35`), but the frontend calls
`http://localhost:3002/schedule` absolutely
(`frontend/src/api/platform/api.ts:2`), so today the schedule traffic bypasses
the proxy completely. The gateway removes that ambiguity: the browser stops
knowing about ports.

## 3. Architecture with the gateway

```mermaid
graph TB
  B[Browser<br/>https://host/]

  subgraph edge[Public edge]
    G[nginx gateway :443 / :80<br/>TLS · routing · limits · logs]
  end

  B -->|HTTPS + WSS, single origin| G

  G -->|/api/auth/*, /api/health| A[auth-service :3333]
  G -->|/api/study/*| S[study-service :3000]
  G -->|/api/schedule/* → /schedule/*| H[hassan-service :3002]
  G -->|/api/*| C[chat_system :3000]
  G -->|/gateway upgrade| W[chat_system gateway :3001]
  G -->|/ static build| ST[(dist/ assets)]

  A -->|POST /seed, in-network only| Z[user-seeder :6969]
  A --> P[(pgbouncer → postgres)]
  S --> P
  C --> P
  H --> P
  C --> R[(redis)]
  C --> K[(kafka)]
```

Everything except `80/443` stops publishing host ports. `user-seeder`, `redis`,
`kafka` and every service port become reachable only on the `nexus-net` bridge.

---

## 4. Route table (the contract)

Order matters — nginx `location` blocks are matched most-specific-prefix first;
keep the long prefixes above `/api/`.

| Public path | Upstream | Rewrite | Notes |
| --- | --- | --- | --- |
| `/` , `/assets/*` | static `frontend/dist` | — | SPA fallback `try_files $uri /index.html` |
| `/api/auth/…` | `auth-service:3333` | none | auth has `setGlobalPrefix('api')` (`services/auth-service/src/main.ts:35`) |
| `/api/health` | `auth-service:3333` | none | keeps the compose probe semantics |
| `/api/study/…` | `study-service:3000` | none | `setGlobalPrefix('api/study')` (`services/study-service/src/main.ts:17`) |
| `/api/schedule/…` | `hassan-service:3002` | **`/api/schedule` → `/schedule`** | the controller is `@Controller('schedule')` with no global prefix (`services/hassan-service/src/schedule/schedule.controller.ts:17`) |
| `/api/…` | `chat_system:3000` | none | `@Controller('api')` (`services/chat_system/src/apps/chatsystem/src/app.controller.ts:19`) |
| `/gateway` (WebSocket) | `chat_system:3001` | none | `Upgrade`/`Connection` headers + long `proxy_read_timeout` |
| `/healthz` | gateway itself | — | returns `200 ok` when nginx is up |

Everything else (seeder, redis, kafka, direct service ports) is **not routed**.

---

## 5. What actually changes

### 5.1 New files

```
gateway/
  Dockerfile          # nginx:1.27-alpine + copied nginx.conf + static assets
  nginx.conf          # the routing/policy described here
  conf.d/
    upstreams.conf    # auth/study/chat/gateway/schedule server blocks
    security.conf     # headers, limits, TLS
docs/api-gateway-nginx.md   # this file
```

No service code has to change for phases 1–5. That is deliberate: the two
services that would need code changes (study/schedule, for signed identity) are
owned by teammates and are covered in phase 6 with their agreement.

### 5.2 `docker-compose.yml`

- add `gateway` service: `ports: ["8080:80", "8443:443"]`, `networks:
  [nexus-net]`, `depends_on` auth/study/chat/hassan `service_started`, own
  healthcheck on `/healthz`.
- remove `ports:` from `auth-service`, `study-service`, `chat-system`,
  `hassan-service`, `user-seeder`, `frontend`, `redis`, `kafka`. Keep them in a
  `docker-compose.dev.yml` override (`docker compose -f docker-compose.yml -f
  docker-compose.dev.yml up`) so host-side scripts (`seed-smoke.sh`, `grr.sh`,
  Studio on 5432) still work for whoever needs them.
- `frontend` stops being a served container in phase 2; its `dist/` is copied
  into the gateway image instead.

### 5.3 Environment variables that must move with it

| variable | today | after |
| --- | --- | --- |
| `VITE_API_URL` | empty (same-origin via Vite proxy) | empty — now genuinely same-origin |
| `FRONTEND_REDIRECT_URL` | `http://localhost:5173/` | `https://<host>/` → this is what makes the session cookie `Secure` again, automatically (`services/auth-service/src/auth/cookie.config.ts`) |
| `GITHUB_/GOOGLE_/INTR42_CALLBACK_URL` | `http://localhost:3333/api/auth/…` | `https://<host>/api/auth/…` — **OAuth providers reject a mismatch**, this is the single most common rollout failure |
| `FRONTEND_ORIGIN` (chat) | `http://localhost:5173` | `https://<host>` |
| `GATEWAY_PUBLIC_URL` (chat) | `ws://localhost:3011/gateway` | `wss://<host>/gateway` |
| `SEEDER_URL` (auth) | `http://user-seeder:6969` | unchanged (already in-network) |

### 5.4 nginx policy sketch

```nginx
# upstreams.conf
upstream auth_upstream    { server auth-service:3333;  keepalive 16; }
upstream study_upstream   { server study-service:3000; keepalive 16; }
upstream chat_upstream    { server chat-system:3000;   keepalive 16; }
upstream chat_ws_upstream { server chat-system:3001;   keepalive 8;  }
upstream schedule_upstream{ server hassan-service:3002;keepalive 8;  }

map $http_upgrade $connection_upgrade { default upgrade; '' close; }

limit_req_zone $binary_remote_addr zone=auth_zone:10m rate=5r/m;   # mirrors the throttler
limit_req_zone $binary_remote_addr zone=api_zone:10m  rate=20r/s;

server {
  listen 443 ssl;
  http2 on;

  # security headers (HSTS only once the cert is stable)
  add_header X-Content-Type-Options nosniff always;
  add_header X-Frame-Options DENY always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;
  client_max_body_size 10m;

  location = /api/health         { proxy_pass http://auth_upstream; }
  location /api/auth/            { limit_req zone=auth_zone burst=5 nodelay;
                                   proxy_pass http://auth_upstream; }
  location /api/study/           { proxy_pass http://study_upstream; }
  location /api/schedule/        { rewrite ^/api/schedule/(.*)$ /schedule/$1 break;
                                   proxy_pass http://schedule_upstream; }
  location /api/                 { proxy_pass http://chat_upstream; }

  location /gateway {
    proxy_pass http://chat_ws_upstream;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_read_timeout 3600s;
  }

  location / { root /usr/share/nginx/html; try_files $uri /index.html; }

  # one shared identity/forwarding block for every proxied location:
  #   proxy_set_header Host $host;
  #   proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  #   proxy_set_header X-Forwarded-Proto $scheme;      # auth runs trust proxy=1
  #   proxy_set_header X-Request-Id $request_id;       # correlates logs across services
}
```

`X-Forwarded-Proto` matters: `auth-service` enables `trust proxy`
(`services/auth-service/src/main.ts:13`) and session rows record `ip`/`userAgent`
(`services/auth-service/src/auth/cookie.config.ts`), so without it every session
looks like it came from the gateway.

---

## 6. Rollout plan

Each phase is independently shippable and independently revertible.

### Phase 0 — inventory and freeze (½ day)

- Land this document; agree the route table with each owner.
- Add `docker compose config` to CI (it catches YAML/env drift for free).
- **Acceptance:** every owner has signed off on their row in §4.

### Phase 1 — gateway as a plain reverse proxy (1 day)

- Add the `gateway` service, HTTP only, frontend still served by Vite on 5173
  but reachable *through* the gateway (`/` proxied to `frontend:5173`).
- Point the browser at `http://localhost:8080`.
- **Acceptance:** signup → `/api/auth/session` → notes → schedule → chat
  history + live WS all work through 8080 with 3333/3000/3002/3010/3011/6969
  closed on the host.
- **Rollback:** re-publish the ports; nothing else changed.

### Phase 2 — same-origin static frontend (1 day)

- `vite build`, copy `dist/` into the gateway image, drop the `frontend`
  container from the default stack (keep it in the dev override).
- `VITE_API_URL` stays empty: all requests are same-origin, so CORS becomes a
  non-issue and the session cookie is first-party by construction.
- **Acceptance:** `curl -I http://localhost:8080/` serves `index.html` with
  long-lived cache headers for hashed assets; `/api/auth/session` works with the
  cookie; no request from the page goes to a non-gateway origin (check the
  Network panel).
- **Rollback:** keep the Vite container in the override and switch the port
  back.

### Phase 3 — TLS and cookie hardening (½ day)

- Local: mkcert/self-signed; deploy: a real certificate.
- Set `FRONTEND_REDIRECT_URL=https://<host>/`, update the three OAuth callback
  URLs in the provider dashboards **and** in `.env`.
- Cookies become `Secure` automatically (that is the derived rule in
  `cookie.config.ts`); `COOKIE_SECURE=false` remains available as an escape
  hatch, and should not be used once TLS is on.
- **Acceptance:** `Set-Cookie: … Secure; HttpOnly; SameSite=Lax` over https;
  signup survives a page reload; OAuth round-trip returns to the gateway origin.
- **Expected side effect:** everyone is signed out once, because the cookie's
  origin changed. Announce it.

### Phase 4 — limits and policy (1 day)

- `limit_req` per zone (auth strict), `client_max_body_size`, upstream
  `proxy_read_timeout` per route, `proxy_busy_buffers_size` defaults left alone.
- Security headers + HSTS (only after phase 3 has been stable for a release).
- **Acceptance:** 6 signup attempts in a minute return `429` from nginx; a 20 MB
  upload is rejected at the edge; a dead upstream returns `502` quickly instead
  of hanging the SPA.

### Phase 5 — observability (1 day)

- JSON access log (`request_id`, `upstream_addr`, `upstream_response_time`,
  `status`), `X-Request-Id` propagated into services' logs.
- A `/healthz` probe in compose, and a CI smoke job that brings the stack up
  behind the gateway and asserts: health 200, signup 201, session 200, notes
  200, schedule 200, WS connect.
- **Acceptance:** one request can be followed from nginx log to auth log by
  `request_id`; the CI smoke job is green.

### Phase 6 — identity at the edge (2 days, needs the owners)

This is finding §1 of the report: `x-user-tag` is currently trusted as-is by
study and schedule.

- Option A (preferred): auth mints a short-lived internal token
  (`JWT_SECRET` already exists); study/schedule verify it and read the tag from
  the claims.
- Option B: the gateway injects `x-user-tag` **and** `x-user-tag-sig`
  (HMAC from a shared secret) *after stripping any client-supplied value*;
  services verify the signature.
- **Acceptance:** `curl -H 'x-user-tag: <someone-else>' …/api/study/notes`
  returns `401/403`; the real frontend flow still works; a forged tag can no
  longer be replayed. this one will take in concideration to implement it

### Phase 7 — production shape (as needed)

- nginx `worker_processes auto`, `keepalive_timeout`, gzip/brotli for static,
  log rotation, container resource limits, and a documented cert-renewal path.
- Optional: a second gateway instance behind a cloud LB, or drop nginx for
  Traefik/Caddy if the team prefers (the route table is the durable part).

Total: roughly **6 engineering days** for phases 1–5, plus 2 for phase 6 with the
service owners.

---

## 7. Risks and how to keep them boring

| risk | symptom | mitigation |
| --- | --- | --- |
| OAuth callback mismatch | provider shows `redirect_uri_mismatch` | update provider dashboards *before* switching the origin; keep the old callback registered during the transition |
| WebSocket upgrade breaks | chat connects then drops / 400 | `map $http_upgrade`, `proxy_http_version 1.1`, `proxy_read_timeout 3600s`; test with two browsers, not curl |
| Double prefix | `502` or `404` on `/api/schedule/...` | the rewrite in §4 is the only place a prefix is stripped; assert it in the phase-1 smoke test |
| Cookie origin change | everyone logged out once | expected; announce before phase 3 |
| Seeder port removal | host-run `seed-smoke.sh` fails | keep the dev override, or run the scripts via `docker compose exec` |
| Gateway becomes a single point of failure | whole app 502 | it is stateless; restart policy + `/healthz`; the route table is small enough to revert to published ports in minutes |

---

## 8. Presentation for the team (≈15 min)

**Slide 1 — "One origin" (30s).** Today: five browser origins, five CORS configs,
five ports. Goal: `https://host/` and nothing else.

**Slide 2 — The picture (§3 diagram).** Single edge, internal services off the
host network. Point at `user-seeder :6969`.

**Slide 3 — Why now, not later.** Show the report findings: any caller can send
`x-user-tag` and act as someone else; the seeder accepts anonymous writes on a
published port. The gateway is where the fix becomes possible, because it is the
only component that sees both the session cookie and the upstream request.

**Slide 4 — The route table (§4).** Emphasise `/api/schedule → /schedule` and
"most specific first".

**Slide 5 — What changes in compose.** Ports disappear; one dev override keeps
local tooling working. `docker compose up` output gets shorter, not longer.

**Slide 6 — Cookies and TLS (§5.3).** Why `Secure` needs https and why the
`localhost` exception hid it. (This is the bug that was just fixed — same
mechanism, one layer up.)

**Slide 7 — Limits and headers (§5.4).** One place for rate limits, body limits,
request IDs, security headers.

**Slide 8 — The plan (§6).** Phases 1–5 as a Gantt-ish list, each with a demo
gate. Ask for owners' sign-off on their row now.

**Slide 9 — Phase 6, the ask.** Signed identity: who does the token, who verifies
it in study/schedule, what breaks if we only do Option B.

**Slide 10 — Risks (§7).** Say the boring parts out loud: OAuth callbacks, WS
upgrade, one-time logout.

**Live demo (5 min, phase 1 build):**
1. `docker compose up -d` on the branch with the gateway.
2. `docker compose ps` — only `8080/8443` published.
3. Browser at `http://localhost:8080`: signup, reload (session sticks), notes,
   schedule, two-browser chat.
4. `curl -i http://localhost:6969/seed -X POST …` → connection refused (the
   point of the phase).

**Decisions to take in the room:**
1. TLS termination at nginx
2. Static frontend in the gateway image (phase 2), or keep a separate CDN?
3. Phase 6: signed token (A) or HMAC header (B)? Who owns the verifier in
   study/schedule?
4. Do we keep the dev override, or move `seed-smoke.sh`/`grr.sh` to
   `docker compose exec`?
