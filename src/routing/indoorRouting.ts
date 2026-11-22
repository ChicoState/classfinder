import { buildings } from '../buildings/registry';
import {
  getLoadedNode,
  getLoadedNodes,
  routeBetween
} from '../pathingAdapter';
import type { Node } from '../lib/graph';

export type Room = {
  id: string;
  buildingId: string;
  label: string;
};

export type IndoorLeg = {
  nodes: Node[];
  feet: number;
  instructions: string[];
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

export function indoorLeg(
  startId: string,
  endId: string
): IndoorLeg | null {
  const start = getLoadedNode(startId);
  const end = getLoadedNode(endId);

  if (!start || !end) return null;

  // These are graph building IDs, not UI building IDs.
  if (start.buildingId === null || end.buildingId === null) {
    return null;
  }

  if (start.buildingId !== end.buildingId) {
    return null;
  }

  const route = routeBetween(startId, endId, {
    buildingId: start.buildingId
  });

  if (!route) return null;

  return {
    nodes: route.nodes,
    feet: route.feet,
    instructions: route.instructions.filter(
      (instruction, index) =>
        instruction !== route.instructions[index - 1]
    )
  };
}
