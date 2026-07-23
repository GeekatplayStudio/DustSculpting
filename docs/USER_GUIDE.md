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
| Right-drag or `Alt` + left-drag | Orbit |
| Middle-drag or `Shift` + left-drag | Pan |
| Mouse wheel | Zoom |
| `0` | Reset camera |

The viewport buttons also reset the camera, toggle the grid, and zoom in or out.
The top-right readout reports zoom, yaw, and pitch.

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
3. Close other graphics-heavy browser tabs.
4. Use a current desktop browser with hardware acceleration enabled.

Touch and pen input use pointer events, but the interface is primarily designed
for desktop mouse and keyboard control.
