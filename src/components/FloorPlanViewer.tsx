import { useState } from 'react';
import type { Building } from '../buildings/types';
import type { Node } from '../lib/graph';
import { toLocalPosition } from '../graph/coordinates';
import {
  FACINGS,
  chooseFacing,
  getFloorMaps,
  toMapPoint,
  type Facing
} from '../buildings/floorMaps';

type Props = {
  building: Building;
  routeNodes: Node[];
};

const FACING_NAMES: Record<Facing, string> = {
  N: 'north',
  E: 'east',
  S: 'south',
  W: 'west'
};

export default function FloorPlanViewer({ building, routeNodes }: Props) {
  const buildingId = building.graphBuildingId;
  const inBuilding = routeNodes.filter(
    (node) => node.buildingId === buildingId
  );
  // Open on the floor where the route starts; floor buttons switch floors.
  const [selectedFloor, setSelectedFloor] = useState(
    inBuilding[0]?.floorId ?? building.floors[0].floor
  );
  // null follows the route; a button press pins a facing.
  const [pinnedFacing, setPinnedFacing] = useState<Facing | null>(null);

  const plan = building.floors.find((floor) => floor.floor === selectedFloor)!;
  const onFloor = inBuilding.filter((node) => node.floorId === selectedFloor);
  const maps = getFloorMaps(buildingId, selectedFloor);
  const facing =
    maps && (pinnedFacing ?? chooseFacing(maps, onFloor, buildingId));

  let image = {
    href: plan.image,
    width: plan.imageWidth,
    height: plan.imageHeight
  };
  let points: Array<{ x: number; y: number }>;
  if (maps && facing) {
    const map = maps[facing];
    image = { href: map.url, width: map.width, height: map.height };
    points = onFloor.map((node) => toMapPoint(map, node, buildingId));
  } else {
    points = onFloor.map((node) => {
      const local = toLocalPosition(node.position, buildingId);
      return {
        x:
          (plan.pdfOrigin.x + local.x / plan.feetPerPdfPoint) *
          plan.pdfPointToImageScale,
        y:
          (plan.pdfOrigin.y - local.y / plan.feetPerPdfPoint) *
          plan.pdfPointToImageScale
      };
    });
  }
  const markerRadius = Math.max(image.width, image.height) / 170;
  const first = inBuilding[0];
  const last = inBuilding.at(-1);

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
            onClick={() => setSelectedFloor(floor.floor)}
          >
            Floor {floor.floor}
          </button>
        ))}
      </div>

      {maps && (
        <div className="facing-buttons" role="group" aria-label="Map facing">
          {FACINGS.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={`Face ${FACING_NAMES[option]}`}
              aria-pressed={facing === option}
              onClick={() => setPinnedFacing(option)}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      <svg
        className="floor-plan"
        viewBox={`0 0 ${image.width} ${image.height}`}
        role="img"
        aria-label={
          `${building.name}, floor ${selectedFloor}` +
          (facing ? `, facing ${FACING_NAMES[facing]}` : '')
        }
      >
        <image href={image.href} width={image.width} height={image.height} />
        {points.length >= 2 && (
          <polyline
            className="route-line"
            points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
          />
        )}
        {onFloor.map((node, index) =>
          node === first || node === last ? (
            <circle
              key={node.id}
              cx={points[index].x}
              cy={points[index].y}
              r={markerRadius}
              className={node === last ? 'route-destination' : 'route-start'}
            >
              <title>{node === last ? 'Destination' : 'Start'}</title>
            </circle>
          ) : null
        )}
      </svg>
    </>
  );
}
