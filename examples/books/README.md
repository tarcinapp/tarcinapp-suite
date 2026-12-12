# Books Example

A simple books catalog built on the tarcinapp suite.

## Domain model

| Record type | Kind | Notes |
|---|---|---|
| Entity | `book` | Requires approval before becoming active |
| List | `bookshelf` | Public and active by default |
| Relation | `contains` | Bookshelf → Book membership; active by default; fields: `order` (required), `note` (optional) |
| Entity reaction | `like` | Like on a book; public and active by default; one per user per book |
| List reaction | `like` | Like on a bookshelf; public and active by default; one per user per bookshelf |

## Configuration decisions

| Concern | Service | Value |
|---|---|---|
| Allowed entity kinds | EPS | `book` only |
| Allowed list kinds | EPS | `bookshelf` only |
| Allowed relation kinds | EPS | `contains` only |
| Allowed entity reaction kinds | EPS | `like` only |
| Book uniqueness | EPS | unique slug among active books |
| Bookshelf uniqueness | EPS | unique by `_kind` + `_slug` |
| Contains uniqueness | EPS | one entry per `_listId` + `_entityId` + `_kind` |
| Like uniqueness | EPS | one per user per book (kind + entityId + active + public + owner) |
| Book record limit | EPS | 10 000 |
| Bookshelf record limit | EPS | 5 000 total; max 20 active per user |
| Contains record limit | EPS | 500 000 global |
| Like record limit | EPS | 1 000 000 per entity |
| Book default visibility | EPBO | `public` |
| Bookshelf default visibility | EPBO | `public` |
| Contains default visibility | EPBO | `public` |
| Like default visibility | EPBO | `public` |
| Book auto-approve | EPBO | `false` — requires explicit approval |
| Bookshelf auto-approve | EPBO | `true` — active on creation |
| Contains auto-approve | EPBO | `true` — active on creation |
| Like auto-approve | EPBO | `true` — active on creation |
| EPG host port | docker-compose.yml | `8082` (default) |
| Compose project name | docker-compose.yml | `books` |

## Users and roles

See [`auth/README.md`](auth/README.md) for the full keypair, pre-signed tokens, and minting guide.

| User | sub | Role | What they can do |
|---|---|---|---|
| **admin** | `user-admin-001` | `books.admin` | Full access — seed, approve books, manage everything |
| **alice** | `user-alice-002` | `books.*.editor` | Create/edit all records; member of `cataloguers` group |
| **bob** | `user-bob-003` | `books.member` | Create bookshelves, like books/shelves; member of `readers` group |
| **carol** | `user-carol-004` | `books.member` | Same as bob — use alongside bob to test per-user uniqueness |

Role pattern: `{appShortcode}.{resource}.{level}` — e.g. `books.entities.editor`, `books.member` (all resources).

## Directory structure

```
examples/books/
├── docker-compose.yml          — project name, includes base, EPG overrides
├── .env.example                — copy to .env and fill in secrets
├── README.md                   — this file
├── auth/
│   └── README.md               — RSA keypair, pre-signed tokens, minting guide
├── configs/
│   └── core/
│       └── epg/                — mounted at /opt/config (replaces the suite's configs/core/epg)
│           ├── app-inbound.yml               — trustedProxyCount: 1, CORS origin patterns
│           ├── application-auth.yml          — auth provider (RSA public key, issuer)
│           ├── application-route-toggles.yml — disables generic routes
│           └── app-oas.yml                   — API identity + domain controller aliases
└── env.d/
    └── core/
        ├── eps.env             — allowed kinds, uniqueness, record limits
        └── epbo.env            — normalization defaults (kind, visibility, auto-approve)
```

## Setup

```sh
cp examples/books/.env.example examples/books/.env
# edit examples/books/.env — set real passwords
```

`.env.example` contents (create manually):
```sh
APP_SHORTCODE=books
EPG_HOST_PORT=8082
MONGODB_ROOT_USERNAME=root
MONGODB_ROOT_PASSWORD=changeme
REDIS_FOR_EPG_PASSWORD=changeme
REDIS_FOR_EPC_PASSWORD=changeme
```

## Run command

From the `tarcinapp-suite` root:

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

## API endpoints (after startup)

Through TIP (`http://localhost/api`, `TIP_API_PREFIX=/api/`) or directly on EPG (`http://localhost:8082`, without the `/api` prefix):

- Books UI: `http://localhost/`
- Books: `http://localhost/api/entities/books`
- Bookshelves: `http://localhost/api/lists/bookshelves`
- Contains: `http://localhost/api/relations/contains`
- Likes: `http://localhost/api/entity-reactions/likes`
- Books on a shelf: `http://localhost/api/lists/bookshelves/{id}/entities/books`
- Shelves for a book: `http://localhost/api/entities/books/{id}/lists/bookshelves`
- Likes on a book: `http://localhost/api/entities/books/{id}/reactions/likes`
- OpenAPI spec: `http://localhost/api/openapi.json`
