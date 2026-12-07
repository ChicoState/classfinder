// One step of a trip, drawn in the trip's orientation: the campus (OpenStreetMap
// outlines, paths, lawns) and, for indoor steps, the building's floor plan
// placed on it. Holt uses its Facilities CAD map in the facing whose labels read
// upright; PDF plans are turned to match, labels and all.
import features from '../campus/campus-features.json';
import { buildings } from '../buildings/registry';
import { getFloorMaps } from '../buildings/floorMaps';
import type { Vector2 } from '../lib/vector2';
import type { Trip } from '../directions/trip';
import {
  FACING_WORDS,
  apply,
  multiply,
  invert,
  localToGlobal,
  pdfMatrix,
  screenMatrix,
  uprightFacing,
  type Matrix
} from '../directions/orientation';

type Ring = Array<[number, number]>;
const campus = features as unknown as {
  buildings: Array<{ name?: string; graphId?: string; ring: Ring }>;
  green: Ring[];
  water: Ring[];
  paths: Ring[];
  roads: Ring[];
};

const ASPECT = 16 / 10;
const byGraph = new Map(
  Object.values(buildings).map((b) => [b.graphBuildingId, b.name])
);
const nameOf = (b: { name?: string; graphId?: string }) =>
  (b.graphId && byGraph.get(b.graphId)) || b.name;
const ringPath = (ring: Ring, close = true) =>
  'M' + ring.map(([x, y]) => `${x},${y}`).join('L') + (close ? 'Z' : '');
const centroid = (ring: Ring): Vector2 => ({
  x: ring.reduce((s, p) => s + p[0], 0) / ring.length,
  y: ring.reduce((s, p) => s + p[1], 0) / ring.length
});
const matrix = (m: Matrix) => `matrix(${m.join(' ')})`;
const points = (list: Vector2[]) =>
  list.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** viewBox around screen points, at least `min` feet wide, at the map's aspect. */
