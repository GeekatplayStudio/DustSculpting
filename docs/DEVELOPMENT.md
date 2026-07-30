# Development guide

## Prerequisites

- Node.js 22.13 or newer
- npm
- Git

Confirm your versions:

```bash
node --version
npm --version
git --version
```

## Install and run

```bash
npm install
npm run dev
```

For a one-click local server, use `start.bat` on Windows or `start.command` on
macOS. Both launchers bind to the local network and print the localhost and
same-network device addresses before starting. If port 3000 is already in use,
the launcher automatically advances to the next available port.

The development command starts vinext through Vite and stores Wrangler logs
inside `.wrangler/`.

No environment variables are required for the current application. Keep future
local secrets in an ignored `.env*` file; do not commit credentials.

## Repository layout

```text
app/                 Next App Router UI, metadata, and global styles
build/               Build-time OpenAI Sites packaging plugin
db/                  Optional Drizzle/D1 entry point and schema
drizzle/             Generated migration metadata
examples/d1/         Opt-in D1 route and schema example
public/               Icons and social preview image
tests/                Server-rendered HTML smoke test
worker/               Cloudflare Worker entry point
.openai/hosting.json  Sites project and optional binding declarations
```

The main experience is implemented in `app/DustForge.tsx`. Its animation loop,
particle model, brush physics, camera, and UI state currently share one client
component. See [Architecture](ARCHITECTURE.md) before splitting those systems.

## Quality checks

Run these before submitting a change:

```bash
npm run lint
npm test
npm audit
```

`npm test` creates a production build and imports the generated worker to verify
that the home page server-renders the expected DustForge shell.

## Dependency updates

Dependencies are exact-pinned for reproducible builds. Update package and lock
files together:

```bash
npm install --save-exact package@version
npm install --save-dev --save-exact package@version
```

`package.json` contains targeted overrides for secure transitive versions of
esbuild, PostCSS, and Sharp. Remove an override only after its parent dependency
accepts a patched version and `npm audit` remains clean.

## Optional D1 development

The production schema is intentionally empty. To add D1:

1. Add tables to `db/schema.ts`.
2. Set the `d1` binding name in `.openai/hosting.json` (the code expects `DB`).
3. Generate migrations with `npm run db:generate`.
4. Add routes that call `getDb()` from `db/index.ts`.
5. Build and test against the target platform binding.

The example under `examples/d1/` is reference code and is not mounted by the
application.

## Coding notes

- Keep rendering work out of React state when it changes every frame; refs hold
  mutable particles, pointer state, and camera state.
- Use React state for controls and values that must update the interface.
- Preserve pointer capture and cleanup animation frames and observers.
- Keep server-only Cloudflare bindings out of client components.
- Update the smoke test when intentionally changing product-shell copy that it
  asserts.
