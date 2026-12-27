/**
 * Autonomous portfolio -> Telegram bot sync helper.
 *
 * Computes the live knowledge `versionHash` from portfolio-knowledge.ts and
 * compares it with the last stored state (`.telegram-sync-state.json`).
 *
 * When `TELEGRAM_SYNC_URL` and `TELEGRAM_SETUP_SECRET` are configured (CI /
 * deploy environments), a changed hash triggers `POST /api/telegram/sync`.
 * Locally or offline, the script only records the observed hash and exits 0 so
 * builds never fail because the network/Telegram isn't available.
 *
 * Usage:
 *   node scripts/sync-telegram-on-deploy.mjs           # compare + sync if configured
 *   node scripts/sync-telegram-on-deploy.mjs --check   # compare only (no network/state write)
 */

import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const args = new Set(process.argv.slice(2));
const checkOnly =
  args.has("--check") ||
  args.has("--dry-run") ||
  process.env.TELEGRAM_SYNC_DRY_RUN === "1";
const strict = args.has("--strict");
const force = args.has("--force") || process.env.TELEGRAM_SYNC_FORCE === "1";

const stateFile =
  process.env.TELEGRAM_SYNC_STATE_FILE?.trim() ||
  path.join(projectRoot, ".telegram-sync-state.json");

register(new URL("./ts-test-loader.mjs", import.meta.url).href);

const { portfolioKnowledge } = await import(
  "../src/lib/telegram/portfolio-knowledge.ts"
);

const versionHash = portfolioKnowledge.versionHash;
const counts = {
  pillars: portfolioKnowledge.pillars.length,
  projects: portfolioKnowledge.projects.length,
  credentials: portfolioKnowledge.credentials.length,
};

function shortHash(hash) {
  return typeof hash === "string" && hash.length > 12
    ? `${hash.slice(0, 12)}…`
    : String(hash);
}

function readState() {
  try {
    if (!fs.existsSync(stateFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (parsed && typeof parsed.versionHash === "string") return parsed;
  } catch {
    // Ignore corrupt state files and treat as missing.
  }
  return null;
}

function writeState(state) {
  try {
    fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  } catch (error) {
    console.warn(
      `[telegram-sync] Could not write state file ${stateFile}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

function resolveSyncEndpoint(raw) {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.pathname === "" || url.pathname === "/") {
      url.pathname = "/api/telegram/sync";
    }
    return url.toString();
  } catch {
    return null;
  }
}

function warnOrFail(message) {
  if (strict) {
    console.error(`[telegram-sync] ${message}`);
    process.exit(1);
  }
  console.warn(`[telegram-sync] ${message} (non-fatal)`);
}

const previous = readState();
const changed = !previous || previous.versionHash !== versionHash;
const syncUrlRaw = process.env.TELEGRAM_SYNC_URL?.trim() ?? "";
const setupSecret = process.env.TELEGRAM_SETUP_SECRET?.trim() ?? "";
const syncConfigured = Boolean(syncUrlRaw && setupSecret);

if (checkOnly) {
  console.log(
    JSON.stringify(
      {
        mode: "check",
        versionHash,
        shortHash: shortHash(versionHash),
        counts,
        storedHash: previous?.versionHash ?? null,
        storedStatus: previous?.status ?? null,
        changed,
        syncConfigured,
        endpoint: syncConfigured ? resolveSyncEndpoint(syncUrlRaw) : null,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (!syncConfigured) {
  if (changed) {
    writeState({
      versionHash,
      status: "observed",
      observedAt: new Date().toISOString(),
      counts,
    });
    console.log(
      `[telegram-sync] Knowledge changed (${shortHash(previous?.versionHash)} -> ${shortHash(versionHash)}). ` +
        "Set TELEGRAM_SYNC_URL and TELEGRAM_SETUP_SECRET to sync automatically.",
    );
  } else {
    console.log(
      `[telegram-sync] Knowledge unchanged (${shortHash(versionHash)}); ` +
        `last status: ${previous?.status ?? "unknown"}. Sync env not configured.`,
    );
  }
  process.exit(0);
}

if (
  !force &&
  previous?.versionHash === versionHash &&
  previous?.status === "synced"
) {
  console.log(
    `[telegram-sync] Already in sync (${shortHash(versionHash)}), skipping POST.`,
  );
  process.exit(0);
}

const endpoint = resolveSyncEndpoint(syncUrlRaw);
if (!endpoint) {
  warnOrFail(
    `TELEGRAM_SYNC_URL is not a valid http(s) URL: ${JSON.stringify(syncUrlRaw)}`,
  );
  process.exit(0);
}

try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-setup-secret": setupSecret,
    },
    body: JSON.stringify({ versionHash }),
    signal: AbortSignal.timeout(20_000),
  });

  let body = null;
  const rawText = await response.text();
  if (rawText) {
    try {
      body = JSON.parse(rawText);
    } catch {
      body = null;
    }
  }

  if (!response.ok || (body && body.ok === false)) {
    const reason =
      body && typeof body.error === "string"
        ? body.error
        : `HTTP ${response.status}`;
    warnOrFail(`POST ${endpoint} failed: ${reason}`);
    process.exit(0);
  }

  const remoteHash =
    body && typeof body.versionHash === "string" ? body.versionHash : null;
  if (remoteHash && remoteHash !== versionHash) {
    warnOrFail(
      `Sync responded with versionHash ${shortHash(remoteHash)}, ` +
        `but local knowledge is ${shortHash(versionHash)} (deployment may still be propagating).`,
    );
    process.exit(0);
  }

  const syncedAt =
    body && typeof body.syncedAt === "string"
      ? body.syncedAt
      : new Date().toISOString();
  writeState({
    versionHash,
    status: "synced",
    syncedAt,
    endpoint,
    counts,
  });
  console.log(
    `[telegram-sync] Synced ${shortHash(versionHash)} at ${syncedAt}.`,
  );
} catch (error) {
  warnOrFail(
    `Sync request to ${endpoint} failed: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
}
