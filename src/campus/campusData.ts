// Campus map layers and starting points for the journey planner.
// Building outlines come from the bundled OpenStreetMap snapshot
// (tools/campus/build-campus-features.mjs); Holt's comes from its Facilities
// CAD drawing via cadviz (src/data/holt/maps/maps.json). Coordinates are the
// shared campus frame in feet, converted to latitude/longitude for Leaflet.
import features from './campus-features.json';
import holtMaps from '../data/holt/maps/maps.json';
import { getFloorMaps } from '../buildings/floorMaps';
import {
  campusPositionToGps,
  gpsToCampusPosition,
  toGlobalPosition
} from '../graph/coordinates';
import type { Node, NodeId } from '../lib/graph';
import { getLoadedGraph, getLoadedNodes } from '../pathingAdapter';
import type { LatLng } from '../routing/campusRouting';

type Ring = Array<[number, number]>;
const data = features as unknown as {
  buildings: Array<{ name?: string; graphId?: string; ring: Ring }>;
  green: Ring[];
  water: Ring[];
  paths: Ring[];
  roads: Ring[];
};

export type Outline = { graphId: string; cad: boolean; positions: LatLng[] };

const toLatLng = (ring: Ring) =>
  ring.map(([x, y]) => campusPositionToGps({ x, y }));

/** Outlines of buildings with indoor graphs; `cad` when their floor maps come from Facilities CAD. */
export const outlines: Outline[] = [
  ...(
    (holtMaps.floors['1'] as unknown as { outline?: Ring[] }).outline ?? []
  ).map((ring) => ({
    graphId: 'holt',
    cad: true,
    positions: toLatLng(
      ring.map(([x, y]) => {
        const p = toGlobalPosition({ x, y }, 'holt');
        return [p.x, p.y] as [number, number];
      })
    )
  })),
  ...data.buildings
    .filter((b) => b.graphId && !getFloorMaps(b.graphId, 1))
    .map((b) => ({
      graphId: b.graphId!,
      cad: false,
      positions: toLatLng(b.ring)
    }))
];

/**
 * The campus drawn in the same style as the CAD floor maps, instead of map tiles:
 * lawns, water, roads, footpaths and every building outline, in latitude/longitude.
 */
export const basemap = {
  green: data.green.map(toLatLng),
  water: data.water.map(toLatLng),
  roads: data.roads.map(toLatLng),
  paths: data.paths.map(toLatLng),
  buildings: data.buildings
    .filter((b) => !b.graphId)
    .map((b) => ({ name: b.name, positions: toLatLng(b.ring) })),
  /** Labels for named buildings without indoor maps, at their centres. */
  labels: data.buildings
    .filter((b) => !b.graphId && b.name && !/\blot\b|parking/i.test(b.name))
    .map((b) => ({
      name: b.name!,
      position: campusPositionToGps({
        x: b.ring.reduce((sum, p) => sum + p[0], 0) / b.ring.length,
        y: b.ring.reduce((sum, p) => sum + p[1], 0) / b.ring.length
      })
    }))
};

const nodes = getLoadedNodes();
const graph = getLoadedGraph();

/** The largest connected piece of the outdoor path network: every start that can reach a building. */
const campusPaths: Node[] = (() => {
  const outdoor = new Map(
    nodes.filter((n) => n.buildingId === 'outside').map((n) => [n.id, n])
  );
  const seen = new Set<NodeId>();
  let best: Node[] = [];
  for (const start of outdoor.values()) {
    if (seen.has(start.id)) continue;
    const piece: Node[] = [];
    const queue = [start];
    seen.add(start.id);
    while (queue.length) {
      const node = queue.pop()!;
      piece.push(node);
      for (const edge of graph.get(node.id) ?? []) {
        const next = outdoor.get(edge.to);
        if (next && !seen.has(next.id)) {
          seen.add(next.id);
          queue.push(next);
        }
      }
    }
    if (piece.length > best.length) best = piece;
  }
  return best;
})();

/** The campus path point nearest to a map click. */
export function nearestCampusNode([lat, lng]: LatLng): Node {
  const p = gpsToCampusPosition(lat, lng);
  const d = (n: Node) => Math.hypot(n.position.x - p.x, n.position.y - p.y);
  return campusPaths.reduce((best, n) => (d(n) < d(best) ? n : best));
}

/** A random point on the campus paths, for trying a trip from anywhere. */
export function randomCampusNode(random = Math.random): Node {
  return campusPaths[Math.floor(random() * campusPaths.length)];
}

/** Name of the closest named campus building, to describe an outdoor start. */
export function nearbyBuildingName(node: Node): string | undefined {
  let best: { name: string; d: number } | undefined;
  for (const b of data.buildings) {
    if (!b.name || /\blot\b|parking/i.test(b.name)) continue;
    const cx = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length;
    const cy = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length;
    const d = Math.hypot(cx - node.position.x, cy - node.position.y);
    if (!best || d < best.d) best = { name: b.name, d };
  }
  return best?.name;
}
