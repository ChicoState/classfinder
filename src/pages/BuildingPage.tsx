import { Link, useParams, useSearchParams } from 'react-router';
import { useState } from 'react';
import { buildings } from '../buildings/registry';
import FloorPlanViewer from '../components/FloorPlanViewer';
import PlaceField from '../components/PlaceField';
import { getLoadedNodes, routeBetween } from '../pathingAdapter';
import { placeName, searchPlaces, type Place } from '../campus/placeSearch';
import type { Building } from '../buildings/types';

const nodes = getLoadedNodes();
type Field = 'from' | 'to';

function BuildingDirections({
  building,
  destination
}: {
  building: Building;
  destination?: string;
}) {
  const [ends, setEnds] = useState<Record<Field, string>>({
    from: building.demoRoute.startNodeId,
    to: destination ?? building.demoRoute.destinationNodeId
  });
  const [target, setTarget] = useState<Field | null>(null);
  const picking: Field | null =
    target ?? (!ends.from ? 'from' : !ends.to ? 'to' : null);
  const setEnd = (field: Field, id: string) => {
    setEnds((current) => ({ ...current, [field]: id }));
    setTarget(null);
  };
  const route =
    ends.from && ends.to ? routeBetween(ends.from, ends.to) : undefined;
  const fieldProps = (field: Field) => ({
    chosen: ends[field] ? placeName(ends[field]) : undefined,
    search: (query: string) =>
      searchPlaces(query, { buildingId: building.id }).filter(
        (place) => place.kind !== 'building'
      ),
    picking: picking === field,
    onChoose: (place: Place) => setEnd(field, place.id),
    onClear: () => setEnd(field, ''),
    onPickOnMap: () => setTarget(field)
  });

  return (
    <div className="home-page">
      <main className="page-content">
        <section
          className="welcome-panel building-panel"
          aria-labelledby="building-title"
        >
          <div className="welcome-copy">
            <p className="eyebrow">Building directions</p>
            <h1 id="building-title">{building.name}</h1>
            <div className="journey-form">
              <PlaceField
                label="From"
                placeholder={`Room number in ${building.name}`}
                {...fieldProps('from')}
              />
              <PlaceField
                label="To"
                placeholder="Room number or class"
                {...fieldProps('to')}
              />
            </div>
            <div className="setup-note" role="status">
              {picking
                ? `Click a room on the floor map to choose where you ${picking === 'from' ? 'start' : 'go'}.`
                : !route
                  ? 'No route exists between these places.'
                  : ends.from === ends.to
                    ? 'You are already there.'
                    : `About ${Math.round(route.path.reduce((sum, edge) => sum + edge.distance, 0))} ft indoors.`}
            </div>
            <Link className="back-link" to="/">
              Back to campus map
            </Link>
          </div>
          <div className="campus-map-column">
            <figure className="campus-map-frame floor-frame">
              <FloorPlanViewer
                building={building}
                routeNodes={route?.nodes ?? []}
                pick={
                  picking
                    ? {
                        onPick: (id) => setEnd(picking, id),
                        verb: picking === 'from' ? 'Start at' : 'Go to'
                      }
                    : undefined
                }
              />
            </figure>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function BuildingPage() {
  const { buildingId } = useParams();
  const [searchParams] = useSearchParams();
  const building = buildingId && buildings[buildingId];

  if (!building) {
    return (
      <div className="home-page">
        <main className="page-content">
          <section className="welcome-panel notice-panel">
            <div className="welcome-copy">
              <p className="eyebrow">Error</p>
              <h1>Building unavailable</h1>
              <p className="intro">
                There is no indoor map for that building yet.
              </p>
              <Link className="back-link" to="/">
                Back to campus map
              </Link>
            </div>
          </section>
        </main>
      </div>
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
