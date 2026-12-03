// One orientation for a whole trip. Chico State's buildings and paths follow a
// street grid turned about 30° from true north; the grid's "north" comes from
// Holt's Facilities CAD drawing (its N facing). A trip is shown with the grid
// direction closest to start -> destination pointing up the screen, and every
// visual of the trip (campus and floors) uses that same turn.
//
// Screen space is campus feet, turned: x to the right, y down the screen.
import holtMaps from '../data/holt/maps/maps.json';
import { buildings as alignment } from '../graph/campusAlignment.json';
import { FACINGS, type Facing, type FloorMaps } from '../buildings/floorMaps';
import type { FloorPlan } from '../buildings/types';
import type { Vector2 } from '../lib/vector2';

/** SVG matrix(a, b, c, d, e, f): x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = [number, number, number, number, number, number];

export const multiply = (
  [a1, b1, c1, d1, e1, f1]: Matrix,
  [a2, b2, c2, d2, e2, f2]: Matrix
): Matrix => [
  a1 * a2 + c1 * b2,
  b1 * a2 + d1 * b2,
  a1 * c2 + c1 * d2,
  b1 * c2 + d1 * d2,
  a1 * e2 + c1 * f2 + e1,
  b1 * e2 + d1 * f2 + f1
];

export function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det
  ];
}

export const apply = ([a, b, c, d, e, f]: Matrix, { x, y }: Vector2) => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f
});

type Similarity = { a: number; b: number; tx: number; ty: number };
const transforms = alignment as Record<string, Similarity>;

/** Building-local feet -> campus feet. */
export function localToGlobal(graphBuildingId: string): Matrix {
  const { a, b, tx, ty } = transforms[graphBuildingId];
  return [a, b, -b, a, tx, ty];
}

const unit = ({ x, y }: Vector2) => {
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
};

/** Grid north in campus feet, from Holt's CAD N facing. */
export const GRID_NORTH: Vector2 = (() => {
  const [ux, uy] = holtMaps.floors['1'].N.graphUp;
  const [a, b] = localToGlobal('holt');
  return unit({ x: a * ux - b * uy, y: b * ux + a * uy });
})();

/** Campus direction of each grid facing (E is a quarter turn clockwise from N). */
export function gridDirection(facing: Facing): Vector2 {
  const { x, y } = GRID_NORTH;
  return {
    N: { x, y },
    E: { x: y, y: -x },
    S: { x: -x, y: -y },
    W: { x: -y, y: x }
  }[facing];
}

/** The grid facing closest to the way from `from` to `to`; N when they meet. */
export function tripFacing(from: Vector2, to: Vector2): Facing {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 1) return 'N';
  return FACINGS.reduce((best, facing) => {
    const u = gridDirection(facing);
    const v = gridDirection(best);
    return u.x * dx + u.y * dy > v.x * dx + v.y * dy ? facing : best;
  });
}

/** Campus feet -> screen feet with the facing's direction pointing up. */
export function screenMatrix(facing: Facing): Matrix {
  const { x: ux, y: uy } = gridDirection(facing);
  return [uy, -ux, -ux, -uy, 0, 0];
}

/** Compass words for a facing ("north" means grid north, as on campus signs). */
export const FACING_WORDS: Record<Facing, string> = {
  N: 'north',
  E: 'east',
  S: 'south',
  W: 'west'
};

/** Local feet -> image pixels for a PDF floor plan (main sheet). */
export function pdfMatrix(plan: FloorPlan): Matrix {
  const s = plan.pdfPointToImageScale;
  const k = 1 / plan.feetPerPdfPoint;
  return [
    k * s,
    0,
    0,
    -k * s,
    plan.pdfOrigin.x * s + (plan.imageOffset?.x ?? 0),
    plan.pdfOrigin.y * s + (plan.imageOffset?.y ?? 0)
  ];
}

/**
 * The CAD facing image whose pixels, placed on screen, are least turned: its
 * labels then read upright. Returns the facing and image px -> screen matrix.
 */
export function uprightFacing(
  maps: FloorMaps,
  graphBuildingId: string,
  screen: Matrix
): { facing: Facing; imageToScreen: Matrix } {
  const options = FACINGS.map((facing) => {
    const imageToScreen = multiply(
      multiply(screen, localToGlobal(graphBuildingId)),
      invert(maps[facing].graphToPx)
    );
    const [a, b] = imageToScreen;
    return { facing, imageToScreen, tilt: Math.abs(Math.atan2(b, a)) };
  });
  return options.reduce((best, o) => (o.tilt < best.tilt ? o : best));
}
