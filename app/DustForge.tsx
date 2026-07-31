"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  buildParticleBurstMesh,
  buildSolidMesh,
  meshToObj,
  meshToStl,
  type SolidMesh,
} from "./mesh";

type Tool =
  | "magnet" | "push" | "pinch" | "vortex" | "turbulence" | "wind" | "hose"
  | "gravity" | "heat" | "freeze" | "paint" | "grow" | "erase";
type PointerMode = "idle" | "sculpt" | "orbit" | "pan" | "moveEmitter";
type FlowMode = "constant" | "pulse" | "turbulent";
type ColorMode = "material" | "velocity" | "force";
type RenderMode = "points" | "glow" | "vectors";
type SolidStyle = "goo" | "burst";
type EmitterKind = "attractor" | "repulsor" | "speaker" | "directionalSpeaker";
type SpeakerForceMode = "push" | "pull" | "wave" | "vortex";
type GlobalFieldMode = "attractor" | "repulsor" | "spinner" | "galaxy";
type ParticleGeneration = 0 | 1 | 2 | 3;
type FieldEmitter = {
  id: number;
  kind: EmitterKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
  frequency: number;
  speakerMode: SpeakerForceMode;
  directionX: number;
  directionY: number;
  directionZ: number;
};
type Particle = {
  x: number; y: number; z: number;
  previousX: number; previousY: number; previousZ: number;
  vx: number; vy: number; vz: number;
  hue: number; heat: number; frozen: number; seed: number; size: number; life: number;
  forceHue: number; forceMix: number;
  soundHue: number; soundMix: number;
  resonance: number;
  generation: ParticleGeneration;
  bornAt: number;
  lifetime: number;
  collisionReadyAt: number;
  spawnedChildren: boolean;
};
type Stroke = {
  id: number; tool: Tool; x: number; y: number; radius: number;
  strength: number; at: string; duration: string; particles: number;
};
type Camera = { yaw: number; pitch: number; zoom: number; panX: number; panY: number };

const MIN_PARTICLES = 800;
const MAX_PARTICLES = 10000;
const MAX_COLLISION_PARTICLES = 1200;
const COLLISION_CELL_SIZE = .055;
const DEFAULT_MESH_RESOLUTION = 48;
const FORCE_HUES: Record<Tool, number> = {
  magnet: 158,
  push: 28,
  pinch: 316,
  vortex: 188,
  turbulence: 276,
  wind: 202,
  hose: 194,
  gravity: 224,
  heat: 32,
  freeze: 198,
  paint: 302,
  grow: 102,
  erase: 352,
};
const FLOW_MODES: { id: FlowMode; label: string }[] = [
  { id: "constant", label: "Steady" },
  { id: "pulse", label: "Pulse" },
  { id: "turbulent", label: "Turb" },
];
const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: "material", label: "Base" },
  { id: "velocity", label: "Speed" },
  { id: "force", label: "Force" },
];
const RENDER_MODES: { id: RenderMode; label: string }[] = [
  { id: "points", label: "Points" },
  { id: "glow", label: "Glow" },
  { id: "vectors", label: "Vector" },
];
const EMITTER_OPTIONS: { id: EmitterKind; label: string; glyph: string }[] = [
  { id: "attractor", label: "Gravity", glyph: "●" },
  { id: "repulsor", label: "Repel", glyph: "⊕" },
  { id: "speaker", label: "Speaker", glyph: "◖" },
  { id: "directionalSpeaker", label: "Cannon", glyph: ">>" },
];
const EMITTER_HUES: Record<EmitterKind, number> = {
  attractor: 158,
  repulsor: 28,
  speaker: 276,
  directionalSpeaker: 202,
};
const SPEAKER_FORCE_MODES: { id: SpeakerForceMode; label: string }[] = [
  { id: "push", label: "Push" },
  { id: "pull", label: "Pull" },
  { id: "wave", label: "Wave" },
  { id: "vortex", label: "Vortex" },
];
const GLOBAL_FIELD_OPTIONS: { id: GlobalFieldMode; label: string }[] = [
  { id: "attractor", label: "Attract" },
  { id: "repulsor", label: "Repel" },
  { id: "spinner", label: "Spin" },
  { id: "galaxy", label: "Galaxy" },
];

const TOOLS: { id: Tool; glyph: string; label: string; key: string; tone: string }[] = [
  { id: "magnet", glyph: "⌁", label: "Magnet", key: "M", tone: "mint" },
  { id: "push", glyph: "↗", label: "Repel", key: "P", tone: "mint" },
  { id: "pinch", glyph: "><", label: "Pinch", key: "I", tone: "mint" },
  { id: "vortex", glyph: "◉", label: "Vortex", key: "V", tone: "cyan" },
  { id: "turbulence", glyph: "≈", label: "Noise", key: "T", tone: "cyan" },
  { id: "wind", glyph: "≋", label: "Wind", key: "W", tone: "cyan" },
  { id: "hose", glyph: ">>", label: "Air hose", key: "B", tone: "cyan" },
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
  const x = (origin?.x ?? 0) + Math.sin(phi) * Math.cos(theta) * shell * warp;
  const y = (origin?.y ?? 0) + Math.cos(phi) * shell * (1.02 + Math.sin(theta * 2) * .13);
  const z = (origin?.z ?? 0) + Math.sin(phi) * Math.sin(theta) * shell * warp;
  return {
    x, y, z,
    previousX: x, previousY: y, previousZ: z,
    vx: (Math.random() - .5) * .0018,
    vy: (Math.random() - .5) * .0018,
    vz: (Math.random() - .5) * .0018,
    hue: 168 + Math.random() * 62,
    heat: Math.random() * .07,
    frozen: 0,
    seed: Math.random() * 1000,
    size: .45 + Math.random() * 1.25,
    life: .75 + Math.random() * .25,
    forceHue: FORCE_HUES.wind,
    forceMix: 0,
    soundHue: 220,
    soundMix: 0,
    resonance: Math.random(),
    generation: 0,
    bornAt: 0,
    lifetime: Number.POSITIVE_INFINITY,
    collisionReadyAt: 0,
    spawnedChildren: false,
  };
}

function makeParticles(count: number) {
  return Array.from({ length: count }, () => makeParticle());
}

