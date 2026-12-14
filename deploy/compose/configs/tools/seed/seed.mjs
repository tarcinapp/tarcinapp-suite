#!/usr/bin/env node
/**
 * tarcinapp-suite — seed runner
 *
 * Zero-dependency Node.js script (requires Node 22+).
 * Uses the built-in fetch API; no npm install step needed.
 *
 * Usage (inside the seed container):
 *   node seed.mjs
 *
 * Environment variables:
 *   SEED_EPG_BASE_URL   — base URL of EPG reachable from this container
 *                         e.g. http://epg:8081
 *   SEED_DIR            — directory containing numbered seed JSON files
 *                         e.g. /seed/books
 *   SEED_TOKENS_<USER>  — JWT for each named actor, upper-cased
 *                         e.g. SEED_TOKENS_ADMIN, SEED_TOKENS_ALICE
 *
 * Seed file format (see examples/books/seed/README.md for full reference):
 *   {
 *     "route":    "/catalog/books",        // EPG path, no base URL
 *     "as":       "admin",                 // actor name → SEED_TOKENS_ADMIN
 *     "items": [
 *       {
 *         "ref":  "book:hobbit",           // local reference handle
 *         "body": {                        // POST body
 *           "_name": "The Hobbit",
 *           "_validFromDateTime": "$now",  // replaced with current ISO timestamp
 *           "_entityId": "$ref:book:hobbit" // replaced with previously resolved _id
 *         }
 *       }
 *     ]
 *   }
 *
 * Template tokens in body values (string fields only):
 *   $now          → current ISO 8601 timestamp
 *   $nowMinus30d  → 30 days ago
 *   $nowMinus90d  → 90 days ago
 *   $nowMinus180d → 180 days ago
 *   $nowPlus30d   → 30 days from now
 *   $ref:<ref>    → _id of a previously seeded item with that ref handle
 *
 * Idempotency:
 *   Every POST carries X-Idempotency-Key: seed:<basename>:<ref>
 *   Re-running the seeder is safe — duplicates are silently returned (HTTP 200).
 *
 * Rate limiting:
 *   Sequential sends with 50 ms between requests to stay under EPG's
 *   default 10 req/s replenish rate.  Backs off and retries once on 429.
 */

import fs   from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const BASE_URL  = (process.env.SEED_EPG_BASE_URL || 'http://epg:8081').replace(/\/$/, '');
const SEED_DIR  = process.env.SEED_DIR || '/seed';
const DELAY_MS  = 60;    // ms between requests (stays under 10 req/s)
const RETRY_MS  = 2000;  // ms to wait before retrying a 429

// Build token map from env: SEED_TOKENS_ADMIN → tokens['admin']
const tokens = {};
for (const [k, v] of Object.entries(process.env)) {
  if (k.startsWith('SEED_TOKENS_') && v) {
    tokens[k.slice('SEED_TOKENS_'.length).toLowerCase()] = v;
  }
}

// ---------------------------------------------------------------------------
// Reference registry: ref handle → resolved _id
// ---------------------------------------------------------------------------
const registry = {};

// ---------------------------------------------------------------------------
// Template resolution
// ---------------------------------------------------------------------------
function ts(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
}

const TEMPLATES = {
  '$now':          () => ts(0),
  '$nowMinus30d':  () => ts(-30),
  '$nowMinus90d':  () => ts(-90),
  '$nowMinus180d': () => ts(-180),
  '$nowPlus30d':   () => ts(+30),
};

function resolveValue(val) {
  if (typeof val !== 'string') return val;
  if (TEMPLATES[val]) return TEMPLATES[val]();
  if (val.startsWith('$ref:')) {
    const handle = val.slice('$ref:'.length);
    if (!(handle in registry)) {
      throw new Error(`Unresolved $ref: "${handle}" — check ordering in seed files`);
    }
    return registry[handle];
  }
  return val;
}

