# AI sheet review backend

A Cloudflare Worker that the website calls for **AI sheet review**. The website renders each sheet to an image, extracts its text and sends both here. Claude (default model: Claude Opus 5.5) returns findings with pixel locations, and the website turns them into revision clouds you can edit.

Your Anthropic API key is stored only as a Worker secret. It is never in the website or in GitHub.

## Deploy from the Cloudflare website (no command line)

1. **Anthropic API key.** Sign in at https://platform.claude.com, add billing credit, then go to **API keys → Create key**. Copy the key (it starts with `sk-ant-`) and keep it private.
2. **Cloudflare account.** Sign up free at https://dash.cloudflare.com.
3. **Connect this repository.** In the Cloudflare dashboard open **Workers & Pages → Create → Import a repository**. Connect GitHub, choose `arch-code-analyzer`, and set:
   - Project name: `arch-code-analyzer-ai` (must match `name` in `wrangler.toml`)
   - **Root directory / path: `backend`**
   - Leave the build and deploy commands at their defaults (`npx wrangler deploy`).

   Select **Deploy**. Each later push to `main` redeploys it automatically.
4. **Add the key as a secret.** Open the new Worker → **Settings → Variables and Secrets → Add**. Type: **Secret**, name `ANTHROPIC_API_KEY`, value: your key. Save (and deploy if asked).
5. **Check it.** Open the Worker's URL (e.g. `https://arch-code-analyzer-ai.<your-subdomain>.workers.dev`) in a browser. You should see `"ok":true` and `"apiKeyConfigured":true`.
6. **Connect the website.** On the site go to **Set Review → AI sheet review**, paste that URL into **Backend URL**, choose **Current sheet**, and run it on one sheet first.

## Deploy from the command line (alternative)

```
cd backend
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

## Allowed websites

Only `https://jamesadu11-sys.github.io` can call the backend, so others can't spend your API credit. To allow another address, set `ALLOWED_ORIGINS` in `wrangler.toml` (comma-separated), e.g. add `http://localhost:8000` for local testing.

## Settings (`wrangler.toml`)

- `MODEL`: default `claude-opus-5-5`.
- `EFFORT`: `high` by default. `medium` is faster and cheaper; `xhigh` is more thorough.

## Cost

Each sheet is one Claude request: the image (up to about 4,800 image tokens) plus the sheet text, with the reply and thinking billed as output. Run it on a few sheets first and check usage in the Claude Console before reviewing a whole set.

## Limits

Claude reviews against the model codes it knows (IBC, ADA/A117.1, IPC, NFPA and similar) and the spec sections you upload. It is not connected to any code database, so findings and citations need a reviewer's check.
