import assert from "node:assert/strict";
import test from "node:test";
import { buildSolidMesh, meshToObj, meshToStl, type Point3D } from "../app/mesh";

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
