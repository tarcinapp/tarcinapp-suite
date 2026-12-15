# Sentiment Redesign Plan

## For the implementing agent — read this first

Before touching any file, fully internalize the tarcinapp ecosystem and the books
example. The sections below describe what to read and why.

### The tarcinapp-suite repository

The repo at `tarcinapp-suite/` is a **deployment suite** for a generic
entity-persistence platform. It ships:

- A **base Docker Compose stack** (`deploy/compose/`) with all core services wired
  together generically.
- **Example deployments** (`examples/`) that layer domain-specific configuration on
  top of the base stack. The `examples/books/` example is the one this plan changes.

### Core service components

Read the following to understand each layer's role before making any changes:

| Component | What it is | Key config in this plan |
|---|---|---|
| **EPG** — Entity Persistence Gateway | Spring Boot API gateway. Performs domain projection: maps friendly URL aliases (`/catalog/books`, `/book-reactions/sentiments`) to generic internal routes, enforces OAS schemas, calls EPGP for auth. | `examples/books/configs/core/epg/app-oas.yml` |
| **EPGP** — Gateway Policies | OPA (Rego) policy engine. Evaluates JWT roles against operation + kind to allow/deny each request. Runs as a sidecar. | `entity-persistence-gateway-policies/policies/auth/routes/entityReactions/` and `listReactions/` |
| **EPBO** — Base Orchestrator | Thin middleware. Injects managed-field defaults (`_kind`, `_visibility`, `_validFromDateTime`) onto write payloads before they reach EPS. | `examples/books/env.d/core/epbo.env` |
| **EPS** — Entity Persistence Service | LoopBack 4 persistence layer. Owns MongoDB. Enforces allowed kinds, uniqueness rules, and record limits. | `examples/books/env.d/core/eps.env` |
| **EPC** — Entity Persistence Cache | Redis-backed distributed locking and caching layer. Sits between EPBO and EPS; holds serialisation locks for uniqueness and record-limit enforcement. | No changes in this plan |
| **TIP** — Tarcinapp Ingress Proxy | nginx reverse proxy. Strips the `/api/` prefix and routes browser requests to EPG. Serves the static UI. | No changes in this plan |

### The base generic stack

Read `deploy/compose/docker-compose.yml` and the `deploy/compose/env.d/` env files to
understand the default service topology, networking, and environment variable
conventions before reading the books overrides.

### The books example

The books example is a concrete, opinionated deployment of the suite. Its files are:

| File / directory | Purpose |
|---|---|
| `examples/books/docker-compose.yml` | Compose entrypoint; includes base stack and adds books-specific overrides |
| `examples/books/configs/core/epg/app-oas.yml` | Books domain projection: aliases, schemas, through-routes |
| `examples/books/configs/core/epg/app-inbound.yml` | Maps EPG controller types to URL prefixes: `entityReactions → book-reactions`, `listReactions → list-reactions` (suite default, not overridden) |
| `examples/books/env.d/core/epbo.env` | EPBO defaults for books (default kind, visibility, auto-approve per type) |
| `examples/books/env.d/core/eps.env` | EPS rules for books (allowed kinds, uniqueness, record limits) |
| `examples/books/auth/README.md` | JWT tokens and RSA keypair for local test users (admin, alice, bob, carol) |
| `examples/books/seed/` | Numbered JSON seed files; consumed by the one-shot seeder container |
| `examples/books/ui/index.html` | Single-file SPA served by TIP |

### Domain projection — how it works

EPG reads `app-oas.yml` and derives two categories of routes for each alias:

1. **Through-routes** — resource-scoped paths e.g.
   `GET /catalog/books/{bookId}/reactions/sentiments` (read sentiments belonging to a
   specific book, resolved through the books domain controller).
2. **Direct routes** — collection-level paths e.g.
   `POST /book-reactions/sentiments` (create a new sentiment; EPG injects `_kind`).

The `through.reactions` list under each alias declares which reaction aliases are
reachable via that alias's through-route. Every reaction alias must also appear in the
top-level `entityReactions.aliases` or `listReactions.aliases` block to get its own
direct route.

**Route prefix convention (books example):**
The URL prefix for each controller type is set in `app-inbound.yml`
(`controllerBasePaths`). In the books example:

| Controller type | URL prefix | Config source |
|---|---|---|
| `entities` | `catalog` | `app-inbound.yml` (overridden) |
| `entityReactions` | `book-reactions` | `app-inbound.yml` (overridden) |
| `lists` | `bookshelves` | `app-inbound.yml` (overridden) |
| `listReactions` | `list-reactions` | Suite default — **not** overridden in books |
| `relations` | `relations` | Suite default — **not** overridden in books |

