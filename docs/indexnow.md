# IndexNow setup (Master Portfolio)

This repo ships a GitHub Actions workflow (`.github/workflows/portfolio-ci-indexnow.yml`) that validates the `portfolio-app` build on PRs and, on pushes to `main`, pings IndexNow with the site's URLs.

## 1) Create the key verification file (public)

1. Generate an IndexNow key (any 8–128 character hex/alphanumeric string; dashes allowed).
2. Create a file at `portfolio-app/public/<INDEXNOW_KEY>.txt` whose **contents are exactly the key string** (a single line, no extra markup).

Example (key `abc123def456`):

- File: `portfolio-app/public/abc123def456.txt`
- Contents: `abc123def456`

After deploy, Vercel must serve it as plain text:

- `https://abdrezak-shemsedin.vercel.app/<INDEXNOW_KEY>.txt` → **HTTP 200**, `Content-Type: text/plain` (body = the key)

> Do **not** commit a real private key you don't intend to be public in this way? (IndexNow keys are designed to be publicly discoverable at this URL; the file proves domain ownership.)

## 2) Add GitHub Actions secrets / variables

In the GitHub repo **Settings → Secrets and variables → Actions** add:

| Name | Type | Required | Value |
| --- | --- | --- | --- |
| `INDEXNOW_KEY` | Secret | Yes (for pinging) | The same key string used for the `.txt` filename/body |
| `SITE_URL` | Secret or Variable | No | Site origin, defaults to `https://abdrezak-shemsedin.vercel.app` |

If `INDEXNOW_KEY` is not set, the `indexnow` workflow job exits successfully with a skip note (no false-red failures).

## 3) How the workflow behaves

- `pull_request` → `main`: runs the validation gate only (**never** pings IndexNow on unmerged PRs).
- `push` → `main` (scoped to `portfolio-app/src/**`, `portfolio-app/public/**`, `portfolio-app/package*.json`, `portfolio-app/next.config.*`): runs validation, waits briefly for Vercel propagation, then POSTs URLs to `https://api.indexnow.org/indexnow`.
- `workflow_dispatch`: optional `urls` (comma-separated paths/URLs) and `dry_run` inputs for manual runs.

The job pulls URLs from `https://abdrezak-shemsedin.vercel.app/sitemap.xml` (falls back to `/`, `/education`, `/experience/insa`, and the 7 pillar routes), dedupes them, verifies the key file is reachable, and writes a summary to the workflow run.

## 4) Manual dry run

Use **Actions → Portfolio CI + IndexNow → Run workflow**, set `dry_run` to `true` (and optionally supply `urls`) to confirm the payload without submitting.
