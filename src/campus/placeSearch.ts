// One search box for every place the planner can route to or from:
// classes (sample schedule), numbered rooms and buildings.
import { buildings } from '../buildings/registry';
import { formatTime, searchClasses } from '../courses/classSearch';
import { getRooms } from '../routing/campusRouting';
import { getLoadedNodes } from '../pathingAdapter';
import type { Node } from '../lib/graph';
import { nearbyBuildingName } from './campusData';

export type Place = {
  kind: 'class' | 'room' | 'building';
  /** Room node id for classes and rooms; registry id for buildings. */
  id: string;
  /** Registry building id. */
  buildingId: string;
  title: string;
  detail: string;
};

const byGraphId = new Map(
  Object.values(buildings).map((b) => [b.graphBuildingId, b])
);
const nodeById = new Map(getLoadedNodes().map((node) => [node.id, node]));

type RoomEntry = {
  id: string;
  buildingId: string;
  number: string;
  floor: number;
};
const roomEntries: RoomEntry[] = Object.keys(buildings).flatMap((buildingId) =>
  getRooms(buildingId).map((room) => {
    const [, number, floor] = /Room (\S+) · Floor (\d+)/.exec(room.label)!;
    return { id: room.id, buildingId, number, floor: Number(floor) };
  })
);

const roomPlace = (room: RoomEntry): Place => ({
  kind: 'room',
  id: room.id,
  buildingId: room.buildingId,
  title: `${buildings[room.buildingId].name} ${room.number}`,
  detail: `Room · floor ${room.floor}`
});

const words = (query: string) =>
  query
    .toLowerCase()
    .split(/[\s,·-]+/)
    .filter(Boolean);

/** Words match the building name ("holt", "oconnell"); a number matches the start of a room number. */
function buildingMatches(name: string, terms: string[]) {
  const plain = name.toLowerCase().replace(/[’']/g, '');
  return terms.every((term) => plain.includes(term.replace(/[’']/g, '')));
}

/**
 * Places matching a class ("CSCI 430", "software eng"), a room ("Holt 161",
 * "161", "holt 3") or a building ("holt"), best matches first.
 */
export function searchPlaces(
  query: string,
  { limit = 8, buildingId }: { limit?: number; buildingId?: string } = {}
): Place[] {
  const terms = words(query);
  if (query.replace(/\s/g, '').length < 2 && !/^\d$/.test(query.trim()))
    return [];
  const numbers = terms.filter((t) => /^\d/.test(t));
  const names = terms.filter((t) => !/^\d/.test(t));
  const inScope = (id: string) => !buildingId || id === buildingId;

  const rooms: Array<{ place: Place; score: number }> = [];
  if (numbers.length === 1) {
    const [number] = numbers;
    for (const room of roomEntries) {
      if (!inScope(room.buildingId)) continue;
      if (!buildingMatches(buildings[room.buildingId].name, names)) continue;
      const n = room.number.toLowerCase();
      if (!n.startsWith(number)) continue;
      rooms.push({ place: roomPlace(room), score: n === number ? 3 : 1 });
    }
  }

  const places = Object.values(buildings)
    .filter(
      (b) => inScope(b.id) && !numbers.length && buildingMatches(b.name, names)
    )
    .map(
      (b): Place => ({
        kind: 'building',
        id: b.id,
        buildingId: b.id,
        title: b.name,
        detail: 'Building · choose a room on its map'
      })
    );

  const classes = searchClasses(query, limit)
    .map((section) => ({
      section,
      building: byGraphId.get(section.buildingId)
    }))
    .filter(({ building }) => building && inScope(building.id))
    .map(
      ({ section, building }): Place => ({
        kind: 'class',
        id: section.nodeId,
        buildingId: building!.id,
        title: `${section.code}-${section.section} ${section.title}`,
        detail: `${section.days} ${formatTime(section.start)} · ${building!.name} ${section.room}`
      })
    );

  const exact = rooms.filter((r) => r.score === 3).map((r) => r.place);
  const prefix = rooms
    .filter((r) => r.score < 3)
    .sort((a, b) =>
      a.place.title.localeCompare(b.place.title, undefined, { numeric: true })
    )
    .map((r) => r.place);
  return [...places, ...exact, ...classes, ...prefix].slice(0, limit);
}

/** A short name for a route endpoint: "Holt Hall 304", or "Spot near Yolo Hall". */
export function placeName(nodeId: string): string {
  const room = roomEntries.find((r) => r.id === nodeId);
  if (room) return `${buildings[room.buildingId].name} ${room.number}`;
  const node: Node | undefined = nodeById.get(nodeId as Node['id']);
  if (!node) return nodeId;
  if (node.buildingId === 'outside') {
    const near = nearbyBuildingName(node);
    return near ? `Spot near ${near}` : 'Spot on campus';
  }
  const building = byGraphId.get(node.buildingId);
  const kind = /entry|exit|door/.test(node.id) ? 'entrance' : 'hallway';
  return `${building?.name ?? node.buildingId} ${kind}, floor ${node.floorId}`;
}

/** Room nodes of a building floor, for picking on its floor map. */
export function roomsOnFloor(buildingId: string, floor: number) {
  return roomEntries
    .filter((r) => r.buildingId === buildingId && r.floor === floor)
    .map((r) => ({
      id: r.id,
      number: r.number,
      node: nodeById.get(r.id as Node['id'])!
    }));
}
