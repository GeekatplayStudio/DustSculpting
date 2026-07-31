import assert from "node:assert/strict";
import test from "node:test";
import {
  buildParticleBurstMesh,
  buildSolidMesh,
  meshToObj,
  meshToStl,
  type Point3D,
} from "../app/mesh";

function spherePoints(count: number): Point3D[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, index) => {
    const y = 1 - (index / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * index;
    const surface = .82 + Math.sin(index * .37) * .08;
    return {
      x: Math.cos(theta) * radius * surface,
      y: y * surface,
      z: Math.sin(theta) * radius * surface,
    };
  });
}

function edgeUseCounts(faces: [number, number, number][]) {
  const counts = new Map<string, number>();
  for (const [a, b, c] of faces) {
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const edge = from < to ? `${from}:${to}` : `${to}:${from}`;
      counts.set(edge, (counts.get(edge) ?? 0) + 1);
    }
  }
  return counts;
}

function vertexDegrees(mesh: ReturnType<typeof buildSolidMesh>) {
  const neighbors = Array.from({ length: mesh.vertices.length }, () => new Set<number>());
  for (const [a, b, c] of mesh.faces) {
    neighbors[a].add(b); neighbors[a].add(c);
    neighbors[b].add(a); neighbors[b].add(c);
    neighbors[c].add(a); neighbors[c].add(b);
  }
  return neighbors.map((items) => items.size);
}

test("solid mesh is closed and high density produces more polygons", () => {
  const points = spherePoints(1200);
  const studio = buildSolidMesh(points, 32, 3);
  const ultra = buildSolidMesh(points, 80, 5);

  assert.ok(studio.vertices.length > 400);
  assert.ok(studio.faces.length > 800);
  assert.ok(ultra.faces.length > studio.faces.length * 5);
  assert.ok(studio.vertices.every((vertex) =>
    Number.isFinite(vertex.x) && Number.isFinite(vertex.y) && Number.isFinite(vertex.z)
  ));

  const edgeCounts = edgeUseCounts(studio.faces);
  assert.ok(edgeCounts.size > 0);
  assert.ok([...edgeCounts.values()].every((uses) => uses === 2), "every mesh edge should be shared by exactly two triangles");
});

test("solid mesh has even topology without pinched top or bottom poles", () => {
  const mesh = buildSolidMesh(spherePoints(1800), 112, 8);
  const degrees = vertexDegrees(mesh);
  const radii = mesh.vertices.map((vertex) =>
    Math.sqrt(vertex.x ** 2 + vertex.y ** 2 + vertex.z ** 2)
  );

  assert.ok(Math.max(...degrees) <= 8, "no pole should collect an entire ring of triangles");
  assert.ok(Math.min(...degrees) >= 3, "every surface vertex should remain connected");
  assert.ok(Math.min(...radii) > .7, "smoothing should not squash the top or bottom inward");
  assert.ok(Math.max(...radii) < 1, "the sampled sphere should retain its intended outer scale");
});

test("OBJ and STL exports include every generated face", () => {
  const mesh = buildSolidMesh(spherePoints(600), 24, 2);
  const obj = meshToObj(mesh);
  const stl = meshToStl(mesh);

  assert.equal(obj.split("\n").filter((line) => line.startsWith("v ")).length, mesh.vertices.length);
  assert.equal(obj.split("\n").filter((line) => line.startsWith("f ")).length, mesh.faces.length);
  assert.equal(stl.split("\n").filter((line) => line.trimStart().startsWith("facet normal")).length, mesh.faces.length);
  assert.match(stl, /^solid DustForge_Solid/);
  assert.match(stl, /endsolid DustForge_Solid\s*$/);
});

test("particle burst creates a closed ball and strut structure for every particle", () => {
  const points = spherePoints(180);
  const mesh = buildParticleBurstMesh(points, 48, 1, 1);

  assert.ok(mesh.vertices.length > points.length * 20);
  assert.ok(mesh.faces.length > points.length * 30);
  assert.ok(mesh.preview);
  assert.ok((mesh.preview?.faces.length ?? 0) <= mesh.faces.length);
  assert.ok(mesh.vertices.every((vertex) =>
    Number.isFinite(vertex.x) && Number.isFinite(vertex.y) && Number.isFinite(vertex.z)
  ));

  const edgeCounts = edgeUseCounts(mesh.faces);
  assert.ok(edgeCounts.size > 0);
  assert.ok(
    [...edgeCounts.values()].every((uses) => uses === 2),
    "every ball, hub, and tapered connector should remain a closed printable shell",
  );
  assert.ok(
    [...edgeUseCounts(mesh.preview?.faces ?? []).values()].every((uses) => uses === 2),
    "the reduced live preview should also contain only closed shells",
  );
});

test("goo character adds organic shape without opening the surface", () => {
  const points = spherePoints(900);
  const calm = buildSolidMesh(points, 48, 3, 0);
  const goo = buildSolidMesh(points, 48, 3, 1.2);
  const calmRadii = calm.vertices.map((vertex) => Math.hypot(vertex.x, vertex.y, vertex.z));
  const gooRadii = goo.vertices.map((vertex) => Math.hypot(vertex.x, vertex.y, vertex.z));
  const totalDifference = gooRadii.reduce(
    (total, radius, index) => total + Math.abs(radius - calmRadii[index]),
    0,
  );

  assert.ok(totalDifference > goo.vertices.length * .005);
  assert.ok([...edgeUseCounts(goo.faces).values()].every((uses) => uses === 2));
});