### Role pattern for EPGP

Roles in JWT tokens follow:
```
{appShortcode}(.{resource}(.{kind})(.{operation}))?.{level}
```
Where `appShortcode = books`, `resource = reactions|entityReactions|listReactions`,
`level = admin|editor|member|visitor`.

The `deleteEntityReactionById` and `deleteListReactionById` EPGP policies allow only
`is_user_admin(...)`. To grant a member-level user delete access on a specific kind
without widening any other permission, give them the narrowest possible admin-suffixed
role: `books.reactions.sentiment.delete.admin`. This role satisfies
`is_user_admin("delete", {_kind:"sentiment"})` but does **not** match the regex built
for any other operation or kind.

---

## Overview

Replace the two separate `like` / `dislike` reaction kinds — on **both entity
reactions (books) and list reactions (bookshelves)** — with a single `sentiment` kind
that carries a required `sentiment` field (`"like"` | `"dislike"`).

**Motivation:** Like and dislike are mutually exclusive per user per target. Modelling
them as two independent kinds requires two EPS uniqueness rules, two API queries on
every detail-page load, two separate toggle functions, and produces a growing trail of
orphaned inactive records each time a user switches their vote. A unified `sentiment`
kind with a `PATCH` for switching and a `DELETE` for removal is semantically cleaner
and keeps the database tidy.

**Scope:**
- `examples/books/configs/core/epg/app-oas.yml` — OAS / domain projection config
- `examples/books/env.d/core/eps.env` — EPS kinds, uniqueness, record limits
- `examples/books/env.d/core/epbo.env` — EPBO default kind
- `examples/books/auth/README.md` — test user JWT tokens (new roles)
- `examples/books/seed/04-entity-reactions.json` — entity reaction seed data
- `examples/books/seed/05-list-reactions.json` — list reaction seed data
- `examples/books/seed/README.md` — seed documentation
- `examples/books/ui/index.html` — SPA

**Non-goals:** No changes to EPGP Rego policy files. No changes to the base
`deploy/compose/` stack. No changes to any other examples.

---

## Sub-Tasks

> **Note to implementing agent — how to use these sub-tasks:**
> The Intent and Expected Outcomes sections define *what* must be achieved and *why*.
> The Todo List in each sub-task is a **draft starting point**, not a strict
> prescription. Before executing any step, read and analyze the actual files involved,
> reason about whether the draft steps are the right way to achieve the intent, and
> check for edge cases, naming conventions, or config semantics that the plan author
> may have missed.
>
> If you believe a draft step is incomplete, incorrect, or could be improved,
> **say so explicitly before making changes** — propose the better approach and proceed
> with it. The goal is a correct, coherent result; the todo list is there to orient
> you, not to constrain your judgment.
>
> **Workflow rules:**
> - **Do not make any git commits.** Leave all changes uncommitted so the user can
>   review the diff before anything is recorded in history.
> - **Stop after each sub-task is complete.** Update the sub-task status to `[x] done`
>   in this plan file, summarize what was changed and why, then wait for the user to
>   review and explicitly approve before proceeding to the next sub-task.

---

### Sub-Task 1 — OAS: replace `likes`/`dislikes` aliases with `sentiment` on entity reactions and list reactions

**Status:** [x] done

**Intent:**
Remove the `likes` and `dislikes` aliases from both `entityReactions` and
`listReactions` sections of `app-oas.yml`, and add a `sentiments` alias to each.
Also update every list alias's `through.reactions` block to reference `sentiments`
instead of `likes`/`dislikes`. This is the EPG domain-projection config — getting it
right drives all downstream routes.

**Expected Outcomes:**
- `GET /catalog/books/{id}/reactions/sentiments` and
  `POST /book-reactions/sentiments` are valid routes.
- `GET /bookshelves/community/{id}/reactions/sentiments` and
  `POST /list-reactions/sentiments` are valid routes.
- `/book-reactions/likes`, `/book-reactions/dislikes`, and their list equivalents
  no longer exist.
- Each `sentiments` alias schema requires `sentiment` as an enum field
  (`"like"` | `"dislike"`), in addition to the respective id field (`_entityId` for
  entity reactions, `_listId` for list reactions).

