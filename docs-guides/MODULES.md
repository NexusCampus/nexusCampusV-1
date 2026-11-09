# Module Audit & Point Count

**Basis:** `transcendence.pdf` chapter IV (Major = 2 pts, Minor = 1 pt, minimum 14) and `42 EvalHub.pdf` (only demonstrated/working modules count; non-functional modules = 0).

> **Read this first:** the 42 subject does **not** define a 125-point scale. It defines a 14-point pass threshold with at most **+5 bonus** (19 module points total), while EvalHub grades section by section as pass/fail. If "125" is your team's own target, it is not derivable from these two PDFs — decide with the PO how it maps. This document reports the subject's module points only.

## Exclusions requested by the team

These paths are not counted and are treated as removed:

- `/soc-fail2ban` (`MySOCFail2ban`)
- `/Access` (`MyAccess`)
- `/Profile-Friends` (`MyProfileFriends`)

The friends feature is still demonstrable **inside Live Study Rooms** (roster → profile modal → Add/Remove friend, DM gated by friendship, presence), so the excluded page does not by itself remove the friends functionality from the chat module. The sidebar links and the three routes were removed.

The AI copilot is marked **PENDING** for now.

---

## 1. Validated modules (strict, demonstrable today)

| # | Category | Module | Pts | Status | Evidence |
|---|---|---|---|---|---|
| 1 | Web | **Major — framework for frontend and backend** | **2** | ✅ Validated | React 19 + Vite (`frontend/package.json`), six NestJS 12 services (`services/*/src/main.ts`). |
| 2 | Web | **Major — real-time features (WebSockets)** | **2** | ✅ Validated | `chat_system` WS app on `/gateway` (`apps/gateway/src/app/gateway.ts`), Kafka fan-out (`events.consumer.ts`), presence in Redis (`presence.service.ts`), heartbeat/reconnect/slow-consumer handling, Discord-style opcodes (`protocol.ts`). |
| 3 | Web | **Major — users interact (chat + profiles + friends)** | **2** | ✅ Validated | Rooms + DMs (`app.controller.ts`), message history/reactions/replies/edit/delete, user profile modal, add/remove friend, online status, typing and read state (`LiveStudyRoom.jsx`, `chat.service.ts`). |
| 4 | Web | **Minor — ORM** | **1** | ✅ Validated | Prisma 7 with six schema files under `prisma/schema/` (one per bounded context), typed client per service. |
| 5 | Web | **Minor — file upload and management** | **1** | ⚠️ Validated with caveats | Chat attachments: 12 allowed extensions, 10 MB cap, 5 files/message, server-side validation, progress via XHR, image preview, access-checked download (`chat.service.ts:567`, `chatApi.ts:94`). Caveats: uploads are not persisted by a volume and deleting a message leaves the blob on disk — BUG
| 6 | User Management | **Major — standard user management** | **2** | ✅ Validated | Profile update (username/email/role/status/avatar) through settings + chat; avatar upload with client-side resize and default fallback (`ProfileSection.tsx`, `settings.service.ts`); friends + online status; profile card/modal. Identity is now derived at the gateway from the session cookie (fixed); the standalone `/Profile-Friends` page is excluded. |
| 7 | User Management | **Minor — OAuth 2.0** | **1** | ✅ Validated | GitHub, Google and 42 strategies/guards/callbacks (`auth/strategies/*.ts`, `auth.controller.ts`). Demo requires real client IDs/secrets; current values are `placeholder`. |
| 8 | User Management | **Minor — 2FA** | **1** | ✅ Validated | TOTP generate → turn-on → authenticate, encrypted secret, pending-2FA cookie (`two-factor.controller.ts`, `two-factor.service.ts`, `TwoFactorModal.tsx`). |
| 9 | DevOps | **Major — backend as microservices** | **2** | ✅ Validated | Six single-responsibility services (auth, study, chat, schedule, settings, seeder) over REST + Kafka, each with its own Postgres schema and DB role behind PgBouncer, composed with healthchecks and an nginx edge. |
| | | **Validated total** | **14** | | Exactly at the pass threshold. |

**Why 14 and not more:** the rubric says only modules that work during the defence count. Items 5 and 6 are the ones closest to the line; fix their caveats (volume for uploads, server-derived identity) or have a second module ready as a fallback.

---

## 2. Presented but not counted (at risk / partial)

