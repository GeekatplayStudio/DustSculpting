# DustForge

> Sculpt living particle volumes in real time, drive them with sound, and turn
> the result into printable geometry.

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=06151a)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)

[![DustForge music-reactive particle sculpting interface](public/dustforge-music-reactive.jpg)](public/dustforge-music-reactive.jpg)

*A music-reactive Galaxy field rendered in Glow mode with a movable 3D speaker
emitter and live collision sparks.*

DustForge is an experimental browser-based particle sculpting studio. It
combines a responsive Canvas renderer, volumetric brushes, persistent 3D field
emitters, music analysis, replayable editing history, and printable mesh export
inside one dark, precision-tool interface.

## What you can do

| Sculpt | Animate | Fabricate |
| --- | --- | --- |
| Shape 800-10,000 particles with 13 brushes | Drive color, motion, trails, and fields with music | Build watertight Goo or Particle Burst meshes |
| Place and move persistent 3D effectors | Orbit, pan, zoom, replay, undo, and redo | Export OBJ and STL at a consistent 50 mm scale |
| Combine attractor, repulsor, spin, and Galaxy fields | Record the canvas and soundtrack to WebM | Tune surface density, smoothing, nodes, and struts |

## Highlights

- **13 particle tools:** Magnet, Repel, Pinch, Vortex, Noise, Wind, Air Hose,
  Gravity, Heat, Freeze, Tint, Grow, and Vapor
- **Layered particle rendering:** Points, Glow, and Vector modes with base,
  velocity, or force-driven color
- **Persistent 3D effectors:** Gravity, repulsion, speaker, and directional
  speaker fields with editable position, range, power, frequency, and response
- **Stackable global fields:** Attract, Repel, Spin, and Galaxy forces with
  configurable critical-mass bursts
- **Music-reactive sculpture:** Frequency analysis drives particle color,
  vibration, trails, and spatial speaker forces
- **Generational collisions:** Eligible impacts emit four progressively
  smaller, faster-fading child particles across three generations
- **Editable history:** Undo, redo, scrub, and replay the in-memory gesture
  timeline
- **Printable output:** Generate organic watertight Goo shells or reinforced
  Particle Burst structures, then export OBJ or STL
- **Local-first workflow:** One-click launchers for Windows and macOS, automatic
  port selection, and network addresses for testing on nearby devices

## Quick start

### One-click launch

Requirements: Node.js 22.13 or newer and npm.

- **Windows:** double-click `start.bat`
- **macOS:** double-click `start.command`

The launcher installs the locked dependencies when needed, selects the first
available port starting at 3000, and prints local and same-network addresses.

### Command line

```bash
git clone https://github.com/GeekatplayStudio/DustSculpting.git
cd DustSculpting
npm install
npm run local
```

Open the printed local URL. For every control and keyboard shortcut, see the
[user guide](docs/USER_GUIDE.md).

## Core workflow

1. Choose a brush and shape the particle volume.
2. Add persistent gravity, repulsion, or speaker emitters in 3D space.
3. Load an MP3 or WAV file and enable the sound field.
4. Combine global fields or animate the camera for more complex motion.
5. Replay the gesture history or record the live canvas.
6. Solidify the result as Goo or Particle Burst geometry and export it.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run local` | Start locally and print computer/network access addresses |
| `npm run dev` | Start the vinext/Vite development server |
| `npm run build` | Create the production build in `dist/` |
| `npm start` | Run the production build locally |
| `npm test` | Build and run rendered-shell and mesh regression tests |
| `npm run test:mesh` | Run printable mesh topology and export tests |
| `npm run typecheck` | Check TypeScript and Cloudflare Worker types |
| `npm run lint` | Run Biome JavaScript, TypeScript, React, and accessibility checks |
| `npm run db:generate` | Generate Drizzle migrations after schema changes |
| `npm audit` | Check installed dependencies for known vulnerabilities |

## Technology

DustForge uses React 19, Next.js 16 APIs through
[vinext](https://github.com/cloudflare/vinext), Vite 8, TypeScript, the
Cloudflare Vite plugin, and a Canvas 2D particle renderer. Drizzle ORM and D1
support are scaffolded for future persistence.

The current prototype keeps particle state and editing history in browser
memory. The "durable" workflow UI demonstrates the intended product model; it
does not yet persist projects to a server.

## Documentation

- [User guide](docs/USER_GUIDE.md) - tools, sound fields, camera controls, and history
- [Development guide](docs/DEVELOPMENT.md) - local setup, commands, and testing
- [Architecture](docs/ARCHITECTURE.md) - rendering, state, build, and data flow
- [Deployment guide](docs/DEPLOYMENT.md) - production and Cloudflare/Sites notes
- [Contributing](CONTRIBUTING.md) - contribution workflow and quality checks
- [Security policy](SECURITY.md) - supported version and vulnerability reporting

## Project status

DustForge is an experimental interaction prototype. Current limitations:

- projects and particle state are not persisted
- there is no saved-project import format
- collaborative editing is not implemented
- rendering uses Canvas 2D rather than WebGL/GPU compute
- Share and Details are visual placeholders

See [Architecture](docs/ARCHITECTURE.md) for the boundary between implemented
behavior and future infrastructure.

## License

No license has been granted yet. Unless a license file is added, copyright
remains with the project owner.