**Todo List:**
1. Under `entityReactions.aliases`:
   - Remove the `likes` alias block (kind: like).
   - Remove the `dislikes` alias block (kind: dislike).
   - Add a `sentiments` alias (kind: sentiment) with schema requiring `_entityId`
     (string) and `sentiment` (enum `["like","dislike"]`). Set `children: []`,
     `parents: []`, `validationEnabled: true`.
2. Under `listReactions.aliases`:
   - Remove the `likes` alias block (kind: like).
   - Remove the `dislikes` alias block (kind: dislike).
   - Add a `sentiments` alias (kind: sentiment) with schema requiring `_listId`
     (string) and `sentiment` (enum `["like","dislike"]`). Set `children: []`,
     `parents: []`, `validationEnabled: true`.
3. Under each list alias's `through.reactions` (to-reads, community):
   - Remove the `likes` and `dislikes` entries.
   - Add a `sentiments` entry pointing to the new list-reaction alias.
4. Under the `books` entity alias's `through.reactions`:
   - Remove the `likes` and `dislikes` entries.
   - Add a `sentiments` entry pointing to the new entity-reaction alias.

**Relevant Context:**
- File: `examples/books/configs/core/epg/app-oas.yml`
- Entity-reaction aliases are at lines ~316–375; `through.reactions` for books at
  lines ~124–131.
- List-reaction aliases are at lines ~380–411; `through.reactions` for community and
  to-reads at lines ~180–191 and ~222–233.
- home-sliders and top-sellers have no reaction through-routes currently — leave them
  unchanged.

---

### Sub-Task 2 — EPS env: update kinds, uniqueness, and record limits for `sentiment`

**Status:** [x] done

**Intent:**
Update the EPS configuration so only `sentiment` (not `like`/`dislike`) is accepted
as an entity-reaction and list-reaction kind, replace the two separate uniqueness
rules with one rule per reaction type, and replace the duplicate record-limit entries
with a single set keyed on `sentiment`.

**Expected Outcomes:**
- EPS rejects any entity or list reaction whose `_kind` is `like` or `dislike`.
- EPS enforces at most one active public `sentiment` per user per book, and at most
  one active public `sentiment` per user per list.
- EPS rate-limits: at most 30 sentiment records per user per minute (anti-spam).

**Todo List:**
1. In `examples/books/env.d/core/eps.env`:
   a. `ENTITY_REACTION_KINDS`: change from `like,dislike,comment` to
      `sentiment,comment`.
   b. `LIST_REACTION_KINDS`: change from `like,dislike,comment` to
      `sentiment,comment`.
   c. `ENTITY_REACTION_UNIQUENESS`: replace the two `like`/`dislike` clauses with one:
      `where[_kind]=sentiment&where[_entityId]=$${_entityId}&set[actives]&set[publics]&set[owners][userIds]=$${_ownerUsers}`
      (keep the clause separator `,` before the existing comment uniqueness clause if
      one exists, but entity reactions currently have no comment uniqueness — verify
      and set the full value accordingly).
   d. `LIST_REACTION_UNIQUENESS`: same replacement pattern, using `_listId` instead
      of `_entityId`.
   e. `ENTITY_REACTION_RECORD_LIMITS`: remove the six entries keyed on `like` or
      `dislike`. Add equivalent entries keyed on `sentiment`:
      global cap 1 000 000, max 1 active per user per entity
      (`enforceSerialisation: true`), rate cap 30 per minute per user.
      Leave the existing `comment` entries untouched.
   f. `LIST_REACTION_RECORD_LIMITS`: same replacement for the `like`/`dislike`
      entries. Leave `comment` entries untouched.
   g. Update the inline comments that reference `like`/`dislike` limits to reference
      `sentiment`.
2. In `examples/books/env.d/core/epbo.env`:
   - Change `ENTITY_REACTION_DEFAULT_KIND` from `like` to `sentiment`.
   - Change `LIST_REACTION_DEFAULT_KIND` from `like` to `sentiment`.

**Relevant Context:**
- File: `examples/books/env.d/core/eps.env`
- File: `examples/books/env.d/core/epbo.env`
- The `$${...}` double-dollar escaping is intentional (Docker Compose passes it
  through literally to EPS, which performs its own variable interpolation at runtime).

---

### Sub-Task 3 — Auth: mint new tokens for alice, bob, and carol with the delete role

**Status:** [x] done

**Intent:**
Add the role `books.reactions.sentiment.delete.admin` to alice's, bob's, and carol's
JWT tokens so they can `DELETE /book-reactions/sentiments/{id}` (and the equivalent
list-reaction endpoint) for their own records.

