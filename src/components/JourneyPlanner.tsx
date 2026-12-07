import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { buildings } from '../buildings/registry';
import { planJourney, type Journey } from '../routing/campusRouting';
import { nearestCampusNode, randomCampusNode } from '../campus/campusData';
import { placeName, searchPlaces, type Place } from '../campus/placeSearch';
import { scheduleInfo } from '../courses/classSearch';
import { campusPositionToGps } from '../graph/coordinates';
import { getLoadedNodes } from '../pathingAdapter';
import { buildTrip } from '../directions/trip';
import { screenMatrix, uprightFacing } from '../directions/orientation';
import { getFloorMaps, type Facing } from '../buildings/floorMaps';
import CampusMap from './CampusMap';
import AsciiWalker from './AsciiWalker';
import FloorPlanViewer from './FloorPlanViewer';
import PlaceField from './PlaceField';
import type { Node } from '../lib/graph';

type Field = 'from' | 'to';
const nodeById = new Map(getLoadedNodes().map((node) => [node.id, node]));
const VERB: Record<Field, string> = { from: 'Start at', to: 'Go to' };

/** Inside a building, in the map window: its floors, the route, and rooms to pick. */
function BuildingView({
  buildingId,
  journey,
  facing,
  picking,
  onPick,
  onBack
}: {
  buildingId: string;
  journey: Journey | null;
  facing?: Facing;
  picking: Field | null;
  onPick: (nodeId: string) => void;
  onBack: () => void;
}) {
  const building = buildings[buildingId];
  const maps = getFloorMaps(building.graphBuildingId, building.floors[0].floor);
  const turned =
    facing && maps
      ? uprightFacing(maps, building.graphBuildingId, screenMatrix(facing))
          .facing
      : undefined;
  const routeNodes = journey
    ? [
        ...(journey.departure?.nodes ?? []),
        ...(journey.outdoor?.nodes ?? []),
        ...journey.arrival.nodes
      ]
    : [];
  return (
    <div className="building-view">
      <div className="floor-picker-bar">
        <button type="button" onClick={onBack}>
          ◀ Campus
        </button>
        <p>
          <strong>{building.name}</strong>
          {picking === 'from'
            ? ' · click the room where you start.'
            : picking === 'to'
              ? ' · click your destination room.'
              : routeNodes.some(
                    (n) => n.buildingId === building.graphBuildingId
                  )
                ? ' · your route inside.'
                : ''}
        </p>
      </div>
      <FloorPlanViewer
        building={building}
        routeNodes={routeNodes}
        facing={turned}
        pick={picking ? { onPick, verb: VERB[picking] } : undefined}
      />
    </div>
  );
}

export default function JourneyPlanner() {
  const [params] = useSearchParams();
  const known = (id: string | null) =>
    id && nodeById.has(id as Node['id']) ? id : '';
  const [ends, setEnds] = useState<Record<Field, string>>(() => ({
    from: known(params.get('from')),
    to: known(params.get('to'))
  }));
  const [target, setTarget] = useState<Field | null>(null);
  const [inside, setInside] = useState<string | null>(null);
  const fromId = ends.from;
  const toId = ends.to;
  const journey: Journey | null = useMemo(
    () => (fromId && toId ? planJourney(fromId, toId) : null),
    [fromId, toId]
  );
  const trip = useMemo(() => journey && buildTrip(journey), [journey]);
  const setEnd = (field: Field, id: string) => {
    setEnds((current) => ({ ...current, [field]: id }));
    setTarget(null);
    if (id) setInside(null);
  };
  // The map picks for the end the student asked for, else the first empty one.
  const picking: Field | null =
    target ?? (!fromId ? 'from' : !toId ? 'to' : null);
  const fieldProps = (field: Field) => ({
    chosen: ends[field] ? placeName(ends[field]) : undefined,
    search: (query: string) => searchPlaces(query),
    picking: picking === field,
    onChoose: (place: Place) => {
      if (place.kind === 'building') {
        setTarget(field);
        setInside(place.id);
      } else setEnd(field, place.id);
    },
    onClear: () => setEnd(field, ''),
    onPickOnMap: () => {
      setTarget(field);
      setInside(null);
    }
  });

  const fromNode = nodeById.get(fromId as Node['id']);
  const campusStart = fromNode?.buildingId === 'outside' ? fromNode : undefined;
  const directions = `/directions?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`;

  return (
    <section className="welcome-panel" aria-labelledby="page-title">
      <div className="welcome-copy">
        <p className="eyebrow">Campus directions</p>
        <h1 id="page-title">Find your way to class.</h1>
        <p className="intro">
          Search for your class or a room, or pick places on the map.
        </p>
        <div className="journey-form">
          <PlaceField
            label="From"
            placeholder="Class, room number or building"
            {...fieldProps('from')}
          />
          {!fromId && (
            <button
              type="button"
              className="random-spot"
              onClick={() => setEnd('from', randomCampusNode().id)}
            >
              Random spot on campus
            </button>
          )}
          <PlaceField
            label="To"
            placeholder="Class, e.g. CSCI 430, or room, e.g. Holt 304"
            {...fieldProps('to')}
          />
          {scheduleInfo.sample && (
            <p className="sample-note">
              Sample schedule: classes are randomly generated for testing and
              are not real Chico State classes.
            </p>
          )}
        </div>
        <div className="setup-note" role="status">
          {trip
            ? fromId === toId
              ? 'You are already at this room.'
              : `About ${Math.round(trip.feet)} ft · ${trip.steps.length} steps.`
            : fromId && toId
              ? 'No complete route is available for these places. Try another room.'
              : picking === 'from'
                ? 'Where are you starting? Search above, or click a building or a spot on the map.'
                : 'Where are you going? Search for your class or room, or click a building on the map.'}
        </div>
        {trip && fromId !== toId && (
          <Link className="directions-button" to={directions}>
            Directions ▶
          </Link>
        )}
      </div>
      <div className="campus-map-column">
        <figure className="campus-map-frame">
          {inside ? (
            <BuildingView
              buildingId={inside}
              journey={journey}
              facing={trip?.facing}
              picking={picking}
              onPick={(id) => picking && setEnd(picking, id)}
              onBack={() => setInside(null)}
            />
          ) : (
            <CampusMap
              journey={journey}
              start={campusStart && campusPositionToGps(campusStart.position)}
              onPick={
                picking === 'from'
                  ? (position) => setEnd('from', nearestCampusNode(position).id)
                  : undefined
              }
              onOpenBuilding={setInside}
              caption={
                picking === 'from'
                  ? 'Click a building to choose your starting room, or anywhere outside to start there.'
                  : picking === 'to'
                    ? 'Click a building to choose your destination room.'
                    : 'Red: your walk. Click any building to look inside.'
              }
            />
          )}
        </figure>
        <AsciiWalker />
      </div>
    </section>
  );
}
