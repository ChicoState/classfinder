import { calculatePath, findNodeNearPosition } from './lib/dijkstras';
import type { Path, PathEdge } from './lib/dijkstras';
import type { EdgeKind, Node, NodeId, Nodes } from './lib/graph';
import { dot, magnitude, subtract } from './lib/vector2';
import type { Vector2 } from './lib/vector2';
import { loadGraphFromData } from './graph/graphLoader';

const [graph, nodes] = loadGraphFromData();

export type Instruction = string;

export type ReadableNode = {
  position: Vector2;
  floorId: number;
  instruction: Instruction;
};

export type ReadablePath = ReadableNode[];

type Turn = 'straight' | 'left' | 'right' | 'around';

type InstructionContext = {
  edge: PathEdge;
  fromNode: Node;
  turn: Turn;
  toNode: Node;
};

type InstructionFormatter = (context: InstructionContext) => Instruction;

const directionalEdgeTypes = new Set<EdgeKind>(['corridor', 'outdoor']);

function movementInstruction(turn: Turn, destination: string): Instruction {
  switch (turn) {
    case 'left':
      return `Turn left and continue ${destination}.`;
    case 'right':
      return `Turn right and continue ${destination}.`;
    case 'around':
      return `Turn around and continue ${destination}.`;
    case 'straight':
      return `Continue ${destination}.`;
  }
}

const instructionFormatters: Record<EdgeKind, InstructionFormatter> = {
  corridor: ({ turn }) => movementInstruction(turn, 'along the corridor'),
  door: () => 'Go through the doorway.',
  stairs: ({ fromNode, toNode }) =>
    fromNode.floorId === toNode.floorId
      ? 'Take the stairs.'
      : `Take the stairs to floor ${toNode.floorId}.`,
  elevator: ({ fromNode, toNode }) =>
    fromNode.floorId === toNode.floorId
      ? 'Take the elevator.'
      : `Take the elevator to floor ${toNode.floorId}.`,
  ramp: () => 'Use the ramp.',
  outdoor: ({ edge, fromNode, toNode, turn }) => {
    const heading = compassHeading(fromNode, toNode);
    const name = edge.name ?? 'the campus path';
    return movementInstruction(
      turn,
      '${heading} on ${name}'
    );
  }
};

function requireNode(nodes: Nodes, nodeId: NodeId): Node {
  const node = nodes.get(nodeId);

  if (!node) {
    throw new Error('Path references a node that is not in the loaded graph.');
  }

  return node;
}

function cross(a: Vector2, b: Vector2): number {
  return a.x * b.y - a.y * b.x;
}

function classifyTurn(
  previousEdge: PathEdge | null,
  edge: PathEdge,
  nodes: Nodes
): Turn {
  if (
    !previousEdge ||
    !directionalEdgeTypes.has(previousEdge.type) ||
    !directionalEdgeTypes.has(edge.type)
  ) {
    return 'straight';
  }

  const previousFromNode = requireNode(nodes, previousEdge.from);
  const previousToNode = requireNode(nodes, previousEdge.to);
  const fromNode = requireNode(nodes, edge.from);
  const toNode = requireNode(nodes, edge.to);
  const incoming = subtract(previousToNode.position, previousFromNode.position);
  const outgoing = subtract(toNode.position, fromNode.position);
  const incomingMagnitude = magnitude(incoming);
  const outgoingMagnitude = magnitude(outgoing);

  if (incomingMagnitude === 0 || outgoingMagnitude === 0) {
    return 'straight';
  }

  const cosine = Math.max(
    -1,
    Math.min(
      1,
      dot(incoming, outgoing) / (incomingMagnitude * outgoingMagnitude)
    )
  );
  const angle = (Math.acos(cosine) * 180) / Math.PI;

  if (angle <= 30) return 'straight';
  if (angle > 150) return 'around';

  return cross(incoming, outgoing) > 0 ? 'left' : 'right';
}

/** Builds the single instruction for the next edge in a computed path. */
export function getNextInstruction(
  previousEdge: PathEdge | null,
  edge: PathEdge,
  nodes: Nodes
): Instruction {
  const fromNode = requireNode(nodes, edge.from);
  const toNode = requireNode(nodes, edge.to);
  const formatter = instructionFormatters[edge.type];

  return formatter({
    edge,
    fromNode,
    turn: classifyTurn(previousEdge, edge, nodes),
    toNode
  });
}

function toReadableNode(node: Node, instruction: Instruction): ReadableNode {
  return {
    position: { ...node.position },
    floorId: node.floorId,
    instruction
  };
}

