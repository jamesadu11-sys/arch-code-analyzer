# AI sheet review backend

A Cloudflare Worker that the website calls for **AI sheet review**. The website renders each sheet to an image, extracts its text and sends both here. Claude (default model: Claude Opus 5.5) returns findings with pixel locations, and the website turns them into revision clouds you can edit.

Your Anthropic API key is stored only as a Worker secret. It is never in the website or in GitHub.

## Deploy (about 5 minutes)

1. Get an API key at https://platform.claude.com (API keys).
2. In this folder:
   ```
   npm install
   npx wrangler login
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler deploy
   ```
3. Copy the URL that `deploy` prints (e.g. `https://arch-code-analyzer-ai.<you>.workers.dev`) into **Set Review → AI sheet review → Backend URL** on the website.

`ALLOWED_ORIGINS` in `wrangler.toml` limits which sites can use the backend (and your API key). Add another origin there if you host the site somewhere else, or `http://localhost:8000` for local testing.

## Settings (`wrangler.toml`)

- `MODEL`: default `claude-opus-5-5`.
- `EFFORT`: `high` by default. `medium` is faster and cheaper; `xhigh` is more thorough.

## Cost

Each sheet is one Claude request: the image (up to about 4,800 image tokens) plus the sheet text, with the reply and thinking billed as output. Run it on a few sheets first and check usage in the Claude Console before reviewing a whole set.

## Limits

Claude reviews against the model codes it knows (IBC, ADA/A117.1, IPC, NFPA and similar) and the spec sections you upload. It is not connected to any code database, so findings and citations need a reviewer's check.
