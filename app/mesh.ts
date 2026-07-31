export type Point3D = { x: number; y: number; z: number };
export type Triangle = [number, number, number];

export type SolidMesh = {
  vertices: Point3D[];
  faces: Triangle[];
  preview?: {
    vertices: Point3D[];
    faces: Triangle[];
  };
};

const EXPORT_SCALE = 50;
const SURFACE_NEIGHBORS = 8;
const CUBE_FACES = [
  { normal: { x: 1, y: 0, z: 0 }, u: { x: 0, y: 0, z: -1 }, v: { x: 0, y: 1, z: 0 } },
  { normal: { x: -1, y: 0, z: 0 }, u: { x: 0, y: 0, z: 1 }, v: { x: 0, y: 1, z: 0 } },
  { normal: { x: 0, y: 1, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: -1 } },
  { normal: { x: 0, y: -1, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 } },
  { normal: { x: 0, y: 0, z: 1 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 } },
  { normal: { x: 0, y: 0, z: -1 }, u: { x: -1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 } },
] as const;

function length(point: Point3D) {
  return Math.sqrt(point.x ** 2 + point.y ** 2 + point.z ** 2);
}

function sampleSurfaceRadius(direction: Point3D, candidates: Point3D[]) {
  const scores = Array<number>(SURFACE_NEIGHBORS).fill(-Infinity);
  const radii = Array<number>(SURFACE_NEIGHBORS).fill(1);

  for (const point of candidates) {
    const radius = length(point);
    if (radius < .02) continue;
    const score = (point.x * direction.x + point.y * direction.y + point.z * direction.z) / radius;
    if (score <= scores[SURFACE_NEIGHBORS - 1]) continue;

    let slot = SURFACE_NEIGHBORS - 1;
    while (slot > 0 && score > scores[slot - 1]) {
      scores[slot] = scores[slot - 1];
      radii[slot] = radii[slot - 1];
      slot--;
    }
    scores[slot] = score;
    radii[slot] = radius;
  }

  let weightedRadius = 0;
  let totalWeight = 0;
  for (let index = 0; index < SURFACE_NEIGHBORS; index++) {
    if (!Number.isFinite(scores[index])) continue;
    const weight = Math.max(.0001, (scores[index] + 1) ** 12);
    weightedRadius += radii[index] * weight;
    totalWeight += weight;
  }
  return Math.max(.12, Math.min(2.4, totalWeight ? weightedRadius / totalWeight : 1));
}

function normalize(point: Point3D) {
  const magnitude = length(point) || 1;
  return {
    x: point.x / magnitude,
    y: point.y / magnitude,
    z: point.z / magnitude,
  };
}

function organicSurfaceRadius(
  direction: Point3D,
  candidates: Point3D[],
  baseRadius: number,
  character: number,
) {
  const amount = Math.max(0, Math.min(1.4, character));
  if (amount <= 0) return baseRadius;

  const broadWave = (
    Math.sin(direction.x * 5.1 + direction.y * 1.7)
    * Math.cos(direction.z * 4.3 - direction.y * 2.1)
    + Math.sin((direction.x - direction.z) * 3.6 + direction.y * 2.8) * .55
  ) / 1.55;
  let localBulge = 0;
  const seedStep = Math.max(1, Math.floor(candidates.length / 18));
  for (let index = 0; index < candidates.length; index += seedStep) {
    const seed = normalize(candidates[index]);
    const alignment = seed.x * direction.x + seed.y * direction.y + seed.z * direction.z;
    const influence = Math.max(0, (alignment - .72) / .28) ** 4;
    const seedStrength = .035 + (Math.sin(index * 1.917) * .5 + .5) * .025;
    localBulge = Math.max(localBulge, influence * seedStrength);
  }
  const lowerBulb = Math.max(0, -direction.y - .12) ** 3 * .045;
  const modulation = 1 + amount * (broadWave * .038 + localBulge + lowerBulb);
  return Math.max(.12, Math.min(2.4, baseRadius * modulation));
}

