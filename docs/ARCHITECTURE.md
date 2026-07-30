# Architecture

## System overview

```text
Browser
  └─ React client component
      ├─ Canvas 2D renderer and animation loop
      ├─ Particle simulation and brush physics
      ├─ Watertight surface mesher and OBJ/STL serializers
      ├─ Camera and pointer controller
      └─ In-memory event timeline

Request/build path
  └─ Cloudflare Worker
      ├─ vinext App Router handler
      ├─ static assets
      └─ optional image optimization

Optional data path
  └─ Cloudflare D1
      └─ Drizzle ORM (schema currently empty)
```

## Application shell

`app/layout.tsx` defines fonts and request-aware metadata. It validates forwarded
host information before constructing absolute Open Graph image URLs.
`app/page.tsx` renders the `DustForge` client component.

`app/chatgpt-auth.ts` contains optional helpers for OpenAI Sites environments
that inject Sign in with ChatGPT identity headers. The current page does not
require authentication.

## Particle engine

`app/DustForge.tsx` creates particles with normalized 3D positions, velocity,
hue, temperature, frozen amount, size, life, force color, sound color, and
frequency resonance. A
`requestAnimationFrame` loop:

1. Moves the current particle count toward the selected target.
2. Applies damping and a soft radial constraint.
3. Transforms particles through yaw, pitch, zoom, and pan.
4. Sorts projected points by depth.
5. Applies persistent local effectors, combined global fields, audio waves,
   critical-mass bursts, and capped softened gravity.
6. Draws atmosphere, grid, glow, particles, wavelength trails, fog, and brush
   feedback.
7. Periodically reports FPS, particle count, sound level, and cluster load to
   React state.

The renderer uses Canvas 2D. Particle arrays and high-frequency camera/pointer
values use refs so frame updates do not cause React renders.

## Solid mesh pipeline

`app/mesh.ts` reconstructs a closed surface from the outer portion of the point
cloud. It samples particle radii over a spherical latitude/longitude topology,
connects adjacent samples into consistently wound triangles, and caps both
poles. Every generated edge is shared by exactly two faces.

Optional Laplacian smoothing averages each vertex with its mesh neighbors and
rescales each pass to preserve the model's mean radius. The same indexed mesh is
used by the Canvas 2D shaded preview and the OBJ/STL serializers, so exported
geometry matches the solid preview. The STL and OBJ coordinates use a 50-unit
output scale.

## Interaction model

Pointer input has five modes:

- `idle`
- `sculpt`
- `orbit`
- `pan`
- `moveEmitter`

A left press begins sculpting unless the pointer hits an effector marker or a
mouse button/modifier selects a camera gesture. Effector dragging preserves the
initial cursor-to-marker offset, preventing the object or viewport from
snapping when movement begins. Right-clicking a visible marker removes that
effector; right-dragging elsewhere orbits. Precise X/Y/Z controls update the
same world-space object state.

Brush effects update velocity or particle properties for points inside a
screen-space radius. Grow and Vapor alter the particle array itself. Persistent
local effectors use capped, softened inverse-square forces. Global attractor,
repulsor, spinner, and galaxy modes are independent toggles whose acceleration
contributions are combined and capped before particle integration.

The audio subsystem uses a Web Audio analyser for frequency energy, maps low
frequencies to red and high frequencies to blue, and feeds radial speakers,
directional sound cannons, vibration, and wavelength trails. Canvas recording
uses `captureStream` and `MediaRecorder`, adding the loaded audio stream when
available.

When a sculpt gesture ends, a summary event is appended to React state. The
event timeline supports branching: sculpting after undo drops events beyond the
current history position.

## Persistence boundary

Particle data and event history are not persisted. Labels such as “Synced,”
“Durable,” worker health, queue name, and run identifier are prototype UI data.
Reloading the page recreates the initial particles and events.

The repository includes a future persistence path:

- `db/index.ts` creates a Drizzle client from a D1 `DB` binding.
- `db/schema.ts` is intentionally empty.
- `examples/d1/` demonstrates a notes schema and route without mounting it.
- `drizzle.config.ts` writes SQLite migrations to `drizzle/`.

Do not treat the example route as a production API or claim durable storage
until the sculpting model has a schema and read/write integration.

## Build and runtime

vinext maps Next App Router APIs onto Vite and the Cloudflare Workers runtime.
`vite.config.ts` combines:

- the vinext plugin
- the local Sites packaging plugin
- the Cloudflare Vite plugin

`worker/index.ts` delegates application requests to vinext and handles the
`/_vinext/image` endpoint through Cloudflare Images bindings. The build plugin
copies Sites metadata and generated migrations into `dist/.openai`.

## Testing

`tests/rendered-html.test.mjs` imports `dist/server/index.js`, makes an in-memory
request to the generated worker, and checks the response status, content type,
metadata, and key product-shell text. `tests/mesh.test.ts` verifies closed-edge
topology, resolution scaling, finite vertices, and complete OBJ/STL face output.

This is a smoke test, not a simulation correctness or browser interaction test.
Useful future coverage includes deterministic brush-physics unit tests,
Playwright input tests, accessibility checks, and performance budgets.
