# Pre-seed tracker on Cloudflare Workers

A personal tracker for pre-seed programs, funds and angels. It's a Cloudflare Worker that
serves the page from `public/` and syncs your tracking across devices with Workers KV.

```
public/index.html   the app (program list lives in the PROGRAMS array)
public/_headers     security headers
src/index.js        the Worker: GET/PUT /api/state, everything else served from public/
wrangler.jsonc      config for `wrangler deploy`
```

Everything works without sync: tracking saves in the browser, and Download backup /
Restore move it between devices. Sync makes that automatic.

## Deploy with Wrangler (recommended, about 5 minutes)

You need Node.js 20 or later. In a terminal, inside this folder:

```bash
npm install
npx wrangler login              # opens your browser to sign in to Cloudflare
npx wrangler deploy             # creates the Worker AND the KV namespace automatically
npx wrangler secret put SYNC_TOKEN
```

- `wrangler deploy` prints your site's address, e.g. `https://preseed-tracker.<you>.workers.dev`.
- For `SYNC_TOKEN`, type a long random password and save it in your password manager.
  This is your sync key.
- Open the site, click **Sync**, enter the key. Repeat on each device.

To deploy changes later, run `npx wrangler deploy` again. Your tracking is not affected.

Local testing: copy `.dev.vars.example` to `.dev.vars`, then `npm run dev`.

## Or deploy from GitHub

Push this folder to a GitHub repo, then in Cloudflare: **Workers & Pages → Create →
Import a repository**, pick the repo, and keep the default deploy command
`npx wrangler deploy` (no build command needed). After the first build, go to the Worker's
**Settings → Variables and Secrets**, add a *Secret* named `SYNC_TOKEN`, and redeploy.
Every push then redeploys automatically.

If the build fails at the KV step, create a namespace yourself (Storage & Databases → KV →
Create, name it `preseed-tracker`), copy its ID, and add it to `wrangler.jsonc`:
`{ "binding": "TRACKER_KV", "id": "<your id>" }`.

## Keep it private (recommended)

The sync key protects your data, but anyone with the link can see the program list.
To lock the whole site to your email: the Worker's **Settings → Domains & Routes →
workers.dev → Enable Cloudflare Access**, then allow only your email. Free for personal use.

## Updating programs

Edit the `PROGRAMS` array in `public/index.html` (one object per program: `name`, `deal`,
`deadline: {date, est, label}`, `url`, `apply`, `notes`, `fit: "good"|"not"`), then deploy.
An AI agent with access to this folder or repo can make these edits directly.

## How sync works

- Each change saves to the browser instantly, then to KV about a second later.
- Last write wins by timestamp; if another device saved something newer, the page loads it.
- Refresh, or switching back to the tab, pulls the latest copy.
