// A planned journey as numbered steps for the directions page: each step has
// one written instruction and the stretch of route it covers, and the whole
// trip has one map orientation.
import { buildings } from '../buildings/registry';
import { stepsOf, type Journey } from '../routing/campusRouting';
import type { ReadableNode } from '../pathingAdapter';
import type { Facing } from '../buildings/floorMaps';
import { tripFacing } from './orientation';

export type LegKind = 'departure' | 'outdoor' | 'arrival';

export type TripStep = {
  leg: LegKind;
  /** Registry building id for indoor steps. */
  buildingId?: string;
  /** The floor the step's map shows (indoor steps). */
  floor?: number;
  /** "Outdoors" or "Holt Hall · floor 2". */
  place: string;
  instruction: string;
  nodes: ReadableNode[];
  feet: number;
};

export type Trip = {
  facing: Facing;
  steps: TripStep[];
  feet: number;
  /** Consecutive steps that share a place, for the step strip. */
  groups: Array<{ place: string; first: number; count: number }>;
};

const length = (nodes: ReadableNode[]) =>
  nodes.slice(1).reduce((sum, node, i) => {
    const prev = nodes[i];
    return prev.floorId === node.floorId && prev.buildingId === node.buildingId
      ? sum +
          Math.hypot(
            node.position.x - prev.position.x,
            node.position.y - prev.position.y
          )
      : sum;
  }, 0);

/** The floor with most of the step on it; the later one when tied (stairs end there). */
function mainFloor(nodes: ReadableNode[], graphId: string) {
  const counts = new Map<number, number>();
  for (const node of nodes)
    if (node.buildingId === graphId)
      counts.set(node.floorId, (counts.get(node.floorId) ?? 0) + 1);
  let best: number | undefined;
  for (const node of nodes) {
    if (node.buildingId !== graphId) continue;
    if (best === undefined || counts.get(node.floorId)! >= counts.get(best)!)
      best = node.floorId;
  }
  return best;
}

export function buildTrip(journey: Journey): Trip {
  const steps: TripStep[] = [];
  const indoor = (
    leg: LegKind,
    buildingId: string,
    nodes: ReadableNode[][]
  ) => {
    const building = buildings[buildingId];
    for (const stepNodes of nodes) {
      const floor = mainFloor(stepNodes, building.graphBuildingId);
      steps.push({
        leg,
        buildingId,
        floor,
        place: `${building.name} · floor ${floor}`,
        instruction: '',
        nodes: stepNodes,
        feet: length(stepNodes)
      });
    }
  };
  const add = (
    leg: LegKind,
    buildingId: string | undefined,
    legSteps: ReturnType<typeof stepsOf>
  ) => {
    for (const step of legSteps) {
      if (buildingId) {
        indoor(leg, buildingId, [step.nodes]);
        steps[steps.length - 1].instruction = step.instruction;
      } else
        steps.push({
          leg,
          place: 'Outdoors',
          instruction: step.instruction,
          nodes: step.nodes,
          feet: length(step.nodes)
        });
    }
  };

  if (journey.departure)
    add('departure', journey.from.buildingId, stepsOf(journey.departure));
  if (journey.outdoor) add('outdoor', undefined, stepsOf(journey.outdoor));
  add('arrival', journey.to.buildingId, stepsOf(journey.arrival));

  // Finish on the room itself.
  const last = journey.arrival.nodes;
  indoor('arrival', journey.to.buildingId, [last.slice(-2)]);
  const arrive = steps[steps.length - 1];
  arrive.instruction = `Arrive at ${journey.to.label.replace(/ · Floor \d+$/, '')}.`;
  arrive.feet = 0;

  const groups: Trip['groups'] = [];
  steps.forEach((step, index) => {
    const group = groups.at(-1);
    if (group && group.place === step.place) group.count++;
    else groups.push({ place: step.place, first: index, count: 1 });
  });

  const all = [
    ...(journey.departure?.nodes ?? []),
    ...(journey.outdoor?.nodes ?? []),
    ...journey.arrival.nodes
  ];
  return {
    facing: tripFacing(all[0].position, all.at(-1)!.position),
    steps,
    feet: steps.reduce((sum, step) => sum + step.feet, 0),
    groups
  };
}