The `deleteEntityReactionById` and `deleteListReactionById` EPGP policies call
`role_utils.is_user_admin("delete", input.originalRecord)` — there are no editor or
member branches. The role string `books.reactions.sentiment.delete.admin` satisfies
the admin check **only** for `operation=delete` on `kind=sentiment`. It does not widen
any other permission.

**Expected Outcomes:**
- Alice's token roles include `books.reactions.sentiment.delete.admin`.
- Bob's token roles include `books.reactions.sentiment.delete.admin`.
- Carol's token roles include `books.reactions.sentiment.delete.admin`.
- `auth/README.md` reflects the updated role lists and contains the new token strings.
- The admin token is unchanged (admin already has `books.admin` which covers all
  operations).

**Todo List:**
1. Use the RSA-2048 private key in `examples/books/auth/README.md` with RS256
   signing (issuer `books-idp`) to mint three new tokens:
   - **alice**: add `books.reactions.sentiment.delete.admin` to her existing roles
     array; keep all other claims identical.
   - **bob**: add `books.reactions.sentiment.delete.admin` to his existing roles
     array; keep all other claims identical.
   - **carol**: same as bob.
2. Replace the token strings in `examples/books/auth/README.md` for alice, bob, and
   carol.
3. Update the role description table in `auth/README.md` to document the new role and
   its narrow scope.

**Relevant Context:**
- File: `examples/books/auth/README.md` — existing token strings, full RSA private
  key, and claim structure.
- Required claims: `sub`, `iss`, `iat`, `exp`, `email`, `email_verified`, `roles`
  (array), `groups` (array). Use the same `iat`/`exp` values as the existing tokens.

---

### Sub-Task 4 — Entity-reaction seed data: replace like/dislike with sentiment records

**Status:** [x] done

**Intent:**
Rewrite `seed/04-entity-reactions.json` so all book sentiment records use
`POST /book-reactions/sentiments` with a `sentiment` field, instead of the separate
`likes`/`dislikes` routes. Comment records and their replies are unchanged.

**Expected Outcomes:**
- All sentiment seed records POST to `/book-reactions/sentiments`.
- Each record body contains `_entityId`, `_ownerUsers`, `_createdDateTime`, and
  `sentiment: "like"` or `sentiment: "dislike"`.
- Comment records (and their replies) are unchanged.
- Ref keys are updated from `entity-like:*` / `entity-dislike:*` to
  `entity-sentiment:*` for clarity and to avoid stale cross-references.

**Todo List:**
1. In `examples/books/seed/04-entity-reactions.json`:
   - Merge all `"route": "/book-reactions/likes"` blocks into new blocks with
     `"route": "/book-reactions/sentiments"` and add `"sentiment": "like"` to each
     item body.
   - Replace the `"route": "/book-reactions/dislikes"` block similarly, adding
     `"sentiment": "dislike"` to each body.
   - Rename `ref` keys: `entity-like:X` → `entity-sentiment-like:X`,
     `entity-dislike:X` → `entity-sentiment-dislike:X`.
   - Leave all `comments` and reply blocks untouched.

**Relevant Context:**
- File: `examples/books/seed/04-entity-reactions.json`
- Currently has ~4 blocks of likes (admin, alice, bob, carol) and 1 block of
  dislikes (3 items), followed by comments and reply blocks.

---

### Sub-Task 5 — List-reaction seed data: replace like/dislike with sentiment records

**Status:** [x] done

**Intent:**
Rewrite the likes and dislikes sections of `seed/05-list-reactions.json` so
bookshelf sentiment records use `POST /list-reactions/sentiments` with a `sentiment`
field. Comment records and their replies are unchanged.

The list-reaction route prefix is **`list-reactions`** — it is the EPG suite default
and is **not** overridden in `app-inbound.yml` (which only overrides `entities`,
`entityReactions`, and `lists`). So the correct direct route is
`POST /list-reactions/sentiments`.

**Expected Outcomes:**
- All bookshelf sentiment seed records POST to `POST /list-reactions/sentiments`.
- Each record body contains `_listId`, `_ownerUsers`, `_createdDateTime`, and
  `sentiment: "like"` or `sentiment: "dislike"`.
- Comment records and their replies are unchanged.
- Ref keys updated from `list-like:*` / `list-dislike:*` to `list-sentiment:*`.

