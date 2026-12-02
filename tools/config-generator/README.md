# Tarcinapp Configuration Generator

A fully self-contained HTML configuration wizard for the entire Tarcinapp Suite.

## Usage

Open `index.html` directly in any modern browser — no build step, no server required.

```bash
open tarcinapp-suite/tools/config-generator/index.html
# or
xdg-open tarcinapp-suite/tools/config-generator/index.html
```

## What it generates

The generator produces ready-to-use environment variable blocks for all four services in the request chain:

| Service | Description |
|:---|:---|
| **EPS** (`entity-persistence-service`) | Node.js / LoopBack 4 — MongoDB, kinds, limits, uniqueness, idempotency |
| **EPG** (`entity-persistence-gateway`) | Spring Cloud Gateway — Auth, CORS, routes, kind aliases, timeouts, Redis |
| **EPBO** (`entity-persistence-base-orchestrator`) | Quarkus / Camel — Visibility defaults, auto-approve, kind defaults |
| **EPC** (`entity-persistence-cache`) | Optional — Distributed locking TTLs, findById cache, Redis |

Plus OPA Docker run commands and Docker Compose environment blocks.

## Steps

| Step | Topic |
|:---|:---|
| 1 | App Identity (shortcode, name, CORS, frontend URL) |
| 2 | Data Model (primary entity kind, schema, reaction/list kinds) |
| 3 | Route Toggles (enable/disable individual API endpoints) |
| 4 | Kind Alias (domain-specific URLs, rate limits, hierarchy) |
| 5 | Visibility & Approval (private/protected/public defaults, auto-approve) |
| 6 | Constraints & Limits (uniqueness rules, record quotas, idempotency) |
| 7 | Database & Storage (MongoDB, Redis, service connectivity) |
| 8 | Auth & Security (JWT providers, JWKS, trusted proxies) |
| 9 | Cache & Locking (EPC config, lock TTLs, findById cache) |
| 10 | Timeouts & Performance (global/per-controller/per-kind timeouts) |
| 11 | Observability & OAS (OpenTelemetry, Prometheus, OpenAPI spec) |
| 12 | Generate (copy env vars per service or as Docker Compose blocks) |