function makeCollisionParticle(
  origin: { x: number; y: number; z: number },
  inheritedVelocity: { x: number; y: number; z: number },
  generation: Exclude<ParticleGeneration, 0>,
  now: number,
  index: number,
): Particle {
  const angle = index / 4 * Math.PI * 2 + Math.random() * .32;
  const vertical = (index % 2 === 0 ? 1 : -1) * (.42 + Math.random() * .28);
  const outward = .0095 * (1 - generation * .16);
  const x = origin.x + Math.cos(angle) * .006;
  const y = origin.y + vertical * .004;
  const z = origin.z + Math.sin(angle) * .006;
  const lifetime = generation === 1 ? 1150 : generation === 2 ? 720 : 430;
  return {
    x,
    y,
    z,
    previousX: x,
    previousY: y,
    previousZ: z,
    vx: inheritedVelocity.x * .36 + Math.cos(angle) * outward,
    vy: inheritedVelocity.y * .36 + vertical * outward,
    vz: inheritedVelocity.z * .36 + Math.sin(angle) * outward,
    hue: 36 + generation * 24,
    heat: .72 - generation * .12,
    frozen: 0,
    seed: Math.random() * 1000,
    size: (generation === 1 ? .42 : generation === 2 ? .28 : .18) * (.8 + Math.random() * .4),
    life: 1,
    forceHue: 35 + generation * 28,
    forceMix: 1,
    soundHue: 35 + generation * 28,
    soundMix: 0,
    resonance: Math.random(),
    generation,
    bornAt: now,
    lifetime,
    collisionReadyAt: now + 105 + generation * 35,
    spawnedChildren: false,
  };
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function flowMultiplier(mode: FlowMode, now: number, seed = 0) {
  if (mode === "pulse") return .28 + (.5 + Math.sin(now * .012) * .5) * .72;
  if (mode === "turbulent") {
    return .62 + Math.sin(now * .018 + seed * .11) * .22 + Math.sin(now * .007 + seed) * .16;
  }
  return 1;
}

function projectPoint(
  point: { x: number; y: number; z: number },
  camera: Camera,
  width: number,
  height: number,
) {
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const x1 = point.x * cy - point.z * sy;
  const z1 = point.x * sy + point.z * cy;
  const y2 = point.y * cp - z1 * sp;
  const z2 = point.y * sp + z1 * cp;
  const scale = Math.min(width, height) * .36 * camera.zoom;
  const depth = 3.05 + z2;
  return {
    x: width * .5 + camera.panX + (x1 / depth) * scale * 2.55,
    y: height * .47 + camera.panY + (y2 / depth) * scale * 2.55,
    z: z2,
    depth,
    scale,
  };
}

function screenPointToWorld(
  screenX: number,
  screenY: number,
  viewZ: number,
  camera: Camera,
  width: number,
  height: number,
) {
  const scale = Math.min(width, height) * .36 * camera.zoom;
  const depth = 3.05 + viewZ;
  const x1 = (screenX - width * .5 - camera.panX) / (scale * 2.55) * depth;
  const y2 = (screenY - height * .47 - camera.panY) / (scale * 2.55) * depth;
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const y = y2 * cp + viewZ * sp;
  const z1 = -y2 * sp + viewZ * cp;
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  return {
    x: x1 * cy + z1 * sy,
    y,
    z: -x1 * sy + z1 * cy,
  };
}

function speakerFrequencyLabel(value: number) {
  const hertz = Math.round(20 * 1000 ** value);
  return hertz >= 1000 ? `${(hertz / 1000).toFixed(hertz >= 10000 ? 0 : 1)}kHz` : `${hertz}Hz`;
}

export default function DustForge() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const collisionParticlesRef = useRef<Particle[]>([]);
  const particleTargetRef = useRef(4600);
  const cameraRef = useRef<Camera>({ yaw: -.38, pitch: -.08, zoom: 1, panX: 0, panY: 0 });
  const cameraOrbitRef = useRef(0);
  const collisionsEnabledRef = useRef(true);
  const collisionBurstCountRef = useRef(0);
  const pointerRef = useRef({
    x: 0, y: 0, lastX: 0, lastY: 0, dx: 0, dy: 0,
    down: false, inside: false, mode: "idle" as PointerMode, applied: false,
  });
  const toolRef = useRef<Tool>("magnet");
  const radiusRef = useRef(112);
  const strengthRef = useRef(.34);
  const hazeRef = useRef(.56);
  const flowModeRef = useRef<FlowMode>("constant");
  const colorModeRef = useRef<ColorMode>("velocity");
  const renderModeRef = useRef<RenderMode>("points");
  const trailsEnabledRef = useRef(true);
  const trailIntensityRef = useRef(.55);
  const trailLengthRef = useRef(.6);
  const audioReactiveRef = useRef(true);
  const audioSensitivityRef = useRef(.75);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const audioSpectrumRef = useRef(new Uint8Array(128));
  const audioUrlRef = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const emitterToolRef = useRef<EmitterKind | null>(null);
  const fieldEmittersRef = useRef<FieldEmitter[]>([]);
  const selectedEmitterIdRef = useRef<number | null>(null);
  const moveEmitterViewZRef = useRef(0);
  const moveEmitterOffsetRef = useRef({ x: 0, y: 0, z: 0 });
  const nextEmitterIdRef = useRef(1);
  const placementDepthRef = useRef(0);
  const speakerBandRef = useRef(.38);
  const fieldMarkersVisibleRef = useRef(true);
  const gravityGainRef = useRef(.7);
  const repulsionGainRef = useRef(.7);
  const speakerGainRef = useRef(.8);
  const fieldSofteningRef = useRef(.45);
  const globalFieldModesRef = useRef<GlobalFieldMode[]>([]);
  const globalFieldStrengthRef = useRef(.65);
  const clusterRadiusRef = useRef(.6);
  const criticalMassRef = useRef(.7);
  const criticalMassEnabledRef = useRef(true);
  const explosionStrengthRef = useRef(.8);
  const lastExplosionRef = useRef(-10000);
  const explosionVisualRef = useRef(0);
  const lastClusterReadoutRef = useRef(0);
  const hoseDirectionRef = useRef({ x: 1, y: 0 });
  const gridVisibleRef = useRef(true);
  const solidifyRef = useRef(false);
  const solidStyleRef = useRef<SolidStyle>("goo");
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
  const [flowMode, setFlowMode] = useState<FlowMode>("constant");
  const [colorMode, setColorMode] = useState<ColorMode>("velocity");
  const [renderMode, setRenderMode] = useState<RenderMode>("points");
  const [trailsEnabled, setTrailsEnabled] = useState(true);
  const [trailIntensity, setTrailIntensity] = useState(55);
  const [trailLength, setTrailLength] = useState(60);
  const [musicName, setMusicName] = useState("");
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioReactive, setAudioReactive] = useState(true);
  const [audioSensitivity, setAudioSensitivity] = useState(75);
  const [soundLevel, setSoundLevel] = useState(0);
  const [recording, setRecording] = useState(false);
  const [mediaMessage, setMediaMessage] = useState("Load music to activate sound forces");
  const [emitterTool, setEmitterTool] = useState<EmitterKind | null>(null);
  const [fieldEmitters, setFieldEmitters] = useState<FieldEmitter[]>([]);
  const [selectedEmitterId, setSelectedEmitterId] = useState<number | null>(null);
  const [placementDepth, setPlacementDepth] = useState(0);
  const [speakerBand, setSpeakerBand] = useState(38);
  const [fieldMarkersVisible, setFieldMarkersVisible] = useState(true);
  const [gravityGain, setGravityGain] = useState(70);
  const [repulsionGain, setRepulsionGain] = useState(70);
  const [speakerGain, setSpeakerGain] = useState(80);
  const [fieldSoftening, setFieldSoftening] = useState(45);
  const [globalFieldModes, setGlobalFieldModes] = useState<GlobalFieldMode[]>([]);
  const [globalFieldStrength, setGlobalFieldStrength] = useState(65);
  const [clusterRadius, setClusterRadius] = useState(60);
  const [criticalMass, setCriticalMass] = useState(70);
  const [criticalMassEnabled, setCriticalMassEnabled] = useState(true);
  const [explosionStrength, setExplosionStrength] = useState(80);
  const [clusterLoad, setClusterLoad] = useState(0);
  const [explosionCount, setExplosionCount] = useState(0);
  const [particleTarget, setParticleTarget] = useState(4600);
  const [displayedCount, setDisplayedCount] = useState(4600);
  const [collisionParticleCount, setCollisionParticleCount] = useState(0);
  const [collisionBurstCount, setCollisionBurstCount] = useState(0);
  const [collisionsEnabled, setCollisionsEnabled] = useState(true);
  const [events, setEvents] = useState<Stroke[]>(INITIAL_EVENTS);
  const [eventIndex, setEventIndex] = useState(INITIAL_EVENTS.length);
  const [selectedEvent, setSelectedEvent] = useState(3);
  const [isPlaying, setIsPlaying] = useState(false);
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [fps, setFps] = useState(60);
  const [status, setStatus] = useState("Synced");
  const [brushPulse, setBrushPulse] = useState(false);
  const [cameraReadout, setCameraReadout] = useState({
    zoom: 100,
    yaw: -22,
    pitch: -5,
    panX: 0,
    panY: 0,
  });
  const [cameraOrbit, setCameraOrbit] = useState(0);
  const [gridVisible, setGridVisible] = useState(true);
  const [solidify, setSolidify] = useState(false);
  const [solidStyle, setSolidStyle] = useState<SolidStyle>("goo");
  const [meshResolution, setMeshResolution] = useState(DEFAULT_MESH_RESOLUTION);
  const [smoothLevel, setSmoothLevel] = useState(3);
  const [gooCharacter, setGooCharacter] = useState(72);
  const [burstNodeSize, setBurstNodeSize] = useState(100);
  const [burstStrutThickness, setBurstStrutThickness] = useState(100);
  const [meshStats, setMeshStats] = useState({ vertices: 0, faces: 0 });
  const [meshing, setMeshing] = useState(false);

  useLayoutEffect(() => {
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const lockPageOrigin = () => {
      document.documentElement.scrollTop = 0;
      document.documentElement.scrollLeft = 0;
      document.body.scrollTop = 0;
      document.body.scrollLeft = 0;
      window.scrollTo(0, 0);
    };
    lockPageOrigin();
    const firstFrame = window.requestAnimationFrame(lockPageOrigin);
    window.addEventListener("pageshow", lockPageOrigin);
    window.addEventListener("resize", lockPageOrigin);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.removeEventListener("pageshow", lockPageOrigin);
      window.removeEventListener("resize", lockPageOrigin);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);

  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { radiusRef.current = radius; }, [radius]);
  useEffect(() => { strengthRef.current = strength / 100; }, [strength]);
  useEffect(() => { hazeRef.current = haze / 100; }, [haze]);
  useEffect(() => { flowModeRef.current = flowMode; }, [flowMode]);
  useEffect(() => { colorModeRef.current = colorMode; }, [colorMode]);
  useEffect(() => { renderModeRef.current = renderMode; }, [renderMode]);
  useEffect(() => { trailsEnabledRef.current = trailsEnabled; }, [trailsEnabled]);
  useEffect(() => { trailIntensityRef.current = trailIntensity / 100; }, [trailIntensity]);
  useEffect(() => { trailLengthRef.current = trailLength / 100; }, [trailLength]);
  useEffect(() => { audioReactiveRef.current = audioReactive; }, [audioReactive]);
  useEffect(() => { audioSensitivityRef.current = audioSensitivity / 100; }, [audioSensitivity]);
  useEffect(() => { placementDepthRef.current = placementDepth / 100; }, [placementDepth]);
  useEffect(() => { speakerBandRef.current = speakerBand / 100; }, [speakerBand]);
  useEffect(() => { selectedEmitterIdRef.current = selectedEmitterId; }, [selectedEmitterId]);
  useEffect(() => { fieldMarkersVisibleRef.current = fieldMarkersVisible; }, [fieldMarkersVisible]);
  useEffect(() => { gravityGainRef.current = gravityGain / 100; }, [gravityGain]);
  useEffect(() => { repulsionGainRef.current = repulsionGain / 100; }, [repulsionGain]);
  useEffect(() => { speakerGainRef.current = speakerGain / 100; }, [speakerGain]);
  useEffect(() => { fieldSofteningRef.current = fieldSoftening / 100; }, [fieldSoftening]);
  useEffect(() => { globalFieldModesRef.current = globalFieldModes; }, [globalFieldModes]);
  useEffect(() => { globalFieldStrengthRef.current = globalFieldStrength / 100; }, [globalFieldStrength]);
  useEffect(() => { clusterRadiusRef.current = clusterRadius / 100; }, [clusterRadius]);
  useEffect(() => { criticalMassRef.current = criticalMass / 100; }, [criticalMass]);
  useEffect(() => { criticalMassEnabledRef.current = criticalMassEnabled; }, [criticalMassEnabled]);
  useEffect(() => { explosionStrengthRef.current = explosionStrength / 100; }, [explosionStrength]);
  useEffect(() => { gridVisibleRef.current = gridVisible; }, [gridVisible]);
  useEffect(() => { solidifyRef.current = solidify; }, [solidify]);
  useEffect(() => { solidStyleRef.current = solidStyle; }, [solidStyle]);
  useEffect(() => { cameraOrbitRef.current = cameraOrbit; }, [cameraOrbit]);
  useEffect(() => { collisionsEnabledRef.current = collisionsEnabled; }, [collisionsEnabled]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { eventIndexRef.current = eventIndex; }, [eventIndex]);
  useEffect(() => { startedAtRef.current = Date.now(); }, []);
  useEffect(() => () => {
    audioElementRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    recordingStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });
    if (audioContextRef.current?.state !== "closed") {
      void audioContextRef.current?.close();
    }
  }, []);

  const chooseTool = useCallback((next: Tool) => {
    setTool(next);
    toolRef.current = next;
    setEmitterTool(null);
    emitterToolRef.current = null;
  }, []);

  const chooseEmitterTool = useCallback((next: EmitterKind) => {
    const selected = emitterToolRef.current === next ? null : next;
    emitterToolRef.current = selected;
    setEmitterTool(selected);
  }, []);

  const chooseGlobalField = useCallback((next: GlobalFieldMode) => {
    const modes = globalFieldModesRef.current.includes(next)
      ? globalFieldModesRef.current.filter((mode) => mode !== next)
      : [...globalFieldModesRef.current, next];
    globalFieldModesRef.current = modes;
    setGlobalFieldModes(modes);
    setClusterLoad(0);
    lastExplosionRef.current = performance.now();
    explosionVisualRef.current = 0;
  }, []);

  const clearGlobalFields = useCallback(() => {
    globalFieldModesRef.current = [];
    setGlobalFieldModes([]);
    setClusterLoad(0);
    explosionVisualRef.current = 0;
  }, []);

  const setPointTarget = useCallback((value: number) => {
    const next = clamp(Math.round(value / 100) * 100, MIN_PARTICLES, MAX_PARTICLES);
    particleTargetRef.current = next;
    setParticleTarget(next);
  }, []);

  const replaceFieldEmitters = useCallback((next: FieldEmitter[]) => {
    fieldEmittersRef.current = next;
    setFieldEmitters(next);
    const selectedId = selectedEmitterIdRef.current;
    if (selectedId !== null && !next.some((emitter) => emitter.id === selectedId)) {
      selectedEmitterIdRef.current = null;
      setSelectedEmitterId(null);
    }
  }, []);

  const selectFieldEmitter = useCallback((id: number | null) => {
    selectedEmitterIdRef.current = id;
    setSelectedEmitterId(id);
  }, []);

  const findFieldEmitterAt = useCallback((
    screenX: number,
    screenY: number,
    width: number,
    height: number,
  ) => {
    let nearest: { emitter: FieldEmitter; distance: number } | null = null;
    for (const emitter of fieldEmittersRef.current) {
      const projected = projectPoint(emitter, cameraRef.current, width, height);
      const distance = Math.hypot(projected.x - screenX, projected.y - screenY);
      if (distance <= 24 && (!nearest || distance < nearest.distance)) {
        nearest = { emitter, distance };
      }
    }
    return nearest?.emitter ?? null;
  }, []);

  const updateFieldEmitterPosition = useCallback((
    id: number,
    position: { x: number; y: number; z: number },
  ) => {
    const next = fieldEmittersRef.current.map((emitter) => {
      if (emitter.id !== id) return emitter;
      if (emitter.kind !== "directionalSpeaker") return { ...emitter, ...position };
      const distanceToCenter = Math.hypot(position.x, position.y, position.z);
      const direction = distanceToCenter > .08
        ? {
            x: -position.x / distanceToCenter,
            y: -position.y / distanceToCenter,
            z: -position.z / distanceToCenter,
          }
        : {
            x: emitter.directionX,
            y: emitter.directionY,
            z: emitter.directionZ,
          };
      return {
        ...emitter,
        ...position,
        directionX: direction.x,
        directionY: direction.y,
        directionZ: direction.z,
      };
    });
    replaceFieldEmitters(next);
  }, [replaceFieldEmitters]);

  const updateSelectedEmitterAxis = useCallback((
    axis: "x" | "y" | "z",
    value: number,
  ) => {
    const selectedId = selectedEmitterIdRef.current;
    if (selectedId === null) return;
    const emitter = fieldEmittersRef.current.find((item) => item.id === selectedId);
    if (!emitter) return;
    const position = { x: emitter.x, y: emitter.y, z: emitter.z };
    position[axis] = clamp(value, -5, 5);
    updateFieldEmitterPosition(selectedId, position);
  }, [updateFieldEmitterPosition]);

  const updateSelectedEmitterSettings = useCallback((
    settings: Partial<Pick<FieldEmitter, "radius" | "strength" | "frequency" | "speakerMode">>,
  ) => {
    const selectedId = selectedEmitterIdRef.current;
    if (selectedId === null) return;
    replaceFieldEmitters(fieldEmittersRef.current.map((emitter) => (
      emitter.id === selectedId ? { ...emitter, ...settings } : emitter
    )));
  }, [replaceFieldEmitters]);

  const placeFieldEmitter = useCallback((
    kind: EmitterKind,
    screenX: number,
    screenY: number,
    width: number,
    height: number,
  ) => {
    const position = screenPointToWorld(
      screenX,
      screenY,
      placementDepthRef.current * 1.35,
      cameraRef.current,
      width,
      height,
    );
    const towardCenterLength = Math.hypot(position.x, position.y, position.z);
    const direction = towardCenterLength > .08
      ? {
          x: -position.x / towardCenterLength,
          y: -position.y / towardCenterLength,
          z: -position.z / towardCenterLength,
        }
      : { x: 0, y: 0, z: 1 };
    const isSpeaker = kind === "speaker" || kind === "directionalSpeaker";
    const emitter: FieldEmitter = {
      id: nextEmitterIdRef.current++,
      kind,
      ...position,
      radius: isSpeaker
        ? 1.1 + radiusRef.current / 260 * .65
        : .65 + radiusRef.current / 260 * .8,
      strength: isSpeaker ? 1 : strengthRef.current,
      frequency: speakerBandRef.current,
      speakerMode: "push",
      directionX: direction.x,
      directionY: direction.y,
      directionZ: direction.z,
    };
    replaceFieldEmitters([...fieldEmittersRef.current, emitter]);
    selectFieldEmitter(emitter.id);
  }, [replaceFieldEmitters, selectFieldEmitter]);

  const removeFieldEmitter = useCallback((
    screenX: number,
    screenY: number,
    width: number,
    height: number,
  ) => {
    const emitter = findFieldEmitterAt(screenX, screenY, width, height);
    if (!emitter) return false;
    replaceFieldEmitters(fieldEmittersRef.current.filter((item) => item.id !== emitter.id));
    return true;
  }, [findFieldEmitterAt, replaceFieldEmitters]);

  const loadMusic = useCallback(async (file: File) => {
    try {
      audioElementRef.current?.pause();
      if (audioContextRef.current?.state !== "closed") {
        await audioContextRef.current?.close();
      }
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);

      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = "auto";
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = .78;
      const destination = context.createMediaStreamDestination();
      const source = context.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(context.destination);
      analyser.connect(destination);

      audio.onplay = () => setAudioPlaying(true);
      audio.onpause = () => setAudioPlaying(false);
      audio.onerror = () => {
        setAudioPlaying(false);
        setMediaMessage("This audio file could not be played");
      };
      audioUrlRef.current = url;
      audioElementRef.current = audio;
      audioContextRef.current = context;
      audioAnalyserRef.current = analyser;
      audioDestinationRef.current = destination;
      audioSpectrumRef.current = new Uint8Array(analyser.frequencyBinCount);
      setMusicName(file.name);
      setAudioPlaying(false);
      setSoundLevel(0);
      setMediaMessage("Music ready · press play");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown audio error";
      setMediaMessage(`Audio unavailable: ${message}`);
    }
  }, []);

  const toggleMusic = useCallback(async () => {
    const audio = audioElementRef.current;
    const context = audioContextRef.current;
    if (!audio || !context) return;
    try {
      if (audio.paused) {
        await context.resume();
        await audio.play();
        setMediaMessage("Sound field active");
      } else {
        audio.pause();
        setMediaMessage("Music paused");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Playback was blocked";
      setMediaMessage(`Could not play music: ${message}`);
    }
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.stop();
      setMediaMessage("Finishing video…");
    }
  }, []);

  const startRecording = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      setMediaMessage("Video recording is not supported in this browser");
      return;
    }

    const videoStream = canvas.captureStream(60);
    const combinedStream = new MediaStream(videoStream.getVideoTracks());
    for (const track of audioDestinationRef.current?.stream.getAudioTracks() ?? []) {
      combinedStream.addTrack(track.clone());
    }
    const mimeType = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4;codecs=h264,aac",
      "video/mp4",
    ].find((type) => MediaRecorder.isTypeSupported(type));

    try {
      const recorder = new MediaRecorder(combinedStream, mimeType ? { mimeType } : undefined);
      recordingChunksRef.current = [];
      recordingStreamRef.current = combinedStream;
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        combinedStream.getTracks().forEach((track) => {
          track.stop();
        });
        recordingStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || mimeType || "video/webm",
        });
        if (blob.size === 0) {
          setMediaMessage("No video frames were captured");
          return;
        }
        const extension = blob.type.includes("mp4") ? "mp4" : "webm";
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `dustforge-sound-sculpt-${Date.now()}.${extension}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMediaMessage(musicName ? "Video saved with music" : "Video saved");
      };
      recorder.onerror = () => {
        combinedStream.getTracks().forEach((track) => {
          track.stop();
        });
        recordingStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        setMediaMessage("Video recording stopped because of an error");
      };
      recorder.start(250);
      setRecording(true);
      setMediaMessage("Recording video and sound…");
    } catch (error) {
      combinedStream.getTracks().forEach((track) => {
        track.stop();
      });
      const message = error instanceof Error ? error.message : "Unknown recording error";
      setMediaMessage(`Recording unavailable: ${message}`);
    }
  }, [musicName]);

  const rebuildSolid = useCallback(() => {
    const request = ++meshRequestRef.current;
    setMeshing(true);
    window.requestAnimationFrame(() => {
      const snapshot = particlesRef.current.map(({ x, y, z }) => ({ x, y, z }));
      const mesh = solidStyle === "burst"
        ? buildParticleBurstMesh(
            snapshot,
            meshResolution,
            burstNodeSize / 100,
            burstStrutThickness / 100,
          )
        : buildSolidMesh(snapshot, meshResolution, smoothLevel, gooCharacter / 100);
      if (request !== meshRequestRef.current) return;
      meshRef.current = mesh;
      setMeshStats({ vertices: mesh.vertices.length, faces: mesh.faces.length });
      setMeshing(false);
    });
  }, [
    burstNodeSize,
    burstStrutThickness,
    gooCharacter,
    meshResolution,
    smoothLevel,
    solidStyle,
  ]);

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
    anchor.download = `dustforge-${solidStyle}-${mesh.faces.length}-faces.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [solidStyle]);

  const resetCamera = useCallback(() => {
    cameraRef.current = { yaw: -.38, pitch: -.08, zoom: 1, panX: 0, panY: 0 };
    setCameraReadout({ zoom: 100, yaw: -22, pitch: -5, panX: 0, panY: 0 });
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
      if (event.key === "Escape") {
        emitterToolRef.current = null;
        setEmitterTool(null);
      }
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
    const trailCanvas = document.createElement("canvas");
    const trailCtx = trailCanvas.getContext("2d");
    particlesRef.current = makeParticles(particleTargetRef.current);
    collisionParticlesRef.current = [];

    let animation = 0;
    let last = performance.now();
    let frames = 0;
    let fpsStarted = last;
    let countReportedAt = last;
    let latestSoundLevel = 0;
    let lastCollisionCheck = last;

    const resize = () => {
      const box = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      canvas.width = Math.max(1, Math.floor(box.width * dpr));
      canvas.height = Math.max(1, Math.floor(box.height * dpr));
      canvas.style.width = `${box.width}px`;
      canvas.style.height = `${box.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      trailCanvas.width = canvas.width;
      trailCanvas.height = canvas.height;
      trailCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const transform = (particle: Pick<Particle, "x" | "y" | "z">, w: number, h: number) =>
      projectPoint(particle, cameraRef.current, w, h);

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

    const screenDirectionToWorld = (screenX: number, screenY: number) => {
      const camera = cameraRef.current;
      const cp = Math.cos(-camera.pitch), sp = Math.sin(-camera.pitch);
      const y1 = screenY * cp;
      const z1 = screenY * sp;
      const cy = Math.cos(-camera.yaw), sy = Math.sin(-camera.yaw);
      const x2 = screenX * cy - z1 * sy;
      const z2 = screenX * sy + z1 * cy;
      const magnitude = Math.sqrt(x2 ** 2 + y1 ** 2 + z2 ** 2) || 1;
      return { x: x2 / magnitude, y: y1 / magnitude, z: z2 / magnitude };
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
          particle.forceHue = FORCE_HUES.grow;
          particle.forceMix = 1;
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

      const airDirection = screenDirectionToWorld(
        hoseDirectionRef.current.x,
        hoseDirectionRef.current.y,
      );
      const now = performance.now();
      for (const particle of particlesRef.current) {
        const screen = transform(particle, w, h);
        const dx = screen.x - px, dy = screen.y - py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radiusNow) continue;
        affected++;
        const falloff = (1 - dist / radiusNow) ** 2.45 * strengthNow;
        const nx = dx / (dist || 1), ny = dy / (dist || 1);
        particle.forceHue = FORCE_HUES[toolNow];
        particle.forceMix = 1;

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
        } else if (toolNow === "wind" || toolNow === "hose") {
          const flow = flowMultiplier(flowModeRef.current, now, particle.seed);
          const power = toolNow === "hose" ? .011 : .0062;
          const turbulence = flowModeRef.current === "turbulent"
            ? Math.sin(particle.seed + now * .016) * .38
            : 0;
          particle.vx += (airDirection.x * flow + turbulence) * falloff * power;
          particle.vy += (
            airDirection.y * flow
            + Math.cos(particle.seed * .73 + now * .013) * turbulence * .7
          ) * falloff * power;
          particle.vz += (
            airDirection.z * flow
            + Math.sin(particle.seed * 1.31 - now * .01) * turbulence * .8
          ) * falloff * power;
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
      if (Math.abs(cameraOrbitRef.current) >= 1 && pointerRef.current.mode !== "orbit") {
        cameraRef.current.yaw += cameraOrbitRef.current / 100 * .0052 * dt;
      }

      const target = particleTargetRef.current;
      if (particlesRef.current.length < target) {
        const add = Math.min(90, target - particlesRef.current.length);
        for (let i = 0; i < add; i++) particlesRef.current.push(makeParticle());
      } else if (particlesRef.current.length > target) {
        particlesRef.current.length = Math.max(target, particlesRef.current.length - 90);
      }
      collisionParticlesRef.current = collisionParticlesRef.current.filter((particle) => {
        const remaining = 1 - (now - particle.bornAt) / particle.lifetime;
        particle.life = clamp(remaining, 0, 1);
        return remaining > 0;
      });
      let activeSpectrum: Uint8Array | null = null;
      const analyser = audioAnalyserRef.current;
      const audio = audioElementRef.current;
      if (audioReactiveRef.current && analyser && audio && !audio.paused) {
        analyser.getByteFrequencyData(audioSpectrumRef.current);
        activeSpectrum = audioSpectrumRef.current;
        let spectrumTotal = 0;
        for (const amplitude of activeSpectrum) spectrumTotal += amplitude;
        latestSoundLevel = Math.round(spectrumTotal / activeSpectrum.length / 2.55);
      } else {
        latestSoundLevel = 0;
      }
      if (
        pointerRef.current.down
        && pointerRef.current.mode === "sculpt"
        && (toolRef.current === "hose" || toolRef.current === "wind")
      ) {
        applyBrush(pointerRef.current.x, pointerRef.current.y);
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
      const sceneEmitters = fieldEmittersRef.current;
      const hasSpeakerEmitter = sceneEmitters.some(
        (emitter) => emitter.kind === "speaker" || emitter.kind === "directionalSpeaker",
      );
      const projected: {
        particle: Particle;
        sx: number;
        sy: number;
        previousSx: number;
        previousSy: number;
        z: number;
        size: number;
        alpha: number;
        speed: number;
        speedAmount: number;
        hue: number;
      }[] = [];
      const baseParticles = particlesRef.current;
      const particles = [...baseParticles, ...collisionParticlesRef.current];
      const globalModes = globalFieldModesRef.current;
      const globalFieldActive = globalModes.length > 0;
      const globalAttractorActive = globalModes.includes("attractor");
      const globalRepulsorActive = globalModes.includes("repulsor");
      const globalSpinnerActive = globalModes.includes("spinner");
      const globalGalaxyActive = globalModes.includes("galaxy");
      const clusterWorldRadius = .3 + clusterRadiusRef.current * 1.35;
      const clusterCount = globalFieldActive
        ? baseParticles.reduce((count, particle) => (
            Math.hypot(particle.x, particle.y, particle.z) <= clusterWorldRadius ? count + 1 : count
          ), 0)
        : 0;
      const criticalCount = Math.max(48, Math.round(baseParticles.length * criticalMassRef.current));
      const canReachCriticalMass = globalAttractorActive || globalSpinnerActive || globalGalaxyActive;
      if (
        criticalMassEnabledRef.current
        && canReachCriticalMass
        && clusterCount >= criticalCount
        && now - lastExplosionRef.current > 3600
      ) {
        const impulseBase = .012 + explosionStrengthRef.current * .034;
        for (const particle of particles) {
          const distance = Math.hypot(particle.x, particle.y, particle.z);
          if (distance > clusterWorldRadius) continue;
          const safeDistance = Math.max(distance, .025);
          const randomX = Math.sin(particle.seed * 12.7);
          const randomY = Math.cos(particle.seed * 8.3);
          const randomZ = Math.sin(particle.seed * 5.9 + 1.2);
          const directionX = distance > .025 ? particle.x / safeDistance : randomX;
          const directionY = distance > .025 ? particle.y / safeDistance : randomY;
          const directionZ = distance > .025 ? particle.z / safeDistance : randomZ;
          const edgeFalloff = .55 + (1 - distance / clusterWorldRadius) * .45;
          particle.vx += directionX * impulseBase * edgeFalloff;
          particle.vy += directionY * impulseBase * edgeFalloff;
          particle.vz += directionZ * impulseBase * edgeFalloff;
          particle.forceHue = 18;
          particle.forceMix = 1;
        }
        lastExplosionRef.current = now;
        explosionVisualRef.current = 1;
        setExplosionCount((count) => count + 1);
      }
      if (now - lastClusterReadoutRef.current > 250) {
        setClusterLoad(globalFieldActive ? Math.round(clusterCount / criticalCount * 100) : 0);
        lastClusterReadoutRef.current = now;
      }
      for (const particle of particles) {
        particle.previousX = particle.x;
        particle.previousY = particle.y;
        particle.previousZ = particle.z;
        if (activeSpectrum && !hasSpeakerEmitter) {
          const frequencyIndex = Math.abs(Math.floor(particle.seed * 17)) % activeSpectrum.length;
          const frequency = frequencyIndex / Math.max(1, activeSpectrum.length - 1);
          const amplitude = activeSpectrum[frequencyIndex] / 255;
          const pressure = amplitude * audioSensitivityRef.current;
          if (pressure > .008) {
            const phase = now * (.006 + frequency * .021) + particle.seed;
            const axis = frequency < .34 ? 0 : frequency < .67 ? 1 : 2;
            const coordinate = axis === 0 ? particle.x : axis === 1 ? particle.y : particle.z;
            const opposingWave = (
              Math.sin(phase - coordinate * (7 + frequency * 8))
              + Math.sin(phase + coordinate * (7 + frequency * 8))
            ) * .5;
            const force = opposingWave * pressure * .0021;
            if (axis === 0) particle.vx += force;
            if (axis === 1) particle.vy += force;
            if (axis === 2) particle.vz += force;

            const vibration = pressure * (.00022 + frequency * .00036);
            particle.vx += Math.sin(phase * 1.37) * vibration;
            particle.vy += Math.cos(phase * 1.73) * vibration;
            particle.vz += Math.sin(phase * 2.11 + 1.4) * vibration;
            particle.soundHue = frequency * 220;
            particle.soundMix = Math.max(particle.soundMix, clamp(pressure * 1.8, 0, 1));
          }
        }
        if (globalFieldActive) {
          const distance = Math.hypot(particle.x, particle.y, particle.z);
          if (distance < clusterWorldRadius && distance > .012) {
            const directionX = -particle.x / distance;
            const directionY = -particle.y / distance;
            const directionZ = -particle.z / distance;
            const falloff = Math.max(0, 1 - distance / clusterWorldRadius);
            const softening = .055 + fieldSofteningRef.current * .34;
            const inverseSquare = 1 / (distance ** 2 + softening ** 2);
            const globalStrengthNow = globalFieldStrengthRef.current;
            const radialAcceleration = Math.min(
              .0034,
              globalStrengthNow * falloff * inverseSquare * .00062,
            );
            const radialScale = clamp(
              (globalAttractorActive ? 1 : 0)
              - (globalRepulsorActive ? 1 : 0)
              + (globalGalaxyActive ? .88 : 0)
              + (globalSpinnerActive ? .18 : 0),
              -1.6,
              1.6,
            );
            particle.vx += directionX * radialAcceleration * radialScale;
            particle.vy += directionY * radialAcceleration * radialScale;
            particle.vz += directionZ * radialAcceleration * radialScale;
            if (globalSpinnerActive || globalGalaxyActive) {
              const orbitRadius = Math.hypot(particle.x, particle.z);
              if (orbitRadius > .012) {
                const spinScale = (globalSpinnerActive ? 1 : 0) + (globalGalaxyActive ? .72 : 0);
                const spinAcceleration = Math.min(
                  .0032,
                  globalStrengthNow * .00155 * spinScale * (.25 + falloff * .75),
                );
                particle.vx += -particle.z / orbitRadius * spinAcceleration;
                particle.vz += particle.x / orbitRadius * spinAcceleration;
              }
              if (globalGalaxyActive) particle.vy -= particle.y * globalStrengthNow * .00062;
            }
            particle.forceHue = globalModes.length > 1
              ? 196
              : globalRepulsorActive
                ? 28
                : globalGalaxyActive
                  ? 276
                  : 172;
            particle.forceMix = Math.max(particle.forceMix, falloff);
          }
        }
        for (const emitter of sceneEmitters) {
          const dx = emitter.x - particle.x;
          const dy = emitter.y - particle.y;
          const dz = emitter.z - particle.z;
          const distance = Math.sqrt(dx ** 2 + dy ** 2 + dz ** 2);
          if (emitter.kind === "directionalSpeaker") {
            if (!activeSpectrum) continue;
            const relativeX = particle.x - emitter.x;
            const relativeY = particle.y - emitter.y;
            const relativeZ = particle.z - emitter.z;
            const along = relativeX * emitter.directionX
              + relativeY * emitter.directionY
              + relativeZ * emitter.directionZ;
            const beamLength = emitter.radius * 2.65;
            if (along <= 0 || along >= beamLength) continue;
            const radialX = relativeX - emitter.directionX * along;
            const radialY = relativeY - emitter.directionY * along;
            const radialZ = relativeZ - emitter.directionZ * along;
            const radialDistance = Math.hypot(radialX, radialY, radialZ);
            const beamRadius = .12 + emitter.radius * .22 + along * .075;
            if (radialDistance >= beamRadius) continue;
            const axialFalloff = (1 - along / beamLength) ** .35;
            const radialFalloff = (1 - radialDistance / beamRadius) ** 2;
            const envelope = axialFalloff * radialFalloff;
            const frequencyIndex = Math.min(
              activeSpectrum.length - 1,
              Math.max(0, Math.round(emitter.frequency * (activeSpectrum.length - 1))),
            );
            const amplitude = activeSpectrum[frequencyIndex] / 255;
            const resonance = Math.exp(-Math.abs(particle.resonance - emitter.frequency) * 15);
            const wavelength = .14 + (1 - emitter.frequency) * .9;
            const wavePhase = along / wavelength * Math.PI * 2
              - now * (.011 + emitter.frequency * .038);
            const speakerMode = emitter.speakerMode ?? "push";
            const signedWave = Math.sin(wavePhase);
            const energy = amplitude
              * audioSensitivityRef.current
              * speakerGainRef.current
              * emitter.strength
              * envelope;
            const pressurePolarity = speakerMode === "pull"
              ? -1
              : speakerMode === "wave"
                ? signedWave
                : speakerMode === "vortex"
                  ? .18
                  : 1;
            const forwardImpulse = energy
              * pressurePolarity
              * (.0026 + resonance * .0042);
            particle.vx += emitter.directionX * forwardImpulse;
            particle.vy += emitter.directionY * forwardImpulse;
            particle.vz += emitter.directionZ * forwardImpulse;

            if (radialDistance > .008) {
              const radialUnitX = radialX / radialDistance;
              const radialUnitY = radialY / radialDistance;
              const radialUnitZ = radialZ / radialDistance;
              const vortexX = emitter.directionY * radialUnitZ - emitter.directionZ * radialUnitY;
              const vortexY = emitter.directionZ * radialUnitX - emitter.directionX * radialUnitZ;
              const vortexZ = emitter.directionX * radialUnitY - emitter.directionY * radialUnitX;
              const vortexScale = speakerMode === "vortex"
                ? 1
                : speakerMode === "wave"
                  ? .45
                  : .16;
              const vortexPolarity = speakerMode === "wave" ? signedWave : 1;
              const vortexImpulse = energy
                * vortexScale
                * vortexPolarity
                * (.0018 + resonance * .003);
              const spreadPolarity = speakerMode === "pull" ? -1 : 1;
              const spreadImpulse = energy
                * spreadPolarity
                * (speakerMode === "vortex" ? .00018 : .00065);
              particle.vx += vortexX * vortexImpulse + radialUnitX * spreadImpulse;
              particle.vy += vortexY * vortexImpulse + radialUnitY * spreadImpulse;
              particle.vz += vortexZ * vortexImpulse + radialUnitZ * spreadImpulse;
            }
            const vibration = energy * resonance * .00105;
            particle.vx += Math.sin(now * .047 + particle.seed) * vibration;
            particle.vy += Math.cos(now * .053 + particle.seed * .7) * vibration;
            particle.vz += Math.sin(now * .061 + particle.seed * 1.3) * vibration;
            particle.soundHue = emitter.frequency * 220;
            particle.soundMix = Math.max(
              particle.soundMix,
              clamp(
                amplitude * envelope * (.35 + resonance) * Math.min(1.5, emitter.strength),
                0,
                1,
              ),
            );
            continue;
          }
          if (distance >= emitter.radius || distance < .015) continue;
          const normalizedFalloff = 1 - distance / emitter.radius;
          const falloff = emitter.kind === "speaker"
            ? normalizedFalloff ** 1.35
            : normalizedFalloff ** 2;
          const directionX = dx / distance;
          const directionY = dy / distance;
          const directionZ = dz / distance;

          if (emitter.kind === "attractor" || emitter.kind === "repulsor") {
            const polarity = emitter.kind === "attractor" ? 1 : -1;
            const gain = emitter.kind === "attractor"
              ? gravityGainRef.current
              : repulsionGainRef.current;
            const softening = .055 + fieldSofteningRef.current * .34;
            const inverseSquare = 1 / (distance ** 2 + softening ** 2);
            const force = polarity * Math.min(
              .0042,
              emitter.strength * gain * falloff * inverseSquare * .0009,
            );
            particle.vx += directionX * force;
            particle.vy += directionY * force;
            particle.vz += directionZ * force;
            particle.forceHue = EMITTER_HUES[emitter.kind];
            particle.forceMix = Math.max(particle.forceMix, falloff);
            continue;
          }

          if (!activeSpectrum) continue;
          const frequencyIndex = Math.min(
            activeSpectrum.length - 1,
            Math.max(0, Math.round(emitter.frequency * (activeSpectrum.length - 1))),
          );
          const amplitude = activeSpectrum[frequencyIndex] / 255;
          const resonance = Math.exp(-Math.abs(particle.resonance - emitter.frequency) * 18);
          const wavelength = .16 + (1 - emitter.frequency) * .96;
          const wavePhase = distance / wavelength * Math.PI * 2
            - now * (.009 + emitter.frequency * .035);
          const speakerMode = emitter.speakerMode ?? "push";
          const signedWave = Math.sin(wavePhase);
          const pressurePolarity = speakerMode === "pull"
            ? -1
            : speakerMode === "wave"
              ? signedWave
              : speakerMode === "vortex"
                ? .12
                : 1;
          const energy = amplitude
            * audioSensitivityRef.current
            * speakerGainRef.current
            * emitter.strength
            * falloff;
          const impulse = energy * pressurePolarity * (.0024 + resonance * .0044);
          particle.vx -= directionX * impulse;
          particle.vy -= directionY * impulse;
          particle.vz -= directionZ * impulse;

          if (speakerMode === "vortex") {
            const outwardX = -directionX;
            const outwardZ = -directionZ;
            const horizontalDistance = Math.hypot(outwardX, outwardZ);
            if (horizontalDistance > .008) {
              const vortexImpulse = energy * (.0028 + resonance * .003);
              particle.vx += -outwardZ / horizontalDistance * vortexImpulse;
              particle.vz += outwardX / horizontalDistance * vortexImpulse;
              particle.vy += -directionY * energy * .00045;
            }
          }

          const vibration = energy * resonance * .00115;
          particle.vx += Math.sin(now * .041 + particle.seed) * vibration;
          particle.vy += Math.cos(now * .047 + particle.seed * .73) * vibration;
          particle.vz += Math.sin(now * .053 + particle.seed * 1.31) * vibration;
          particle.soundHue = emitter.frequency * 220;
          particle.soundMix = Math.max(
            particle.soundMix,
            clamp(
              amplitude * falloff * (.3 + resonance) * Math.min(1.5, emitter.strength),
              0,
              1,
            ),
          );
        }
        const damping = .983 - particle.frozen * .065;
        particle.vx *= damping; particle.vy *= damping; particle.vz *= damping;
        const velocity = Math.sqrt(particle.vx ** 2 + particle.vy ** 2 + particle.vz ** 2);
        if (velocity > .055) {
          const velocityScale = .055 / velocity;
          particle.vx *= velocityScale;
          particle.vy *= velocityScale;
          particle.vz *= velocityScale;
        }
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
        particle.forceMix *= .986;
        particle.soundMix *= .91;
        const screen = transform(particle, w, h);
        const previousScreen = transform({
          x: particle.previousX,
          y: particle.previousY,
          z: particle.previousZ,
        }, w, h);
        const depthFade = clamp(1.05 - (screen.z + 1.2) * .18, .2, 1);
        const speed = Math.sqrt(particle.vx ** 2 + particle.vy ** 2 + particle.vz ** 2);
        const speedAmount = clamp(speed * 92, 0, 1);
        let hue = particle.heat > .08 ? 27 + particle.heat * 34 : particle.hue;
        if (activeSpectrum && particle.soundMix > .02) {
          hue = particle.soundHue;
        } else if (colorModeRef.current === "velocity") {
          hue = 205 - speedAmount * 190;
        } else if (colorModeRef.current === "force" && particle.forceMix > .025) {
          hue = particle.forceHue;
        }
        projected.push({
          particle,
          sx: screen.x,
          sy: screen.y,
          previousSx: previousScreen.x,
          previousSy: previousScreen.y,
          z: screen.z,
          size: clamp(particle.size * (1.34 - screen.z * .34) * cameraRef.current.zoom, .35, 4.4),
          alpha: depthFade * particle.life,
          speed,
          speedAmount,
          hue,
        });
      }

      if (
        collisionsEnabledRef.current
        && now - lastCollisionCheck >= 42
        && collisionParticlesRef.current.length < MAX_COLLISION_PARTICLES
      ) {
        const collisionGrid = new Map<string, Particle[]>();
        const newborns: Particle[] = [];
        let burstsThisCheck = 0;
        const maxBurstsThisCheck = 12;
        for (const particle of particles) {
          const cellX = Math.floor(particle.x / COLLISION_CELL_SIZE);
          const cellY = Math.floor(particle.y / COLLISION_CELL_SIZE);
          const cellZ = Math.floor(particle.z / COLLISION_CELL_SIZE);
          let collisionPartner: Particle | null = null;
          if (particle.collisionReadyAt <= now) {
            for (let offsetX = -1; offsetX <= 1 && !collisionPartner; offsetX++) {
              for (let offsetY = -1; offsetY <= 1 && !collisionPartner; offsetY++) {
                for (let offsetZ = -1; offsetZ <= 1 && !collisionPartner; offsetZ++) {
                  const neighbors = collisionGrid.get(
                    `${cellX + offsetX}:${cellY + offsetY}:${cellZ + offsetZ}`,
                  );
                  if (!neighbors) continue;
                  for (const other of neighbors) {
                    if (other.collisionReadyAt > now) continue;
                    const deltaX = particle.x - other.x;
                    const deltaY = particle.y - other.y;
                    const deltaZ = particle.z - other.z;
                    const distanceSquared = deltaX ** 2 + deltaY ** 2 + deltaZ ** 2;
                    const particleRadius = particle.generation === 0
                      ? .014 + particle.size * .004
                      : .011 * .72 ** (particle.generation - 1);
                    const otherRadius = other.generation === 0
                      ? .014 + other.size * .004
                      : .011 * .72 ** (other.generation - 1);
                    const collisionDistance = particleRadius + otherRadius;
                    if (distanceSquared <= .000001 || distanceSquared > collisionDistance ** 2) {
                      continue;
                    }
                    const distance = Math.sqrt(distanceSquared);
                    const normalX = deltaX / distance;
                    const normalY = deltaY / distance;
                    const normalZ = deltaZ / distance;
                    const relativeNormalSpeed = (particle.vx - other.vx) * normalX
                      + (particle.vy - other.vy) * normalY
                      + (particle.vz - other.vz) * normalZ;
                    if (relativeNormalSpeed >= -.0032) continue;
                    collisionPartner = other;

                    const bounceImpulse = -relativeNormalSpeed * .68;
                    particle.vx += normalX * bounceImpulse;
                    particle.vy += normalY * bounceImpulse;
                    particle.vz += normalZ * bounceImpulse;
                    other.vx -= normalX * bounceImpulse;
                    other.vy -= normalY * bounceImpulse;
                    other.vz -= normalZ * bounceImpulse;
                    particle.collisionReadyAt = now + (particle.generation === 0 ? 620 : 230);
                    other.collisionReadyAt = now + (other.generation === 0 ? 620 : 230);

                    const nextGeneration = Math.max(
                      particle.generation,
                      other.generation,
                    ) + 1 as ParticleGeneration;
                    const hasUnusedTransient = (
                      particle.generation > 0 && !particle.spawnedChildren
                    ) || (
                      other.generation > 0 && !other.spawnedChildren
                    );
                    const canSpawn = nextGeneration <= 3
                      && (
                        particle.generation === 0 && other.generation === 0
                        || hasUnusedTransient
                      )
                      && burstsThisCheck < maxBurstsThisCheck
                      && collisionParticlesRef.current.length + newborns.length + 4
                        <= MAX_COLLISION_PARTICLES;
                    if (canSpawn) {
                      const origin = {
                        x: (particle.x + other.x) * .5,
                        y: (particle.y + other.y) * .5,
                        z: (particle.z + other.z) * .5,
                      };
                      const inheritedVelocity = {
                        x: (particle.vx + other.vx) * .5,
                        y: (particle.vy + other.vy) * .5,
                        z: (particle.vz + other.vz) * .5,
                      };
                      for (let child = 0; child < 4; child++) {
                        newborns.push(makeCollisionParticle(
                          origin,
                          inheritedVelocity,
                          nextGeneration as Exclude<ParticleGeneration, 0>,
                          now,
                          child,
                        ));
                      }
                      if (particle.generation > 0) particle.spawnedChildren = true;
                      if (other.generation > 0) other.spawnedChildren = true;
                      burstsThisCheck++;
                    }
                    break;
                  }
                }
              }
            }
          }
          const ownCellKey = `${cellX}:${cellY}:${cellZ}`;
          const ownCell = collisionGrid.get(ownCellKey);
          if (ownCell) ownCell.push(particle);
          else collisionGrid.set(ownCellKey, [particle]);
        }
        if (newborns.length > 0) {
          collisionParticlesRef.current.push(...newborns);
          collisionBurstCountRef.current += burstsThisCheck;
        }
        lastCollisionCheck = now;
      }
      projected.sort((a, b) => b.z - a.z);

      if (trailCtx) {
        trailCtx.clearRect(0, 0, w, h);
        if (!trailsEnabledRef.current || trailIntensityRef.current <= 0) {
          // A fully cleared trail layer guarantees the original background
          // returns immediately when trails are disabled.
        } else {
          const intensity = trailIntensityRef.current;
          const trailLength = trailLengthRef.current;
          trailCtx.save();
          trailCtx.globalCompositeOperation = "source-over";
          trailCtx.globalAlpha = intensity * (solidifyRef.current ? .22 : .58);
          trailCtx.lineWidth = .45 + intensity * 1.35;
          trailCtx.lineCap = "round";
          const hueBands = Array.from({ length: 12 }, () => new Path2D());
          const trailStride = Math.max(1, Math.ceil(projected.length / 6000));
          const segmentScale = 1.2 + trailLength * 5.8;
          for (let index = 0; index < projected.length; index += trailStride) {
            const item = projected[index];
            const dx = item.sx - item.previousSx;
            const dy = item.sy - item.previousSy;
            if (Math.abs(dx) + Math.abs(dy) < .025) continue;
            const band = Math.min(11, Math.max(0, Math.floor(item.hue / 30)));
            const startX = item.sx - dx * segmentScale;
            const startY = item.sy - dy * segmentScale;
            hueBands[band].moveTo(startX, startY);
            if (item.particle.soundMix > .08) {
              const lengthX = item.sx - startX;
              const lengthY = item.sy - startY;
              const screenLength = Math.hypot(lengthX, lengthY) || 1;
              const normalX = -lengthY / screenLength;
              const normalY = lengthX / screenLength;
              const frequency = clamp(item.particle.soundHue / 220, 0, 1);
              const cycles = .35 + frequency * 1.45;
              const waveAmplitude = Math.min(
                3.1,
                (.35 + item.particle.soundMix * 2.1) * (.45 + intensity * .55),
              );
              const phase = now * (.006 + frequency * .018) + item.particle.seed;
              for (let step = 1; step <= 8; step++) {
                const progress = step / 8;
                const taper = Math.sin(progress * Math.PI) * .72;
                const wave = Math.sin(progress * cycles * Math.PI * 2 - phase)
                  * waveAmplitude
                  * taper;
                hueBands[band].lineTo(
                  startX + lengthX * progress + normalX * wave,
                  startY + lengthY * progress + normalY * wave,
                );
              }
            } else {
              hueBands[band].lineTo(item.sx, item.sy);
            }
          }
          for (let band = 0; band < hueBands.length; band++) {
            trailCtx.strokeStyle = `hsl(${band * 30 + 15},92%,62%)`;
            trailCtx.stroke(hueBands[band]);
          }
          trailCtx.restore();
        }
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(trailCanvas, 0, 0, w, h);
        ctx.restore();
      }

      if (solidifyRef.current && meshRef.current?.faces.length) {
        const mesh = meshRef.current;
        const displayMesh = mesh.preview ?? mesh;
        const meshProjected = displayMesh.vertices.map((vertex) => transform(vertex, w, h));
        const wireframeStride = Math.max(1, Math.ceil(displayMesh.faces.length / 7000));
        const triangles: {
          a: number; b: number; c: number; z: number; light: number; outline: boolean;
        }[] = [];
        for (let index = 0; index < displayMesh.faces.length; index++) {
          const [a, b, c] = displayMesh.faces[index];
          const pa = meshProjected[a], pb = meshProjected[b], pc = meshProjected[c];
          const screenArea = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x);
          if (screenArea >= -.01) continue;
          const va = displayMesh.vertices[a], vb = displayMesh.vertices[b], vc = displayMesh.vertices[c];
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
            outline: index % wireframeStride === 0,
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
          const burstStyle = solidStyleRef.current === "burst";
          const baseHue = burstStyle ? 188 : 148;
          const saturation = burstStyle ? 62 : 58;
          const baseLight = burstStyle ? 8 : 7;
          ctx.fillStyle = `hsla(${baseHue + triangle.light * (burstStyle ? 22 : 28)},${saturation}%,${baseLight + triangle.light * 22}%,.95)`;
          ctx.fill();
          if (triangle.outline) {
            ctx.strokeStyle = burstStyle
              ? `rgba(111,214,232,${.07 + triangle.light * .12})`
              : `rgba(136,255,181,${.06 + triangle.light * .11})`;
            ctx.lineWidth = .45;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (fieldMarkersVisibleRef.current && (sceneEmitters.length || globalFieldActive)) {
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "700 7px monospace";
        for (const emitter of sceneEmitters) {
          const center = transform(emitter, w, h);
          const isSelected = selectedEmitterIdRef.current === emitter.id;
          const radiusEdge = transform({
            x: emitter.x + emitter.radius,
            y: emitter.y,
            z: emitter.z,
          }, w, h);
          const screenRadius = clamp(
            Math.hypot(radiusEdge.x - center.x, radiusEdge.y - center.y),
            18,
            Math.min(w, h) * .42,
          );
          const hue = emitter.kind === "speaker" || emitter.kind === "directionalSpeaker"
            ? emitter.frequency * 220
            : EMITTER_HUES[emitter.kind];
          let energy = emitter.strength;
          if (emitter.kind === "directionalSpeaker") {
            const frequencyIndex = activeSpectrum
              ? Math.min(
                  activeSpectrum.length - 1,
                  Math.max(0, Math.round(emitter.frequency * (activeSpectrum.length - 1))),
                )
              : 0;
            energy = activeSpectrum ? activeSpectrum[frequencyIndex] / 255 : .08;
            const beamEnd = transform({
              x: emitter.x + emitter.directionX * emitter.radius * 2.65,
              y: emitter.y + emitter.directionY * emitter.radius * 2.65,
              z: emitter.z + emitter.directionZ * emitter.radius * 2.65,
            }, w, h);
            ctx.beginPath();
            ctx.strokeStyle = `hsla(${hue},92%,68%,${.18 + energy * .45})`;
            ctx.lineWidth = 1 + energy * 1.8;
            ctx.moveTo(center.x, center.y);
            ctx.lineTo(beamEnd.x, beamEnd.y);
            ctx.stroke();
            for (let wave = 0; wave < 5; wave++) {
              const progress = (
                now * (.00034 + emitter.frequency * .0007)
                + wave / 5
              ) % 1;
              const waveX = center.x + (beamEnd.x - center.x) * progress;
              const waveY = center.y + (beamEnd.y - center.y) * progress;
              ctx.beginPath();
              ctx.strokeStyle = `hsla(${hue},94%,70%,${(1 - progress) * (.14 + energy * .5)})`;
              ctx.lineWidth = .65 + energy;
              ctx.arc(waveX, waveY, 3 + progress * screenRadius * .32, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else if (emitter.kind === "speaker") {
            const frequencyIndex = activeSpectrum
              ? Math.min(
                activeSpectrum.length - 1,
                Math.max(0, Math.round(emitter.frequency * (activeSpectrum.length - 1))),
              )
              : 0;
            energy = activeSpectrum ? activeSpectrum[frequencyIndex] / 255 : .08;
            for (let ring = 0; ring < 3; ring++) {
              const progress = (
                now * (.00022 + emitter.frequency * .00052)
                + ring / 3
              ) % 1;
              ctx.beginPath();
              ctx.strokeStyle = `hsla(${hue},90%,67%,${(1 - progress) * (.12 + energy * .38)})`;
              ctx.lineWidth = .7 + energy * 1.1;
              ctx.arc(center.x, center.y, screenRadius * progress, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else {
            ctx.beginPath();
            ctx.setLineDash(emitter.kind === "repulsor" ? [5, 5] : [2, 4]);
            ctx.strokeStyle = `hsla(${hue},88%,66%,.24)`;
            ctx.lineWidth = 1;
            ctx.arc(center.x, center.y, screenRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.beginPath();
          ctx.fillStyle = `hsla(${hue},82%,22%,.92)`;
          ctx.strokeStyle = `hsla(${hue},94%,70%,${.7 + energy * .25})`;
          ctx.lineWidth = 1.2;
          ctx.arc(center.x, center.y, 8 + energy * 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = `hsl(${hue},95%,84%)`;
          ctx.fillText(
            emitter.kind === "attractor"
              ? "G"
              : emitter.kind === "repulsor"
                ? "R"
                : emitter.kind === "directionalSpeaker"
                  ? emitter.speakerMode === "pull"
                    ? "C-"
                    : emitter.speakerMode === "wave"
                      ? "CW"
                      : emitter.speakerMode === "vortex"
                        ? "CV"
                        : "C+"
                  : emitter.speakerMode === "pull"
                    ? "S-"
                    : emitter.speakerMode === "wave"
                      ? "SW"
                      : emitter.speakerMode === "vortex"
                        ? "SV"
                        : "S+",
            center.x,
            center.y + .5,
          );
          if (isSelected) {
            const handleRadius = 14 + energy * 2.5;
            ctx.beginPath();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = `hsla(${hue},98%,84%,.95)`;
            ctx.lineWidth = 1.25;
            ctx.arc(center.x, center.y, handleRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(center.x - handleRadius - 4, center.y);
            ctx.lineTo(center.x + handleRadius + 4, center.y);
            ctx.moveTo(center.x, center.y - handleRadius - 4);
            ctx.lineTo(center.x, center.y + handleRadius + 4);
            ctx.strokeStyle = `hsla(${hue},95%,78%,.55)`;
            ctx.lineWidth = .75;
            ctx.stroke();
          }
        }
        if (globalFieldActive) {
          const center = transform({ x: 0, y: 0, z: 0 }, w, h);
          const edge = transform({ x: clusterWorldRadius, y: 0, z: 0 }, w, h);
          const radius = clamp(Math.hypot(edge.x - center.x, edge.y - center.y), 24, Math.min(w, h) * .46);
          const hue = globalModes.length > 1
            ? 196
            : globalRepulsorActive
              ? 28
              : globalGalaxyActive
                ? 276
                : 172;
          for (let index = 0; index < globalModes.length; index++) {
            const mode = globalModes[index];
            const modeHue = mode === "repulsor" ? 28 : mode === "galaxy" ? 276 : mode === "spinner" ? 188 : 158;
            ctx.beginPath();
            ctx.setLineDash(mode === "repulsor" ? [6, 5] : mode === "spinner" ? [1, 4] : [2, 5]);
            ctx.strokeStyle = `hsla(${modeHue},90%,68%,${.18 + index * .035})`;
            ctx.lineWidth = 1;
            ctx.arc(center.x, center.y, radius * (1 - index * .045), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          if (globalSpinnerActive || globalGalaxyActive) {
            ctx.beginPath();
            ctx.strokeStyle = `hsla(${hue},94%,72%,.52)`;
            ctx.lineWidth = 1.2;
            ctx.arc(center.x, center.y, radius * .36, now * .0015, now * .0015 + Math.PI * 1.55);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.fillStyle = `hsla(${hue},82%,23%,.9)`;
          ctx.strokeStyle = `hsla(${hue},95%,74%,.86)`;
          ctx.arc(center.x, center.y, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = `hsl(${hue},95%,84%)`;
          ctx.fillText(
            globalModes.map((mode) => (
              mode === "attractor" ? "A" : mode === "repulsor" ? "R" : mode === "spinner" ? "S" : "G"
            )).join(""),
            center.x,
            center.y + .5,
          );
          if (explosionVisualRef.current > .015) {
            const progress = 1 - explosionVisualRef.current;
            ctx.beginPath();
            ctx.strokeStyle = `hsla(18,98%,68%,${explosionVisualRef.current * .8})`;
            ctx.lineWidth = 1 + explosionVisualRef.current * 3;
            ctx.arc(center.x, center.y, radius * (.18 + progress * 1.05), 0, Math.PI * 2);
            ctx.stroke();
            explosionVisualRef.current *= .94;
          }
        }
        ctx.restore();
      }

      if (hazeRef.current > .02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < projected.length; i += 9) {
          const item = projected[i];
          ctx.beginPath();
          ctx.fillStyle = `hsla(${item.hue},75%,58%,${.014 + hazeRef.current * .032})`;
          ctx.arc(item.sx, item.sy, item.size * (4.2 + hazeRef.current * 3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const item of projected) {
        const { particle, sx, sy, previousSx, previousSy, size, alpha, speedAmount, hue } = item;
        const displayAlpha = solidifyRef.current ? alpha * .22 : alpha;
        const renderModeNow = renderModeRef.current;
        if (renderModeNow === "vectors" || (item.speed * 330 > .7 && size > .75)) {
          const vectorScale = renderModeNow === "vectors" ? 7 + speedAmount * 14 : 2.2;
          ctx.beginPath();
          ctx.strokeStyle = `hsla(${hue},94%,68%,${clamp(displayAlpha * (renderModeNow === "vectors" ? .52 : .18), .015, .7)})`;
          ctx.lineWidth = Math.max(.35, size * (renderModeNow === "vectors" ? .62 : .45));
          ctx.moveTo(sx - (sx - previousSx) * vectorScale, sy - (sy - previousSy) * vectorScale);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        if (renderModeNow === "glow") {
          ctx.beginPath();
          ctx.fillStyle = `hsla(${hue},92%,62%,${clamp(displayAlpha * .13, .01, .2)})`;
          ctx.arc(sx, sy, size * (2.7 + speedAmount * 1.8), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        const saturation = colorModeRef.current === "velocity" ? 96 : particle.heat > .08 ? 100 : 82;
        const lightness = colorModeRef.current === "velocity" ? 58 + speedAmount * 15 : particle.heat > .08 ? 67 : 64;
        ctx.fillStyle = `hsla(${hue},${saturation}%,${lightness}%,${clamp(displayAlpha * .72, .025, .82)})`;
        ctx.arc(sx, sy, renderModeNow === "vectors" ? Math.max(.45, size * .66) : size + particle.heat * 1.7, 0, Math.PI * 2);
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
        const placementKind = emitterToolRef.current;
        const activeHue = placementKind === "speaker" || placementKind === "directionalSpeaker"
          ? speakerBandRef.current * 220
          : placementKind
            ? EMITTER_HUES[placementKind]
            : FORCE_HUES[toolRef.current];
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${activeHue},90%,72%,${pointer.down ? .96 : .58})`;
        ctx.lineWidth = pointer.down ? 1.3 : 1;
        ctx.setLineDash(pointer.down ? [] : [3, 6]);
        ctx.arc(pointer.x, pointer.y, radiusRef.current, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (placementKind) {
          ctx.beginPath();
          ctx.moveTo(pointer.x - 9, pointer.y);
          ctx.lineTo(pointer.x + 9, pointer.y);
          ctx.moveTo(pointer.x, pointer.y - 9);
          ctx.lineTo(pointer.x, pointer.y + 9);
          ctx.stroke();
          ctx.fillStyle = `hsl(${activeHue},95%,84%)`;
          ctx.font = "700 7px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            placementKind === "attractor" ? "G" : placementKind === "repulsor" ? "R" : "S",
            pointer.x,
            pointer.y + .5,
          );
        } else if (toolRef.current === "hose" || toolRef.current === "wind") {
          const direction = hoseDirectionRef.current;
          const normalX = -direction.y;
          const normalY = direction.x;
          const rayLength = radiusRef.current * (1.05 + flowMultiplier(flowModeRef.current, now) * .22);
          ctx.lineWidth = pointer.down ? 1.2 : .75;
          for (const offset of [-.28, 0, .28]) {
            ctx.beginPath();
            ctx.moveTo(
              pointer.x + normalX * radiusRef.current * offset,
              pointer.y + normalY * radiusRef.current * offset,
            );
            ctx.lineTo(
              pointer.x + direction.x * rayLength + normalX * radiusRef.current * offset * .45,
              pointer.y + direction.y * rayLength + normalY * radiusRef.current * offset * .45,
            );
            ctx.stroke();
          }
        }
        if (!placementKind) {
          ctx.beginPath();
          ctx.fillStyle = `hsl(${activeHue},95%,82%)`;
          ctx.arc(pointer.x, pointer.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      frames++;
      if (now - fpsStarted > 750) {
        setFps(Math.round(frames * 1000 / (now - fpsStarted)));
        frames = 0;
        fpsStarted = now;
      }
      if (now - countReportedAt > 500) {
        setDisplayedCount(particlesRef.current.length);
        setCollisionParticleCount(collisionParticlesRef.current.length);
        setCollisionBurstCount(collisionBurstCountRef.current);
        setSoundLevel(latestSoundLevel);
        if (Math.abs(cameraOrbitRef.current) >= 1) {
          const camera = cameraRef.current;
          setCameraReadout({
            zoom: Math.round(camera.zoom * 100),
            yaw: Math.round(camera.yaw * 180 / Math.PI),
            pitch: Math.round(camera.pitch * 180 / Math.PI),
            panX: Math.round(camera.panX),
            panY: Math.round(camera.panY),
          });
        }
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
      panX: Math.round(camera.panX),
      panY: Math.round(camera.panY),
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
  const selectedEmitter = fieldEmitters.find((emitter) => emitter.id === selectedEmitterId) ?? null;
  const selectedEmitterLabel = selectedEmitter
    ? EMITTER_OPTIONS.find((option) => option.id === selectedEmitter.kind)?.label ?? "Effector"
    : "";
  const activeLabel = emitterTool
    ? `${EMITTER_OPTIONS.find((item) => item.id === emitterTool)?.label ?? "Field"} emitter`
    : TOOLS.find((item) => item.id === tool)?.label ?? "Magnet";
  const meshQuality = meshResolution >= 88 ? "Ultra" : meshResolution >= 56 ? "High" : meshResolution >= 36 ? "Studio" : "Draft";
  const meshReady = solidify && !meshing && meshStats.faces > 0;
  const burstNodeDiameter = 4.5 * burstNodeSize / 100;
  const burstStrutDiameter = 2.1 * burstStrutThickness / 100;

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
          <div className={`rail-section dynamics-control ${tool === "hose" || tool === "wind" ? "flow-active" : ""}`}>
            <div className="rail-head"><span>AIR FLOW</span><b>drag to aim</b></div>
            <fieldset className="rail-choice" aria-label="Air flow behavior">
              {FLOW_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={flowMode === mode.id ? "active" : ""}
                  aria-pressed={flowMode === mode.id}
                  onClick={() => setFlowMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </fieldset>
            <div className="rail-subhead">PARTICLE COLOR</div>
            <fieldset className="rail-choice" aria-label="Particle color mode">
              {COLOR_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={colorMode === mode.id ? "active" : ""}
                  aria-pressed={colorMode === mode.id}
                  onClick={() => setColorMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </fieldset>
            <div className="rail-subhead">DISPLAY</div>
            <fieldset className="rail-choice" aria-label="Particle display mode">
              {RENDER_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={renderMode === mode.id ? "active" : ""}
                  aria-pressed={renderMode === mode.id}
                  onClick={() => setRenderMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </fieldset>
            <button
              type="button"
              className={`rail-toggle ${trailsEnabled ? "active" : ""}`}
              aria-pressed={trailsEnabled}
              onClick={() => setTrailsEnabled((enabled) => !enabled)}
            >
              <span>Particle trails</span><b>{trailsEnabled ? "ON" : "OFF"}</b>
            </button>
            <label className={`rail-control ${trailsEnabled ? "" : "disabled"}`}>
              <span>Trail intensity</span><b>{trailIntensity}%</b>
              <input
                aria-label="Particle trail intensity"
                type="range"
                min="0"
                max="100"
                value={trailIntensity}
                disabled={!trailsEnabled}
                onChange={(event) => setTrailIntensity(+event.target.value)}
              />
            </label>
            <label className={`rail-control ${trailsEnabled ? "" : "disabled"}`}>
              <span>Trail length</span><b>{trailLength}%</b>
              <input
                aria-label="Particle trail length"
                type="range"
                min="5"
                max="100"
                value={trailLength}
                disabled={!trailsEnabled}
                onChange={(event) => setTrailLength(+event.target.value)}
              />
            </label>
          </div>
          <div className={`rail-section emitter-control ${emitterTool ? "placing" : ""}`}>
            <div className="rail-head">
              <span>3D EMITTERS</span><b>{fieldEmitters.length}</b>
            </div>
            <fieldset className="emitter-choice" aria-label="Persistent 3D emitter type">
              {EMITTER_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={emitterTool === option.id ? `active emitter-${option.id}` : ""}
                  aria-pressed={emitterTool === option.id}
                  onClick={() => chooseEmitterTool(option.id)}
                >
                  <span>{option.glyph}</span>{option.label}
                </button>
              ))}
            </fieldset>
            <small className="emitter-help">
              LEFT place/select/drag · RIGHT marker remove · Cannon aims toward scene center
            </small>
            <small className="emitter-help">
              Each speaker has its own area, power, frequency, and Push/Pull/Wave/Vortex mode.
            </small>
            <label className="rail-control">
              <span>Placement depth</span><b>{placementDepth > 0 ? "+" : ""}{placementDepth}</b>
              <input
                aria-label="3D emitter placement depth"
                type="range"
                min="-100"
                max="100"
                value={placementDepth}
                onChange={(event) => setPlacementDepth(+event.target.value)}
              />
            </label>
            <label className={`rail-control ${
              emitterTool === "speaker" || emitterTool === "directionalSpeaker" ? "" : "disabled"
            }`}>
              <span>Speaker frequency</span><b>{speakerFrequencyLabel(speakerBand / 100)}</b>
              <input
                aria-label="3D speaker frequency"
                type="range"
                min="0"
                max="100"
                value={speakerBand}
                disabled={emitterTool !== "speaker" && emitterTool !== "directionalSpeaker"}
                onChange={(event) => setSpeakerBand(+event.target.value)}
              />
            </label>
            {fieldEmitters.length > 0 && (
              <>
                <p className="rail-subhead">PLACED EFFECTORS</p>
                <fieldset className="placed-emitter-list" aria-label="Placed effectors">
                  {fieldEmitters.map((emitter) => {
                    const option = EMITTER_OPTIONS.find((item) => item.id === emitter.kind);
                    return (
                      <button
                        key={emitter.id}
                        type="button"
                        className={selectedEmitterId === emitter.id ? "active" : ""}
                        aria-pressed={selectedEmitterId === emitter.id}
                        title={`${option?.label ?? "Effector"} ${emitter.id} · right-click to remove`}
                        onClick={() => selectFieldEmitter(emitter.id)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          replaceFieldEmitters(
                            fieldEmittersRef.current.filter((item) => item.id !== emitter.id),
                          );
                        }}
                      >
                        <span>{option?.glyph ?? "•"}</span>
                        {option?.label ?? "Field"} {emitter.id}
                      </button>
                    );
                  })}
                </fieldset>
              </>
            )}
            {selectedEmitter && (
              <div className="emitter-position-editor">
                <div className="emitter-position-head">
                  <span>{selectedEmitterLabel} {selectedEmitter.id}</span>
                  <b>POSITION</b>
                </div>
                {(["x", "y", "z"] as const).map((axis) => (
                  <label className={`rail-control axis-${axis}`} key={axis}>
                    <span>{axis.toUpperCase()} axis</span>
                    <b>{selectedEmitter[axis].toFixed(2)}</b>
                    <input
                      aria-label={`Selected effector ${axis.toUpperCase()} position`}
                      type="range"
                      min="-500"
                      max="500"
                      step="1"
                      value={Math.round(selectedEmitter[axis] * 100)}
                      onChange={(event) => {
                        updateSelectedEmitterAxis(axis, +event.target.value / 100);
                      }}
                    />
                  </label>
                ))}
                <p className="emitter-editor-subhead">INDIVIDUAL FIELD</p>
                <label className="rail-control">
                  <span>Effect area</span>
                  <b>{selectedEmitter.radius.toFixed(2)}</b>
                  <input
                    aria-label="Selected effector effect area"
                    type="range"
                    min="25"
                    max="350"
                    step="1"
                    value={Math.round(selectedEmitter.radius * 100)}
                    onChange={(event) => {
                      updateSelectedEmitterSettings({
                        radius: clamp(+event.target.value / 100, .25, 3.5),
                      });
                    }}
                  />
                </label>
                <label className="rail-control">
                  <span>Individual power</span>
                  <b>{Math.round(selectedEmitter.strength * 100)}%</b>
                  <input
                    aria-label="Selected effector individual power"
                    type="range"
                    min="0"
                    max="300"
                    step="1"
                    value={Math.round(selectedEmitter.strength * 100)}
                    onChange={(event) => {
                      updateSelectedEmitterSettings({
                        strength: clamp(+event.target.value / 100, 0, 3),
                      });
                    }}
                  />
                </label>
                {(selectedEmitter.kind === "speaker"
                  || selectedEmitter.kind === "directionalSpeaker") && (
                  <>
                    <fieldset
                      className="speaker-mode-choice"
                      aria-label="Selected speaker force mode"
                    >
                      {SPEAKER_FORCE_MODES.map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          className={(selectedEmitter.speakerMode ?? "push") === mode.id
                            ? "active"
                            : ""}
                          aria-pressed={(selectedEmitter.speakerMode ?? "push") === mode.id}
                          onClick={() => updateSelectedEmitterSettings({
                            speakerMode: mode.id,
                          })}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </fieldset>
                    <label className="rail-control">
                      <span>Frequency</span>
                      <b>{speakerFrequencyLabel(selectedEmitter.frequency)}</b>
                      <input
                        aria-label="Selected speaker individual frequency"
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={Math.round(selectedEmitter.frequency * 100)}
                        onChange={(event) => {
                          updateSelectedEmitterSettings({
                            frequency: clamp(+event.target.value / 100, 0, 1),
                          });
                        }}
                      />
                    </label>
                  </>
                )}
                <small>Drag the selected marker to move in view · use X/Y/Z for exact depth</small>
                <button
                  type="button"
                  className="remove-selected-emitter"
                  onClick={() => {
                    replaceFieldEmitters(
                      fieldEmittersRef.current.filter((item) => item.id !== selectedEmitter.id),
                    );
                  }}
                >
                  REMOVE SELECTED
                </button>
              </div>
            )}
            <button
              type="button"
              className={`rail-toggle ${fieldMarkersVisible ? "active" : ""}`}
              aria-pressed={fieldMarkersVisible}
              onClick={() => setFieldMarkersVisible((visible) => !visible)}
            >
              <span>Show field markers</span><b>{fieldMarkersVisible ? "VISIBLE" : "HIDDEN"}</b>
            </button>
            <p className="rail-subhead">FIELD TUNING</p>
            <label className="rail-control">
              <span>Gravity gain</span><b>{gravityGain}%</b>
              <input
                aria-label="Gravity effector gain"
                type="range"
                min="0"
                max="200"
                value={gravityGain}
                onChange={(event) => setGravityGain(+event.target.value)}
              />
            </label>
            <label className="rail-control">
              <span>Repulsion gain</span><b>{repulsionGain}%</b>
              <input
                aria-label="Repulsion effector gain"
                type="range"
                min="0"
                max="200"
                value={repulsionGain}
                onChange={(event) => setRepulsionGain(+event.target.value)}
              />
            </label>
            <label className="rail-control">
              <span>Master speaker gain</span><b>{speakerGain}%</b>
              <input
                aria-label="Master speaker effector gain"
                type="range"
                min="0"
                max="200"
                value={speakerGain}
                onChange={(event) => setSpeakerGain(+event.target.value)}
              />
            </label>
            <label className="rail-control">
              <span>Field softening</span><b>{fieldSoftening}%</b>
              <input
                aria-label="Field center softening"
                type="range"
                min="0"
                max="100"
                value={fieldSoftening}
                onChange={(event) => setFieldSoftening(+event.target.value)}
              />
            </label>
            <button
              type="button"
              className="clear-emitters"
              disabled={fieldEmitters.length === 0}
              onClick={() => replaceFieldEmitters([])}
            >
              CLEAR ALL EMITTERS
            </button>
          </div>
          <div className="rail-section global-field-control">
            <div className="rail-head">
              <span>GLOBAL FIELD</span>
              <b>{globalFieldModes.length === 0 ? "OFF" : `${globalFieldModes.length} STACK · ${Math.min(clusterLoad, 999)}%`}</b>
            </div>
            <fieldset className="rail-choice global-field-choice" aria-label="Combined global center effectors">
              <button
                type="button"
                className={globalFieldModes.length === 0 ? "active" : ""}
                aria-pressed={globalFieldModes.length === 0}
                onClick={clearGlobalFields}
              >
                Off
              </button>
              {GLOBAL_FIELD_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={globalFieldModes.includes(option.id) ? "active" : ""}
                  aria-pressed={globalFieldModes.includes(option.id)}
                  onClick={() => chooseGlobalField(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </fieldset>
            <small className="emitter-help">Select multiple effects to combine their forces at the center.</small>
            <label className={`rail-control ${globalFieldModes.length === 0 ? "disabled" : ""}`}>
              <span>Global strength</span><b>{globalFieldStrength}%</b>
              <input
                aria-label="Global effector strength"
                type="range"
                min="0"
                max="200"
                value={globalFieldStrength}
                disabled={globalFieldModes.length === 0}
                onChange={(event) => setGlobalFieldStrength(+event.target.value)}
              />
            </label>
            <label className={`rail-control ${globalFieldModes.length === 0 ? "disabled" : ""}`}>
              <span>Cluster size</span><b>{clusterRadius}%</b>
              <input
                aria-label="Critical cluster size"
                type="range"
                min="10"
                max="100"
                value={clusterRadius}
                disabled={globalFieldModes.length === 0}
                onChange={(event) => setClusterRadius(+event.target.value)}
              />
            </label>
            <button
              type="button"
              className={`rail-toggle ${criticalMassEnabled ? "active" : ""}`}
              aria-pressed={criticalMassEnabled}
              disabled={globalFieldModes.length === 0}
              onClick={() => setCriticalMassEnabled((enabled) => !enabled)}
            >
              <span>Critical-mass burst</span><b>{criticalMassEnabled ? "ARMED" : "OFF"}</b>
            </button>
            <label className={`rail-control ${
              globalFieldModes.length > 0 && criticalMassEnabled ? "" : "disabled"
            }`}>
              <span>Critical mass</span><b>{criticalMass}%</b>
              <input
                aria-label="Critical mass threshold"
                type="range"
                min="10"
                max="95"
                value={criticalMass}
                disabled={globalFieldModes.length === 0 || !criticalMassEnabled}
                onChange={(event) => setCriticalMass(+event.target.value)}
              />
            </label>
            <label className={`rail-control ${
              globalFieldModes.length > 0 && criticalMassEnabled ? "" : "disabled"
            }`}>
              <span>Explosion power</span><b>{explosionStrength}%</b>
              <input
                aria-label="Critical mass explosion power"
                type="range"
                min="10"
                max="200"
                value={explosionStrength}
                disabled={globalFieldModes.length === 0 || !criticalMassEnabled}
                onChange={(event) => setExplosionStrength(+event.target.value)}
              />
            </label>
            <small className="emitter-help">
              {explosionCount > 0
                ? `${explosionCount} burst${explosionCount === 1 ? "" : "s"} · reloads after particles regroup`
                : "Galaxy adds orbital gravity; burst triggers when cluster mass reaches threshold"}
            </small>
          </div>
          <div className={`rail-section sound-control ${audioPlaying && audioReactive ? "sound-active" : ""}`}>
            <div className="rail-head">
              <span>SOUND FIELD</span>
              <b>{audioPlaying ? `${soundLevel}%` : musicName ? "READY" : "OFF"}</b>
            </div>
            <label className={`music-upload ${recording ? "disabled" : ""}`}>
              <input
                aria-label="Load music file"
                type="file"
                accept="audio/*"
                disabled={recording}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadMusic(file);
                  event.target.value = "";
                }}
              />
              <span>LOAD MUSIC</span>
              <b title={musicName}>{musicName || "MP3 / WAV"}</b>
            </label>
            <div className="sound-actions">
              <button
                type="button"
                disabled={!musicName}
                onClick={() => void toggleMusic()}
              >
                {audioPlaying ? "Ⅱ PAUSE" : "▶ PLAY"}
              </button>
              <button
                type="button"
                className={audioReactive ? "active" : ""}
                aria-pressed={audioReactive}
                disabled={!musicName}
                onClick={() => setAudioReactive((enabled) => !enabled)}
              >
                3D FORCE
              </button>
            </div>
            <div className="sound-spectrum" role="img" aria-label="Sound frequency colors from low red to high blue">
              <span>LOW</span><i /><span>HIGH</span>
            </div>
            <label className={`rail-control ${musicName ? "" : "disabled"}`}>
              <span>Sensitivity</span><b>{audioSensitivity}%</b>
              <input
                aria-label="Sound force sensitivity"
                type="range"
                min="0"
                max="200"
                value={audioSensitivity}
                disabled={!musicName}
                onChange={(event) => setAudioSensitivity(+event.target.value)}
              />
            </label>
            <div
              className="sound-meter"
              role="progressbar"
              aria-label="Sound level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={soundLevel}
            >
              <i style={{ width: `${soundLevel}%` }} />
            </div>
            <button
              type="button"
              className={`record-button ${recording ? "recording" : ""}`}
              onClick={recording ? stopRecording : startRecording}
            >
              {recording ? "■ STOP + SAVE" : "● RECORD VIDEO"}
            </button>
            <small className="media-message">{mediaMessage}</small>
          </div>
          <div className="rail-section particle-control">
            <div className="rail-head">
              <span>POINTS</span>
              <b>
                {displayedCount.toLocaleString()}
                {collisionParticleCount > 0 ? ` + ${collisionParticleCount}` : ""}
              </b>
            </div>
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
            <button
              type="button"
              className={`rail-toggle collision-toggle ${collisionsEnabled ? "active" : ""}`}
              aria-pressed={collisionsEnabled}
              onClick={() => {
                setCollisionsEnabled((enabled) => {
                  if (enabled) {
                    collisionParticlesRef.current = [];
                    setCollisionParticleCount(0);
                  }
                  return !enabled;
                });
              }}
            >
              <span>Particle collisions</span>
              <b>{collisionsEnabled ? "3 GEN" : "OFF"}</b>
            </button>
            <small className="emitter-help">
              Impact births: {collisionBurstCount.toLocaleString()} · four fading children per collision
            </small>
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
              const motion = Math.sqrt(pointer.dx ** 2 + pointer.dy ** 2);
              if (
                motion > .4
                && (toolRef.current === "hose" || toolRef.current === "wind")
                && !emitterToolRef.current
                && pointer.mode !== "orbit"
                && pointer.mode !== "pan"
              ) {
                hoseDirectionRef.current = {
                  x: pointer.dx / motion,
                  y: pointer.dy / motion,
                };
              }
              if (!pointer.down) return;
              const camera = cameraRef.current;
              if (pointer.mode === "moveEmitter") {
                const selectedId = selectedEmitterIdRef.current;
                if (selectedId === null) return;
                const position = screenPointToWorld(
                  x,
                  y,
                  moveEmitterViewZRef.current,
                  camera,
                  box.width,
                  box.height,
                );
                updateFieldEmitterPosition(selectedId, {
                  x: position.x + moveEmitterOffsetRef.current.x,
                  y: position.y + moveEmitterOffsetRef.current.y,
                  z: position.z + moveEmitterOffsetRef.current.z,
                });
              } else if (pointer.mode === "orbit") {
                camera.yaw += pointer.dx * .008;
                camera.pitch = clamp(camera.pitch + pointer.dy * .008, -1.45, 1.45);
                updateCameraReadout();
              } else if (pointer.mode === "pan") {
                camera.panX += pointer.dx;
                camera.panY += pointer.dy;
                updateCameraReadout();
              } else if (
                pointer.mode === "sculpt"
                && toolRef.current !== "hose"
                && toolRef.current !== "wind"
                && performance.now() - lastApplyRef.current > 12
              ) {
                applyBrushRef.current(x, y);
                lastApplyRef.current = performance.now();
              }
            }}
            onPointerDown={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const x = event.clientX - box.left;
              const y = event.clientY - box.top;
              const emitterKind = emitterToolRef.current;
              if (event.button === 2 && fieldMarkersVisibleRef.current) {
                const removed = removeFieldEmitter(x, y, box.width, box.height);
                if (removed) {
                  pointerRef.current = {
                    x, y, lastX: x, lastY: y, dx: 0, dy: 0,
                    down: false, inside: true, mode: "idle", applied: false,
                  };
                  return;
                }
              }
              const shouldOrbit = event.button === 2 || (event.button === 0 && event.altKey);
              const shouldPan = event.button === 1 || (event.button === 0 && event.shiftKey);
              if (
                event.button === 0
                && !shouldOrbit
                && !shouldPan
                && fieldMarkersVisibleRef.current
              ) {
                const selectedEmitter = findFieldEmitterAt(x, y, box.width, box.height);
                if (selectedEmitter) {
                  selectFieldEmitter(selectedEmitter.id);
                  const projectedEmitter = projectPoint(
                    selectedEmitter,
                    cameraRef.current,
                    box.width,
                    box.height,
                  );
                  moveEmitterViewZRef.current = projectedEmitter.z;
                  const pointerWorld = screenPointToWorld(
                    x,
                    y,
                    projectedEmitter.z,
                    cameraRef.current,
                    box.width,
                    box.height,
                  );
                  moveEmitterOffsetRef.current = {
                    x: selectedEmitter.x - pointerWorld.x,
                    y: selectedEmitter.y - pointerWorld.y,
                    z: selectedEmitter.z - pointerWorld.z,
                  };
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pointerRef.current = {
                    x, y, lastX: x, lastY: y, dx: 0, dy: 0,
                    down: true, inside: true, mode: "moveEmitter", applied: false,
                  };
                  return;
                }
              }
              if (emitterKind) {
                pointerRef.current = {
                  x, y, lastX: x, lastY: y, dx: 0, dy: 0,
                  down: false, inside: true, mode: "idle", applied: false,
                };
                if (event.button === 0) {
                  placeFieldEmitter(emitterKind, x, y, box.width, box.height);
                }
                return;
              }
              event.currentTarget.setPointerCapture(event.pointerId);
              pointerRef.current = {
                  x, y, lastX: x, lastY: y, dx: 0, dy: 0,
                  down: true, inside: true,
                  mode: shouldOrbit ? "orbit" : shouldPan ? "pan" : "sculpt",
                  applied: false,
                };
              if (!shouldOrbit && !shouldPan) {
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
              <span>{colorMode.toUpperCase()} COLOR</span>
              {fieldEmitters.length > 0 && <span>{fieldEmitters.length} EMITTERS</span>}
              {globalFieldModes.length > 0 && (
                <span>{globalFieldModes.map((mode) => mode.toUpperCase()).join("+")} {Math.min(clusterLoad, 999)}% MASS</span>
              )}
              {!fieldMarkersVisible && <span>MARKERS HIDDEN</span>}
              {audioPlaying && audioReactive && <span>{soundLevel}% SOUND</span>}
              {collisionParticleCount > 0 && <span>+{collisionParticleCount} COLLISION SPARKS</span>}
              <span>{cameraReadout.zoom}% ZOOM</span>
            </div>
          </div>
          <section className="mesh-panel" aria-label="Solid mesh controls" hidden={!solidify}>
            <div className="mesh-panel-head">
              <div>
                <span>{solidStyle === "goo" ? "ORGANIC GOO" : "PARTICLE BURST"}</span>
                <strong>
                  {meshing
                    ? "Building printable mesh…"
                    : meshReady
                      ? solidStyle === "goo"
                        ? "Watertight organic shell ready"
                        : "Closed nodes + reinforced struts ready"
                      : "Preparing printable geometry…"}
                </strong>
              </div>
              <i className={meshing ? "working" : "ready"} aria-hidden="true" />
            </div>
            <fieldset className="mesh-style-choice" aria-label="Solidification style">
              <button
                type="button"
                className={solidStyle === "goo" ? "active" : ""}
                aria-pressed={solidStyle === "goo"}
                onClick={() => setSolidStyle("goo")}
              >
                <b>GOO</b>
                <span>blobby shell</span>
              </button>
              <button
                type="button"
                className={solidStyle === "burst" ? "active" : ""}
                aria-pressed={solidStyle === "burst"}
                onClick={() => setSolidStyle("burst")}
              >
                <b>BURST</b>
                <span>balls + struts</span>
              </button>
            </fieldset>
            <label className="mesh-control">
              <span>{solidStyle === "goo" ? "Surface density" : "Primitive detail"}</span>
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
            {solidStyle === "goo" ? (
              <>
                <label className="mesh-control">
                  <span>Goo character</span>
                  <b>{gooCharacter}%</b>
                  <input
                    aria-label="Organic goo character"
                    type="range"
                    min="0"
                    max="140"
                    step="1"
                    value={gooCharacter}
                    onChange={(event) => setGooCharacter(+event.target.value)}
                  />
                </label>
                <label className="mesh-control">
                  <span>Surface relaxation</span>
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
                <small className="mesh-print-note">
                  Organic lobes preserve the particle silhouette while relaxation rounds the joins.
                </small>
              </>
            ) : (
              <>
                <label className="mesh-control">
                  <span>Particle ball size</span>
                  <b>{burstNodeDiameter.toFixed(1)} mm</b>
                  <input
                    aria-label="Printable particle ball size"
                    type="range"
                    min="50"
                    max="180"
                    step="5"
                    value={burstNodeSize}
                    onChange={(event) => setBurstNodeSize(+event.target.value)}
                  />
                </label>
                <label className="mesh-control">
                  <span>Connector thickness</span>
                  <b>{burstStrutDiameter.toFixed(1)} mm</b>
                  <input
                    aria-label="Printable connector thickness"
                    type="range"
                    min="60"
                    max="180"
                    step="5"
                    value={burstStrutThickness}
                    onChange={(event) => setBurstStrutThickness(+event.target.value)}
                  />
                </label>
                <small className="mesh-print-note">
                  Every particle becomes a closed ball connected to a reinforced center hub by a tapered strut.
                </small>
              </>
            )}
            <div className="mesh-metrics">
              <span><b>{meshStats.vertices.toLocaleString()}</b> vertices</span>
              <span><b>{meshStats.faces.toLocaleString()}</b> triangles</span>
              <span>
                <b>{solidStyle === "burst" ? burstStrutDiameter.toFixed(1) : "50"}</b>
                {solidStyle === "burst" ? "mm strut" : "mm scale"}
              </span>
            </div>
            <div className="mesh-actions">
              <button onClick={rebuildSolid} disabled={meshing}>↻ REMESH</button>
              <button onClick={() => exportMesh("obj")} disabled={!meshReady}>OBJ</button>
              <button onClick={() => exportMesh("stl")} disabled={!meshReady}>STL</button>
            </div>
          </section>
          <div className="active-brush">
            <span className={brushPulse ? "pulse" : ""}>{activeLabel}</span>
            <small>
              {emitterTool
                ? `depth ${placementDepth > 0 ? "+" : ""}${placementDepth} · left place · right remove`
                : tool === "hose" || tool === "wind"
                ? `${flowMode} flow · drag to aim`
                : `${renderMode} · ${trailsEnabled ? "trails on" : "trails off"}`}
            </small>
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
          <section className="camera-motion-panel" aria-label="Camera animation and screen pan controls">
            <div className="camera-motion-head">
              <span>CAMERA MOTION</span>
              <b>{cameraOrbit === 0 ? "STILL" : cameraOrbit > 0 ? "ORBIT +" : "ORBIT −"}</b>
            </div>
            <label>
              <span>Orbit</span><b>{cameraOrbit}</b>
              <input
                aria-label="Automatic camera orbit direction and speed"
                type="range"
                min="-100"
                max="100"
                value={cameraOrbit}
                onChange={(event) => setCameraOrbit(+event.target.value)}
              />
            </label>
            <label>
              <span>Pan X</span><b>{cameraReadout.panX}</b>
              <input
                aria-label="Camera screen pan horizontal"
                type="range"
                min="-400"
                max="400"
                value={cameraReadout.panX}
                onChange={(event) => {
                  cameraRef.current.panX = +event.target.value;
                  updateCameraReadout();
                }}
              />
            </label>
            <label>
              <span>Pan Y</span><b>{cameraReadout.panY}</b>
              <input
                aria-label="Camera screen pan vertical"
                type="range"
                min="-300"
                max="300"
                value={cameraReadout.panY}
                onChange={(event) => {
                  cameraRef.current.panY = +event.target.value;
                  updateCameraReadout();
                }}
              />
            </label>
            <small>0 orbit = still · middle-drag or Shift+left also pans</small>
          </section>
          <div className="viewport-hint">
            <span><b>LEFT</b> {emitterTool ? "place / drag effector" : "sculpt / drag effector"}</span>
            <span><b>RIGHT</b> marker remove / elsewhere orbit</span>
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