function frame(list: Vector2[], min: number) {
  const xs = list.map((p) => p.x);
  const ys = list.map((p) => p.y);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.25 + min * 0.15;
  x0 -= pad;
  x1 += pad;
  y0 -= pad;
  y1 += pad;
  let w = Math.max(x1 - x0, min);
  let h = y1 - y0;
  if (w / h > ASPECT) h = w / ASPECT;
  else w = h * ASPECT;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export default function TripMap({
  trip,
  index,
  label
}: {
  trip: Trip;
  index: number;
  label: string;
}) {
  const step = trip.steps[index];
  const screen = screenMatrix(trip.facing);
  const toScreen = (p: Vector2) => apply(screen, p);
  const building = step.buildingId ? buildings[step.buildingId] : undefined;
  const graphId = building?.graphBuildingId;
  const indoor = !!building && step.floor !== undefined;

  // The floor plan image, placed in screen feet.
  let plan: { href: string; width: number; height: number; m: Matrix } | null =
    null;
  if (building && step.floor !== undefined) {
    const maps = getFloorMaps(graphId!, step.floor);
    if (maps) {
      const { facing, imageToScreen } = uprightFacing(maps, graphId!, screen);
      plan = { ...maps[facing], href: maps[facing].url, m: imageToScreen };
    } else {
      const floorPlan = building.floors.find((f) => f.floor === step.floor)!;
      plan = {
        href: floorPlan.image,
        width: floorPlan.imageWidth,
        height: floorPlan.imageHeight,
        m: multiply(
          multiply(screen, localToGlobal(graphId!)),
          invert(pdfMatrix(floorPlan))
        )
      };
    }
  }

  // Route of this place: the leg on this floor, or the outdoor walk.
  const sameLeg = trip.steps.filter((s) => s.leg === step.leg);
  const legNodes = sameLeg.flatMap((s) => s.nodes);
  const shown = indoor
    ? legNodes.filter(
        (n) => n.buildingId === graphId && n.floorId === step.floor
      )
    : legNodes;
  const stepNodes = indoor
    ? step.nodes.filter(
        (n) => n.buildingId === graphId && n.floorId === step.floor
      )
    : step.nodes;
  const route = shown.map((n) => toScreen(n.position));
  const bold = stepNodes.map((n) => toScreen(n.position));
  const first = trip.steps[0].nodes[0];
  const lastStep = trip.steps.at(-1)!;
  const last = lastStep.nodes.at(-1)!;
  const onThisMap = (n: typeof first) =>
    !indoor || (n.buildingId === graphId && n.floorId === step.floor);

  const view = frame(bold.length ? bold : route, indoor ? 180 : 420);
  const px = view.w / 800; // one design pixel, in feet
  const north = apply(screen, { x: 0, y: 1 });
  const northAngle = (Math.atan2(north.x, -north.y) * 180) / Math.PI;

  return (
    <div className="trip-map">
      <svg
        className="trip-map-svg"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="img"
        aria-label={label}
        data-facing={trip.facing}
      >
        <rect
          x={view.x}
          y={view.y}
          width={view.w}
          height={view.h}
          fill="#ffffff"
        />
        <g transform={matrix(screen)} opacity={indoor ? 0.55 : 1}>
          <g fill="#e6ece0">
            {campus.green.map((r, i) => (
              <path key={i} d={ringPath(r)} />
            ))}
          </g>
          <g fill="none" stroke="#c9d6dc" strokeWidth={10 * px}>
            {campus.water.map((r, i) => (
              <path key={i} d={ringPath(r, false)} />
            ))}
          </g>
          <g fill="none" stroke="#dcdcd8" strokeWidth={12 * px}>
            {campus.roads.map((r, i) => (
              <path key={i} d={ringPath(r, false)} />
            ))}
          </g>
          <g fill="none" stroke="#c4c4bf" strokeWidth={2.5 * px}>
            {campus.paths.map((r, i) => (
              <path key={i} d={ringPath(r, false)} />
            ))}
          </g>
          <g>
            {campus.buildings.map((b, i) => (
              <path
                key={i}
                d={ringPath(b.ring)}
                fill={b.graphId ? '#ffffff' : '#e0e0e0'}
                stroke={b.graphId ? '#000000' : '#1f2328'}
                strokeWidth={
                  (b.graphId === 'holt' ? 4 : b.graphId ? 2.5 : 1.5) * px
                }
                strokeDasharray={
                  b.graphId && b.graphId !== 'holt'
                    ? `${6 * px} ${4 * px}`
                    : undefined
                }
              />
            ))}
          </g>
        </g>
        {plan && (
          <image
            href={plan.href}
            width={plan.width}
            height={plan.height}
            transform={matrix(plan.m)}
            preserveAspectRatio="none"
          />
        )}
        {!indoor &&
          campus.buildings
            .map((b) => ({ ...b, name: nameOf(b) }))
            .filter((b) => b.name && !/\blot\b|parking/i.test(b.name))
            .map((b, i) => {
              const c = toScreen(centroid(b.ring));
              const size = (b.graphId ? 13 : 12) * px;
              if (!b.graphId)
                return (
                  <text
                    key={i}
                    className="trip-map-label"
                    x={c.x}
                    y={c.y}
                    fontSize={size}
                    strokeWidth={3 * px}
                  >
                    {b.name}
                  </text>
                );
              // Buildings with indoor maps get the floor maps' badges.
              const w = b.name!.length * size * 0.6 + 12 * px;
              const h = size + 8 * px;
              const cad = b.graphId === 'holt';
              return (
                <g key={i} className={`trip-badge${cad ? ' cad' : ''}`}>
                  <rect
                    x={c.x - w / 2}
                    y={c.y - h / 2}
                    width={w}
                    height={h}
                    rx={h / 2}
                    strokeWidth={1.5 * px}
                    strokeDasharray={cad ? undefined : `${4 * px} ${3 * px}`}
                  />
                  <text x={c.x} y={c.y} fontSize={size}>
                    {b.name}
                  </text>
                </g>
              );
            })}
        <defs>
          <marker
            id="trip-arrow"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="4"
            markerHeight="4"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 Z" fill="#1d1d1d" />
          </marker>
        </defs>
        {route.length >= 2 && (
          <polyline
            className="trip-route"
            points={points(route)}
            strokeWidth={7 * px}
          />
        )}
        {bold.length >= 2 && (
          <>
            <polyline
              className="trip-step-halo"
              points={points(bold)}
              strokeWidth={13 * px}
            />
            <polyline
              className="trip-step"
              points={points(bold)}
              strokeWidth={7 * px}
              markerEnd="url(#trip-arrow)"
            />
          </>
        )}
        {onThisMap(first) && (
          <circle
            className="trip-start"
            {...(({ x, y }) => ({ cx: x, cy: y }))(toScreen(first.position))}
            r={9 * px}
            strokeWidth={3 * px}
          >
            <title>Start</title>
          </circle>
        )}
        {onThisMap(last) && (
          <circle
            className="trip-end"
            {...(({ x, y }) => ({ cx: x, cy: y }))(toScreen(last.position))}
            r={10 * px}
            strokeWidth={3 * px}
          >
            <title>Destination</title>
          </circle>
        )}
        {bold[0] && (
          <circle
            className="trip-here"
            cx={bold[0].x}
            cy={bold[0].y}
            r={7 * px}
            strokeWidth={3 * px}
          >
            <title>This step starts here</title>
          </circle>
        )}
      </svg>
      <div
        className="trip-compass"
        title={`Map turned so ${FACING_WORDS[trip.facing]} is up`}
      >
        <svg viewBox="-20 -20 40 40" aria-hidden="true">
          <g transform={`rotate(${northAngle})`}>
            <path d="M0,-15 L6,4 L0,0 L-6,4 Z" />
            <text y="15">N</text>
          </g>
        </svg>
      </div>
      <p className="trip-map-note">
        Up is the way you&rsquo;re heading: campus {FACING_WORDS[trip.facing]},
        for the whole trip
      </p>
    </div>
  );
}