**Todo List:**
1. In `examples/books/seed/05-list-reactions.json`:
   - Merge the `"route": "/list-reactions/likes"` block into a new block with the
     correct sentiments route and `"sentiment": "like"` on each body.
   - Merge the `"route": "/list-reactions/dislikes"` block similarly with
     `"sentiment": "dislike"`.
   - Rename ref keys: `list-like:X` → `list-sentiment-like:X`,
     `list-dislike:X` → `list-sentiment-dislike:X`.
   - Leave comment and reply blocks untouched.

**Relevant Context:**
- File: `examples/books/seed/05-list-reactions.json`
- Currently has 12 like items across one block and 1 dislike item, followed by
  comments and replies.

---

### Sub-Task 6 — UI: replace book like/dislike with unified sentiment on the book detail page

**Status:** [x] done

**Intent:**
Update `index.html` so the book-detail page loads and manages sentiments via the
single `sentiments` endpoint. Replace the two separate toggle functions with one
`toggleSentiment` function that covers create (POST), switch (PATCH), and delete
(DELETE).

**Behaviour spec:**

| User state | Clicks 👍 | Clicks 👎 |
|---|---|---|
| No sentiment | POST sentiment=like | POST sentiment=dislike |
| Has active like | DELETE (removes) | PATCH sentiment=dislike (switches) |
| Has active dislike | PATCH sentiment=like (switches) | DELETE (removes) |

**Expected Outcomes:**
- `openBookDetail` makes exactly two sentiment API calls: one for all active
  sentiments on the book (for counts), one for the current user's active sentiment.
- The 👍 button shows total like-sentiment count; highlighted when user has an
  active `sentiment=like` record.
- The 👎 button shows total dislike-sentiment count; highlighted when user has an
  active `sentiment=dislike` record.
- Clicking the already-active sentiment sends `DELETE /book-reactions/sentiments/{id}`.
- Clicking the other sentiment sends `PATCH /book-reactions/sentiments/{id}` with
  `{ sentiment: "like"|"dislike" }`.
- Clicking either when no sentiment exists sends `POST /book-reactions/sentiments`
  with `{ _entityId: bookId, sentiment: "like"|"dislike" }`.
- `toggleLike` and `toggleDislike` functions are removed.

**Todo List:**
1. In `openBookDetail`: replace the four like/dislike API calls:
   - `GET /catalog/books/{id}/reactions/sentiments?set[actives]` for all-active count.
   - `GET /catalog/books/{id}/reactions/sentiments?set[actives]&set[owners][userIds]={uid}` for current user's sentiment.
2. Derive `likeCount` and `dislikeCount` by filtering `activeSentiments` on the
   `sentiment` field. Derive `mySentiment` from `myActiveSentiments[0]` (or null).
3. Update the button HTML template: pass `mySentiment?._id`, `mySentiment?.sentiment`
   and the `bookId` to `toggleSentiment`.
4. Remove the `toggleLike` and `toggleDislike` functions.
5. Add `toggleSentiment(bookId, value, existingId, existingSentiment)`:
   - `existingId` is null/empty → POST.
   - `existingSentiment === value` → DELETE.
   - `existingSentiment !== value` → PATCH with `{ sentiment: value }`.
   - Always call `openBookDetail(bookId)` after the action.

**Relevant Context:**
- File: `examples/books/ui/index.html`
- `openBookDetail` starts around line 835; the four like/dislike fetch calls are
  at lines ~841–848.
- `toggleLike` / `toggleDislike` are around lines 1018–1064.
- The `reaction-btn-group` HTML template is around lines 876–883.

---

### Sub-Task 7 — UI: add sentiment buttons to the shelf detail page

**Status:** [x] done

**Intent:**
The shelf detail page (`openShelfDetail`) currently shows no reaction UI. Add a
sentiment button group (👍/👎) to shelf detail, following the same pattern as the
book detail page but using the list-reaction sentiments endpoint.

**Expected Outcomes:**
- The shelf detail page shows a sentiment button group.
- Sentiment counts (likes/dislikes) are displayed.
- The current user's active sentiment is highlighted.
- Clicking a button follows the same POST/PATCH/DELETE logic as book sentiments,
  but uses the list-reaction sentiments endpoint.

**Todo List:**
1. In `openShelfDetail`: add two sentiment API calls after the shelf is fetched:
   - All-active sentiments for this shelf (for counts), via the through-route:
     `GET /bookshelves/{alias}/{shelfId}/reactions/sentiments?set[actives]`
   - Current user's active sentiment:
     `GET /bookshelves/{alias}/{shelfId}/reactions/sentiments?set[actives]&set[owners][userIds]={uid}`
