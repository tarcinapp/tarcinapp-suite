# Books Example

A books catalog built on the tarcinapp suite.
Demonstrates entity approval workflows, editorial lists, multi-kind reactions,
threaded comments, and per-user uniqueness — all from configuration.

## Domain model

| Record type | Kind | Notes |
|---|---|---|
| Entity | `book` | Requires admin approval before becoming active |
| List | `bookshelf` | User reading list; public and active on creation |
| List | `home-slider` | Editorial hero banner; requires admin approval; max 1 active public |
| List | `top-seller` | Editorial bestseller list; requires admin approval; max 1 active public |
| Relation | `contains` | List → Book membership; active on creation; fields: `order` (required), `note` (optional) |
| Entity reaction | `like` | Like on a book; one active public like per user per book |
| Entity reaction | `dislike` | Dislike on a book; one active public dislike per user per book |
| Entity reaction | `comment` | Comment on a book; supports threaded replies |
| List reaction | `like` | Like on a bookshelf; one active public like per user per shelf |
| List reaction | `dislike` | Dislike on a bookshelf; one per user per shelf |
| List reaction | `comment` | Comment on a bookshelf; supports threaded replies |

## Configuration decisions

| Concern | Service | Value |
|---|---|---|
| Allowed entity kinds | EPS | `book` |
| Allowed list kinds | EPS | `bookshelf`, `home-slider`, `top-seller` |
| Allowed relation kinds | EPS | `contains` |
| Allowed entity reaction kinds | EPS | `like`, `dislike`, `comment` |
| Allowed list reaction kinds | EPS | `like`, `dislike`, `comment` |
| Book uniqueness | EPS | unique slug among active books; unique `isbnk` globally; one pending per user per isbnk |
| Bookshelf uniqueness | EPS | unique slug among active bookshelves per owner |
| Contains uniqueness | EPS | one book per list; unique `order` per list |
| Entity like/dislike uniqueness | EPS | one active public per user per book |
| Book record limit | EPS | 10 000 |
| Bookshelf record limit | EPS | 5 000 total; max 20 active per user; max 5 created per hour per user |
| Home-slider record limit | EPS | max 1 active public |
| Top-seller record limit | EPS | max 1 active public |
| Contains record limit | EPS | 500 000 global; max 200 books per list |
| Comment record limit | EPS | max 1 000 per book; max 20 active public per user per book; max 100 total per user; rate-limited |
| Book default visibility | EPBO | `public` |
| All list types default visibility | EPBO | `public` |
| Book auto-approve | EPBO | `false` — admin must set `_validFromDateTime` |
| Bookshelf auto-approve | EPBO | `true` — active on creation |
| Home-slider auto-approve | EPBO | `false` — admin must approve |
| Top-seller auto-approve | EPBO | `false` — admin must approve |
| Relation auto-approve | EPBO | `true` — active on creation |
| All reaction types auto-approve | EPBO | `true` — active on creation |
| EPG host port | docker-compose.yml | `8082` (default) |
| Compose project name | docker-compose.yml | `books` |

## Users and roles

See [`auth/README.md`](auth/README.md) for the full keypair, pre-signed tokens, and minting guide.

| User | sub | Role | What they can do |
|---|---|---|---|
| **admin** | `user-admin-001` | `books.admin` | Full access — seed, approve books, manage everything |
| **alice** | `user-alice-002` | `books.*.editor` | Create/edit all records; member of `cataloguers` group |
| **bob** | `user-bob-003` | `books.member` | Create bookshelves, like/comment on books and shelves; member of `readers` group |
| **carol** | `user-carol-004` | `books.member` | Same as bob — use alongside bob to test per-user uniqueness |

Role pattern: `{appShortcode}.{resource}.{level}` — e.g. `books.entities.editor`, `books.member` (all resources).

## Directory structure

