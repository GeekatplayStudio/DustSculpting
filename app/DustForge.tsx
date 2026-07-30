"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buildSolidMesh, meshToObj, meshToStl, type SolidMesh } from "./mesh";

type Tool =
  | "magnet" | "push" | "pinch" | "vortex" | "turbulence" | "wind"
  | "gravity" | "heat" | "freeze" | "paint" | "grow" | "erase";
type PointerMode = "idle" | "sculpt" | "orbit" | "pan";
type Particle = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  hue: number; heat: number; frozen: number; seed: number; size: number; life: number;
};
type Stroke = {
  id: number; tool: Tool; x: number; y: number; radius: number;
  strength: number; at: string; duration: string; particles: number;
};
type Camera = { yaw: number; pitch: number; zoom: number; panX: number; panY: number };

const MIN_PARTICLES = 800;
const MAX_PARTICLES = 10000;
const DEFAULT_MESH_RESOLUTION = 48;

const TOOLS: { id: Tool; glyph: string; label: string; key: string; tone: string }[] = [
  { id: "magnet", glyph: "⌁", label: "Magnet", key: "M", tone: "mint" },
  { id: "push", glyph: "↗", label: "Repel", key: "P", tone: "mint" },
  { id: "pinch", glyph: "><", label: "Pinch", key: "I", tone: "mint" },
  { id: "vortex", glyph: "◉", label: "Vortex", key: "V", tone: "cyan" },
  { id: "turbulence", glyph: "≈", label: "Noise", key: "T", tone: "cyan" },
  { id: "wind", glyph: "≋", label: "Wind", key: "W", tone: "cyan" },
  { id: "gravity", glyph: "↓", label: "Gravity", key: "G", tone: "blue" },
  { id: "heat", glyph: "♨", label: "Heat", key: "H", tone: "amber" },
  { id: "freeze", glyph: "✣", label: "Freeze", key: "F", tone: "blue" },
  { id: "paint", glyph: "●", label: "Tint", key: "C", tone: "violet" },
  { id: "grow", glyph: "+", label: "Grow", key: "A", tone: "lime" },
  { id: "erase", glyph: "−", label: "Vapor", key: "X", tone: "rose" },
];

const INITIAL_EVENTS: Stroke[] = [
  { id: 1, tool: "magnet", x: .48, y: .44, radius: 76, strength: .68, at: "00:00.0", duration: "128ms", particles: 1842 },
  { id: 2, tool: "vortex", x: .58, y: .52, radius: 96, strength: .72, at: "00:01.4", duration: "164ms", particles: 2316 },
  { id: 3, tool: "heat", x: .51, y: .38, radius: 70, strength: .56, at: "00:03.1", duration: "91ms", particles: 974 },
];

function makeParticle(origin?: { x: number; y: number; z: number }, spread = 1): Particle {
  const u = Math.random();
  const v = Math.random();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const shell = Math.random() ** .42 * spread;
  const warp = 1 + Math.sin(theta * 3 + phi * 2) * .15;
  return {
    x: (origin?.x ?? 0) + Math.sin(phi) * Math.cos(theta) * shell * warp,
    y: (origin?.y ?? 0) + Math.cos(phi) * shell * (1.02 + Math.sin(theta * 2) * .13),
    z: (origin?.z ?? 0) + Math.sin(phi) * Math.sin(theta) * shell * warp,
    vx: (Math.random() - .5) * .0018,
    vy: (Math.random() - .5) * .0018,
    vz: (Math.random() - .5) * .0018,
    hue: 168 + Math.random() * 62,
    heat: Math.random() * .07,
    frozen: 0,
    seed: Math.random() * 1000,
    size: .45 + Math.random() * 1.25,
    life: .75 + Math.random() * .25,
  };
}

