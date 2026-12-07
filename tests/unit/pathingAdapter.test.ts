import { describe, expect, it } from 'vitest';

import {
  getReadableInstructions,
  getReadableInstructionsBetweenNodes,
  routeBetween
} from '../../src/pathingAdapter';
import type { EdgeWeights, NodeId } from '../../src/lib/graph';
import { calculatePath } from '../../src/lib/dijkstras';
import { loadGraphFromData } from '../../src/graph/graphLoader';

const [graph, loadedNodes] = loadGraphFromData();

it('applies edge weights to room routes within a building', () => {
  const start = 'ocon-2-stairs-lower';
  const end = 'ocon-3-stairs-lower';

  expect(routeBetween(start, end)?.path.map((edge) => edge.type)).toEqual([
    'stairs'
  ]);

  const route = routeBetween(start, end, { stairs: Infinity });
  const edgeTypes = route?.path.map((edge) => edge.type);
  expect(edgeTypes).toContain('elevator');
  expect(edgeTypes).not.toContain('stairs');
  expect(new Set(route?.nodes.map((node) => node.buildingId))).toEqual(
    new Set(['ocon'])
  );
});

describe.each(['node IDs', 'coordinates'] as const)(
  'edge exclusions via %s',
  (entryPoint) => {
    const start = loadedNodes.get('ocon-2-stairs-lower' as NodeId)!;
    const end = loadedNodes.get('ocon-3-stairs-lower' as NodeId)!;

    function route(weights: EdgeWeights = {}) {
      return entryPoint === 'node IDs'
        ? getReadableInstructionsBetweenNodes(start.id, end.id, weights)
        : getReadableInstructions(
            start.position.x,
            start.position.y,
            start.floorId,
            end.position.x,
            end.position.y,
            end.floorId,
            'ocon',
            'ocon',
            weights
          );
    }

    it('uses stairs by default but takes an elevator when all stairs are excluded', () => {
      expect(route()?.map((node) => node.id)).toEqual([start.id, end.id]);
      const result = route({ stairs: Infinity });
      expect(result).not.toBeNull();
      expect(result?.[0]?.id).toBe(start.id);
      expect(result?.at(-1)?.id).toBe(end.id);
      const types = result!.slice(1).map((node, index) => {
        const edge = graph
          .get(result![index].id)
          ?.find((edge) => edge.to === node.id);
        expect(edge).toBeDefined();
        return edge!.type;
      });
      expect(types).not.toContain('stairs');
      expect(types).toContain('elevator');
      expect(result?.some((node) => node.instruction?.includes('stairs'))).toBe(
        false
      );
      expect(result?.at(-1)?.instruction).toBe('You have arrived.');
      // Per-call exclusions must not modify the shared graph.
      expect(route()?.map((node) => node.id)).toEqual([start.id, end.id]);
    });

    it('returns null when every available floor transfer is excluded', () => {
      expect(route({ stairs: Infinity, elevator: Infinity })).toBeNull();
    });
  }
);

function instructionsBetween(
  startId: string,
  endId: string,
  buildingId = 'ocon'
) {
  const start = loadedNodes.get(startId as NodeId)!;
  const end = loadedNodes.get(endId as NodeId)!;
  return getReadableInstructions(
    start.position.x,
    start.position.y,
    start.floorId,
    end.position.x,
    end.position.y,
    end.floorId,
    buildingId,
    buildingId
  );
}

describe('getReadableInstructions', () => {
  it('selects Langdon explicitly using loaded global coordinates', () => {
    const route = instructionsBetween(
      'lang-1-exit-119-west',
      'lang-1-room-119',
      'lang'
    );
    expect(route?.[0]?.position).toEqual(
      loadedNodes.get('lang-1-exit-119-west' as NodeId)!.position
    );
    expect(route?.at(-1)?.position).toEqual(
      loadedNodes.get('lang-1-room-119' as NodeId)!.position
    );
  });

  it('returns null for an unknown building', () => {
    expect(getReadableInstructions(0, 0, 1, 0, 0, 1, 'unknown')).toBeNull();
  });

  it('returns an instruction for each edge followed by the destination', () => {
    expect(
      instructionsBetween('ocon-1-exit-lower-ao', 'ocon-1-lobby-lower')
    ).toEqual([
      {
        ...loadedNodes.get('ocon-1-exit-lower-ao' as NodeId)!,
        instruction: 'Go through the doorway.'
      },
      {
        ...loadedNodes.get('ocon-1-lobby-lower' as NodeId)!,
        instruction: 'You have arrived.'
      }
    ]);
  });

  it('returns a destination instruction when the route has no edges', () => {
    expect(
      instructionsBetween('ocon-1-exit-lower-ao', 'ocon-1-exit-lower-ao')
    ).toEqual([
      {
        ...loadedNodes.get('ocon-1-exit-lower-ao' as NodeId)!,
        instruction: 'You have arrived.'
      }
    ]);
  });
});

it('preserves all route nodes while keeping instructions grouped', () => {
  const start = loadedNodes.get('ocon-1-exit-lower-ao' as NodeId)!;
  const end = loadedNodes.get('ocon-2-room-208' as NodeId)!;
  const path = calculatePath(graph, start, end)!;
  const route = instructionsBetween(start.id, end.id)!;
  expect(route).toEqual(
    [start, ...path.map((edge) => loadedNodes.get(edge.to)!)].map((node) =>
      expect.objectContaining(node)
    )
  );
  expect(route.some((node) => node.instruction === undefined)).toBe(true);
  expect(route.at(-1)?.instruction).toBe('You have arrived.');
});
