import { describe, expect, it } from 'vitest';
import {
  GRID_NORTH,
  apply,
  gridDirection,
  invert,
  localToGlobal,
  multiply,
  pdfMatrix,
  screenMatrix,
  tripFacing,
  uprightFacing
} from '../../src/directions/orientation';
import { buildTrip } from '../../src/directions/trip';
import { planJourney } from '../../src/routing/campusRouting';
import { getFloorMaps } from '../../src/buildings/floorMaps';
import { buildings } from '../../src/buildings/registry';
import { toGlobalPosition } from '../../src/graph/coordinates';

describe('trip orientation', () => {
  it('takes grid north from Holt’s CAD: about 30° west of true north', () => {
    const degrees = (Math.atan2(-GRID_NORTH.x, GRID_NORTH.y) * 180) / Math.PI;
    expect(degrees).toBeGreaterThan(20);
    expect(degrees).toBeLessThan(40);
  });

  it('turns the screen so the trip’s facing points up', () => {
    for (const facing of ['N', 'E', 'S', 'W'] as const) {
      const up = apply(screenMatrix(facing), gridDirection(facing));
      expect(up.x).toBeCloseTo(0);
      expect(up.y).toBeCloseTo(-1);
      const right = apply(
        screenMatrix(facing),
        gridDirection({ N: 'E', E: 'S', S: 'W', W: 'N' }[facing] as 'N')
      );
      expect(right.x).toBeCloseTo(1);
    }
    const far = (f: 'N' | 'E' | 'S' | 'W') => {
      const d = gridDirection(f);
      return { x: d.x * 500, y: d.y * 500 };
    };
    for (const f of ['N', 'E', 'S', 'W'] as const)
      expect(tripFacing({ x: 0, y: 0 }, far(f))).toBe(f);
    expect(tripFacing({ x: 3, y: 3 }, { x: 3, y: 3 })).toBe('N');
  });

  it('inverts and composes matrices', () => {
    const m = localToGlobal('ayres');
    const p = { x: 12, y: -40 };
    const back = apply(multiply(invert(m), m), p);
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
    expect(apply(m, p)).toEqual(
      expect.objectContaining(toGlobalPosition(p, 'ayres'))
    );
  });

  it('places PDF plans like the floor viewer does', () => {
    const plan = buildings.ayres.floors[0];
    const px = apply(pdfMatrix(plan), { x: 10, y: 20 });
    const s = plan.pdfPointToImageScale;
    expect(px.x).toBeCloseTo(
      (plan.pdfOrigin.x + 10 / plan.feetPerPdfPoint) * s +
        (plan.imageOffset?.x ?? 0)
    );
    expect(px.y).toBeCloseTo(
      (plan.pdfOrigin.y - 20 / plan.feetPerPdfPoint) * s +
        (plan.imageOffset?.y ?? 0)
    );
  });

  it('picks the Holt CAD facing that reads upright for every trip facing', () => {
    const maps = getFloorMaps('holt', 1)!;
    for (const facing of ['N', 'E', 'S', 'W'] as const) {
      const { imageToScreen } = uprightFacing(
        maps,
        'holt',
        screenMatrix(facing)
      );
      const [a, b] = imageToScreen;
      expect(a).toBeGreaterThan(0);
      expect(Math.abs(b / a)).toBeLessThan(0.05);
    }
  });
});

describe('trip steps', () => {
  it('numbers every instruction, groups them by place and ends at the room', () => {
    const trip = buildTrip(planJourney('ocon-1-room-114', 'lang-2-room-206')!);
    expect(trip.groups.map((g) => g.place)).toEqual(
      [
        "O'Connell Technology Center · floor 1",
        'Outdoors',
        'Langdon Engineering Center · floor 1',
        'Langdon Engineering Center · floor 2'
      ].filter((place) => trip.groups.some((g) => g.place === place))
    );
    expect(trip.groups.reduce((n, g) => n + g.count, 0)).toBe(
      trip.steps.length
    );
    expect(trip.steps.at(-1)!.instruction).toBe('Arrive at Room 206.');
    expect(trip.steps.every((s) => s.instruction)).toBe(true);
    expect(trip.feet).toBeGreaterThan(100);
    expect(trip.facing).toMatch(/^[NESW]$/);
  });
});
