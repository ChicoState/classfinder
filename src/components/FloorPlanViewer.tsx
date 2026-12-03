import { useRef, useState } from 'react';
import type { Building, FloorPlan } from '../buildings/types';
import {
  FACINGS,
  chooseFacing,
  getFloorMaps,
  toMapPoint,
  type Facing,
  type FacingMap
} from '../buildings/floorMaps';
import { toLocalPosition } from '../graph/coordinates';
import type { Node } from '../lib/graph';
import { roomsOnFloor } from '../campus/placeSearch';

type Props = {
  building: Building;
  routeNodes: Node[];
  /** The current direction step: its floor is shown, turned to it and zoomed in. */
  focus?: Node[];
  /** Pick mode: rooms on the shown floor are clickable and onPick gets the room node id. */
  pick?: { onPick: (nodeId: string) => void; verb: string };
  /** The trip's facing for this building, instead of turning with the first step. */
  facing?: Facing;
};

type Point = { x: number; y: number };

const FACING_NAMES: Record<Facing, string> = {
  N: 'north',
  E: 'east',
  S: 'south',
  W: 'west'
};

/** Image position on a PDF preview, and which source sheet it is on (Acker has two). */
function pdfPoint(plan: FloorPlan, node: Node, buildingId: string) {
  const local = toLocalPosition(node.position, buildingId);
  let x = plan.pdfOrigin.x + local.x / plan.feetPerPdfPoint;
  let y = plan.pdfOrigin.y - local.y / plan.feetPerPdfPoint;
  const sheet = plan.continuation && y > plan.continuation.belowPdfY ? 1 : 0;
  if (sheet && plan.continuation) {
    x += plan.continuation.translation.x;
    y += plan.continuation.translation.y;
  }
  return {
    x: x * plan.pdfPointToImageScale + (plan.imageOffset?.x ?? 0),
    y: y * plan.pdfPointToImageScale + (plan.imageOffset?.y ?? 0),
    sheet
  };
}

/** viewBox around the points (at least 55% of the image each way), kept inside it. */
function zoom(points: Point[], width: number, height: number) {
  if (points.length < 2) return `0 0 ${width} ${height}`;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = Math.max(width, height) * 0.08;
  let w = Math.max(Math.max(...xs) - Math.min(...xs) + 2 * pad, width * 0.55);
  let h = Math.max(Math.max(...ys) - Math.min(...ys) + 2 * pad, height * 0.55);
  if (w / h > width / height) h = (w * height) / width;
  else w = (h * width) / height;
  w = Math.min(w, width);
  h = Math.min(h, height);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const x = Math.max(0, Math.min(width - w, cx - w / 2));
  const y = Math.max(0, Math.min(height - h, cy - h / 2));
  return `${x} ${y} ${w} ${h}`;
}

