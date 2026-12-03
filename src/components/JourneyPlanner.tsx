import { useEffect, useState } from 'react';
import { buildings } from '../buildings/registry';
import {
  getRooms,
  planJourney,
  stepsOf,
  type IndoorLeg,
  type Journey,
  type LatLng,
  type Step
} from '../routing/campusRouting';
import {
  nearbyBuildingName,
  nearestCampusNode,
  randomCampusNode
} from '../campus/campusData';
import { campusPositionToGps } from '../graph/coordinates';
import { getLoadedNodes } from '../pathingAdapter';
import CampusMap from './CampusMap';
import AsciiWalker from './AsciiWalker';
import ClassSearch from './ClassSearch';
import FloorPlanViewer from './FloorPlanViewer';
import type { Node } from '../lib/graph';

const CAMPUS = 'campus';
const choices = Object.values(buildings).sort((a, b) =>
  a.name.localeCompare(b.name)
);
const nodeById = new Map(getLoadedNodes().map((node) => [node.id, node]));
const registryIdOf = (graphId: string) =>
  Object.values(buildings).find((b) => b.graphBuildingId === graphId)?.id;

function RoomPicker({
  legend,
  buildingId,
  value,
  allowCampus = false,
  campusLabel,
  onBuilding,
  onChange,
  onRandom
}: {
  legend: string;
  buildingId: string;
  value: string;
  allowCampus?: boolean;
  campusLabel?: string;
  onBuilding: (id: string) => void;
  onChange: (id: string) => void;
  onRandom?: () => void;
}) {
  const rooms = buildingId === CAMPUS ? [] : getRooms(buildingId);
  return (
    <fieldset className="room-picker">
      <legend>{legend}</legend>
      <label>
        {legend} building
        <select
          value={buildingId}
          onChange={(event) => {
            onBuilding(event.target.value);
            onChange('');
          }}
        >
          {allowCampus && (
            <option value={CAMPUS}>A spot on campus (pick on the map)</option>
          )}
          {choices.map((building) => (
            <option key={building.id} value={building.id}>
              {building.name}
            </option>
          ))}
        </select>
      </label>
      {buildingId === CAMPUS ? (
        <div className="campus-pick">
          <p>
            {campusLabel ?? 'Click the campus map to choose where you are.'}
          </p>
          <button type="button" onClick={onRandom}>
            Random spot
          </button>
        </div>
      ) : (
        <label>
          {legend} room
          <select
            required
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="">Choose a room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </fieldset>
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
  const [fromBuilding, setFromBuilding] = useState('oconnell');
  const [toBuilding, setToBuilding] = useState('oconnell');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [journey, setJourney] = useState<Journey | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [active, setActive] = useState(-1);
  const clear = () => {
    setJourney(null);
    setSubmitted(false);
    setActive(-1);
  };
  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    clear();
  };

  const fromNode: Node | undefined =
    fromBuilding === CAMPUS ? nodeById.get(fromId as Node['id']) : undefined;
  const campusLabel = fromNode
    ? `Starting near ${nearbyBuildingName(fromNode) ?? 'the campus paths'}.`
    : undefined;
  const pickStart = (node: Node) => {
    setFromId(node.id);
    clear();
  };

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
          <ClassSearch
            onChoose={(section) => {
              const id = registryIdOf(section.buildingId);
              if (!id) return;
              setToBuilding(id);
              setToId(section.nodeId);
              clear();
            }}
          />
          <form
            className="journey-form"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              setActive(-1);
              setJourney(planJourney(fromId, toId));
            }}
          >
            <RoomPicker
              legend="From"
              buildingId={fromBuilding}
              value={fromId}
              allowCampus
              campusLabel={campusLabel}
              onBuilding={setFromBuilding}
              onChange={change(setFromId)}
              onRandom={() => pickStart(randomCampusNode())}
            />
            <RoomPicker
              legend="To"
              buildingId={toBuilding}
              value={toId}
              onBuilding={setToBuilding}
              onChange={change(setToId)}
            />
            <button type="submit">Get directions</button>
          </form>
          <div className="setup-note" role="status">
            {journey
              ? journey.outdoor
                ? `Outdoor walk: about ${Math.round(journey.outdoor.feet)} ft. Click ${buildings[journey.to.buildingId].name} on the map to jump to its indoor directions.`
                : fromId === toId
                  ? 'You are already at this room.'
                  : 'Both rooms are in the same building. Indoor directions are below.'
              : submitted
                ? 'No complete route is available for these rooms. Try another room.'
                : fromBuilding === CAMPUS && !fromNode
                  ? 'Click the campus map to choose your starting spot.'
                  : 'Select a building and room for each end of your walk.'}
          </div>
        </div>
        <div className="campus-map-column">
          <figure className="campus-map-frame">
            <CampusMap
              journey={journey}
              focus={focus}
              start={fromNode && campusPositionToGps(fromNode.position)}
              onPick={
                fromBuilding === CAMPUS && !journey
                  ? (position) => pickStart(nearestCampusNode(position))
                  : undefined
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
