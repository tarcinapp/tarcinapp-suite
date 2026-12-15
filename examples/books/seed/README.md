# Books Example — Seed Data

This directory contains the seed data files for the books example.
Running the seeder populates a fresh deployment with a realistic catalog of books,
community lists, editorial lists, to-read queues, memberships, sentiments (likes and
dislikes), and comments — giving the demo application meaningful data from the moment
it starts.

---

## Quick start

```sh
# From the tarcinapp-suite root — run the full stack + seed in one command:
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
  --profile full --profile seed \
  up -d
```

The `seed` container starts after EPG is healthy, posts all records through
the API, then exits. It is **idempotent**: re-running it is safe — existing
records are skipped (HTTP 200 from `X-Idempotency-Key` deduplication).

### Run the seeder against an already-running stack

```sh
docker compose \
  -f examples/books/docker-compose.yml \
  --env-file ... (same env-files) \
  --env-file examples/books/.env \
  run --rm seed
```

---

## Domain model

### Lists → `bookshelves` (HTTP base path)

Lists in the books example all live under the `/bookshelves` base path
(configured via `controllerBasePaths.lists = bookshelves` in `app-oas.yml`).
Three list kinds are defined:

| Kind | Alias | Purpose |
|---|---|---|
| `community` | `/bookshelves/community` | User-created lists — both personal shelves and themed collections |
| `to-read` | `/bookshelves/to-reads` | Personal reading queue; **at most 1 active per user** |
| `home-slider` | `/bookshelves/home-sliders` | Editorial featured slider; admin-approved, max 1 active public |
| `top-seller` | `/bookshelves/top-sellers` | Editorial top-sellers list; admin-approved, max 1 active public |

### Reactions

#### Entity reactions (books) — base path `/book-reactions`

| Kind | Alias | Required fields | Limit |
|---|---|---|---|
| `sentiment` | `/book-reactions/sentiments` | `_entityId`, `sentiment` (`"like"` \| `"dislike"`) | 1 active sentiment per user per book |
| `comment` | `/book-reactions/comments` | `_entityId`, `content` | Unlimited |

#### List reactions (shelves) — base path `/list-reactions`

| Kind | Alias | Required fields | Limit |
|---|---|---|---|
| `sentiment` | `/list-reactions/sentiments` | `_listId`, `sentiment` (`"like"` \| `"dislike"`) | 1 active sentiment per user per list |
| `comment` | `/list-reactions/comments` | `_listId`, `content` | Unlimited |

Sentiments are **hard-deleted** via `DELETE /book-reactions/sentiments/{id}` (or the list equivalent).
Switching a sentiment (like → dislike or vice versa) uses `PATCH` with `{ sentiment: "like"|"dislike" }`.

---

## What gets created

| File | Records | Notes |
|---|---|---|
| `01-books.json` | 23 books | 22 approved + 1 pending (no `_validFromDateTime`) |
| `02-lists.json` | 15 lists | 10 community + 3 to-reads + 1 home-slider + 1 top-seller |
| `03-contains.json` | 56 relations | Books on community shelves, to-reads, slider, top-sellers |
| `04-entity-reactions.json` | 35 reactions | 21 like-sentiments + 3 dislike-sentiments + 8 comments + 5 replies on books |
| `05-list-reactions.json` | 20 reactions | 12 like-sentiments + 1 dislike-sentiment + 5 comments + 2 replies on shelves |
| **Total** | **149 records** | |

### Community lists seeded (10)

Personal shelves owned by named users:

| Ref | Name | Owner |
|---|---|---|
| `community:alice-classics` | Alice's Classics | alice |
| `community:alice-tech` | Alice's Tech Reads | alice |
| `community:bob-favorites` | Bob's Favorites | bob |
| `community:bob-sci-fi` | Bob's Sci-Fi Shelf | bob |
| `community:carol-philosophy` | Carol's Philosophy Corner | carol |
| `community:carol-nonfiction` | Carol's Non-Fiction Picks | carol |

Themed community collections (also community kind):

| Ref | Name | Owner |
|---|---|---|
| `community:must-read-classics` | Must-Read Classics | admin |
| `community:dark-futures` | Dark Futures | admin |
| `community:tech-reading` | Tech Reading for Engineers | admin |
| `community:mindful-reads` | Mindful Reads | admin |

### To-read lists seeded (3)

| Ref | Name | Owner |
|---|---|---|
| `to-read:alice-to-read` | Alice's Reading Queue | alice |
| `to-read:bob-to-read` | Bob's Reading Queue | bob |
| `to-read:carol-to-read` | Carol's Reading Queue | carol |

---

### Interesting scenarios demonstrated

- **Approval workflow:** `book:book-pending` has no `_validFromDateTime` — it sits in the
  pending state until an admin PATCHes it. Use it to test approval UX.
- **Per-user uniqueness:** Alice, Bob, and Carol each have exactly one sentiment per book
  (and one dislike where seeded). Posting a second sentiment as the same user on the
  same book returns `409` (uniqueness) or `429` (record limit — at most 1 active
  sentiment per user per book).