export default function FloorPlanViewer({
  building,
  routeNodes,
  focus,
  pick,
  facing: tripFacing
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const buildingId = building.graphBuildingId;
  const inBuilding = (node: Node) => node.buildingId === buildingId;
  const focusHere = focus?.filter(inBuilding) ?? [];
  const focusKey = focusHere.map((node) => node.id).join();
  const routeStartFloor = routeNodes.find(inBuilding)?.floorId;

  // A floor tab or facing button overrides the step until the step changes.
  const [chosen, setChosen] = useState<{
    key: string;
    floor?: number;
    facing?: Facing;
  }>({ key: focusKey });
  const choice = chosen.key === focusKey ? chosen : { key: focusKey };
  const selectedFloor =
    choice.floor ??
    focusHere[0]?.floorId ??
    routeStartFloor ??
    building.floors[0].floor;

  const plan = building.floors.find((floor) => floor.floor === selectedFloor)!;
  const onFloor = (node: Node) =>
    inBuilding(node) && node.floorId === selectedFloor;
  const maps = getFloorMaps(buildingId, selectedFloor);
  const stepOnFloor = focusHere.filter(onFloor);
  const facing =
    maps &&
    (choice.facing ??
      tripFacing ??
      (pick && !routeNodes.length ? ('N' as Facing) : undefined) ??
      chooseFacing(
        maps,
        stepOnFloor.length ? stepOnFloor : routeNodes.filter(onFloor),
        buildingId
      ));
  const map: FacingMap | undefined = maps && facing ? maps[facing] : undefined;

  const project = (node: Node): Point & { sheet: number } =>
    map
      ? { ...toMapPoint(map, node, buildingId), sheet: 0 }
      : pdfPoint(plan, node, buildingId);
  const image = map
    ? { href: map.url, width: map.width, height: map.height }
    : { href: plan.image, width: plan.imageWidth, height: plan.imageHeight };

  // Keep floor changes and the two Acker source sheets as separate lines.
  const segments: Point[][] = [];
  const markers: Array<Point & { destination: boolean }> = [];
  let previousSheet = -1;
  let previousOnFloor = false;
  for (const node of routeNodes) {
    if (!onFloor(node)) {
      previousOnFloor = false;
      continue;
    }
    const point = project(node);
    if (!previousOnFloor || point.sheet !== previousSheet) segments.push([]);
    segments[segments.length - 1].push(point);
    if (node === routeNodes[0] || node === routeNodes.at(-1)) {
      markers.push({ ...point, destination: node === routeNodes.at(-1) });
    }
    previousOnFloor = true;
    previousSheet = point.sheet;
  }
  const focusPoints = stepOnFloor.map(project);
  const unit = Math.max(image.width, image.height) / 900;
  const markerRadius = map ? 8 * unit : 10;
  const line = (points: Point[]) =>
    points.map(({ x, y }) => `${x},${y}`).join(' ');
  const viewBox = focusPoints.length
    ? zoom([...focusPoints, ...segments.flat()], image.width, image.height)
    : `0 0 ${image.width} ${image.height}`;

  const pickRooms = pick
    ? roomsOnFloor(building.id, selectedFloor).map((room) => ({
        ...room,
        ...project(room.node)
      }))
    : [];
  // A click near a room picks it, so students can click the room on the plan itself.
  const pickNearest = (event: React.MouseEvent<SVGSVGElement>) => {
    const matrix = svgRef.current?.getScreenCTM?.();
    if (!pick || !matrix || !pickRooms.length) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse()
    );
    const nearest = pickRooms.reduce((best, room) =>
      Math.hypot(room.x - p.x, room.y - p.y) <
      Math.hypot(best.x - p.x, best.y - p.y)
        ? room
        : best
    );
    if (Math.hypot(nearest.x - p.x, nearest.y - p.y) < markerRadius * 6)
      pick.onPick(nearest.id);
  };

  return (
    <>
      <div
        className="floor-tabs"
        role="tablist"
        aria-label={`${building.name} floors`}
      >
        {building.floors.map((floor) => (
          <button
            key={floor.floor}
            type="button"
            role="tab"
            aria-selected={selectedFloor === floor.floor}
            onClick={() => setChosen({ key: focusKey, floor: floor.floor })}
          >
            Floor {floor.floor}
          </button>
        ))}
      </div>
      {maps && (
        <div
          className="floor-tabs facing-tabs"
          role="group"
          aria-label="Map facing"
        >
          {FACINGS.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={`Face ${FACING_NAMES[option]}`}
              aria-pressed={facing === option}
              onClick={() =>
                setChosen({
                  ...choice,
                  key: focusKey,
                  floor: selectedFloor,
                  facing: option
                })
              }
            >
              {option}
            </button>
          ))}
          <span className="facing-note">
            {choice.facing
              ? 'Turned by you'
              : tripFacing
                ? 'Turned like your directions'
                : pick && !routeNodes.length
                  ? 'North is up'
                  : 'Turned to the way you walk'}
          </span>
        </div>
      )}
      <svg
        ref={svgRef}
        className={`floor-plan${pick ? ' picking' : ''}`}
        viewBox={viewBox}
        onClick={pick ? pickNearest : undefined}
        role={pick ? 'group' : 'img'}
        aria-label={`${building.name}, floor ${selectedFloor}`}
        data-facing={facing}
      >
        <image href={image.href} width={image.width} height={image.height} />
        {segments
          .filter((segment) => segment.length >= 2)
          .map((segment, index) => (
            <polyline
              key={index}
              className={
                focusPoints.length ? 'route-line route-dim' : 'route-line'
              }
              points={line(segment)}
            />
          ))}
        {focusPoints.length >= 2 && (
          <polyline
            className="route-line route-focus"
            points={line(focusPoints)}
          />
        )}
        {markers.map((marker, index) => (
          <circle
            key={index}
            cx={marker.x}
            cy={marker.y}
            r={markerRadius}
            className={marker.destination ? 'route-destination' : 'route-start'}
          >
            <title>{marker.destination ? 'Destination' : 'Start'}</title>
          </circle>
        ))}
        {focusPoints[0] && (
          <circle
            className="route-here"
            cx={focusPoints[0].x}
            cy={focusPoints[0].y}
            r={markerRadius * 0.85}
          >
            <title>This step starts here</title>
          </circle>
        )}
        {pickRooms.map((room) => (
          <circle
            key={room.id}
            className="room-dot"
            cx={room.x}
            cy={room.y}
            r={markerRadius * 0.75}
            role="button"
            tabIndex={0}
            aria-label={`${pick!.verb} room ${room.number}`}
            onClick={(event) => {
              event.stopPropagation();
              pick!.onPick(room.id);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                pick!.onPick(room.id);
              }
            }}
          >
            <title>Room {room.number}</title>
          </circle>
        ))}
      </svg>
    </>
  );
}