function smoothMesh(mesh: SolidMesh, iterations: number, featureRetention = 0) {
  if (iterations <= 0) return mesh;
  const adjacency = Array.from({ length: mesh.vertices.length }, () => new Set<number>());
  for (const [a, b, c] of mesh.faces) {
    adjacency[a].add(b); adjacency[a].add(c);
    adjacency[b].add(a); adjacency[b].add(c);
    adjacency[c].add(a); adjacency[c].add(b);
  }

  const directions = mesh.vertices.map(normalize);
  let radii = mesh.vertices.map(length);
  const originalRadii = [...radii];
  for (let pass = 0; pass < iterations; pass++) {
    const next = radii.map((radius, index) => {
      const neighbors = adjacency[index];
      if (neighbors.size === 0) return radius;
      let neighborRadius = 0;
      for (const neighbor of neighbors) {
        neighborRadius += radii[neighbor];
      }
      const blend = .31;
      return radius * (1 - blend) + (neighborRadius / neighbors.size) * blend;
    });
    radii = next;
  }
  const retained = Math.max(0, Math.min(.35, featureRetention));
  if (retained > 0) {
    radii = radii.map((radius, index) =>
      radius * (1 - retained) + originalRadii[index] * retained
    );
  }
  return {
    vertices: directions.map((direction, index) => ({
      x: direction.x * radii[index],
      y: direction.y * radii[index],
      z: direction.z * radii[index],
    })),
    faces: mesh.faces,
  };
}

export function buildSolidMesh(
  points: Point3D[],
  resolution: number,
  smoothing: number,
  gooCharacter = .7,
): SolidMesh {
  const usable = points.filter((point) =>
    Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z) && length(point) > .02
  );
  if (usable.length < 12) return { vertices: [], faces: [] };

  const byRadius = usable
    .map((point) => ({ point, radius: length(point) }))
    .sort((a, b) => b.radius - a.radius);
  const candidateCount = Math.max(12, Math.ceil(byRadius.length * .62));
  const candidates = byRadius.slice(0, candidateCount).map(({ point }) => point);

  const faceSegments = Math.max(8, Math.min(36, Math.round(resolution * .32)));
  const vertices: Point3D[] = [];
  const faces: Triangle[] = [];
  const vertexByDirection = new Map<string, number>();

  const vertexForDirection = (direction: Point3D) => {
    const key = `${direction.x.toFixed(9)}:${direction.y.toFixed(9)}:${direction.z.toFixed(9)}`;
    const existing = vertexByDirection.get(key);
    if (existing !== undefined) return existing;
    const sampledRadius = sampleSurfaceRadius(direction, candidates);
    const radius = organicSurfaceRadius(direction, candidates, sampledRadius, gooCharacter);
    const index = vertices.length;
    vertices.push({
      x: direction.x * radius,
      y: direction.y * radius,
      z: direction.z * radius,
    });
    vertexByDirection.set(key, index);
    return index;
  };

  for (const face of CUBE_FACES) {
    const grid: number[][] = [];
    for (let row = 0; row <= faceSegments; row++) {
      const v = -1 + row * 2 / faceSegments;
      const indices: number[] = [];
      for (let column = 0; column <= faceSegments; column++) {
        const u = -1 + column * 2 / faceSegments;
        const direction = normalize({
          x: face.normal.x + face.u.x * u + face.v.x * v,
          y: face.normal.y + face.u.y * u + face.v.y * v,
          z: face.normal.z + face.u.z * u + face.v.z * v,
        });
        indices.push(vertexForDirection(direction));
      }
      grid.push(indices);
    }
    for (let row = 0; row < faceSegments; row++) {
      for (let column = 0; column < faceSegments; column++) {
        const a = grid[row][column];
        const b = grid[row][column + 1];
        const c = grid[row + 1][column + 1];
        const d = grid[row + 1][column];
        faces.push([a, b, c], [a, c, d]);
      }
    }
  }

  return smoothMesh(
    { vertices, faces },
    Math.max(0, Math.min(8, Math.round(smoothing))),
    .12 + Math.max(0, Math.min(1.4, gooCharacter)) * .1,
  );
}

type MutableGeometry = {
  vertices: Point3D[];
  faces: Triangle[];
};

const ICOSPHERE_CACHE = new Map<number, MutableGeometry>();

