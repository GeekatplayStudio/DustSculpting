export type Point3D = { x: number; y: number; z: number };
export type Triangle = [number, number, number];

export type SolidMesh = {
  vertices: Point3D[];
  faces: Triangle[];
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

function smoothMesh(mesh: SolidMesh, iterations: number) {
  if (iterations <= 0) return mesh;
  const adjacency = Array.from({ length: mesh.vertices.length }, () => new Set<number>());
  for (const [a, b, c] of mesh.faces) {
    adjacency[a].add(b); adjacency[a].add(c);
    adjacency[b].add(a); adjacency[b].add(c);
    adjacency[c].add(a); adjacency[c].add(b);
  }

  const directions = mesh.vertices.map(normalize);
  let radii = mesh.vertices.map(length);
  for (let pass = 0; pass < iterations; pass++) {
    const next = radii.map((radius, index) => {
      const neighbors = adjacency[index];
      if (neighbors.size === 0) return radius;
      let neighborRadius = 0;
      for (const neighbor of neighbors) {
        neighborRadius += radii[neighbor];
      }
      const blend = .42;
      return radius * (1 - blend) + (neighborRadius / neighbors.size) * blend;
    });
    radii = next;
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

export function buildSolidMesh(points: Point3D[], resolution: number, smoothing: number): SolidMesh {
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
    const radius = sampleSurfaceRadius(direction, candidates);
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

  return smoothMesh({ vertices, faces }, Math.max(0, Math.min(8, Math.round(smoothing))));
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