function createReadablePath(
  path: Path,
  nodes: Nodes,
  destination: Node
): ReadablePath {
  if (path.length === 0) {
    return [toReadableNode(destination, 'You have arrived.')];
  }

  const readablePath = path.map((edge, index) => {
    const fromNode = requireNode(nodes, edge.from);
    return toReadableNode(
      fromNode,
      getNextInstruction(index === 0 ? null : path[index - 1], edge, nodes)
    );
  });
  const lastEdge = path.at(-1);

  if (!lastEdge) {
    throw new Error('Expected a final edge for a non-empty path.');
  }

  readablePath.push(
    toReadableNode(requireNode(nodes, lastEdge.to), 'You have arrived.')
  );
  return readablePath;
}

/** Finds endpoints within one building; drawing coordinates overlap across buildings. */
export function getReadableInstructions(
  startX: number,
  startY: number,
  startFloor: number,
  endX: number,
  endY: number,
  endFloor: number,
  buildingId: string
): ReadablePath | null {
  const buildingNodes: Nodes = new Map(
    [...nodes].filter(([, node]) => node.buildingId === buildingId)
  );
  const startNode = findNodeNearPosition(
    buildingNodes,
    startX,
    startY,
    startFloor
  );
  const endNode = findNodeNearPosition(buildingNodes, endX, endY, endFloor);

  if (!startNode || !endNode) {
    return null;
  }

  //const path = calculatePath(graph, startNode, endNode);

  //return path ? createReadablePath(path, nodes, endNode) : null;

  //calculateRoute handles the commented out code above.
  const route = calculateRoute(startNode.id, endNode.id);

  if (!route) return null;

  return route.path.length === 0 ? [toReadableNode(endNode, 'You have Arrived.')] : createReadablePath(route.path, nodes, endNode);
}


//Functions below here were added by Tyler.
export type CalculatedRoute = {
  path: Path;
  nodes: Node[];
  instructions: Instruction[];
  feet: number;
};

//Designed to be used by getReadableInstructions.
function calculateRoute(
  startId: NodeId,
  endId: NodeId
): CalculatedRoute | null {
  const start = nodes.get(startId);
  const end = nodes.get(endId);

  if (!start || !end) return null;

  const path = calculatePath(graph, start, end);
  if (!path) return null;

  const routeNodes = [
    start,
    ...path.map((edge) => requireNode(nodes, edge.to))
  ];

  const instructions = path.map((edge, index) =>
    getNextInstruction(
      index === 0 ? null : path[index - 1],
      edge,
      nodes
    )
  );

  return {
    path,
    nodes: routeNodes,
    instructions,
    feet: path.reduce((sum, edge) => sum + edge.distance, 0)
  };
}

export function routeBetween(
  startId: string,
  endId: string,
  options?: {
    buildingId?: string;
  }
): CalculatedRoute | null {
  const start = nodes.get(startId as NodeId);
  const end = nodes.get(endId as NodeId);

  if (!start || !end) {
    return null;
  }

  let routeGraph = graph;

  if (options?.buildingId) {
    if (
      start.buildingId !== options.buildingId ||
      end.buildingId !== options.buildingId
    ) {
      return null;
    }

    const buildingNodeIds = new Set(
      [...nodes.values()]
        .filter((node) => node.buildingId === options.buildingId)
        .map((node) => node.id)
    );

    routeGraph = new Map(
      [...graph.entries()]
        .filter(([nodeId]) => buildingNodeIds.has(nodeId))
        .map(([nodeId, edges]) => [
          nodeId,
          edges.filter((edge) => buildingNodeIds.has(edge.to))
        ])
    );
  }

  const path = calculatePath(routeGraph, start, end);

  if (!path) {
    return null;
  }

  const routeNodes = [
    start,
    ...path.map((edge) => requireNode(nodes, edge.to))
  ];

  const instructions = path.map((edge, index) =>
    getNextInstruction(
      index === 0 ? null : path[index - 1],
      edge,
      nodes
    )
  );

  return {
    path,
    nodes: routeNodes,
    instructions,
    feet: path.reduce(
      (total, edge) => total + edge.distance,
      0
    )
  };
}

function compassHeading(from: Node, to: Node): string {
  const angle = Math.atan2(
    to.position.x - from.position.x,
    to.position.y - from.position.y
  );

  const headings = [
    'north',
    'northeast',
    'east',
    'southeast',
    'south',
    'southwest',
    'west',
    'northwest'
  ];

  const index =
    Math.round(angle / (Math.PI / 4) + 8) % 8;

  return headings[index];
}

export function getLoadedNodes(): Node[] {
  return [...nodes.values()];
}

export function getLoadedNode(id: string): Node | undefined {
  return nodes.get(id as NodeId);
}
