import { describe, expect, it } from 'vitest';
import {
  nearbyBuildingName,
  nearestCampusNode,
  outlines,
  randomCampusNode
} from '../../src/campus/campusData';
import {
  campusStart,
  getRooms,
  planJourney,
  stepsOf
} from '../../src/routing/campusRouting';
import { campusPositionToGps } from '../../src/graph/coordinates';

describe('campus map layers', () => {
  it('draws Holt from its CAD outline and the other buildings from OpenStreetMap', () => {
    const holt = outlines.filter((o) => o.graphId === 'holt');
    expect(holt.length).toBeGreaterThan(0);
    expect(holt.every((o) => o.cad)).toBe(true);
    const others = outlines.filter((o) => o.graphId !== 'holt');
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((o) => !o.cad)).toBe(true);
    for (const o of outlines) {
      expect(o.positions.length).toBeGreaterThanOrEqual(3);
      for (const [lat, lng] of o.positions) {
        expect(lat).toBeCloseTo(39.73, 1);
        expect(lng).toBeCloseTo(-121.845, 1);
      }
    }
  });
});

describe('starting from a spot on campus', () => {
  it('snaps a map click to the nearest campus path point', () => {
    const node = randomCampusNode(() => 0.5);
    expect(node.buildingId).toBe('outside');
    expect(nearestCampusNode(campusPositionToGps(node.position)).id).toBe(
      node.id
    );
    expect(nearbyBuildingName(node)).toMatch(/\w/);
    expect(nearbyBuildingName(node)).not.toMatch(/parking|\blot\b/i);
  });

  it('only treats outdoor points as campus starts', () => {
    const outdoor = randomCampusNode(() => 0);
    expect(campusStart(outdoor.id)).toEqual({
      id: outdoor.id,
      buildingId: 'campus',
      label: 'Spot on campus'
    });
    expect(campusStart(getRooms('holt')[0].id)).toBeUndefined();
    expect(campusStart('nowhere')).toBeUndefined();
  });

  it('plans a walk with no departure leg to rooms on every Holt floor', () => {
    const start = randomCampusNode(() => 0.3);
    const floors = new Set<number>();
    for (const room of getRooms('holt')) {
      const floor = Number(room.id.split('-')[1]);
      if (floors.has(floor)) continue;
      floors.add(floor);
      const journey = planJourney(start.id, room.id)!;
      expect(journey).not.toBeNull();
      expect(journey.departure).toBeNull();
      expect(journey.outdoor!.nodes[0].id).toBe(start.id);
      expect(journey.arrival.nodes.at(-1)!.id).toBe(room.id);
    }
    expect([...floors].sort()).toEqual([1, 2, 3]);
  });
});

describe('step by step', () => {
  it('splits each leg into its instructions, joined end to start', () => {
    const rooms = getRooms('holt');
    const journey = planJourney(
      randomCampusNode(() => 0.7).id,
      rooms.at(-1)!.id
    )!;
    for (const leg of [journey.outdoor!, journey.arrival]) {
      const steps = stepsOf(leg);
      expect(steps.map((s) => s.instruction)).toEqual(
        leg.nodes.slice(0, -1).flatMap((n) => n.instruction ?? [])
      );
      expect(steps[0].nodes[0]).toBe(leg.nodes[0]);
      expect(steps.at(-1)!.nodes.at(-1)).toBe(leg.nodes.at(-1));
      for (let i = 1; i < steps.length; i++)
        expect(steps[i].nodes[0]).toBe(steps[i - 1].nodes.at(-1));
    }
  });
});

describe('campus base map', () => {
  it('draws lawns, water, roads, paths and buildings without indoor maps, all on campus', async () => {
    const { basemap } = await import('../../src/campus/campusData');
    for (const layer of ['green', 'water', 'roads', 'paths'] as const)
      expect(basemap[layer].length).toBeGreaterThan(0);
    expect(basemap.buildings.length).toBeGreaterThan(40);
    const names = basemap.labels.map((l) => l.name);
    expect(names).toContain('Meriam Library');
    expect(names.some((n) => /parking|\blot\b/i.test(n))).toBe(false);
    expect(names).not.toContain('Holt Hall');
    for (const { position } of basemap.labels) {
      expect(position[0]).toBeCloseTo(39.73, 1);
      expect(position[1]).toBeCloseTo(-121.845, 1);
    }
  });
});
