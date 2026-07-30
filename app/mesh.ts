export type Point3D = { x: number; y: number; z: number };
export type Triangle = [number, number, number];

export type SolidMesh = {
  vertices: Point3D[];
  faces: Triangle[];
};

const EXPORT_SCALE = 50;
const SURFACE_NEIGHBORS = 8;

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

function averageRadius(vertices: Point3D[]) {
  return vertices.reduce((total, vertex) => total + length(vertex), 0) / Math.max(1, vertices.length);
}

function smoothMesh(mesh: SolidMesh, iterations: number) {
  if (iterations <= 0) return mesh;
  const adjacency = Array.from({ length: mesh.vertices.length }, () => new Set<number>());
  for (const [a, b, c] of mesh.faces) {
    adjacency[a].add(b); adjacency[a].add(c);
    adjacency[b].add(a); adjacency[b].add(c);
    adjacency[c].add(a); adjacency[c].add(b);
  }

  let vertices = mesh.vertices;
  for (let pass = 0; pass < iterations; pass++) {
    const radiusBefore = averageRadius(vertices);
    const next = vertices.map((vertex, index) => {
      const neighbors = adjacency[index];
      if (neighbors.size === 0) return vertex;
      let x = 0, y = 0, z = 0;
      for (const neighbor of neighbors) {
        x += vertices[neighbor].x;
        y += vertices[neighbor].y;
        z += vertices[neighbor].z;
      }
      const blend = .42;
      return {
        x: vertex.x * (1 - blend) + (x / neighbors.size) * blend,
        y: vertex.y * (1 - blend) + (y / neighbors.size) * blend,
        z: vertex.z * (1 - blend) + (z / neighbors.size) * blend,
      };
    });
    const radiusAfter = averageRadius(next);
    const preserveVolume = radiusAfter > 0 ? radiusBefore / radiusAfter : 1;
    vertices = next.map((vertex) => ({
      x: vertex.x * preserveVolume,
      y: vertex.y * preserveVolume,
      z: vertex.z * preserveVolume,
    }));
  }
  return { vertices, faces: mesh.faces };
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

  const longitudeSegments = Math.max(16, Math.min(112, Math.round(resolution)));
  const latitudeSegments = Math.max(10, Math.round(longitudeSegments * .62));
  const vertices: Point3D[] = [];
  const faces: Triangle[] = [];

  const addDirection = (direction: Point3D) => {
    const radius = sampleSurfaceRadius(direction, candidates);
    vertices.push({
      x: direction.x * radius,
      y: direction.y * radius,
      z: direction.z * radius,
    });
  };

  addDirection({ x: 0, y: 1, z: 0 });
  for (let latitude = 1; latitude < latitudeSegments; latitude++) {
    const phi = latitude / latitudeSegments * Math.PI;
    for (let longitude = 0; longitude < longitudeSegments; longitude++) {
      const theta = longitude / longitudeSegments * Math.PI * 2;
      addDirection({
        x: Math.sin(phi) * Math.cos(theta),
        y: Math.cos(phi),
        z: Math.sin(phi) * Math.sin(theta),
      });
    }
  }
  const bottom = vertices.length;
  addDirection({ x: 0, y: -1, z: 0 });

  const firstRing = 1;
  for (let longitude = 0; longitude < longitudeSegments; longitude++) {
    const next = (longitude + 1) % longitudeSegments;
    faces.push([0, firstRing + next, firstRing + longitude]);
  }

  for (let latitude = 0; latitude < latitudeSegments - 2; latitude++) {
    const ring = firstRing + latitude * longitudeSegments;
    const nextRing = ring + longitudeSegments;
    for (let longitude = 0; longitude < longitudeSegments; longitude++) {
      const next = (longitude + 1) % longitudeSegments;
      faces.push([ring + longitude, ring + next, nextRing + longitude]);
      faces.push([ring + next, nextRing + next, nextRing + longitude]);
    }
  }

  const lastRing = firstRing + (latitudeSegments - 2) * longitudeSegments;
  for (let longitude = 0; longitude < longitudeSegments; longitude++) {
    const next = (longitude + 1) % longitudeSegments;
    faces.push([bottom, lastRing + longitude, lastRing + next]);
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
