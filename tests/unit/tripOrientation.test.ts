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
import {
  buildTrip,
  joinInstructions,
  simplify,
  type TripStep
} from '../../src/directions/trip';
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
    expect(trip.steps.at(-1)!.instruction).toMatch(/arrive at Room 206\.$/);
    expect(trip.steps.every((s) => s.instruction)).toBe(true);
    expect(trip.feet).toBeGreaterThan(100);
    expect(trip.facing).toMatch(/^[NESW]$/);
  });
});

describe('combining short steps', () => {
  it('joins instructions into one sentence and counts doorways', () => {
    expect(
      joinInstructions([
        'Go through the doorway.',
        'Go through the doorway on your right.',
        'Go through the doorway on your left.',
        'Take the stairs to floor 2.'
      ])
    ).toBe('Go through three doorways, then take the stairs to floor 2.');
    expect(
      joinInstructions([
        'Turn left and continue for 20 feet outdoors.',
        'Turn around and continue for 0 feet outdoors.',
        'Take the stairs.',
        'Take the stairs.'
      ])
    ).toBe(
      'Turn left and continue for 20 feet outdoors, then take the stairs twice.'
    );
    expect(joinInstructions(['Go through the doorway on your left.'])).toBe(
      'Go through the doorway on your left.'
    );
  });

  const node = (id: string, x: number, floorId = 1) =>
    ({
      id,
      buildingId: 'holt',
      floorId,
      position: { x, y: 0 }
    }) as unknown as TripStep['nodes'][number];
  const step = (
    from: number,
    to: number,
    instruction: string,
    extra: Partial<TripStep> = {}
  ): TripStep => ({
    leg: 'arrival',
    buildingId: 'holt',
    floor: 1,
    place: 'Holt Hall · floor 1',
    instruction,
    nodes: [node(`n${from}`, from), node(`n${to}`, to)],
    feet: Math.abs(to - from),
    ...extra
  });

  it('merges short steps that fit in one view, keeps long ones apart', () => {
    const merged = simplify([
      step(0, 5, 'Go through the doorway.'),
      step(5, 15, 'Turn left and continue for 10 feet along the corridor.'),
      step(15, 215, 'Continue for 200 feet along the corridor.'),
      step(215, 415, 'Continue for 200 feet along the corridor.'),
      step(415, 420, 'Go through the doorway on your right.'),
      step(420, 420, 'Arrive at Room 304.')
    ]);
    expect(merged.map((s) => s.instruction)).toEqual([
      'Go through the doorway, then turn left and continue for 10 feet along the corridor, then continue for 200 feet along the corridor.',
      'Continue for 200 feet along the corridor, then go through the doorway on your right, then arrive at Room 304.'
    ]);
    expect(merged[0].nodes.map((n) => n.id)).toEqual([
      'n0',
      'n5',
      'n15',
      'n215'
    ]);
    expect(merged[0].feet).toBe(215);
  });

  it('never merges across places', () => {
    const merged = simplify([
      step(0, 5, 'Go through the doorway.'),
      step(5, 10, 'Go through the doorway.', {
        place: 'Outdoors',
        leg: 'outdoor',
        floor: undefined
      }),
      step(10, 15, 'Go through the doorway.')
    ]);
    expect(merged).toHaveLength(3);
  });
});
