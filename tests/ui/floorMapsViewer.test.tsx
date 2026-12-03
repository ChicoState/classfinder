import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import FloorPlanViewer from '../../src/components/FloorPlanViewer';
import { buildings } from '../../src/buildings/registry';
const holtBuilding = buildings.holt;
import {
  FACINGS,
  chooseFacing,
  getFloorMaps,
  toMapPoint
} from '../../src/buildings/floorMaps';
import { toGlobalPosition, toLocalPosition } from '../../src/graph/coordinates';
import { loadGraphFromData } from '../../src/graph/graphLoader';
import { calculatePath } from '../../src/lib/dijkstras';
import type { Node, NodeId } from '../../src/lib/graph';

afterEach(cleanup);

const [graph, nodes] = loadGraphFromData();
const node = (id: string) => nodes.get(id as NodeId)!;
const route = (from: string, to: string): Node[] => {
  const path = calculatePath(graph, node(from), node(to))!;
  return [node(from), ...path.map((edge) => nodes.get(edge.to)!)];
};
/** A two-node route on Holt floor 1 heading along a local direction. */
const heading = (dx: number, dy: number): Node[] =>
  [
    { x: 0, y: 0 },
    { x: dx, y: dy }
  ].map((p, i) => ({
    id: `h${i}` as NodeId,
    buildingId: 'holt',
    floorId: 1,
    position: toGlobalPosition(p, 'holt')
  }));

describe('cadviz floor maps', () => {
  it('finds four facing maps for each Holt floor and none for O’Connell', () => {
    for (const floor of [1, 2, 3]) {
      const maps = getFloorMaps('holt', floor)!;
      for (const facing of FACINGS) {
        expect(maps[facing].url).toMatch(
          new RegExp(`floor-${floor}-${facing}\\.svg`)
        );
      }
    }
    expect(getFloorMaps('ocon', 1)).toBeUndefined();
    expect(getFloorMaps('holt', 9)).toBeUndefined();
  });

  it('turns the map so the first step of the route points up', () => {
    const maps = getFloorMaps('holt', 1)!;
    for (const facing of FACINGS) {
      const [ux, uy] = maps[facing].graphUp;
      expect(chooseFacing(maps, heading(ux * 20, uy * 20), 'holt')).toBe(
        facing
      );
    }
    expect(chooseFacing(maps, heading(1, 0), 'holt')).toBe('N'); // too short
    expect(chooseFacing(maps, [], 'holt')).toBe('N');
  });

  it('places route nodes with the map matrix', () => {
    const map = getFloorMaps('holt', 1)!.E;
    const start = node('holt-1-exit-south-ao');
    const { x, y } = toLocalPosition(start.position, 'holt');
    const [a, b, c, d, e, f] = map.graphToPx;
    expect(toMapPoint(map, start, 'holt')).toEqual({
      x: a * x + c * y + e,
      y: b * x + d * y + f
    });
  });
});

describe('floor plan viewer with cadviz maps', () => {
  it('shows the facing that follows the route and lets the student turn it', () => {
    const nodesOnRoute = route('holt-1-exit-south-ao', 'holt-1-room-161');
    render(
      <FloorPlanViewer building={holtBuilding} routeNodes={nodesOnRoute} />
    );
    const auto = chooseFacing(getFloorMaps('holt', 1)!, nodesOnRoute, 'holt');
    const plan = screen.getByRole('img', {
      name: /Holt Hall, floor 1, facing/
    });
    expect(plan.querySelector('image')!.getAttribute('href')).toMatch(
      new RegExp(`floor-1-${auto}\\.svg`)
    );
    const points = plan.querySelector('polyline')!.getAttribute('points')!;
    expect(points.split(' ')).toHaveLength(nodesOnRoute.length);
    expect(plan.querySelectorAll('circle')).toHaveLength(2);

    const other = FACINGS.find((f) => f !== auto)!;
    const names = { N: 'north', E: 'east', S: 'south', W: 'west' };
    fireEvent.click(
      screen.getByRole('button', { name: `Face ${names[other]}` })
    );
    expect(
      screen
        .getByRole('button', { name: `Face ${names[other]}` })
        .getAttribute('aria-pressed')
    ).toBe('true');
    const turned = screen.getByRole('img', {
      name: /Holt Hall, floor 1, facing/
    });
    expect(turned.querySelector('image')!.getAttribute('href')).toMatch(
      new RegExp(`floor-1-${other}\\.svg`)
    );
  });

  it('opens on the floor where the route starts and keeps PDF views elsewhere', () => {
    const nodesOnRoute = route('holt-1-exit-south-ao', 'holt-2-room-201');
    render(
      <FloorPlanViewer building={holtBuilding} routeNodes={nodesOnRoute} />
    );
    expect(
      screen.getByRole('tab', { name: 'Floor 1' }).getAttribute('aria-selected')
    ).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Floor 2' }));
    const second = screen.getByRole('img', { name: /Holt Hall, floor 2/ });
    expect(second.querySelector('image')!.getAttribute('href')).toMatch(
      /floor-2-[NESW]\.svg/
    );
    expect(second.querySelector('.route-destination')).not.toBeNull();
  });
});
