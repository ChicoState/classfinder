import { useEffect, useMemo, useState } from 'react';
import { buildings } from '../buildings/registry';
import {
  planJourney,
  stepsOf,
  type IndoorLeg,
  type Journey,
  type LatLng,
  type Step
} from '../routing/campusRouting';
import { nearestCampusNode, randomCampusNode } from '../campus/campusData';
import { placeName, searchPlaces, type Place } from '../campus/placeSearch';
import { scheduleInfo } from '../courses/classSearch';
import { campusPositionToGps } from '../graph/coordinates';
import { getLoadedNodes } from '../pathingAdapter';
import CampusMap from './CampusMap';
import AsciiWalker from './AsciiWalker';
import PlaceField from './PlaceField';
import FloorPlanViewer from './FloorPlanViewer';
import type { Node } from '../lib/graph';

type Field = 'from' | 'to';
const nodeById = new Map(getLoadedNodes().map((node) => [node.id, node]));
const VERB: Record<Field, string> = { from: 'Start at', to: 'Go to' };

/** A building's floor map in the map frame, for clicking a room. */
function FloorPicker({
  buildingId,
  field,
  onPick,
  onBack
}: {
  buildingId: string;
  field: Field;
  onPick: (nodeId: string) => void;
  onBack: () => void;
}) {
  const building = buildings[buildingId];
  return (
    <div className="floor-picker">
      <div className="floor-picker-bar">
        <button type="button" onClick={onBack}>
          ◀ Campus map
        </button>
        <p>
          {field === 'from'
            ? `Click the room in ${building.name} where you start.`
            : `Click your destination room in ${building.name}.`}
        </p>
      </div>
      <FloorPlanViewer
        building={building}
        routeNodes={[]}
        pick={{ onPick, verb: VERB[field] }}
      />
    </div>
  );
}

type LegName = 'departure' | 'outdoor' | 'arrival';
type JourneyStep = Step & { leg: LegName };

function StepList({
  steps,
  offset,
  active,
  onSelect,
  last
}: {
  steps: JourneyStep[];
  offset: number;
  active: number;
  onSelect: (index: number) => void;
  last?: string;
}) {
  return (
    <ol className="step-list">
      {steps.map((step, index) => (
        <li key={index}>
          <button
            type="button"
            className="step-link"
            aria-current={offset + index === active ? 'step' : undefined}
            onClick={() => onSelect(offset + index)}
          >
            {step.instruction}
          </button>
        </li>
      ))}
      {last && <li>{last}</li>}
    </ol>
  );
}

function IndoorDirections({
  buildingId,
  leg,
  arrival,
  steps,
  offset,
  active,
  onSelect
}: {
  buildingId: string;
  leg: IndoorLeg;
  arrival: string;
  steps: JourneyStep[];
  offset: number;
  active: number;
  onSelect: (index: number) => void;
}) {
  const building = buildings[buildingId];
  const focus =
    active >= offset && active < offset + steps.length
      ? steps[active - offset].nodes
      : undefined;
  return (
    <div className="indoor-leg">
      <p>
        About {Math.round(leg.feet)} ft indoors. Start on floor{' '}
        {leg.nodes[0].floorId}.
      </p>
      <StepList
        steps={steps}
        offset={offset}
        active={active}
        onSelect={onSelect}
        last={arrival}
      />
      <FloorPlanViewer
        key={`${leg.nodes[0].id}/${leg.nodes.at(-1)!.id}`}
        building={building}
        routeNodes={leg.nodes}
        focus={focus}
      />
    </div>
  );
}