```
examples/books/
├── docker-compose.yml          — project name, includes base + seed tool, EPG overrides
├── .env.example                — copy to .env and fill in secrets + seed tokens
├── README.md                   — this file
├── auth/
│   └── README.md               — RSA keypair, pre-signed tokens, minting guide
├── configs/
│   └── core/
│       ├── epg/                — mounted at /opt/config (replaces suite's configs/core/epg)
│       │   ├── app-inbound.yml               — trustedProxyCount: 1, CORS origin patterns
│       │   ├── application-auth.yml          — auth provider (RSA public key, issuer)
│       │   ├── application-route-toggles.yml — disables generic routes
│       │   └── app-oas.yml                   — API identity + domain controller aliases
│       └── epgp/extension/data/policies/fields/override/
│           └── data.json                     — OPA field-level role exceptions
├── env.d/
│   └── core/
│       ├── eps.env             — allowed kinds, uniqueness, record limits
│       └── epbo.env            — normalization defaults (kind, visibility, auto-approve)
└── seed/
    ├── README.md               — seed format reference
    ├── 01-books.json           — 23 books
    ├── 02-lists.json           — 6 bookshelves + 1 home-slider + 1 top-seller
    ├── 03-contains.json        — 32 list–book memberships
    ├── 04-entity-reactions.json — likes, dislikes, comments + replies on books
    └── 05-list-reactions.json  — likes, dislikes, comments + replies on bookshelves
```

## Setup

```sh
cp examples/books/.env.example examples/books/.env
# Edit examples/books/.env:
#   - Set real passwords for MongoDB and Redis
#   - SEED_TOKENS_* are pre-filled from auth/README.md (safe for local dev)
```

## Run command

From the `tarcinapp-suite` root — full stack **without** seed:

```sh
docker compose \
  -f examples/books/docker-compose.yml \
  --env-file deploy/compose/env.d/infra/mongodb.env \
  --env-file deploy/compose/env.d/infra/redis-for-epg.env \
  --env-file deploy/compose/env.d/infra/redis-for-epc.env \
  --env-file deploy/compose/env.d/core/eps.env \
  --env-file deploy/compose/env.d/core/epc.env \
  --env-file deploy/compose/env.d/core/epbo.env \
  --env-file deploy/compose/env.d/core/epgp.env \
  --env-file deploy/compose/env.d/core/epg.env \
  --env-file deploy/compose/env.d/core/tip.env \
  --env-file examples/books/env.d/core/eps.env \
  --env-file examples/books/env.d/core/epbo.env \
  --env-file deploy/compose/sizing/4x16/infra.env \
  --env-file deploy/compose/sizing/4x16/core.env \
  --env-file examples/books/.env \
  --profile full \
  up -d
```

Add `--profile seed` to also run the seeder on startup:

```sh
  --profile full --profile seed \
  up -d
```

Or run the seeder against an already-running stack:

```sh
docker compose \
  -f examples/books/docker-compose.yml \
  ... (same --env-file flags) \
  --env-file examples/books/.env \
  run --rm seed
```

See [`seed/README.md`](seed/README.md) for details on what gets seeded and the seed file format.

## API endpoints (after startup)

Through TIP (`http://localhost/api`) or directly on EPG (`http://localhost:8082`):

| Resource | Endpoint |
|---|---|
| Books | `GET /api/catalog/books` |
| Bookshelves | `GET /api/lists/bookshelves` |
| Home sliders | `GET /api/lists/home-sliders` |
| Top sellers | `GET /api/lists/top-sellers` |
| Contains | `GET /api/relations/contains` |
| Entity likes | `GET /api/book-reactions/likes` |
| Entity dislikes | `GET /api/book-reactions/dislikes` |
| Entity comments | `GET /api/book-reactions/comments` |
| List likes | `GET /api/list-reactions/likes` |
| Books on a shelf | `GET /api/lists/bookshelves/{id}/catalog/books` |
| Shelves for a book | `GET /api/catalog/books/{id}/lists/bookshelves` |
| Likes on a book | `GET /api/catalog/books/{id}/reactions/likes` |
| Comments on a book | `GET /api/catalog/books/{id}/reactions/comments` |
| OpenAPI spec | `GET /api/openapi.json` |
| OpenAPI (YAML) | `GET /api/openapi.yaml` |
