import { Link, useParams, useSearchParams } from 'react-router';
import { useMemo, useState } from 'react';
import { buildings } from '../buildings/registry';
import FloorPlanViewer from '../components/FloorPlanViewer';
import { getLoadedNodes, routeBetween } from '../pathingAdapter';
import type { Building } from '../buildings/types';

const nodes = getLoadedNodes();

function BuildingDirections({
  building,
  destination
}: {
  building: Building;
  destination?: string;
}) {
  const [startNodeId, setStartNodeId] = useState(
    building.demoRoute.startNodeId
  );
  const [endNodeId, setEndNodeId] = useState(
    destination ?? building.demoRoute.destinationNodeId
  );
  const availableNodes = useMemo(
    () =>
      nodes
        .filter((node) => node.buildingId === building.graphBuildingId)
        .sort((a, b) => a.id.localeCompare(b.id)),
    [building.graphBuildingId]
  );
  const route = routeBetween(startNodeId, endNodeId);

  return (
    <main className="page-content">
      <section className="building-page" aria-labelledby="building-title">
        <p className="eyebrow">Building directions</p>
        <h1 id="building-title">{building.name}</h1>
        <div className="route-inputs">
          <label>
            Starting node
            <select
              value={startNodeId}
              onChange={(event) => setStartNodeId(event.target.value)}
            >
              {availableNodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {' '}
                  {node.id}{' '}
                </option>
              ))}
            </select>
          </label>

          <label>
            Destination node
            <select
              value={endNodeId}
              onChange={(event) => setEndNodeId(event.target.value)}
            >
              {availableNodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {' '}
                  {node.id}{' '}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!route && <p role="status">No route exists between these nodes.</p>}

        <FloorPlanViewer building={building} routeNodes={route?.nodes ?? []} />
        <Link to="/">Back to campus map</Link>
      </section>
    </main>
  );
}

export default function BuildingPage() {
  const { buildingId } = useParams();
  const [searchParams] = useSearchParams();
  const building = buildingId && buildings[buildingId];

  if (!building) {
    return (
      <main className="page-content">
        <h1>Building unavailable</h1>
        <Link to="/">Back to campus map</Link>
      </main>
    );
  }

  // ?to=<node id> (from class search) sets the destination when it is in this building.
  const to = searchParams.get('to') ?? undefined;
  const destination =
    to &&
    nodes.find((node) => node.id === to)?.buildingId ===
      building.graphBuildingId
      ? to
      : undefined;
  return (
    <BuildingDirections
      key={`${building.id}:${destination ?? ''}`}
      building={building}
      destination={destination}
    />
  );
}
