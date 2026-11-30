import type { Vector2 } from './vector2';

export type NodeId = string & { readonly __brand: 'NodeId' };

export type EdgeKind =
  | 'corridor'
  | 'door'
  | 'door-powered'
  | 'door-manual'
  | 'stairs'
  | 'elevator'
  | 'ramp'
  | 'outdoor'
  | 'bridge'
  | 'bridge-rough'
  | 'bridge-smooth';

// Routing subtypes share instruction behavior through this mapping. Decouples edge instructions from edge pathfinding behavior.
export type InstructionKind =
  | 'corridor'
  | 'door'
  | 'stairs'
  | 'elevator'
  | 'ramp'
  | 'outdoor'
  | 'bridge';

export const instructionKinds: Record<EdgeKind, InstructionKind> = {
  corridor: 'corridor',
  door: 'door',
  'door-powered': 'door',
  'door-manual': 'door',
  stairs: 'stairs',
  elevator: 'elevator',
  ramp: 'ramp',
  outdoor: 'outdoor',
  bridge: 'bridge',
  'bridge-rough': 'bridge',
  'bridge-smooth': 'bridge'
};

export type Node = {
  id: NodeId;
  buildingId: string;
  floorId: number;
  position: Vector2;
  isJunction?: true;
};

export type Edge = {
  to: NodeId;
  distance: number;
  weight: number;
  type: EdgeKind;
  isAccessible?: boolean;
};

export type EdgeWeights = {
  [key in EdgeKind]?: number;
};

export type Graph = Map<NodeId, Edge[]>;
export type Nodes = Map<NodeId, Node>;
