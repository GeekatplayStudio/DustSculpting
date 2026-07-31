# DustForge

![DustForge particle sculpting interface](public/og.png)

DustForge is an experimental real-time particle sculpting interface. It renders
and manipulates a volumetric point cloud in the browser, records brush strokes
as an editable event stream, and presents the result as a replayable workflow.

The current release is a polished interaction prototype. Particle state and
history live in browser memory and reset when the page reloads; the “durable”
workflow UI demonstrates the intended product model rather than persisted
storage.

## Features

- 13 particle tools: Magnet, Repel, Pinch, Vortex, Noise, Wind, Air Hose,
  Gravity, Heat, Freeze, Tint, Grow, and Vapor
- Adjustable brush radius, force, depth haze, and particle count
- Signed automatic camera orbit, screen pan sliders, drag pan, zoom, grid, and
  camera-reset controls
- Three-generation particle collisions that emit four progressively smaller,
  faster-fading particles at each eligible impact
- Persistent movable 3D gravity, repulsion, speaker, and directional sound
  effectors with precise X/Y/Z positioning and per-speaker area, power,
  frequency, and push/pull/wave/vortex response
- Stackable global attractor, repulsor, spinner, and galaxy fields with
  critical-mass bursts
- Music-reactive particle color, vibration, wavelength trails, and WebM video
  recording
- Undo, redo, scrub, and replay for the in-memory stroke history
- Responsive canvas rendering for 800–10,000 particles
- Dual printable mesh styles: an organic watertight Goo shell and a Particle
  Burst made from enlarged nodes, a center hub, and reinforced tapered struts
- OBJ and STL export at a consistent 50 mm model scale
- Server-rendered application shell with Open Graph metadata
- Cloudflare Worker and OpenAI Sites-compatible build output
- Optional Drizzle/D1 scaffolding for future persistence

## Quick start

Requirements:

- Node.js 22.13 or newer
- npm

### One-click local start

- **Windows:** double-click `start.bat`.
- **macOS:** double-click `start.command`. On first use, macOS may require
  right-clicking the file and choosing **Open**.

The launcher installs the locked dependencies when necessary, starts DustForge,
selects the first available port starting at 3000, and displays the address for
this computer plus addresses for phones or other computers on the same Wi-Fi
network.

### Command-line start

```bash
git clone https://github.com/GeekatplayStudio/DustSculpting.git
cd DustSculpting
npm install
npm run dev
```

Open the local URL printed by Vite. For controls and tool shortcuts, see the
[user guide](docs/USER_GUIDE.md).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run local` | Start locally and print computer/network access addresses |
| `npm run dev` | Start the vinext/Vite development server |
| `npm run build` | Create the production build in `dist/` |
| `npm start` | Run the production build locally |
| `npm test` | Build and run the rendered HTML smoke test |
| `npm run typecheck` | Check TypeScript and Cloudflare Worker types |
| `npm run lint` | Run Biome's JavaScript, TypeScript, React, and accessibility checks |
| `npm run db:generate` | Generate Drizzle migrations after schema changes |
| `npm audit` | Check installed dependencies for known vulnerabilities |

## Documentation

- [User guide](docs/USER_GUIDE.md) — tools, camera controls, and history
- [Development guide](docs/DEVELOPMENT.md) — local setup, commands, and testing
- [Architecture](docs/ARCHITECTURE.md) — rendering, state, build, and data flow
- [Deployment guide](docs/DEPLOYMENT.md) — production and Cloudflare/Sites notes
- [Contributing](CONTRIBUTING.md) — contribution workflow and quality checks
- [Security policy](SECURITY.md) — supported version and vulnerability reporting

## Technology

DustForge uses React 19, Next.js 16 APIs through
[vinext](https://github.com/cloudflare/vinext), Vite 8, TypeScript, the
Cloudflare Vite plugin, and a Canvas 2D particle renderer. Drizzle ORM and D1
support are scaffolded but are not used by the current sculpting experience.

## Project status

This project is an experimental prototype. Current limitations include:

- no saved projects or server-side particle persistence
- no saved-project import/load format
- no collaborative editing
- no WebGL/GPU compute pipeline; the “GPU POINTS” label is product UI copy
- the Share and Details controls are visual placeholders

See [Architecture](docs/ARCHITECTURE.md) for the boundary between implemented
behavior and future infrastructure.

## License

No license has been granted yet. Unless a license file is added, copyright
remains with the project owner.