- **Removing a sentiment:** `DELETE /book-reactions/sentiments/{id}` hard-deletes the record.
  Users need the `books.reactions.sentiment.delete.admin` role — alice, bob, and carol
  carry this role in their seeded tokens. See [`auth/README.md`](../auth/README.md).
- **Switching a sentiment:** `PATCH /book-reactions/sentiments/{id}` with
  `{ "sentiment": "like" | "dislike" }` switches an existing sentiment in-place
  without creating a new record.
- **To-read queue:** Each user gets exactly one to-read list (enforced by `LIST_RECORD_LIMITS`
  with `enforceSerialisation:true`). Attempting to create a second returns `429`.
  Users can add books via the UI (**📌 Add to To-Read** button in book detail).
- **Community lists:** Both personal shelves (`community:alice-classics`, etc.) and themed
  collections (`community:must-read-classics`, etc.) share the same `community` kind and
  the same `/bookshelves/community` route. All are discoverable in the Community tab.
- **Threaded reactions:** `04-entity-reactions.json` seeds two replies to a top-level
  comment on *The Hobbit*, and one reply on *Atomic Habits*.
- **Multi-kind editorial lists:** The `home-slider:featured` and `top-seller:current`
  editorial lists each require admin approval and are capped at 1 active public list
  (enforced by `LIST_RECORD_LIMITS`). Attempting to create a second returns `429`.
- **Backdated history:** `admin` supplies `_createdDateTime` on all records to give
  the catalog a realistic history spanning 2023.
- **Cover gradients:** Book cover fields use the `cover` schema — either a single hex
  string (solid) or an array of 2–5 hex strings (gradient stops, left-to-right).

---

## File format reference

Each seed file is a JSON object (single batch) or JSON array (multiple batches).

### Batch object

```json
{
  "_comment": "optional — ignored by the runner",
  "route": "/catalog/books",
  "as": "admin",
  "items": [ ... ]
}
```

| Key | Type | Description |
|---|---|---|
| `route` | `string` | EPG path (no base URL). May contain `{ref:handle}` placeholders resolved at runtime. |
| `as` | `string` | Actor name (lowercase). The runner looks up `SEED_TOKENS_<UPPER>`. |
| `items` | `array` | Ordered list of items to POST. |

### Item object

```json
{
  "ref": "book:hobbit",
  "body": {
    "_name": "The Hobbit",
    "_validFromDateTime": "$now",
    "_entityId": "$ref:book:hobbit"
  }
}
```

| Key | Type | Description |
|---|---|---|
| `ref` | `string` | Local handle. The returned `_id` is stored under this key for `$ref:` resolution. Must be unique across all files. |
| `body` | `object` | POST body. Template tokens are resolved before sending. |
| `route` | `string` | _(optional)_ Per-item route override. Useful for child routes like `/book-reactions/comments/{ref}/replies`. |

### Template tokens (in body string values)

| Token | Resolves to |
|---|---|
| `$now` | Current ISO 8601 timestamp |
| `$nowMinus30d` | 30 days ago |
| `$nowMinus90d` | 90 days ago |
| `$nowMinus180d` | 180 days ago |
| `$nowPlus30d` | 30 days from now |
| `$ref:<handle>` | `_id` of a previously seeded item with that ref handle |

### Route placeholders

A `route` string may contain `{handle}` placeholders that are replaced with the
resolved `_id` of the referenced item:

```json
{
  "route": "/book-reactions/comments/{comment:alice-on-hobbit}/replies",
  "as": "admin",
  "items": [ ... ]
}
```

---

## Environment variables

| Variable | Description |
|---|---|
| `SEED_EPG_BASE_URL` | Internal EPG URL (default `http://epg:8081`) |
| `SEED_DIR` | Path inside the container to the seed files (default `/seed`) |
| `SEED_TOKENS_ADMIN` | JWT for the `admin` actor |
| `SEED_TOKENS_ALICE` | JWT for the `alice` actor |
| `SEED_TOKENS_BOB` | JWT for the `bob` actor |
| `SEED_TOKENS_CAROL` | JWT for the `carol` actor |

Set `SEED_TOKENS_*` in `examples/books/.env` (copy from `.env.example`).
Pre-signed tokens are documented in [`auth/README.md`](../auth/README.md).

---

## Reset and re-seed

To start over with a clean database:

```sh
# Stop the stack and remove the data directory
docker compose -f examples/books/docker-compose.yml ... down
sudo rm -rf deploy/compose/storage/books-mongo-data   # or the MONGODB_DATA_DIR value

# Then bring it back up with --profile seed
docker compose -f examples/books/docker-compose.yml ... --profile full --profile seed up -d
```

---

## Runner internals

The shared runner lives at
[`deploy/compose/configs/tools/seed/seed.mjs`](../../../deploy/compose/configs/tools/seed/seed.mjs).

- Zero npm dependencies (uses Node 22 built-in `fetch` and `node:fs`).
- Sequential sends with 60 ms inter-request delay (stays under EPG's default 10 req/s).
- Backs off 2 s and retries once on HTTP 429.
- Exits non-zero if any record fails — compatible with `docker compose up --exit-code-from seed`.
- Files are discovered by glob `NN-*.json` (two-digit prefix, alphabetically sorted).
