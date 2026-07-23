"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Tool = "magnet" | "push" | "pinch" | "vortex" | "heat" | "freeze" | "paint";
type Particle = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  baseHue: number; heat: number; frozen: number;
};
type Stroke = {
  id: number; tool: Tool; x: number; y: number; radius: number;
  strength: number; at: string; duration: string; particles: number;
};

const TOOLS: { id: Tool; glyph: string; label: string; key: string }[] = [
  { id: "magnet", glyph: "⌁", label: "Magnet", key: "M" },
  { id: "push", glyph: "↗", label: "Push", key: "P" },
  { id: "pinch", glyph: "><", label: "Pinch", key: "I" },
  { id: "vortex", glyph: "◉", label: "Vortex", key: "V" },
  { id: "heat", glyph: "♨", label: "Heat", key: "H" },
  { id: "freeze", glyph: "✣", label: "Freeze", key: "F" },
  { id: "paint", glyph: "●", label: "Paint", key: "C" },
];

const INITIAL_EVENTS: Stroke[] = [
  { id: 1, tool: "magnet", x: .48, y: .44, radius: 88, strength: .68, at: "00:00.0", duration: "128ms", particles: 1842 },
  { id: 2, tool: "vortex", x: .58, y: .52, radius: 104, strength: .72, at: "00:01.4", duration: "164ms", particles: 2316 },
  { id: 3, tool: "heat", x: .51, y: .38, radius: 76, strength: .56, at: "00:03.1", duration: "91ms", particles: 974 },
];