| Category | Module | Pts | Why not counted now | What is missing |
|---|---|---|---|---|
| User Management | Major — **organization system** | 2 | Chat "collectives"/guilds support create, read, delete, invite, join, leave, rooms and roles, but there is **no update/rename** endpoint. The subject's minimum is "create, read, update". An evaluator testing CRUD will fail it. | `PATCH /api/collectives/:id` + UI, and explicit add/remove-member management. Then this is a credible +2. |
| Gaming/UX | Minor — **advanced chat** | 1 | Has profile access from chat, history, typing, read state — but **no block user**, no game invites/notifications (no game exists). | Block list + game invitations can't be claimed without a game; blocking + the remaining bullets could still be argued, but the dependency on "User interaction" is met. Treat as +1 only if every bullet is demoed. |
| Accessibility | Minor — **multiple languages (3)** | 1 | The settings page stores an `en/fr/ar` preference, but there is **no i18n library and no translated strings**; switching it changes nothing. | Real i18n with 3 complete translations and a working switcher. UI shell already exists. |
| Web | Minor — **notification system** | 1 | Only preference toggles exist; no notification entity, creation/update/delete notifications, or UI feed. | Persistent notifications + events + feed. |
| DevOps | Minor — **health check + status page + backups/DR** | 1 | Compose healthchecks and `GET /api/health` exist; there is no status page, no automated backups, no DR procedure. | Backup job + restore runbook + status page. |
| Web | Major — **public API with API key, rate limiting, docs, ≥5 endpoints** | 2 | Rich REST exists and nginx rate-limits, but there is **no API-key authentication** and no OpenAPI docs. | API keys/scopes + published docs. |
| Web | Minor — **custom design system (10 reusable components)** | 1 | Tailwind is used throughout and some components are shared (`Button`, `Icon` in chat), but there is no documented component library, palette/typography spec, or 10-component showcase. | A real DESIGN_SYSTEM doc + inventory. |
| User Management | Major — **advanced permissions (CRUD users, roles, role-based views)** | 2 | `Role` enum + `RolesGuard` + admin bootstrap exist, but no user CRUD, role management, or role-specific UI. | Admin module. |

---

## 3. Pending (per instruction — do not count yet)

| Category | Module | Pts | State |
|---|---|---|---|
| Artificial Intelligence | Major — **LLM system interface** | 2 | **PENDING.** `study-service` has a streaming OpenRouter copilot (`aicopilot.service.ts`, SSE through nginx with buffering off) and a frontend copilot panel. It is not delivered: no key in compose/`.env.example`, no rate limiting,. Once finished and demoed, this is the easiest +2. |
| Artificial Intelligence | Major — **RAG** | 2 | Not implemented. Passing currently-open note content into the prompt is **not** retrieval-augmented generation; there is no embedding store, chunking, retrieval or citations. Do not claim it. |

---

## 4. Not implemented (0 points today)

- Web: SSR, PWA/offline, real-time collaborative editing/shared workspaces, advanced search (filters/sort/pagination).
- Accessibility: WCAG 2.1 AA, RTL layout mirroring, tested extra browsers.
- AI: recommendation system, content moderation, voice/speech, sentiment, image tagging.
- Cybersecurity: ModSecurity/WAF + Vault module (nginx hardening alone is not this module).
- DevOps: ELK log stack, Prometheus/Grafana, monitoring/alerting.
- Data: advanced analytics dashboard (charts, realtime, export, filters), data import/export, GDPR tooling.
- Gaming/Blockchain: every game-dependent module and both blockchain modules.
- User Management: game statistics (no game), activity analytics dashboard.

---

## 5. Practical path from 14 to a safe margin

The pass line is 14; a single rejected module during defence means failure. Cheapest credible additions, in order:

1. **+2 — finish the organization module:** add update/rename + member administration to collectives. The data model, membership, invites and rooms already exist; this is mostly an endpoint and a form.
2. **+2 — deliver the LLM interface:** wire `OPENROUTER_API_KEY`/`AI_MODEL` into the study service, add a per-user rate limit, finish the copilot UX, and demo streaming + error handling.
# 
3. **+1 — real i18n:** add `i18next` with en/fr/ar resource files and translate all user-facing text. The language selector and persisted setting are already there.
4. **+1 — block users in chat** plus the other advanced-chat bullets that don't need a game (history, typing, read receipts, profile from chat are done). Verify against the exact bullet list before claiming.
5. **+1 — notifications:** persist events on message/friend/collective creation and render a feed.

