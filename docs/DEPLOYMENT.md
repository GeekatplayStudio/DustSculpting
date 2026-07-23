# Deployment guide

## Build artifact

Create a production build with:

```bash
npm ci
npm run build
```

vinext writes the application to `dist/`. The build also packages
`.openai/hosting.json` and any generated Drizzle migrations under
`dist/.openai/`.

Before deploying, run:

```bash
npm test
npm audit
```

## OpenAI Sites

This checkout is associated with the Sites project declared in
`.openai/hosting.json`. The configuration currently declares no D1 or R2
binding:

```json
{
  "d1": null,
  "r2": null
}
```

Use the Sites publishing workflow to save and deploy a production version.
Treat the project ID as opaque and do not replace it when updating the existing
site.

OpenAI Sites may inject authenticated-user headers. Helpers in
`app/chatgpt-auth.ts` safely read those headers and build sign-in/sign-out URLs,
but the DustForge page currently remains public and does not invoke them.

## Cloudflare runtime

The Worker entry is `worker/index.ts`. Local Cloudflare configuration is built
programmatically in `vite.config.ts` because the project does not use a
`wrangler.jsonc` file.

The runtime expects:

- `ASSETS` for built static assets
- `IMAGES` when the vinext image optimization endpoint is used
- `DB` only after the application adopts D1

The current page does not query D1. If adding a database, provision the real
binding in the deployment platform, set the matching binding name in
`.openai/hosting.json`, generate migrations, and test failure behavior.

## Configuration and secrets

- Keep non-secret hosting declarations in `.openai/hosting.json`.
- Keep local secrets in ignored `.env*` files.
- Store production secrets in the hosting platform, not in Git.
- Never commit Wrangler credentials, account tokens, or local `.wrangler/`
  state.

## Post-deployment checks

After a deployment:

1. Load `/` and confirm the particle canvas animates.
2. Verify sculpt, orbit, pan, and zoom input.
3. Check `/favicon.svg` and `/og.png`.
4. Inspect browser console and Worker logs for errors.
5. Confirm the Open Graph image URL uses the public host.
6. Test at both desktop and narrow viewport sizes.

## Rollback

Roll back by redeploying the last known-good saved version in the hosting
platform. For code rollback, create a normal Git revert commit; avoid rewriting
published history.