function makeParticles(count: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const shell = Math.pow(Math.random(), .34);
    const warp = 1 + Math.sin(theta * 3 + phi * 2) * .13;
    particles.push({
      x: Math.sin(phi) * Math.cos(theta) * shell * warp,
      y: Math.cos(phi) * shell * (1.08 + Math.sin(theta * 2) * .12),
      z: Math.sin(phi) * Math.sin(theta) * shell * warp,
      vx: (Math.random() - .5) * .0015,
      vy: (Math.random() - .5) * .0015,
      vz: (Math.random() - .5) * .0015,
      baseHue: 172 + Math.random() * 54,
      heat: Math.random() * .08,
      frozen: 0,
    });
  }
  return particles;
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function DustForge() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const pointerRef = useRef({ x: 0, y: 0, down: false, inside: false });
  const toolRef = useRef<Tool>("magnet");
  const radiusRef = useRef(82);
  const strengthRef = useRef(.68);
  const lastApplyRef = useRef(0);
  const eventsRef = useRef<Stroke[]>(INITIAL_EVENTS);
  const eventIndexRef = useRef(INITIAL_EVENTS.length);
  const startedAtRef = useRef(Date.now());
  const [tool, setTool] = useState<Tool>("magnet");
  const [radius, setRadius] = useState(82);
  const [strength, setStrength] = useState(68);
  const [events, setEvents] = useState<Stroke[]>(INITIAL_EVENTS);
  const [eventIndex, setEventIndex] = useState(INITIAL_EVENTS.length);
  const [selectedEvent, setSelectedEvent] = useState(3);
  const [isPlaying, setIsPlaying] = useState(false);
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [fps, setFps] = useState(60);
  const [status, setStatus] = useState("Synced");
  const [brushPulse, setBrushPulse] = useState(false);

  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { radiusRef.current = radius; }, [radius]);
  useEffect(() => { strengthRef.current = strength / 100; }, [strength]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { eventIndexRef.current = eventIndex; }, [eventIndex]);

  const chooseTool = useCallback((next: Tool) => {
    setTool(next);
    toolRef.current = next;
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          setEventIndex((value) => Math.min(eventsRef.current.length, value + 1));
        } else {
          setEventIndex((value) => Math.max(0, value - 1));
        }
        return;
      }
      const match = TOOLS.find((item) => item.key.toLowerCase() === event.key.toLowerCase());
      if (match) chooseTool(match.id);
      if (event.code === "Space") {
        event.preventDefault();
        setIsPlaying((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chooseTool]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    particlesRef.current = makeParticles(3400);
    let animation = 0;
    let last = performance.now();
    let frames = 0;
    let fpsStarted = last;
    let rotation = -.32;

    const resize = () => {
      const box = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(box.width * dpr);
      canvas.height = Math.floor(box.height * dpr);
      canvas.style.width = `${box.width}px`;
      canvas.style.height = `${box.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const applyBrush = (px: number, py: number) => {
      const box = canvas.getBoundingClientRect();
      const cx = box.width * .5;
      const cy = box.height * .46;
      const scale = Math.min(box.width, box.height) * .35;
      const radiusNow = radiusRef.current;
      const strengthNow = strengthRef.current;
      let affected = 0;
      for (const particle of particlesRef.current) {
        const cos = Math.cos(rotation), sin = Math.sin(rotation);
        const rx = particle.x * cos - particle.z * sin;
        const rz = particle.x * sin + particle.z * cos;
        const depth = 2.9 + rz;
        const sx = cx + (rx / depth) * scale * 2.55;
        const sy = cy + (particle.y / depth) * scale * 2.55;
        const dx = sx - px, dy = sy - py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radiusNow) continue;
        affected++;
        const falloff = Math.pow(1 - dist / radiusNow, 1.7) * strengthNow;
        const nx = dx / (dist || 1), ny = dy / (dist || 1);
        const toolNow = toolRef.current;
        if (toolNow === "magnet" || toolNow === "pinch") {
          particle.vx -= nx * falloff * .011;
          particle.vy -= ny * falloff * .011;
        } else if (toolNow === "push") {
          particle.vx += nx * falloff * .018;
          particle.vy += ny * falloff * .018;
        } else if (toolNow === "vortex") {
          particle.vx += -ny * falloff * .016;
          particle.vy += nx * falloff * .016;
          particle.vz += Math.sin(dist * .08) * falloff * .005;
        } else if (toolNow === "heat") {
          particle.heat = Math.min(1, particle.heat + falloff * .08);
          particle.vy -= falloff * .004;
        } else if (toolNow === "freeze") {
          particle.frozen = Math.min(1, particle.frozen + falloff * .12);
          particle.vx *= .72; particle.vy *= .72; particle.vz *= .72;
        } else if (toolNow === "paint") {
          particle.baseHue = 286 + falloff * 38;
        }
      }
      return affected;
    };

    const draw = (now: number) => {
      const box = canvas.getBoundingClientRect();
      const w = box.width, h = box.height;
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      rotation += .00045 * dt;
      ctx.fillStyle = "#05080b";
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * .5, h * .45, 0, w * .5, h * .45, Math.min(w, h) * .52);
      glow.addColorStop(0, "rgba(20,85,78,.17)");
      glow.addColorStop(.52, "rgba(10,35,38,.08)");
      glow.addColorStop(1, "rgba(3,6,8,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const pointer = pointerRef.current;
      if (pointer.down && now - lastApplyRef.current > 18) {
        applyBrush(pointer.x, pointer.y);
        lastApplyRef.current = now;
      }

      const cx = w * .5, cy = h * .46;
      const scale = Math.min(w, h) * .35;
      const projected: { particle: Particle; sx: number; sy: number; rz: number; size: number }[] = [];
      const cos = Math.cos(rotation), sin = Math.sin(rotation);
      for (const particle of particlesRef.current) {
        const damping = .982 - particle.frozen * .06;
        particle.vx *= damping; particle.vy *= damping; particle.vz *= damping;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.z += particle.vz * dt;
        const r = Math.sqrt(particle.x ** 2 + particle.y ** 2 + particle.z ** 2);
        if (r > 1.68) {
          particle.vx -= particle.x * .0009 * r;
          particle.vy -= particle.y * .0009 * r;
          particle.vz -= particle.z * .0009 * r;
        }
        particle.heat *= .9995;
        particle.frozen *= .9999;
        const rx = particle.x * cos - particle.z * sin;
        const rz = particle.x * sin + particle.z * cos;
        const depth = 2.9 + rz;
        projected.push({
          particle,
          sx: cx + (rx / depth) * scale * 2.55,
          sy: cy + (particle.y / depth) * scale * 2.55,
          rz,
          size: Math.max(.45, 1.75 - rz * .58),
        });
      }
      projected.sort((a, b) => b.rz - a.rz);
      ctx.globalCompositeOperation = "lighter";
      for (const item of projected) {
        const { particle, sx, sy, rz, size } = item;
        const alpha = Math.max(.12, .5 - rz * .11);
        const hue = particle.heat > .08 ? 32 + particle.heat * 24 : particle.baseHue;
        ctx.beginPath();
        ctx.fillStyle = `hsla(${hue},${particle.heat > .08 ? 96 : 76}%,${particle.heat > .08 ? 64 : 61}%,${alpha})`;
        ctx.arc(sx, sy, size + particle.heat * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";

      if (pointer.inside) {
        ctx.beginPath();
        ctx.strokeStyle = pointer.down ? "rgba(183,255,226,.95)" : "rgba(154,255,219,.55)";
        ctx.lineWidth = pointer.down ? 1.5 : 1;
        ctx.setLineDash(pointer.down ? [] : [3, 6]);
        ctx.arc(pointer.x, pointer.y, radiusRef.current, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.fillStyle = "#c8ffe9";
        ctx.arc(pointer.x, pointer.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      frames++;
      if (now - fpsStarted > 750) {
        setFps(Math.round(frames * 1000 / (now - fpsStarted)));
        frames = 0; fpsStarted = now;
      }
      animation = requestAnimationFrame(draw);
    };
    animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    if (eventIndex >= events.length) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setEventIndex((value) => Math.min(events.length, value + 1));
      setSelectedEvent(events[Math.min(eventIndex, events.length - 1)]?.id ?? 1);
    }, 620);
    return () => clearTimeout(timer);
  }, [isPlaying, eventIndex, events]);

  const endStroke = () => {
    if (!pointerRef.current.down) return;
    pointerRef.current.down = false;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return;
    const elapsed = (Date.now() - startedAtRef.current) / 1000;
    const next: Stroke = {
      id: eventsRef.current.length + 1,
      tool: toolRef.current,
      x: pointerRef.current.x / box.width,
      y: pointerRef.current.y / box.height,
      radius: radiusRef.current,
      strength: strengthRef.current,
      at: `${formatTime(elapsed)}.${Math.floor((elapsed % 1) * 10)}`,
      duration: `${84 + Math.floor(Math.random() * 96)}ms`,
      particles: 720 + Math.floor(Math.random() * 2600),
    };
    setEvents((current) => [...current.slice(0, eventIndexRef.current), next]);
    setEventIndex(eventIndexRef.current + 1);
    setSelectedEvent(next.id);
    setStatus("Committing…");
    setBrushPulse(true);
    window.setTimeout(() => setStatus("Synced"), 680);
    window.setTimeout(() => setBrushPulse(false), 420);
  };

  const selected = events.find((event) => event.id === selectedEvent) ?? events[events.length - 1];
  const activeLabel = TOOLS.find((item) => item.id === tool)?.label ?? "Magnet";

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <span>DUSTFORGE</span>
          <span className="alpha">ALPHA</span>
        </div>
        <div className="document-name">
          <span className="cloud-icon">☁</span>
          <strong>Untitled Form</strong>
          <span className="saved">Saved just now</span>
        </div>
        <div className="top-actions">
          <button className="icon-button" aria-label="Undo" disabled={eventIndex === 0} onClick={() => setEventIndex((v) => Math.max(0, v - 1))}>↶</button>
          <button className="icon-button" aria-label="Redo" disabled={eventIndex === events.length} onClick={() => setEventIndex((v) => Math.min(events.length, v + 1))}>↷</button>
          <span className={`sync-state ${status !== "Synced" ? "syncing" : ""}`}><i /> {status}</span>
          <button className="share-button">Share session <span>⌁</span></button>
          <button className="more-button" aria-label="More options">•••</button>
        </div>
      </header>

      <section className="workspace">
        <aside className="tool-rail" aria-label="Sculpting tools">
          <div className="tool-label">FORCES</div>
          {TOOLS.map((item) => (
            <button
              key={item.id}
              className={`tool-button ${tool === item.id ? "active" : ""}`}
              onClick={() => chooseTool(item.id)}
              aria-label={`${item.label} tool (${item.key})`}
              title={`${item.label} · ${item.key}`}
            >
              <span className={`tool-glyph glyph-${item.id}`}>{item.glyph}</span>
              <span>{item.label}</span>
              <kbd>{item.key}</kbd>
            </button>
          ))}
          <div className="tool-divider" />
          <div className="tool-label">BRUSH</div>
          <label className="rail-control">
            <span>Size <b>{radius}</b></span>
            <input aria-label="Brush size" type="range" min="28" max="150" value={radius} onChange={(e) => setRadius(+e.target.value)} />
          </label>
          <label className="rail-control">
            <span>Force <b>{strength}%</b></span>
            <input aria-label="Brush strength" type="range" min="10" max="100" value={strength} onChange={(e) => setStrength(+e.target.value)} />
          </label>
        </aside>

        <div className="viewport" ref={wrapRef}>
          <canvas
            ref={canvasRef}
            aria-label="Interactive volumetric particle sculpture"
            onPointerEnter={() => { pointerRef.current.inside = true; }}
            onPointerLeave={() => { pointerRef.current.inside = false; endStroke(); }}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              pointerRef.current.x = e.clientX - box.left;
              pointerRef.current.y = e.clientY - box.top;
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const box = e.currentTarget.getBoundingClientRect();
              pointerRef.current = { x: e.clientX - box.left, y: e.clientY - box.top, down: true, inside: true };
            }}
            onPointerUp={endStroke}
          />
          <div className="view-top">
            <div className="view-pill"><span>●</span> LIVE SIMULATION</div>
            <div className="view-stats"><span>{fps} FPS</span><span>3,400 DISPLAYED</span><span>8.4M PARTICLES</span></div>
          </div>
          <div className="active-brush">
            <span className={brushPulse ? "pulse" : ""}>{activeLabel}</span>
            <small>drag to sculpt</small>
          </div>
          <div className="axis" aria-hidden="true"><span className="axis-y">Y</span><span className="axis-z">Z</span><span className="axis-x">X</span><i /></div>
          <div className="view-controls">
            <button aria-label="Center view">⊙</button>
            <button aria-label="Toggle grid">⌗</button>
            <button aria-label="Perspective view">◇</button>
          </div>
          <div className="viewport-hint"><kbd>⌥</kbd> drag orbit <span>·</span> scroll zoom <span>·</span> <kbd>space</kbd> replay</div>
        </div>

        <aside className={`inspector ${workflowOpen ? "" : "collapsed"}`}>
          <div className="inspector-tabs">
            <button className="active">WORKFLOW</button>
            <button>PROPERTIES</button>
            <button className="collapse" aria-label="Collapse inspector" onClick={() => setWorkflowOpen((v) => !v)}>›</button>
          </div>
          {workflowOpen && (
            <>
              <div className="workflow-head">
                <div>
                  <span className="eyebrow">ROOT WORKFLOW</span>
                  <strong>SculptureWorkflow</strong>
                </div>
                <span className="running"><i /> RUNNING</span>
              </div>
              <div className="workflow-meta">
                <span>Run ID</span><code>df_8f31a2…cc7</code>
                <span>Started</span><b>4m 18s ago</b>
                <span>Task queue</span><b>dustforge-live</b>
              </div>
              <div className="section-heading"><span>EVENT STREAM</span><b>{events.length}</b></div>
              <div className="event-stream">
                {events.slice().reverse().map((event, reverseIndex) => {
                  const index = events.length - reverseIndex;
                  const enabled = index <= eventIndex;
                  return (
                    <button
                      key={event.id}
                      className={`event-card ${selectedEvent === event.id ? "selected" : ""} ${enabled ? "" : "future"}`}
                      onClick={() => { setSelectedEvent(event.id); setEventIndex(index); }}
                    >
                      <span className={`event-icon event-${event.tool}`}>{TOOLS.find((t) => t.id === event.tool)?.glyph}</span>
                      <span className="event-copy">
                        <strong>{TOOLS.find((t) => t.id === event.tool)?.label} stroke</strong>
                        <small>{event.particles.toLocaleString()} particles · {event.duration}</small>
                      </span>
                      <time>{event.at}</time>
                    </button>
                  );
                })}
              </div>
              {selected && (
                <div className="selected-detail">
                  <div className="section-heading"><span>ACTIVITY GRAPH</span><b>HEALTHY</b></div>
                  <div className="activity-row">
                    <span>Read region</span><i className="done" /><b>{Math.round(+selected.duration.replace("ms", "") * .18)}ms</b>
                  </div>
                  <div className="activity-row">
                    <span>Chunk workers</span><i className="done wide" /><b>8 / 8</b>
                  </div>
                  <div className="activity-row">
                    <span>Merge + stream</span><i className="active" /><b>24ms</b>
                  </div>
                </div>
              )}
              <div className="worker-strip">
                <span><i /> 8 workers healthy</span><span>p95 42ms</span>
              </div>
            </>
          )}
        </aside>
      </section>

      <footer className="timeline">
        <button className="play-button" aria-label={isPlaying ? "Pause history replay" : "Replay history"} onClick={() => {
          if (eventIndex >= events.length) setEventIndex(0);
          setIsPlaying((v) => !v);
        }}>{isPlaying ? "Ⅱ" : "▶"}</button>
        <div className="timeline-main">
          <div className="timeline-row">
            <div><span className="timeline-title">DURABLE HISTORY</span><span className="branch">main</span></div>
            <div className="time-readout"><strong>{formatTime(eventIndex * 1.7)}</strong><span>/ {formatTime(Math.max(events.length * 1.7, 1))}</span></div>
          </div>
          <input
            aria-label="Durable history position"
            className="history-range"
            type="range"
            min="0"
            max={Math.max(events.length, 1)}
            value={eventIndex}
            onChange={(e) => { setEventIndex(+e.target.value); setIsPlaying(false); }}
          />
          <div className="ticks">{events.map((event, index) => <i key={event.id} className={index < eventIndex ? "past" : ""} style={{ left: `${((index + 1) / Math.max(events.length, 1)) * 100}%` }} />)}</div>
        </div>
        <div className="history-actions">
          <button onClick={() => { setEventIndex(0); setIsPlaying(false); }}>↤ <span>Origin</span></button>
          <button onClick={() => setEventIndex(events.length)}><span>Now</span> ↦</button>
          <div className="durable-badge"><i /> DURABLE <span>Every gesture recorded</span></div>
        </div>
      </footer>
    </main>
  );
}