2. Derive `likeCount`, `dislikeCount`, `mySentiment` from results.
3. Add a `reaction-btn-group` to the shelf detail header HTML, mirroring the book
   detail button group markup.
4. Add `toggleShelfSentiment(shelfAlias, shelfId, value, existingId, existingSentiment)`:
   - Same POST/PATCH/DELETE logic as `toggleSentiment`, but POST uses
     `POST /list-reactions/sentiments` with `{ _listId: shelfId, sentiment: value }`,
     PATCH uses `PATCH /list-reactions/sentiments/{id}`, and DELETE uses
     `DELETE /list-reactions/sentiments/{id}`.
   - Reload `openShelfDetail(shelfId)` after each action.

**Relevant Context:**
- File: `examples/books/ui/index.html`
- `openShelfDetail` starts around line 1197.
- Use `reaction-btn-group`, `btn-like`, `btn-dislike` CSS classes (already defined).
- The `shelfAlias` is determined by which alias resolves the shelf (community or
  to-reads) — carry it through from the try-loop.

---

### Sub-Task 8 — Seed README: update route documentation

**Status:** [x] done

**Intent:**
Keep `examples/books/seed/README.md` consistent with the renamed routes and new
`sentiment` field so the seeder documentation accurately reflects the domain model.

**Expected Outcomes:**
- README no longer references `/book-reactions/likes`, `/book-reactions/dislikes`,
  `/list-reactions/likes`, or `/list-reactions/dislikes`.
- It documents the unified `/book-reactions/sentiments` (entity reactions) and
  `/list-reactions/sentiments` (list reactions) routes with the `sentiment` enum field.

**Todo List:**
1. In `examples/books/seed/README.md`: update all entity- and list-reaction route
   references from `likes`/`dislikes` to `sentiments`, and note the required
   `sentiment` field.

**Relevant Context:**
- File: `examples/books/seed/README.md`

---

## Execution Order

```
Sub-Task 1  OAS config
     ↓
Sub-Task 2  EPS / EPBO env
     ↓
Sub-Task 3  Auth tokens          ← can run in parallel with 1–2
     ↓
Sub-Task 4  Entity-reaction seed
Sub-Task 5  List-reaction seed   ← 4 and 5 can run in parallel, both depend on 1–2
     ↓
Sub-Task 6  Book detail UI
Sub-Task 7  Shelf detail UI      ← 6 and 7 can run in parallel, both depend on 1–3
     ↓
Sub-Task 8  Seed README
```

Sub-Tasks 1 and 2 are backend configuration and must land before seed or UI use the
new endpoints. Sub-Task 3 (tokens) must be complete before any manual testing. Sub-
Tasks 4 and 5 (seed) depend on 1–2 so EPG and EPS accept the new kind. Sub-Tasks 6
and 7 (UI) depend on 1–3. Sub-Task 8 is documentation cleanup and can go last.

---

## Truncate and Re-seed Instructions

After all sub-tasks are complete, drop **all** MongoDB data and re-seed from scratch:

1. Stop the running stack:
   ```sh
   docker compose -f examples/books/docker-compose.yml ... down
   ```

2. Drop the entire MongoDB data directory (all collections — books, lists, relations,
   reactions, etc.):
   ```sh
   sudo rm -rf deploy/compose/storage/books-mongo-data
   # (or wherever MONGODB_DATA_DIR points in your environment)
   ```

   Alternatively, connect to the running mongo container and drop the database:
   ```sh
   docker exec -it <mongo-container> mongosh
   > use tarcinapp          # or whichever DB_NAME is configured
   > db.dropDatabase()
   > exit
   ```

3. Restart the full stack:
   ```sh
   docker compose -f examples/books/docker-compose.yml ... --profile full up -d
   ```

4. Run the seeder (waits for EPG health, then posts all seed files):
   ```sh
   docker compose -f examples/books/docker-compose.yml ... --profile full --profile seed up -d
   ```

5. Verify:
   - `GET /catalog/books` returns 23 books.
   - `GET /catalog/books/{id}/reactions/sentiments` returns entity sentiment records.
   - `GET /bookshelves/community/{id}/reactions/sentiments` returns list sentiment
     records.
   - All sentiment records have a `sentiment` field set to `"like"` or `"dislike"`.
   - No records with `_kind: like` or `_kind: dislike` exist in any collection.

