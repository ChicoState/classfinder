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

/** The floor with most of the step on it; the earlier one when tied, so a
 * "take the stairs" step ends the panel of the floor you walk to them on. */
function mainFloor(nodes: ReadableNode[], graphId: string) {
  const counts = new Map<number, number>();
  for (const node of nodes)
    if (node.buildingId === graphId)
      counts.set(node.floorId, (counts.get(node.floorId) ?? 0) + 1);
  let best: number | undefined;
  for (const node of nodes) {
    if (node.buildingId !== graphId) continue;
    if (best === undefined || counts.get(node.floorId)! > counts.get(best)!)
      best = node.floorId;
  }
  return best;
}

// Short steps that fit in one view together become one step: going up the
// stairs or through a few doorways should be one click, not five.
const LIMITS = {
  indoor: { short: 30, span: 150 },
  outdoor: { short: 60, span: 300 }
};
const MAX_PARTS = 5;
/** Generator filler such as "turn around and continue for 0 feet outdoors". */
const FILLER = /continue for 0 feet/i;

/** Largest distance between two nodes of a step (on its own floor). */
function span(nodes: ReadableNode[]) {
  let max = 0;
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i].position;
      const b = nodes[j].position;
      max = Math.max(max, Math.hypot(a.x - b.x, a.y - b.y));
    }
  return max;
}

const bare = (text: string) => text.trim().replace(/[.!]+$/, '');
const DOORWAY = /^go through the doorway( on your (left|right))?$/i;
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const TIMES = ['', '', ' twice', ' three times', ' four times'];

/** "Go through the doorway", "Go through the doorway", "Turn left" -> one sentence. */
export function joinInstructions(parts: string[]): string {
  const runs: Array<{ text: string; count: number }> = [];
  const kept = parts.filter((part) => !FILLER.test(part));
  for (const part of (kept.length ? kept : parts).map(bare)) {
    const last = runs.at(-1);
    const doorway = DOORWAY.test(part);
    if (last && doorway && DOORWAY.test(last.text)) {
      // A run of doorways reads as a count; which side matters only for one.
      last.text = 'Go through the doorway';
      last.count++;
    } else if (last && last.text.toLowerCase() === part.toLowerCase())
      last.count++;
    else runs.push({ text: part, count: 1 });
  }
  const phrases = runs.map(({ text, count }) =>
    count > 1 && DOORWAY.test(text)
      ? `Go through ${NUMBERS[count] ?? count} doorways`
      : text + (TIMES[count] ?? ` ${count} times`)
  );
  return (
    phrases
      .map((phrase, i) => (i === 0 ? phrase : `then ${lower(phrase)}`))
      .join(', ') + '.'
  );
}

const runCount = (parts: string[]) =>
  joinInstructions(parts).split(', then ').length;

export function simplify(steps: TripStep[]): TripStep[] {
  const out: Array<TripStep & { parts: string[] }> = [];
  steps.forEach((step, index) => {
    // The last "arrive" step and zero-length steps such as "take the stairs"
    // always join the step before them on the same floor.
    const arriving = index === steps.length - 1 || step.feet < 1;
    const current = out.at(-1);
    const limits = step.leg === 'outdoor' ? LIMITS.outdoor : LIMITS.indoor;
    if (
      current &&
      current.place === step.place &&
      current.leg === step.leg &&
      (arriving ||
        (runCount([...current.parts, step.instruction]) <= MAX_PARTS &&
          (current.feet < limits.short || step.feet < limits.short)))
    ) {
      const nodes = [...current.nodes, ...step.nodes.slice(1)];
      const onFloor = nodes.filter(
        (n) => step.floor === undefined || n.floorId === step.floor
      );
      // It fits if the pair is small, or the short one barely widens the long one's view.
      const own = (list: ReadableNode[]) =>
        span(
          list.filter(
            (n) => step.floor === undefined || n.floorId === step.floor
          )
        );
      const fits =
        span(onFloor) <=
        Math.max(
          limits.span,
          Math.max(own(current.nodes), own(step.nodes)) + limits.short
        );
      if (arriving || fits) {
        current.nodes = nodes;
        current.feet += step.feet;
        current.parts.push(step.instruction);
        current.instruction = joinInstructions(current.parts);
        return;
      }
    }
    out.push({ ...step, parts: [step.instruction] });
  });
  for (const step of out) delete (step as Partial<typeof step>).parts;
  return out;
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
  const simple = simplify(steps);

  const groups: Trip['groups'] = [];
  simple.forEach((step, index) => {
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
    steps: simple,
    feet: simple.reduce((sum, step) => sum + step.feet, 0),
    groups
  };
}