function unitIcosphere(subdivisions: number) {
  const level = Math.max(0, Math.min(1, Math.round(subdivisions)));
  const cached = ICOSPHERE_CACHE.get(level);
  if (cached) return cached;

  const golden = (1 + Math.sqrt(5)) / 2;
  const vertices = [
    { x: -1, y: golden, z: 0 }, { x: 1, y: golden, z: 0 },
    { x: -1, y: -golden, z: 0 }, { x: 1, y: -golden, z: 0 },
    { x: 0, y: -1, z: golden }, { x: 0, y: 1, z: golden },
    { x: 0, y: -1, z: -golden }, { x: 0, y: 1, z: -golden },
    { x: golden, y: 0, z: -1 }, { x: golden, y: 0, z: 1 },
    { x: -golden, y: 0, z: -1 }, { x: -golden, y: 0, z: 1 },
  ].map(normalize);
  let faces: Triangle[] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  for (let pass = 0; pass < level; pass++) {
    const midpointByEdge = new Map<string, number>();
    const midpoint = (a: number, b: number) => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const existing = midpointByEdge.get(key);
      if (existing !== undefined) return existing;
      const point = normalize({
        x: (vertices[a].x + vertices[b].x) * .5,
        y: (vertices[a].y + vertices[b].y) * .5,
        z: (vertices[a].z + vertices[b].z) * .5,
      });
      const index = vertices.length;
      vertices.push(point);
      midpointByEdge.set(key, index);
      return index;
    };
    const nextFaces: Triangle[] = [];
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      nextFaces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = nextFaces;
  }

  const geometry = { vertices, faces };
  ICOSPHERE_CACHE.set(level, geometry);
  return geometry;
}

function appendIcosphere(
  geometry: MutableGeometry,
  center: Point3D,
  radius: number,
  subdivisions: number,
) {
  const sphere = unitIcosphere(subdivisions);
  const offset = geometry.vertices.length;
  for (const vertex of sphere.vertices) {
    geometry.vertices.push({
      x: center.x + vertex.x * radius,
      y: center.y + vertex.y * radius,
      z: center.z + vertex.z * radius,
    });
  }
  for (const [a, b, c] of sphere.faces) {
    geometry.faces.push([a + offset, b + offset, c + offset]);
  }
}

function cross(a: Point3D, b: Point3D) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function appendTaperedStrut(
  geometry: MutableGeometry,
  start: Point3D,
  end: Point3D,
  startRadius: number,
  endRadius: number,
  sides: number,
) {
  const axis = { x: end.x - start.x, y: end.y - start.y, z: end.z - start.z };
  const axisLength = length(axis);
  if (axisLength < .01) return;
  const direction = normalize(axis);
  const helper = Math.abs(direction.y) < .88
    ? { x: 0, y: 1, z: 0 }
    : { x: 1, y: 0, z: 0 };
  const basisU = normalize(cross(direction, helper));
  const basisV = cross(direction, basisU);
  const segmentCount = Math.max(5, Math.min(10, Math.round(sides)));
  const startRing: number[] = [];
  const endRing: number[] = [];
  for (let side = 0; side < segmentCount; side++) {
    const angle = side / segmentCount * Math.PI * 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const offsetX = basisU.x * cosine + basisV.x * sine;
    const offsetY = basisU.y * cosine + basisV.y * sine;
    const offsetZ = basisU.z * cosine + basisV.z * sine;
    startRing.push(geometry.vertices.length);
    geometry.vertices.push({
      x: start.x + offsetX * startRadius,
      y: start.y + offsetY * startRadius,
      z: start.z + offsetZ * startRadius,
    });
    endRing.push(geometry.vertices.length);
    geometry.vertices.push({
      x: end.x + offsetX * endRadius,
      y: end.y + offsetY * endRadius,
      z: end.z + offsetZ * endRadius,
    });
  }
  const startCenter = geometry.vertices.length;
  geometry.vertices.push({ ...start });
  const endCenter = geometry.vertices.length;
  geometry.vertices.push({ ...end });
  for (let side = 0; side < segmentCount; side++) {
    const next = (side + 1) % segmentCount;
    const a = startRing[side];
    const b = startRing[next];
    const c = endRing[next];
    const d = endRing[side];
    geometry.faces.push([a, b, c], [a, c, d]);
    geometry.faces.push([startCenter, b, a], [endCenter, d, c]);
  }
}

function appendBurstNode(
  geometry: MutableGeometry,
  point: Point3D,
  center: Point3D,
  nodeRadius: number,
  strutRadius: number,
  sphereSubdivisions: number,
  strutSides: number,
) {
  appendIcosphere(geometry, point, nodeRadius, sphereSubdivisions);
  const fromCenter = {
    x: point.x - center.x,
    y: point.y - center.y,
    z: point.z - center.z,
  };
  const distance = length(fromCenter);
  if (distance < nodeRadius * 1.1) return;
  const direction = normalize(fromCenter);
  const hubRadius = Math.max(nodeRadius * 2.8, strutRadius * 4.2);
  const start = {
    x: center.x + direction.x * hubRadius * .55,
    y: center.y + direction.y * hubRadius * .55,
    z: center.z + direction.z * hubRadius * .55,
  };
  const end = {
    x: point.x - direction.x * nodeRadius * .42,
    y: point.y - direction.y * nodeRadius * .42,
    z: point.z - direction.z * nodeRadius * .42,
  };
  appendTaperedStrut(
    geometry,
    start,
    end,
    strutRadius * 1.3,
    strutRadius * .92,
    strutSides,
  );
}

