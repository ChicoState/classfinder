import { buildings } from '../buildings/registry';
import inferredEntrances from '../data/outdoor/entrance-connections.json';
import { campusPositionToGps } from '../graph/coordinates';
import type { Path } from '../lib/dijkstras';
import { getLoadedNodes, routeBetween } from '../pathingAdapter';
import type { ReadableNode } from '../pathingAdapter';

type Room = {
  id: string;
  buildingId: string;
  label: string;
};

export type IndoorLeg = {
  nodes: ReadableNode[];
  feet: number;
  instructions: string[];
};

export type LatLng = [number, number];

type OutdoorLeg = IndoorLeg & {
  positions: LatLng[];
  approaches: LatLng[][];
};

export type Journey = {
  from: Room;
  to: Room;
  departure: IndoorLeg | null;
  outdoor: OutdoorLeg | null;
  arrival: IndoorLeg;
};

const nodes = getLoadedNodes();

export function getRooms(buildingId: string): Room[] {
  const building = buildings[buildingId];
  if (!building) return [];

  const rooms = new Map<string, Room>();

  const candidates = nodes
    .filter((node) => node.buildingId === building.graphBuildingId)
    .sort((a, b) => a.id.length - b.id.length);

  for (const node of candidates) {
    const match = /-room-(\d+[A-Za-z]*)(?:-|$)/.exec(node.id);

    if (!match) continue;

    const label = `Room ${match[1]} · Floor ${node.floorId}`;

    if (!rooms.has(label)) {
      rooms.set(label, {
        id: node.id,
        buildingId,
        label
      });
    }
  }

  return [...rooms.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, {
      numeric: true
    })
  );
}

const rooms = new Map(
  Object.keys(buildings)
    .flatMap(getRooms)
    .map((room) => [room.id, room] as const)
);

function edgeKey(from: string, to: string) {
  return from < to ? `${from}/${to}` : `${to}/${from}`;
}

const inferredEdges = new Set(
  inferredEntrances.metadata.reviewAreas.flatMap(({ edgeIds }) =>
    edgeIds.map(([from, to]) => edgeKey(from, to))
  )
);

function leg(nodes: ReadableNode[], edges: Path): IndoorLeg {
  return {
    nodes,
    feet: edges.reduce((sum, edge) => sum + edge.distance, 0),
    instructions: nodes
      .slice(0, -1)
      .flatMap(({ instruction }) => (instruction ? [instruction] : []))
  };
}

/** A start on the campus paths (picked on the map) instead of a room. */
export function campusStart(id: string): Room | undefined {
  const node = nodes.find((n) => n.id === id);
  return node?.buildingId === 'outside'
    ? { id, buildingId: 'campus', label: 'Spot on campus' }
    : undefined;
}

/** One spoken instruction and the stretch of a leg it covers. */
export type Step = { instruction: string; nodes: ReadableNode[] };

/** A leg's instructions (as in leg.instructions) with the nodes each one covers. */
export function stepsOf(leg: IndoorLeg): Step[] {
  const starts = leg.nodes
    .slice(0, -1)
    .flatMap(({ instruction }, index) => (instruction ? [index] : []));
  return starts.map((start, k) => ({
    instruction: leg.nodes[start].instruction!,
    nodes: leg.nodes.slice(start, (starts[k + 1] ?? leg.nodes.length - 1) + 1)
  }));
}

export function planJourney(fromId: string, toId: string): Journey | null {
  const from = rooms.get(fromId) ?? campusStart(fromId);
  const to = rooms.get(toId);
  if (!from || !to) return null;

  const route = routeBetween(fromId, toId);
  if (!route) return null;
  const { nodes, path } = route;
  if (from.buildingId === to.buildingId) {
    return {
      from,
      to,
      departure: null,
      outdoor: null,
      arrival: leg(nodes, path)
    };
  }

  // From a spot on campus there is no departure building: the walk starts outdoors.
  const fromCampus = from.buildingId === 'campus';
  const departureDoor = fromCampus
    ? 0
    : nodes.findIndex((node) => node.buildingId === 'outside') - 1;
  const arrivalDoor = nodes.findIndex(
    (node) => node.buildingId === buildings[to.buildingId].graphBuildingId
  );
  const outdoorEdges = path.slice(departureDoor, arrivalDoor);
  const outdoorNodes = nodes.slice(departureDoor, arrivalDoor + 1);
  const positions = outdoorNodes.map((node) =>
    campusPositionToGps(node.position)
  );
  const approaches = outdoorEdges.flatMap(({ from, to }, index) =>
    inferredEdges.has(edgeKey(from, to))
      ? [[positions[index], positions[index + 1]]]
      : []
  );

  return {
    from,
    to,
    departure: fromCampus
      ? null
      : leg(nodes.slice(0, departureDoor + 1), path.slice(0, departureDoor)),
    outdoor: { ...leg(outdoorNodes, outdoorEdges), positions, approaches },
    arrival: leg(nodes.slice(arrivalDoor), path.slice(arrivalDoor))
  };
}