That yields **18–20 points** (cap for bonus is +5 beyond 14), which leaves room if one module is challenged.

---

## 6. Requested 23-point coverage plan (with the subject cap stated)

**Important:** chapter IV of the subject awards **14 required points plus at most +5 bonus = 19**. A score of 23 cannot be awarded under those rules, no matter how many modules are built. The plan below therefore treats **23 as a coverage target**, not a claimable score: build 9 extra points so that even if four points are rejected during defence, the validated total is still 19 (the maximum) and never falls below 14.

Current validated base: **14**. Add **9** from the list below → coverage **23**.

| Priority | Module to add | Pts | Coverage | Cheapest integration in this codebase |
|---|---|---:|---:|---|
| 1 | **Organization system** (update is the missing CRUD verb) | 2 | 16 | `chat_system` already has collectives, membership, invites, roles and rooms. Add `PATCH /api/collectives/:id` (name/topic), a rename form in `LiveStudyRoom.jsx`, and explicit add/remove-member endpoints. No migration needed for rename. |
| 2 | **LLM system interface** | 2 | 18 | The streaming OpenRouter copilot, SSE proxy and frontend panel already exist (`study-service/src/aicopilot`, nginx buffering off). Wire `OPENROUTER_API_KEY`/`AI_MODEL` through compose, add a per-user daily quota in Redis or Postgres, return a clear 503 without a key, then demo streaming and cancellation. |
| 3 | **Notification system** | 1 | 19 | Add a `Notification` table to the settings schema, insert rows from the events already available (message, friend request, collective invite), and add a bell/dropdown in `navbar.tsx`. Preferences already exist in Settings. |
| 4 | **Multiple languages (3)** | 1 | 20 | The `en/fr/ar` selector and persisted `language` field already exist. Add `i18next` + three JSON resource files, translate the shell/auth/settings/chat strings, and make the selector call `i18n.changeLanguage`. |
| 5 | **Advanced chat: block user** | 1 | 21 | Add a `Block` table in the chat schema, a block/unblock action on the member profile modal, and filter blocked users out of DMs, room messages and presence. History, typing, read receipts and profile-from-chat are already done. |
| 6 | **Health check + status page + backups/DR** | 1 | 22 | Compose healthchecks and `/api/health` exist. Add a public `/status` page fed by `/api/health`, a `pg_dump` backup script with a documented restore runbook, and one scheduled backup in the Makefile. |
| 7 | **Custom design system (10 components)** | 1 | 23 | Tailwind tokens and several shared components already exist. Document the palette/type scale and inventory 10 reusable components (`Button`, `Icon`, modal, toast, card, input, avatar, badge, empty state, nav item); add a `/design-system` showcase page if the evaluator wants it visible. |

### Why this order

1–2 are the highest-value, lowest-risk additions because the data model and UI already exist. 3–5 are independent one-point modules that reuse existing events and preferences. 6–7 are mostly documentation and a small page, so they are good “insurance” modules if a reviewer challenges a larger one.

### Fallback modules if one of the above slips

Keep these as substitutes rather than adding all of them: **public API with API keys + docs (2)**, **advanced permissions/admin CRUD (2)**, **Prometheus + Grafana (2)**, or **advanced analytics dashboard (2)**. Do not count the AI **RAG** module until there is real chunking, embeddings, retrieval and citations.

---

## 7. README module table (copy/paste starting point)

The rubric requires the README to list modules **with justifications and point calculation**. Replace the placeholders and remove any module you do not intend to demo:

| Module | Type | Pts | Justification (one line) | Owner |
|---|---|---:|---|---|
| Frontend + backend frameworks | Major | 2 | React SPA + six NestJS services | |
| Real-time WebSockets | Major | 2 | Kafka-backed chat gateway with presence, heartbeat, reconnect | |
| User interaction (chat/profiles/friends) | Major | 2 | Rooms, DMs, history, reactions, friends, online status | |
| ORM | Minor | 1 | Prisma 7, schema per service | |
| File upload | Minor | 1 | Validated chat attachments with preview/progress | |
| Standard user management | Major | 2 | Profile/avatar, friends, presence, profile view | |
| OAuth 2.0 | Minor | 1 | GitHub / Google / 42 | |
| 2FA | Minor | 1 | TOTP with encrypted secrets | |
| Microservices | Major | 2 | Six services, REST + Kafka, isolated schemas | |
| **Total** | | **14** | | |
