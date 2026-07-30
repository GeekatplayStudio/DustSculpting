# User guide

DustForge lets you shape a cloud of particles directly in the viewport. The
current session begins with three example strokes and 4,600 particles.

## Sculpt

Select a tool from the left rail, then left-drag over the particle volume.

| Tool | Key | Effect |
| --- | --- | --- |
| Magnet | `M` | Pull particles toward the brush |
| Repel | `P` | Push particles away from the brush |
| Pinch | `I` | Pull particles together and compress depth |
| Vortex | `V` | Add a rotating force |
| Noise | `T` | Add turbulent motion |
| Wind | `W` | Push particles in the drag direction |
| Air Hose | `B` | Project a directed steady, pulsed, or turbulent air stream |
| Gravity | `G` | Pull particles downward |
| Heat | `H` | Add warm color and upward motion |
| Freeze | `F` | Slow particles in the brush region |
| Tint | `C` | Recolor particles |
| Grow | `A` | Add particles near the brush |
| Vapor | `X` | Remove particles near the brush |

The Radius control changes the brush footprint from 36 to 260 pixels. Force
changes the effect strength. The `[` and `]` keys decrease and increase the
radius.

The Haze control changes the rendered depth atmosphere. The Points controls
change the target particle count between 800 and 10,000; the renderer converges
to the new target over several frames.

## Navigate

| Input | Action |
| --- | --- |
| Right-drag away from an effector or `Alt` + left-drag | Orbit |
| Middle-drag or `Shift` + left-drag | Pan |
| Mouse wheel | Zoom |
| `0` | Reset camera |

The viewport buttons also reset the camera, toggle the grid, and zoom in or out.
The top-right readout reports zoom, yaw, and pitch.

## Particle display and trails

The Dynamics controls can color particles by their base material, speed, or
the force currently affecting them. Points, Glow, and Vector modes provide
different motion views.

Particle trails have independent intensity and length controls. Music-reactive
trails use a restrained wave shape: low/red frequencies produce longer curves
and high/blue frequencies produce shorter curves without obscuring the primary
direction of travel.

## Persistent 3D effectors

The 3D Effectors section places forces that remain in the scene:

- **Gravity** attracts nearby particles.
- **Repel** pushes nearby particles away.
- **Speaker** sends radial music-frequency waves.
- **Cannon** projects sound pressure and vortex motion toward the scene center.

Choose an effector type and left-click the viewport to place it. Click an
existing visible marker to select it, then drag without releasing to move it on
the current camera-facing plane. The Placed Effectors list is useful when
markers overlap. Once selected, the X, Y, and Z controls set its exact
world-space position. Moving a Cannon automatically updates its direction
toward the center.

Right-click a visible marker to remove it. You can also right-click its Placed
Effectors entry or use **Remove Selected**. Hiding field markers leaves all
forces active and produces a clean viewport for video recording.

## Combined global fields

Global fields originate at the center of the volume. Attract, Repel, Spin, and
Galaxy are independent toggles, so any combination can run at the same time.
For example, Attract + Spin creates a controlled orbit, while Galaxy + Repel
creates a rotating center with outward pressure. The global strength applies to
the combined result and internal acceleration limits prevent stacked fields
from destabilizing the preview.

Cluster Size sets the region used to measure accumulated mass. When
Critical-mass Burst is armed and the selected field combination can collect
particles, reaching the Critical Mass threshold triggers an outward explosion.
Explosion Power controls its impulse.

## Music and video

Load an audio file, press Play, and enable 3D Force to drive particle color,
vibration, and sound fields from the frequency spectrum. Sensitivity changes
the global audio response; Speaker Gain controls placed speakers and cannons.
Low frequencies are mapped toward red and high frequencies toward blue.

**Record Video** captures the canvas to WebM. Hide field markers first when you
want only the sculpture, particles, trails, and active forces in the recording.

## Solidify and export

Select **Solidify** in the header to wrap the current particle sculpture in a
closed triangular surface. The viewport switches to a shaded polygon preview
while keeping the original points visible as a light overlay.

- **Polygon density** controls the number of generated vertices and triangles.
  Draft and Studio are best while iterating; High and Ultra create denser export
  geometry.
- **Smoothing** applies up to eight volume-preserving passes. Higher values
  remove faceting and produce a rounder surface.
- **Remesh** captures the latest particle positions. A completed sculpting
  stroke also remeshes automatically while Solidify is active.
- **OBJ** exports indexed vertices and triangular faces.
- **STL** exports a watertight ASCII triangle mesh suitable for slicers and CAD
  tools.

Exports use a 50 mm model scale. Solidify creates a closed, star-shaped surface,
so very deep undercuts or disconnected particle islands may be blended into the
nearest outer surface.

## Edit history

Every completed sculpting drag adds an event to the in-memory event stream.
Camera movement does not create an event.

- Use the header buttons or `Cmd/Ctrl` + `Z` to undo.
- Use the header redo button or `Cmd/Ctrl` + `Shift` + `Z` to redo.
- Select an event card to move history to that point.
- Drag the footer timeline to scrub through history.
- Press the play button or `Space` to replay the event sequence.
- Use **Origin** and **Now** to jump to the beginning or end.

History currently controls the workflow timeline and event visibility. It does
not reconstruct a snapshot of the particle simulation, and it is not retained
after a page reload.

## Performance

Higher point counts require more CPU rendering work. If interaction becomes
slow:

1. Reduce Points using the slider or `−500` button.
2. Reduce Haze, which adds additional glow passes.
3. Use Studio mesh density while sculpting, then switch to High or Ultra only
   for the final export.
4. Close other graphics-heavy browser tabs.
5. Use a current desktop browser with hardware acceleration enabled.

Touch and pen input use pointer events, but the interface is primarily designed
for desktop mouse and keyboard control.