export default function JourneyPlanner({
  onBuildingSelect
}: {
  onBuildingSelect?: () => void;
}) {
  const [ends, setEnds] = useState<Record<Field, string>>({ from: '', to: '' });
  const [target, setTarget] = useState<Field | null>(null);
  const [pickBuilding, setPickBuilding] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const fromId = ends.from;
  const toId = ends.to;
  const journey: Journey | null = useMemo(
    () => (fromId && toId ? planJourney(fromId, toId) : null),
    [fromId, toId]
  );
  const setEnd = (field: Field, id: string) => {
    setEnds((current) => ({ ...current, [field]: id }));
    setActive(-1);
    setPickBuilding(null);
    setTarget(null);
  };
  // The map picks for the field the student asked for, else the first empty one.
  const picking: Field | null =
    target ?? (!fromId ? 'from' : !toId ? 'to' : null);
  const choose = (field: Field) => (place: Place) => {
    if (place.kind === 'building') {
      setTarget(field);
      setPickBuilding(place.id);
    } else setEnd(field, place.id);
  };
  const fieldProps = (field: Field) => ({
    chosen: ends[field] ? placeName(ends[field]) : undefined,
    search: (query: string) => searchPlaces(query),
    picking: picking === field,
    onChoose: choose(field),
    onClear: () => setEnd(field, ''),
    onPickOnMap: () => {
      setTarget(field);
      setPickBuilding(null);
    }
  });

  const fromNode: Node | undefined = nodeById.get(fromId as Node['id']);
  const campusStartNode =
    fromNode?.buildingId === 'outside' ? fromNode : undefined;

  // Every instruction of the trip, in order, with the leg it belongs to.
  const departureSteps: JourneyStep[] = journey?.departure
    ? stepsOf(journey.departure).map((s) => ({ ...s, leg: 'departure' }))
    : [];
  const outdoorSteps: JourneyStep[] = journey?.outdoor
    ? stepsOf(journey.outdoor).map((s) => ({ ...s, leg: 'outdoor' }))
    : [];
  const arrivalSteps: JourneyStep[] = journey
    ? stepsOf(journey.arrival).map((s) => ({ ...s, leg: 'arrival' }))
    : [];
  const steps = journey?.outdoor
    ? [...departureSteps, ...outdoorSteps, ...arrivalSteps]
    : arrivalSteps;
  const current = active >= 0 ? steps[active] : undefined;
  const outdoorOffset = departureSteps.length;
  const arrivalOffset = journey?.outdoor
    ? departureSteps.length + outdoorSteps.length
    : 0;
  const focus: LatLng[] | undefined =
    current?.leg === 'outdoor'
      ? current.nodes.map((node) => campusPositionToGps(node.position))
      : undefined;

  useEffect(() => {
    if (!current) return;
    const target =
      current.leg === 'outdoor'
        ? document.querySelector('.campus-map-frame')
        : document.querySelector(
            `[aria-labelledby="${current.leg}-title"] .floor-plan`
          );
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [current]);

  const go = (index: number) =>
    setActive(Math.max(0, Math.min(steps.length - 1, index)));

  return (
    <>
      <section className="welcome-panel" aria-labelledby="page-title">
        <div className="welcome-copy">
          <p className="eyebrow">Campus directions</p>
          <h1 id="page-title">Find your way to class.</h1>
          <p className="intro">
            Find your class, or choose two rooms, to see the building maps and
            the campus walk between them.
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
            {journey
              ? journey.outdoor
                ? `Outdoor walk: about ${Math.round(journey.outdoor.feet)} ft. Click ${buildings[journey.to.buildingId].name} on the map to jump to its indoor directions.`
                : fromId === toId
                  ? 'You are already at this room.'
                  : 'Both rooms are in the same building. Indoor directions are below.'
              : fromId && toId
                ? 'No complete route is available for these places. Try another room.'
                : picking === 'from'
                  ? 'Where are you starting? Search above, or click a building or a spot on the map.'
                  : 'Where are you going? Search for your class or room, or click a building on the map.'}
          </div>
        </div>
        <div className="campus-map-column">
          <figure className="campus-map-frame">
            {pickBuilding && picking ? (
              <FloorPicker
                buildingId={pickBuilding}
                field={picking}
                onPick={(id) => setEnd(picking, id)}
                onBack={() => setPickBuilding(null)}
              />
            ) : (
              <CampusMap
                journey={journey}
                focus={focus}
                start={
                  campusStartNode &&
                  campusPositionToGps(campusStartNode.position)
                }
                onPick={
                  picking === 'from'
                    ? (position) =>
                        setEnd('from', nearestCampusNode(position).id)
                    : undefined
                }
                onPickBuilding={picking ? setPickBuilding : undefined}
                pickHint={
                  picking === 'from'
                    ? 'Click a building to choose your starting room, or anywhere outside to start there.'
                    : 'Click a building to choose your destination room.'
                }
                onBuildingSelect={onBuildingSelect}
                onEnter={() => {
                  onBuildingSelect?.();
                  setActive(arrivalOffset);
                  requestAnimationFrame(() =>
                    document.getElementById('arrival-title')?.focus()
                  );
                }}
              />
            )}
          </figure>
          <AsciiWalker />
        </div>
      </section>
      {journey && (
        <section className="journey-directions" aria-labelledby="journey-title">
          <h2 id="journey-title">Your directions</h2>
          {steps.length > 0 && (
            <div className="step-bar" aria-label="Step by step">
              <button
                type="button"
                onClick={() => go(active - 1)}
                disabled={active <= 0}
              >
                ◀ Back
              </button>
              <p aria-live="polite">
                {current
                  ? `Step ${active + 1} of ${steps.length}: ${current.instruction}`
                  : `${steps.length} steps. Step through them with the map.`}
              </p>
              <button
                type="button"
                onClick={() => go(active + 1)}
                disabled={active >= steps.length - 1}
              >
                {active < 0 ? 'Start ▶' : 'Next ▶'}
              </button>
            </div>
          )}
          {journey.outdoor && journey.departure && (
            <section aria-labelledby="departure-title">
              <h3 id="departure-title">
                1. Leave {buildings[journey.from.buildingId].name} ·{' '}
                {journey.from.label}
              </h3>
              <IndoorDirections
                buildingId={journey.from.buildingId}
                leg={journey.departure}
                arrival="Follow the route out to the campus path."
                steps={departureSteps}
                offset={0}
                active={active}
                onSelect={setActive}
              />
            </section>
          )}
          {journey.outdoor && (
            <>
              <h3 id="outdoor-title">
                {journey.departure ? '2. ' : '1. '}Walk to{' '}
                {buildings[journey.to.buildingId].name}
              </h3>
              <StepList
                steps={outdoorSteps}
                offset={outdoorOffset}
                active={active}
                onSelect={setActive}
              />
              <p>
                Click the destination marker on the campus map to jump to its
                indoor directions.
              </p>
            </>
          )}
          <section aria-labelledby="arrival-title">
            <h3 id="arrival-title" tabIndex={-1}>
              {journey.outdoor ? (journey.departure ? '3. ' : '2. ') : ''}
              {buildings[journey.to.buildingId].name} · {journey.to.label}
            </h3>
            <IndoorDirections
              buildingId={journey.to.buildingId}
              leg={journey.arrival}
              arrival={`Arrive at ${journey.to.label}.`}
              steps={arrivalSteps}
              offset={arrivalOffset}
              active={active}
              onSelect={setActive}
            />
          </section>
          <p className="route-caveat">
            Routes use reference floor plans and OpenStreetMap paths. Entrance
            matches are approximate; dashed approaches are not mapped footpaths.
            Check signs on arrival. Step-free access and live closures are not
            verified.
          </p>
        </section>
      )}
    </>
  );
}