function makeParticles(count: number) {
  return Array.from({ length: count }, () => makeParticle());
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function DustForge() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const particleTargetRef = useRef(4600);
  const cameraRef = useRef<Camera>({ yaw: -.38, pitch: -.08, zoom: 1, panX: 0, panY: 0 });
  const pointerRef = useRef({
    x: 0, y: 0, lastX: 0, lastY: 0, dx: 0, dy: 0,
    down: false, inside: false, mode: "idle" as PointerMode, applied: false,
  });
  const toolRef = useRef<Tool>("magnet");
  const radiusRef = useRef(112);
  const strengthRef = useRef(.34);
  const hazeRef = useRef(.56);
  const gridVisibleRef = useRef(true);
  const solidifyRef = useRef(false);
  const meshRef = useRef<SolidMesh | null>(null);
  const rebuildMeshRef = useRef<() => void>(() => {});
  const meshRequestRef = useRef(0);
  const lastApplyRef = useRef(0);
  const applyBrushRef = useRef<(x: number, y: number) => number>(() => 0);
  const eventsRef = useRef<Stroke[]>(INITIAL_EVENTS);
  const eventIndexRef = useRef(INITIAL_EVENTS.length);
  const startedAtRef = useRef<number | null>(null);
  const [tool, setTool] = useState<Tool>("magnet");
  const [radius, setRadius] = useState(112);
  const [strength, setStrength] = useState(34);
  const [haze, setHaze] = useState(56);
  const [particleTarget, setParticleTarget] = useState(4600);
  const [displayedCount, setDisplayedCount] = useState(4600);
  const [events, setEvents] = useState<Stroke[]>(INITIAL_EVENTS);
  const [eventIndex, setEventIndex] = useState(INITIAL_EVENTS.length);
  const [selectedEvent, setSelectedEvent] = useState(3);
  const [isPlaying, setIsPlaying] = useState(false);
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [fps, setFps] = useState(60);
  const [status, setStatus] = useState("Synced");
  const [brushPulse, setBrushPulse] = useState(false);
  const [cameraReadout, setCameraReadout] = useState({ zoom: 100, yaw: -22, pitch: -5 });
  const [gridVisible, setGridVisible] = useState(true);
  const [solidify, setSolidify] = useState(false);
  const [meshResolution, setMeshResolution] = useState(DEFAULT_MESH_RESOLUTION);
  const [smoothLevel, setSmoothLevel] = useState(3);
  const [meshStats, setMeshStats] = useState({ vertices: 0, faces: 0 });
  const [meshing, setMeshing] = useState(false);

  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { radiusRef.current = radius; }, [radius]);
  useEffect(() => { strengthRef.current = strength / 100; }, [strength]);
  useEffect(() => { hazeRef.current = haze / 100; }, [haze]);
  useEffect(() => { gridVisibleRef.current = gridVisible; }, [gridVisible]);
  useEffect(() => { solidifyRef.current = solidify; }, [solidify]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { eventIndexRef.current = eventIndex; }, [eventIndex]);
  useEffect(() => { startedAtRef.current = Date.now(); }, []);

  const chooseTool = useCallback((next: Tool) => {
    setTool(next);
    toolRef.current = next;
  }, []);

  const setPointTarget = useCallback((value: number) => {
    const next = clamp(Math.round(value / 100) * 100, MIN_PARTICLES, MAX_PARTICLES);
    particleTargetRef.current = next;
    setParticleTarget(next);
  }, []);

  const rebuildSolid = useCallback(() => {
    const request = ++meshRequestRef.current;
    setMeshing(true);
    window.requestAnimationFrame(() => {
      const snapshot = particlesRef.current.map(({ x, y, z }) => ({ x, y, z }));
      const mesh = buildSolidMesh(snapshot, meshResolution, smoothLevel);
      if (request !== meshRequestRef.current) return;
      meshRef.current = mesh;
      setMeshStats({ vertices: mesh.vertices.length, faces: mesh.faces.length });
      setMeshing(false);
    });
  }, [meshResolution, smoothLevel]);

  useEffect(() => {
    rebuildMeshRef.current = rebuildSolid;
  }, [rebuildSolid]);

  useEffect(() => {
    if (!solidify) {
      meshRequestRef.current++;
      setMeshing(false);
      return;
    }
    const timer = window.setTimeout(rebuildSolid, 120);
    return () => window.clearTimeout(timer);
  }, [solidify, rebuildSolid]);

  const exportMesh = useCallback((format: "obj" | "stl") => {
    const mesh = meshRef.current;
    if (!mesh || mesh.faces.length === 0) return;
    const contents = format === "obj" ? meshToObj(mesh) : meshToStl(mesh);
    const blob = new Blob([contents], {
      type: format === "obj" ? "text/plain;charset=utf-8" : "model/stl",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `dustforge-solid-${mesh.faces.length}-faces.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, []);

  const resetCamera = useCallback(() => {
    cameraRef.current = { yaw: -.38, pitch: -.08, zoom: 1, panX: 0, panY: 0 };
    setCameraReadout({ zoom: 100, yaw: -22, pitch: -5 });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setEventIndex((value) =>
          event.shiftKey
            ? Math.min(eventsRef.current.length, value + 1)
            : Math.max(0, value - 1)
        );
        return;
      }
      const match = TOOLS.find((item) => item.key.toLowerCase() === event.key.toLowerCase());
      if (match && !event.metaKey && !event.ctrlKey && !event.altKey) chooseTool(match.id);
      if (event.code === "Space" && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        setIsPlaying((value) => !value);
      }
      if (event.key === "0") resetCamera();
      if (event.key === "[" || event.key === "]") {
        setRadius((value) => clamp(value + (event.key === "]" ? 12 : -12), 36, 260));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chooseTool, resetCamera]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    particlesRef.current = makeParticles(particleTargetRef.current);

    let animation = 0;
    let last = performance.now();
    let frames = 0;
    let fpsStarted = last;
    let countReportedAt = last;

    const resize = () => {
      const box = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      canvas.width = Math.max(1, Math.floor(box.width * dpr));
      canvas.height = Math.max(1, Math.floor(box.height * dpr));
      canvas.style.width = `${box.width}px`;
      canvas.style.height = `${box.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const transform = (particle: Pick<Particle, "x" | "y" | "z">, w: number, h: number) => {
      const camera = cameraRef.current;
      const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
      const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
      const x1 = particle.x * cy - particle.z * sy;
      const z1 = particle.x * sy + particle.z * cy;
      const y2 = particle.y * cp - z1 * sp;
      const z2 = particle.y * sp + z1 * cp;
      const scale = Math.min(w, h) * .36 * camera.zoom;
      const depth = 3.05 + z2;
      return {
        x: w * .5 + camera.panX + (x1 / depth) * scale * 2.55,
        y: h * .47 + camera.panY + (y2 / depth) * scale * 2.55,
        z: z2,
        depth,
        scale,
      };
    };

    const screenToWorld = (px: number, py: number, w: number, h: number) => {
      const camera = cameraRef.current;
      const scale = Math.min(w, h) * .36 * camera.zoom * .84;
      const x = (px - w * .5 - camera.panX) / scale;
      const y = (py - h * .47 - camera.panY) / scale;
      const z = (Math.random() - .5) * .3;
      const cp = Math.cos(-camera.pitch), sp = Math.sin(-camera.pitch);
      const y1 = y * cp - z * sp;
      const z1 = y * sp + z * cp;
      const cy = Math.cos(-camera.yaw), sy = Math.sin(-camera.yaw);
      const x2 = x * cy - z1 * sy;
      const z2 = x * sy + z1 * cy;
      return { x: x2, y: y1, z: z2 };
    };

    const applyBrush = (px: number, py: number) => {
      const box = canvas.getBoundingClientRect();
      const w = box.width, h = box.height;
      const radiusNow = radiusRef.current;
      const strengthNow = strengthRef.current;
      const toolNow = toolRef.current;
      const pointer = pointerRef.current;
      let affected = 0;

      if (toolNow === "grow" && particlesRef.current.length < MAX_PARTICLES) {
        const origin = screenToWorld(px, py, w, h);
        const amount = Math.min(12, MAX_PARTICLES - particlesRef.current.length);
        for (let i = 0; i < amount; i++) {
          const particle = makeParticle(origin, .16 + radiusNow / 850);
          particle.vx += pointer.dx * .00015;
          particle.vy += pointer.dy * .00015;
          particle.hue = 145 + Math.random() * 48;
          particlesRef.current.push(particle);
        }
        particleTargetRef.current = particlesRef.current.length;
        setParticleTarget(particlesRef.current.length);
        pointer.applied = true;
        return amount;
      }

      if (toolNow === "erase") {
        const before = particlesRef.current.length;
        let remaining = before;
        particlesRef.current = particlesRef.current.filter((particle) => {
          const screen = transform(particle, w, h);
          const dx = screen.x - px, dy = screen.y - py;
          const shouldRemove =
            remaining > MIN_PARTICLES &&
            Math.sqrt(dx * dx + dy * dy) < radiusNow &&
            Math.random() <= strengthNow * .08;
          if (shouldRemove) remaining--;
          return !shouldRemove;
        });
        const removed = before - particlesRef.current.length;
        if (removed > 0) {
          particleTargetRef.current = particlesRef.current.length;
          setParticleTarget(particlesRef.current.length);
          pointer.applied = true;
        }
        return removed;
      }

      for (const particle of particlesRef.current) {
        const screen = transform(particle, w, h);
        const dx = screen.x - px, dy = screen.y - py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radiusNow) continue;
        affected++;
        const falloff = (1 - dist / radiusNow) ** 2.45 * strengthNow;
        const nx = dx / (dist || 1), ny = dy / (dist || 1);

        if (toolNow === "magnet" || toolNow === "pinch") {
          const amount = toolNow === "pinch" ? .0065 : .0042;
          particle.vx -= nx * falloff * amount;
          particle.vy -= ny * falloff * amount;
          if (toolNow === "pinch") particle.vz -= particle.z * falloff * .0025;
        } else if (toolNow === "push") {
          particle.vx += nx * falloff * .0075;
          particle.vy += ny * falloff * .0075;
          particle.vz += (Math.random() - .4) * falloff * .0035;
        } else if (toolNow === "vortex") {
          particle.vx += -ny * falloff * .0068;
          particle.vy += nx * falloff * .0068;
          particle.vz += Math.sin(dist * .075 + particle.seed) * falloff * .0032;
        } else if (toolNow === "turbulence") {
          particle.vx += Math.sin(particle.seed + particle.y * 9) * falloff * .0058;
          particle.vy += Math.cos(particle.seed * .7 + particle.x * 8) * falloff * .0058;
          particle.vz += Math.sin(particle.seed * 1.3 + particle.z * 7) * falloff * .0045;
        } else if (toolNow === "wind") {
          const windX = Math.abs(pointer.dx) > .2 ? pointer.dx : 2.5;
          particle.vx += windX * falloff * .00085;
          particle.vy += pointer.dy * falloff * .00085;
        } else if (toolNow === "gravity") {
          particle.vy += falloff * .006;
        } else if (toolNow === "heat") {
          particle.heat = Math.min(1, particle.heat + falloff * .038);
          particle.vy -= falloff * .0018;
          particle.vx += (Math.random() - .5) * falloff * .0018;
        } else if (toolNow === "freeze") {
          particle.frozen = Math.min(1, particle.frozen + falloff * .065);
          particle.vx *= .84; particle.vy *= .84; particle.vz *= .84;
        } else if (toolNow === "paint") {
          particle.hue = 278 + falloff * 58;
        }
      }
      if (affected > 0) pointer.applied = true;
      return affected;
    };
    applyBrushRef.current = applyBrush;

    const drawGrid = (w: number, h: number) => {
      if (!gridVisibleRef.current) return;
      const camera = cameraRef.current;
      ctx.save();
      ctx.globalAlpha = .17;
      ctx.strokeStyle = "#29403b";
      ctx.lineWidth = 1;
      const horizon = h * .66 + camera.panY;
      for (let i = -8; i <= 8; i++) {
        const spacing = 34 * camera.zoom;
        ctx.beginPath();
        ctx.moveTo(w * .5 + camera.panX + i * spacing * .28, horizon - 18);
        ctx.lineTo(w * .5 + camera.panX + i * spacing, h);
        ctx.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const y = horizon + (1 - .72 ** (i + 1)) * (h - horizon);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    };

    const draw = (now: number) => {
      const box = canvas.getBoundingClientRect();
      const w = box.width, h = box.height;
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;

      const target = particleTargetRef.current;
      if (particlesRef.current.length < target) {
        const add = Math.min(90, target - particlesRef.current.length);
        for (let i = 0; i < add; i++) particlesRef.current.push(makeParticle());
      } else if (particlesRef.current.length > target) {
        particlesRef.current.length = Math.max(target, particlesRef.current.length - 90);
      }

      ctx.fillStyle = "#040709";
      ctx.fillRect(0, 0, w, h);
      const atmosphere = ctx.createRadialGradient(w * .5, h * .46, 0, w * .5, h * .46, Math.min(w, h) * .65);
      atmosphere.addColorStop(0, `rgba(24,102,91,${.11 + hazeRef.current * .13})`);
      atmosphere.addColorStop(.42, `rgba(10,46,48,${.05 + hazeRef.current * .09})`);
      atmosphere.addColorStop(1, "rgba(2,4,6,0)");
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, w, h);
      drawGrid(w, h);

      const pointer = pointerRef.current;
      const projected: { particle: Particle; sx: number; sy: number; z: number; size: number; alpha: number }[] = [];
      for (const particle of particlesRef.current) {
        const damping = .983 - particle.frozen * .065;
        particle.vx *= damping; particle.vy *= damping; particle.vz *= damping;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.z += particle.vz * dt;
        const r = Math.sqrt(particle.x ** 2 + particle.y ** 2 + particle.z ** 2);
        if (r > 1.72) {
          particle.vx -= particle.x * .00085 * r;
          particle.vy -= particle.y * .00085 * r;
          particle.vz -= particle.z * .00085 * r;
        }
        particle.heat *= .9991;
        particle.frozen *= .99986;
        const screen = transform(particle, w, h);
        const depthFade = clamp(1.05 - (screen.z + 1.2) * .18, .2, 1);
        projected.push({
          particle,
          sx: screen.x,
          sy: screen.y,
          z: screen.z,
          size: clamp(particle.size * (1.34 - screen.z * .34) * cameraRef.current.zoom, .35, 4.4),
          alpha: depthFade * particle.life,
        });
      }
      projected.sort((a, b) => b.z - a.z);

      if (solidifyRef.current && meshRef.current?.faces.length) {
        const mesh = meshRef.current;
        const meshProjected = mesh.vertices.map((vertex) => transform(vertex, w, h));
        const previewStride = Math.max(1, Math.ceil(mesh.faces.length / 9000));
        const triangles: {
          a: number; b: number; c: number; z: number; light: number;
        }[] = [];
        for (let index = 0; index < mesh.faces.length; index += previewStride) {
          const [a, b, c] = mesh.faces[index];
          const va = mesh.vertices[a], vb = mesh.vertices[b], vc = mesh.vertices[c];
          const abx = vb.x - va.x, aby = vb.y - va.y, abz = vb.z - va.z;
          const acx = vc.x - va.x, acy = vc.y - va.y, acz = vc.z - va.z;
          const nx = aby * acz - abz * acy;
          const ny = abz * acx - abx * acz;
          const nz = abx * acy - aby * acx;
          const magnitude = Math.sqrt(nx ** 2 + ny ** 2 + nz ** 2) || 1;
          const light = clamp(.22 + Math.abs((nx * -.34 + ny * -.58 + nz * .74) / magnitude) * .78, .22, 1);
          triangles.push({
            a, b, c,
            z: (meshProjected[a].z + meshProjected[b].z + meshProjected[c].z) / 3,
            light,
          });
        }
        triangles.sort((a, b) => b.z - a.z);
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.lineJoin = "round";
        for (const triangle of triangles) {
          const a = meshProjected[triangle.a];
          const b = meshProjected[triangle.b];
          const c = meshProjected[triangle.c];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.closePath();
          ctx.fillStyle = `hsla(${158 + triangle.light * 10},55%,${9 + triangle.light * 19}%,.82)`;
          ctx.fill();
          ctx.strokeStyle = `rgba(112,246,194,${.07 + triangle.light * .13})`;
          ctx.lineWidth = .55;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (hazeRef.current > .02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < projected.length; i += 9) {
          const item = projected[i];
          const hue = item.particle.heat > .08 ? 38 : item.particle.hue;
          ctx.beginPath();
          ctx.fillStyle = `hsla(${hue},75%,58%,${.014 + hazeRef.current * .032})`;
          ctx.arc(item.sx, item.sy, item.size * (4.2 + hazeRef.current * 3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const item of projected) {
        const { particle, sx, sy, size, alpha } = item;
        const displayAlpha = solidifyRef.current ? alpha * .22 : alpha;
        const hue = particle.heat > .08 ? 27 + particle.heat * 34 : particle.hue;
        const speed = Math.sqrt(particle.vx ** 2 + particle.vy ** 2) * 330;
        if (speed > .7 && size > .75) {
          ctx.beginPath();
          ctx.strokeStyle = `hsla(${hue},90%,67%,${clamp(displayAlpha * .18, .015, .24)})`;
          ctx.lineWidth = Math.max(.35, size * .45);
          ctx.moveTo(sx - particle.vx * 240, sy - particle.vy * 240);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.fillStyle = `hsla(${hue},${particle.heat > .08 ? 100 : 82}%,${particle.heat > .08 ? 67 : 64}%,${clamp(displayAlpha * .72, .025, .82)})`;
        ctx.arc(sx, sy, size + particle.heat * 1.7, 0, Math.PI * 2);
        ctx.fill();
        if (size > 1.4) {
          ctx.fillStyle = `rgba(226,255,246,${clamp(displayAlpha * .26, .012, .28)})`;
          ctx.fillRect(sx - .35, sy - .35, .7, .7);
        }
      }
      ctx.restore();

      const fog = ctx.createLinearGradient(0, h * .36, 0, h);
      fog.addColorStop(0, "rgba(4,8,10,0)");
      fog.addColorStop(.72, `rgba(7,22,23,${hazeRef.current * .025})`);
      fog.addColorStop(1, `rgba(7,22,23,${hazeRef.current * .12})`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, w, h);

      if (pointer.inside && pointer.mode !== "orbit" && pointer.mode !== "pan") {
        ctx.beginPath();
        ctx.strokeStyle = pointer.down ? "rgba(190,255,229,.96)" : "rgba(142,243,204,.58)";
        ctx.lineWidth = pointer.down ? 1.3 : 1;
        ctx.setLineDash(pointer.down ? [] : [3, 6]);
        ctx.arc(pointer.x, pointer.y, radiusRef.current, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.fillStyle = "#d5ffef";
        ctx.arc(pointer.x, pointer.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      frames++;
      if (now - fpsStarted > 750) {
        setFps(Math.round(frames * 1000 / (now - fpsStarted)));
        frames = 0;
        fpsStarted = now;
      }
      if (now - countReportedAt > 500) {
        setDisplayedCount(particlesRef.current.length);
        countReportedAt = now;
      }
      animation = requestAnimationFrame(draw);
    };
    animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      observer.disconnect();
      applyBrushRef.current = () => 0;
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    if (eventIndex >= events.length) {
      const stopTimer = window.setTimeout(() => setIsPlaying(false), 0);
      return () => clearTimeout(stopTimer);
    }
    const timer = window.setTimeout(() => {
      setEventIndex((value) => Math.min(events.length, value + 1));
      setSelectedEvent(events[Math.min(eventIndex, events.length - 1)]?.id ?? 1);
    }, 620);
    return () => clearTimeout(timer);
  }, [isPlaying, eventIndex, events]);

  const updateCameraReadout = () => {
    const camera = cameraRef.current;
    setCameraReadout({
      zoom: Math.round(camera.zoom * 100),
      yaw: Math.round(camera.yaw * 180 / Math.PI),
      pitch: Math.round(camera.pitch * 180 / Math.PI),
    });
  };

  const endPointer = () => {
    const pointer = pointerRef.current;
    if (!pointer.down) return;
    const wasSculpting = pointer.mode === "sculpt" && pointer.applied;
    pointer.down = false;
    pointer.mode = "idle";
    if (!wasSculpting) return;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return;
    const elapsed = (Date.now() - (startedAtRef.current ?? Date.now())) / 1000;
    const next: Stroke = {
      id: eventsRef.current.length + 1,
      tool: toolRef.current,
      x: pointer.x / box.width,
      y: pointer.y / box.height,
      radius: radiusRef.current,
      strength: strengthRef.current,
      at: `${formatTime(elapsed)}.${Math.floor((elapsed % 1) * 10)}`,
      duration: `${84 + Math.floor(Math.random() * 96)}ms`,
      particles: toolRef.current === "grow"
        ? Math.min(9999, displayedCount)
        : 720 + Math.floor(Math.random() * 2600),
    };
    setEvents((current) => [...current.slice(0, eventIndexRef.current), next]);
    setEventIndex(eventIndexRef.current + 1);
    setSelectedEvent(next.id);
    setStatus("Committing…");
    setBrushPulse(true);
    window.setTimeout(() => setStatus("Synced"), 620);
    window.setTimeout(() => setBrushPulse(false), 360);
    if (solidifyRef.current) window.setTimeout(() => rebuildMeshRef.current(), 90);
  };

  const selected = events.find((event) => event.id === selectedEvent) ?? events[events.length - 1];
  const activeLabel = TOOLS.find((item) => item.id === tool)?.label ?? "Magnet";
  const meshQuality = meshResolution >= 88 ? "Ultra" : meshResolution >= 56 ? "High" : meshResolution >= 36 ? "Studio" : "Draft";
  const meshReady = solidify && !meshing && meshStats.faces > 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <span>DUSTFORGE</span>
          <span className="alpha">LAB</span>
        </div>
        <div className="document-name">
          <strong>Untitled volume</strong>
          <span className="saved">Saved now</span>
        </div>
        <div className="top-actions">
          <button className="icon-button" aria-label="Undo" disabled={eventIndex === 0} onClick={() => setEventIndex((v) => Math.max(0, v - 1))}>↶</button>
          <button className="icon-button" aria-label="Redo" disabled={eventIndex === events.length} onClick={() => setEventIndex((v) => Math.min(events.length, v + 1))}>↷</button>
          <span className={`sync-state ${status !== "Synced" ? "syncing" : ""}`}><i /> {status}</span>
          <button
            className={`mesh-toggle ${solidify ? "active" : ""}`}
            aria-pressed={solidify}
            onClick={() => setSolidify((value) => !value)}
          >
            <span aria-hidden="true">◇</span> SOLIDIFY
          </button>
          <button className="share-button">Share <span>⌁</span></button>
        </div>
      </header>

      <section className={`workspace ${workflowOpen ? "" : "inspector-closed"}`}>
        <aside className="tool-rail" aria-label="Sculpting tools">
          <div className="rail-head"><span>FIELD TOOLS</span><kbd>[ ] size</kbd></div>
          <div className="tool-grid">
            {TOOLS.map((item) => (
              <button
                key={item.id}
                className={`tool-button tone-${item.tone} ${tool === item.id ? "active" : ""}`}
                onClick={() => chooseTool(item.id)}
                aria-label={`${item.label} tool (${item.key})`}
                title={`${item.label} · ${item.key}`}
              >
                <span className="tool-glyph">{item.glyph}</span>
                <span>{item.label}</span>
                <kbd>{item.key}</kbd>
              </button>
            ))}
          </div>
          <div className="rail-section">
            <div className="rail-head"><span>BRUSH</span><b>{radius}px</b></div>
            <label className="rail-control">
              <span>Radius</span>
              <input aria-label="Brush size" type="range" min="36" max="260" value={radius} onChange={(e) => setRadius(+e.target.value)} />
            </label>
            <label className="rail-control">
              <span>Force</span><b>{strength}%</b>
              <input aria-label="Brush strength" type="range" min="1" max="100" value={strength} onChange={(e) => setStrength(+e.target.value)} />
            </label>
            <label className="rail-control">
              <span>Haze</span><b>{haze}%</b>
              <input aria-label="Depth haze" type="range" min="0" max="100" value={haze} onChange={(e) => setHaze(+e.target.value)} />
            </label>
          </div>
          <div className="rail-section particle-control">
            <div className="rail-head"><span>POINTS</span><b>{displayedCount.toLocaleString()}</b></div>
            <div className="point-stepper">
              <button aria-label="Remove 500 particles" onClick={() => setPointTarget(particleTarget - 500)}>−500</button>
              <button aria-label="Add 500 particles" onClick={() => setPointTarget(particleTarget + 500)}>+500</button>
            </div>
            <input
              aria-label="Particle count"
              type="range"
              min={MIN_PARTICLES}
              max={MAX_PARTICLES}
              step="100"
              value={particleTarget}
              onChange={(e) => setPointTarget(+e.target.value)}
            />
          </div>
        </aside>

        <div className="viewport" ref={wrapRef}>
          <canvas
            ref={canvasRef}
            aria-label="Interactive volumetric particle sculpture"
            data-testid="particle-canvas"
            onContextMenu={(event) => event.preventDefault()}
            onWheel={(event) => {
              event.preventDefault();
              const camera = cameraRef.current;
              camera.zoom = clamp(camera.zoom * Math.exp(-event.deltaY * .0012), .42, 2.8);
              updateCameraReadout();
            }}
            onPointerEnter={() => { pointerRef.current.inside = true; }}
            onPointerLeave={() => { pointerRef.current.inside = false; endPointer(); }}
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const pointer = pointerRef.current;
              const x = event.clientX - box.left;
              const y = event.clientY - box.top;
              pointer.dx = x - pointer.x;
              pointer.dy = y - pointer.y;
              pointer.lastX = pointer.x;
              pointer.lastY = pointer.y;
              pointer.x = x;
              pointer.y = y;
              if (!pointer.down) return;
              const camera = cameraRef.current;
              if (pointer.mode === "orbit") {
                camera.yaw += pointer.dx * .008;
                camera.pitch = clamp(camera.pitch + pointer.dy * .008, -1.45, 1.45);
                updateCameraReadout();
              } else if (pointer.mode === "pan") {
                camera.panX += pointer.dx;
                camera.panY += pointer.dy;
                updateCameraReadout();
              } else if (pointer.mode === "sculpt" && performance.now() - lastApplyRef.current > 12) {
                applyBrushRef.current(x, y);
                lastApplyRef.current = performance.now();
              }
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              const box = event.currentTarget.getBoundingClientRect();
              const orbit = event.button === 2 || (event.button === 0 && event.altKey);
              const pan = event.button === 1 || (event.button === 0 && event.shiftKey);
              const x = event.clientX - box.left;
              const y = event.clientY - box.top;
              pointerRef.current = {
                x, y, lastX: x, lastY: y, dx: 0, dy: 0,
                down: true, inside: true,
                mode: orbit ? "orbit" : pan ? "pan" : "sculpt",
                applied: false,
              };
              if (!orbit && !pan) {
                applyBrushRef.current(x, y);
                lastApplyRef.current = performance.now();
              }
            }}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
          />
          <div className="view-top">
            <div className={`view-pill ${solidify ? "solid" : ""}`}><span>●</span> {solidify ? "SOLID MESH" : "LIVE"}</div>
            <div className="view-stats">
              <span>{fps} FPS</span>
              <span>{solidify ? `${meshStats.faces.toLocaleString()} POLYGONS` : `${displayedCount.toLocaleString()} GPU POINTS`}</span>
              <span>{cameraReadout.zoom}% ZOOM</span>
            </div>
          </div>
          <section className="mesh-panel" aria-label="Solid mesh controls" hidden={!solidify}>
            <div className="mesh-panel-head">
              <div>
                <span>SOLID SURFACE</span>
                <strong>{meshing ? "Building mesh…" : meshReady ? "Watertight mesh ready" : "Preparing surface…"}</strong>
              </div>
              <i className={meshing ? "working" : "ready"} aria-hidden="true" />
            </div>
            <label className="mesh-control">
              <span>Polygon density</span>
              <b>{meshQuality} · {meshResolution}</b>
              <input
                aria-label="Mesh polygon density"
                type="range"
                min="24"
                max="112"
                step="8"
                value={meshResolution}
                onChange={(event) => setMeshResolution(+event.target.value)}
              />
            </label>
            <label className="mesh-control">
              <span>Smoothing</span>
              <b>{smoothLevel === 0 ? "Off" : `${smoothLevel} passes`}</b>
              <input
                aria-label="Mesh smoothing passes"
                type="range"
                min="0"
                max="8"
                step="1"
                value={smoothLevel}
                onChange={(event) => setSmoothLevel(+event.target.value)}
              />
            </label>
            <div className="mesh-metrics">
              <span><b>{meshStats.vertices.toLocaleString()}</b> vertices</span>
              <span><b>{meshStats.faces.toLocaleString()}</b> triangles</span>
              <span><b>50</b> mm scale</span>
            </div>
            <div className="mesh-actions">
              <button onClick={rebuildSolid} disabled={meshing}>↻ REMESH</button>
              <button onClick={() => exportMesh("obj")} disabled={!meshReady}>OBJ</button>
              <button onClick={() => exportMesh("stl")} disabled={!meshReady}>STL</button>
            </div>
          </section>
          <div className="active-brush">
            <span className={brushPulse ? "pulse" : ""}>{activeLabel}</span>
            <small>left-drag sculpt</small>
          </div>
          <div className="camera-readout">
            <span>YAW {cameraReadout.yaw}°</span>
            <span>PITCH {cameraReadout.pitch}°</span>
          </div>
          <div className="axis" aria-hidden="true"><span className="axis-y">Y</span><span className="axis-z">Z</span><span className="axis-x">X</span><i /></div>
          <div className="view-controls">
            <button aria-label="Reset camera" title="Reset camera · 0" onClick={resetCamera}>⊙</button>
            <button className={gridVisible ? "active" : ""} aria-label="Toggle grid" title="Toggle grid" onClick={() => setGridVisible((value) => !value)}>⌗</button>
            <button aria-label="Zoom in" title="Zoom in" onClick={() => {
              cameraRef.current.zoom = clamp(cameraRef.current.zoom * 1.18, .42, 2.8);
              updateCameraReadout();
            }}>＋</button>
            <button aria-label="Zoom out" title="Zoom out" onClick={() => {
              cameraRef.current.zoom = clamp(cameraRef.current.zoom / 1.18, .42, 2.8);
              updateCameraReadout();
            }}>−</button>
          </div>
          <div className="viewport-hint">
            <span><b>LEFT</b> sculpt</span>
            <span><b>RIGHT / ALT+LEFT</b> orbit</span>
            <span><b>MIDDLE / SHIFT+LEFT</b> pan</span>
            <span><b>WHEEL</b> zoom</span>
          </div>
        </div>

        <aside className={`inspector ${workflowOpen ? "" : "collapsed"}`}>
          {workflowOpen ? (
            <>
              <div className="inspector-tabs">
                <button className="active">WORKFLOW</button>
                <button>DETAILS</button>
                <button className="collapse" aria-label="Collapse inspector" onClick={() => setWorkflowOpen(false)}>›</button>
              </div>
              <div className="workflow-head">
                <div><span className="eyebrow">ROOT WORKFLOW</span><strong>SculptureWorkflow</strong></div>
                <span className="running"><i /> LIVE</span>
              </div>
              <div className="workflow-meta">
                <span>Run</span><code>df_8f31a2…cc7</code>
                <span>Queue</span><b>dustforge-live</b>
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
                      <span className={`event-icon event-${event.tool}`}>{TOOLS.find((item) => item.id === event.tool)?.glyph}</span>
                      <span className="event-copy">
                        <strong>{TOOLS.find((item) => item.id === event.tool)?.label} stroke</strong>
                        <small>{event.particles.toLocaleString()} pts · {event.duration}</small>
                      </span>
                      <time>{event.at}</time>
                    </button>
                  );
                })}
              </div>
              {selected && (
                <div className="selected-detail">
                  <div className="section-heading"><span>ACTIVITY</span><b>HEALTHY</b></div>
                  <div className="activity-row"><span>Read region</span><i className="done" /><b>{Math.round(+selected.duration.replace("ms", "") * .18)}ms</b></div>
                  <div className="activity-row"><span>Chunk workers</span><i className="done wide" /><b>8 / 8</b></div>
                  <div className="activity-row"><span>Merge + stream</span><i className="active" /><b>24ms</b></div>
                </div>
              )}
              <div className="worker-strip"><span><i /> 8 workers healthy</span><span>p95 42ms</span></div>
            </>
          ) : (
            <button className="expand-inspector" aria-label="Expand workflow inspector" onClick={() => setWorkflowOpen(true)}>‹</button>
          )}
        </aside>
      </section>

      <footer className="timeline">
        <button className="play-button" aria-label={isPlaying ? "Pause history replay" : "Replay history"} onClick={() => {
          if (eventIndex >= events.length) setEventIndex(0);
          setIsPlaying((value) => !value);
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
            onChange={(event) => { setEventIndex(+event.target.value); setIsPlaying(false); }}
          />
          <div className="ticks">{events.map((event, index) => <i key={event.id} className={index < eventIndex ? "past" : ""} style={{ left: `${((index + 1) / Math.max(events.length, 1)) * 100}%` }} />)}</div>
        </div>
        <div className="history-actions">
          <button onClick={() => { setEventIndex(0); setIsPlaying(false); }}>↤ <span>Origin</span></button>
          <button onClick={() => setEventIndex(events.length)}><span>Now</span> ↦</button>
          <div className="durable-badge"><i /> DURABLE<span>Every gesture recorded</span></div>
        </div>
      </footer>
    </main>
  );
}