export function buildParticleBurstMesh(
  points: Point3D[],
  resolution: number,
  nodeScale = 1,
  strutScale = 1,
): SolidMesh {
  const usable = points.filter((point) =>
    Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)
  );
  if (usable.length === 0) return { vertices: [], faces: [] };

  const center = usable.reduce((sum, point) => ({
    x: sum.x + point.x / usable.length,
    y: sum.y + point.y / usable.length,
    z: sum.z + point.z / usable.length,
  }), { x: 0, y: 0, z: 0 });
  const baseNodeRadius = .045 * Math.max(.5, Math.min(2, nodeScale));
  const strutRadius = .021 * Math.max(.5, Math.min(2, strutScale));
  const hubRadius = Math.max(baseNodeRadius * 2.8, strutRadius * 4.2);
  const sphereSubdivisions = resolution >= 88 && usable.length <= 3000 ? 1 : 0;
  const strutSides = resolution >= 88 ? 8 : resolution >= 48 ? 7 : 6;
  const geometry: MutableGeometry = { vertices: [], faces: [] };
  const preview: MutableGeometry = { vertices: [], faces: [] };
  appendIcosphere(geometry, center, hubRadius, 1);
  appendIcosphere(preview, center, hubRadius, 1);

  const previewStride = Math.max(1, Math.ceil(usable.length / 650));
  for (let index = 0; index < usable.length; index++) {
    const point = usable[index];
    const variation = .9 + (Math.sin(index * 12.9898) * .5 + .5) * .2;
    const nodeRadius = baseNodeRadius * variation;
    appendBurstNode(
      geometry,
      point,
      center,
      nodeRadius,
      strutRadius,
      sphereSubdivisions,
      strutSides,
    );
    if (index % previewStride === 0) {
      appendBurstNode(
        preview,
        point,
        center,
        nodeRadius,
        strutRadius,
        sphereSubdivisions,
        strutSides,
      );
    }
  }

  return {
    vertices: geometry.vertices,
    faces: geometry.faces,
    preview,
  };
}

function faceNormal(mesh: SolidMesh, face: Triangle) {
  const a = mesh.vertices[face[0]];
  const b = mesh.vertices[face[1]];
  const c = mesh.vertices[face[2]];
  const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const ac = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
  const normal = {
    x: ab.y * ac.z - ab.z * ac.y,
    y: ab.z * ac.x - ab.x * ac.z,
    z: ab.x * ac.y - ab.y * ac.x,
  };
  const magnitude = length(normal) || 1;
  return { x: normal.x / magnitude, y: normal.y / magnitude, z: normal.z / magnitude };
}

export function meshToObj(mesh: SolidMesh) {
  const vertices = mesh.vertices
    .map((vertex) => `v ${(vertex.x * EXPORT_SCALE).toFixed(6)} ${(vertex.y * EXPORT_SCALE).toFixed(6)} ${(vertex.z * EXPORT_SCALE).toFixed(6)}`);
  const faces = mesh.faces.map(([a, b, c]) => `f ${a + 1} ${b + 1} ${c + 1}`);
  return ["# DustForge solid mesh", "# Scale: 50 model units", "o DustForge_Solid", ...vertices, ...faces, ""].join("\n");
}

export function meshToStl(mesh: SolidMesh) {
  const facets = mesh.faces.map((face) => {
    const normal = faceNormal(mesh, face);
    const vertices = face.map((index) => {
      const vertex = mesh.vertices[index];
      return `      vertex ${(vertex.x * EXPORT_SCALE).toFixed(6)} ${(vertex.y * EXPORT_SCALE).toFixed(6)} ${(vertex.z * EXPORT_SCALE).toFixed(6)}`;
    });
    return [
      `  facet normal ${normal.x.toFixed(6)} ${normal.y.toFixed(6)} ${normal.z.toFixed(6)}`,
      "    outer loop",
      ...vertices,
      "    endloop",
      "  endfacet",
    ].join("\n");
  });
  return ["solid DustForge_Solid", ...facets, "endsolid DustForge_Solid", ""].join("\n");
}