function resolveBody(body) {
  if (body === null || typeof body !== 'object') return resolveValue(body);
  if (Array.isArray(body)) return body.map(resolveBody);
  const out = {};
  for (const [k, v] of Object.entries(body)) {
    out[k] = resolveBody(v);
  }
  return out;
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function post(route, body, token, idempotencyKey) {
  const url = `${BASE_URL}${route}`;
  const opts = {
    method:  'POST',
    headers: {
      'Content-Type':      'application/json',
      'Authorization':     `Bearer ${token}`,
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(body),
  };

  let res = await fetch(url, opts);

  // Single retry on 429 (rate limited)
  if (res.status === 429) {
    console.warn(`  429 rate-limited — waiting ${RETRY_MS} ms then retrying`);
    await sleep(RETRY_MS);
    res = await fetch(url, opts);
  }

  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { _raw: text }; }

  return { status: res.status, json };
}

// ---------------------------------------------------------------------------
// File discovery
// ---------------------------------------------------------------------------
function getSeedFiles() {
  if (!fs.existsSync(SEED_DIR)) {
    throw new Error(`SEED_DIR not found: ${SEED_DIR}`);
  }
  return fs.readdirSync(SEED_DIR)
    .filter(f => /^\d{2}-.*\.json$/.test(f))
    .sort()
    .map(f => path.join(SEED_DIR, f));
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function run() {
  console.log(`\n=== tarcinapp seed runner ===`);
  console.log(`Base URL : ${BASE_URL}`);
  console.log(`Seed dir : ${SEED_DIR}`);
  console.log(`Actors   : ${Object.keys(tokens).join(', ') || '(none — set SEED_TOKENS_* env vars)'}\n`);

  if (Object.keys(tokens).length === 0) {
    throw new Error('No actor tokens found. Set SEED_TOKENS_ADMIN (and others) in the environment.');
  }

  const files = getSeedFiles();
  if (files.length === 0) {
    console.log('No seed files found — nothing to do.');
    return;
  }

  let totalOk = 0, totalSkip = 0, totalFail = 0;

  for (const filePath of files) {
    const baseName = path.basename(filePath, '.json');
    console.log(`\n--- ${baseName} ---`);

    const file = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    // A file may declare a single batch (object) or multiple batches (array).
    const batches = Array.isArray(file) ? file : [file];

    for (const batch of batches) {
      const { route, as, items } = batch;

      if (!route) throw new Error(`${baseName}: missing "route"`);
      if (!as)    throw new Error(`${baseName}: missing "as"`);
      if (!Array.isArray(items)) throw new Error(`${baseName}: "items" must be an array`);

      const actor = as.toLowerCase();
      const token = tokens[actor];
      if (!token) {
        throw new Error(`${baseName}: no token for actor "${actor}" — set SEED_TOKENS_${actor.toUpperCase()}`);
      }

      for (const item of items) {
        const { ref, body: rawBody, route: itemRoute } = item;
        if (!ref) throw new Error(`${baseName}: item missing "ref"`);

        // Per-item route override or fall back to batch route
        const targetRoute = itemRoute || route;

        // Resolve $ref and $now tokens in the body
        let resolvedBody;
        try {
          resolvedBody = resolveBody(rawBody || {});
        } catch (e) {
          console.error(`  FAIL [${ref}] body resolution: ${e.message}`);
          totalFail++;
          process.exitCode = 1;
          continue;
        }

        // Resolve route placeholders (e.g. /catalog/books/{book:hobbit}/reactions/comments)
        let resolvedRoute = targetRoute;
        const routeRefs = targetRoute.match(/\{([^}]+)\}/g) || [];
        for (const placeholder of routeRefs) {
          const handle = placeholder.slice(1, -1);
          if (!(handle in registry)) {
            console.error(`  FAIL [${ref}] unresolved route ref: "${handle}"`);
            totalFail++;
            process.exitCode = 1;
            continue;
          }
          resolvedRoute = resolvedRoute.replace(placeholder, registry[handle]);
        }

        const idempotencyKey = `seed:${baseName}:${ref}`;
        const label = `[${actor}] POST ${resolvedRoute}  ref=${ref}`;

        await sleep(DELAY_MS);

        const { status, json } = await post(resolvedRoute, resolvedBody, token, idempotencyKey);

        if (status === 200) {
          // Idempotent replay — record already exists; register its _id
          if (json._id) registry[ref] = json._id;
          console.log(`  SKIP ${label}  (already exists, id=${json._id})`);
          totalSkip++;
        } else if (status === 201) {
          if (json._id) registry[ref] = json._id;
          console.log(`  OK   ${label}  id=${json._id}`);
          totalOk++;
        } else {
          console.error(`  FAIL ${label}  status=${status}`);
          console.error(`       response: ${JSON.stringify(json).slice(0, 300)}`);
          totalFail++;
          process.exitCode = 1;
        }
      }
    }
  }

  console.log(`\n=== seed complete: ${totalOk} created, ${totalSkip} already existed, ${totalFail} failed ===\n`);
  if (totalFail > 0) process.exit(1);
}

run().catch(err => {
  console.error(`\nFATAL: ${err.message}`);
  process.exit(1);
});
