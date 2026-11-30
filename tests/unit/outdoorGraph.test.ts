import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import outdoor from '../../src/data/outdoor/campus.json';
import { loadGraphFromData } from '../../src/graph/graphLoader';
import { calculatePath, findNodeNearPosition } from '../../src/lib/dijkstras';
import type { NodeId } from '../../src/lib/graph';

describe('standalone campus outdoor graph', () => {
  it('traces ways to the source and preserves physical scale and shared junctions', () => {
    const source = readFileSync('campus-osm.json');
    expect(createHash('sha256').update(source).digest('hex')).toBe(
      outdoor.metadata.source.sha256
    );
    const raw = JSON.parse(source.toString()) as {
      elements: Array<{
        id: number;
        nodes: number[];
        geometry: Array<{ lat: number; lon: number }>;
        tags: Record<string, string>;
      }>;
    };
    const sourceWays = new Map(raw.elements.map((way) => [way.id, way]));
    const nodes = new Map(outdoor.nodes.map((node) => [node.id, node]));
    const membership = new Map<number, number>();
    for (const way of raw.elements.filter((way) => way.tags?.highway)) {
      for (const id of new Set(way.nodes))
        membership.set(id, (membership.get(id) ?? 0) + 1);
    }
    for (const way of outdoor.metadata.sourceWays) {
      const original = sourceWays.get(way.osmWayId)!;
      const tags = original.tags;
      expect(tags.indoor).not.toBe('yes');
      expect(tags.highway).not.toBe('corridor');
      expect(tags.informal).not.toBe('yes');
      if (['cycleway', 'service'].includes(tags.highway))
        expect(['yes', 'designated', 'permissive']).toContain(tags.foot);
      for (const id of original.nodes) {
        if (membership.get(id)! > 1)
          expect(way.nodeIds).toContain(`outdoor-0-osm-${id}`);
      }
      // Independent spherical distances catch degree/metre/foot conversion errors.
      for (let i = 1; i < way.nodeIds.length; i++) {
        const firstId = way.nodeIds[i - 1];
        const secondId = way.nodeIds[i];
        const first = nodes.get(firstId)!.position;
        const second = nodes.get(secondId)!.position;
        const a =
          original.geometry[
            original.nodes.indexOf(Number(firstId.split('-').at(-1)))
          ];
        const b =
          original.geometry[
            original.nodes.indexOf(Number(secondId.split('-').at(-1)))
          ];
        const radians = Math.PI / 180;
        const h =
          Math.sin(((b.lat - a.lat) * radians) / 2) ** 2 +
          Math.cos(a.lat * radians) *
            Math.cos(b.lat * radians) *
            Math.sin(((b.lon - a.lon) * radians) / 2) ** 2;
        const sphericalFeet =
          (2 * 6371008.8 * Math.asin(Math.sqrt(h))) / 0.3048;
        expect(
          Math.abs(
            Math.hypot(first.x - second.x, first.y - second.y) - sphericalFeet
          )
        ).toBeLessThan(sphericalFeet * 0.005 + 0.02);
      }
    }
    expect(
      outdoor.metadata.counts.includedWays +
        outdoor.metadata.counts.excludedWays
    ).toBe(outdoor.metadata.counts.sourceHighwayWays);
  });

  it('loads finite feet geometry, unique undirected edges, and outdoor identity', () => {
    const [graph, nodes] = loadGraphFromData();
    const ids = new Set(outdoor.nodes.map((node) => node.id));
    expect(ids.size).toBe(outdoor.nodes.length);
    expect(outdoor.metadata.units).toBe('feet');
    expect(outdoor.metadata.undirected).toBe(true);
    expect(
      nodes.get(outdoor.metadata.origin.nodeId as NodeId)?.position
    ).toEqual({ x: 0, y: 0 });
    expect(
      new Set(
        outdoor.edges.map((edge) => [edge.from, edge.to].sort().join('|'))
      ).size
    ).toBe(outdoor.edges.length);
    for (const node of outdoor.nodes) {
      expect(node.buildingId).toBeNull();
      expect(node.floorId).toBe(0);
      expect(
        Number.isFinite(node.position.x) && Number.isFinite(node.position.y)
      ).toBe(true);
      expect(nodes.get(node.id as NodeId)).toEqual({
        ...node,
        buildingId: 'outside'
      });
    }
    for (const edge of outdoor.edges) {
      expect(edge.from).not.toBe(edge.to);
      expect(ids.has(edge.from) && ids.has(edge.to)).toBe(true);
      expect(edge).not.toHaveProperty('distance');
      expect(edge.weight).toBe(1);
      expect(['outdoor', 'stairs', 'bridge-rough', 'bridge-smooth']).toContain(
        edge.type
      );
      const from = nodes.get(edge.from as NodeId)!;
      const to = nodes.get(edge.to as NodeId)!;
      const distance = Math.hypot(
        from.position.x - to.position.x,
        from.position.y - to.position.y
      );
      expect(distance).toBeGreaterThan(0);
      const { from: fromId, ...attributes } = edge;
      expect(graph.get(fromId as NodeId)).toContainEqual({
        ...attributes,
        distance
      });
      expect(graph.get(to.id)).toContainEqual({
        ...attributes,
        to: from.id,
        distance
      });
      if (edge.type === 'stairs') expect(edge.isAccessible).toBe(false);
      else expect(edge.isAccessible).not.toBe(true);
    }
    expect(
      outdoor.nodes.flatMap((node) =>
        (graph.get(node.id as NodeId) ?? []).filter((edge) => ids.has(edge.to))
      )
    ).toHaveLength(outdoor.edges.length * 2);
  });

  it('routes within recorded components, reaches aligned buildings, and preserves separate components', () => {
    const [graph, nodes] = loadGraphFromData();
    const components = outdoor.metadata.components;
    expect(components.length).toBeGreaterThan(1);
    expect(
      components.reduce((sum, component) => sum + component.nodeIds.length, 0)
    ).toBe(outdoor.nodes.length);
    const main = nodes.get(components[0].nodeIds[0] as NodeId)!;
    for (const component of components) {
      const start = nodes.get(component.nodeIds[0] as NodeId)!;
      for (const id of component.nodeIds) {
        expect(
          calculatePath(graph, start, nodes.get(id as NodeId)!),
          id
        ).not.toBeNull();
      }
      if (start.id !== main.id)
        expect(calculatePath(graph, main, start)).toBeNull();
    }
    for (const building of ['ocon', 'lang']) {
      const indoor = [...nodes.values()].find(
        (node) => node.buildingId === building
      )!;
      expect(calculatePath(graph, main, indoor)).not.toBeNull();
    }
    expect([...nodes.values()].some((node) => node.buildingId === 'holt')).toBe(
      true
    );
    const candidates = new Map(
      [...nodes].filter(
        ([, node]) => node.buildingId === 'outside' && node.floorId === 0
      )
    );
    expect(
      findNodeNearPosition(candidates, main.position.x, main.position.y, 0)?.id
    ).toBe(main.id);
    expect(findNodeNearPosition(candidates, 0, 0, 1)).toBeNull();
  });

  it('preserves independent positions and edge attributes across loads', () => {
    const [graph, nodes] = loadGraphFromData();
    const id = outdoor.nodes[0].id as NodeId;
    nodes.get(id)!.position.x += 10000;
    graph.get(id)!.length = 0;
    const [freshGraph, freshNodes] = loadGraphFromData();
    expect(freshNodes.get(id)?.position).toEqual(outdoor.nodes[0].position);
    expect(freshGraph.get(id)!.length).toBeGreaterThan(0);
  });
});

it('classifies included bridges by source material while retaining stairs', () => {
  const edgeByPair = new Map(
    outdoor.edges.map((e) => [[e.from, e.to].sort().join('|'), e])
  );
  const counts = new Map<string, number>();
  for (const way of outdoor.metadata.sourceWays) {
    const tags = way.tags as Record<string, string | undefined>;
    if (!tags.bridge || tags.bridge === 'no') continue;
    const expected =
      tags.highway === 'steps'
        ? 'stairs'
        : tags.surface === 'wood'
          ? 'bridge-rough'
          : 'bridge-smooth';
    counts.set(expected, (counts.get(expected) ?? 0) + 1);
    for (let i = 1; i < way.nodeIds.length; i++) {
      expect(
        edgeByPair.get([way.nodeIds[i - 1], way.nodeIds[i]].sort().join('|'))
          ?.type
      ).toBe(expected);
    }
  }
  expect(counts.get('bridge-rough')).toBe(2);
  expect(counts.get('bridge-smooth')).toBeGreaterThan(0);
  expect(counts.get('stairs')).toBe(1);
});

it('loads every reviewed door classification in both directions and leaves unreviewed doors generic', () => {
  const { matches } = JSON.parse(
    readFileSync('tools/outdoor/door-classifications.json', 'utf8')
  ) as {
    matches: {
      markerId: string;
      type: string;
      edges: { file: string; from: string; to: string }[];
    }[];
  };
  const snapshot = JSON.parse(
    readFileSync('tools/outdoor/accessible-entrances.json', 'utf8')
  ) as {
    records: { id: number; shape: { latlngs: number[][] } }[];
  };
  const [graph] = loadGraphFromData();
  const reviewed = new Set<string>();
  for (const match of matches) {
    const [record, index] = match.markerId.split('-').map(Number);
    expect(
      snapshot.records.find((r) => r.id === record)?.shape.latlngs[index - 1]
    ).toHaveLength(2);
    expect(match.type).toBe(record === 363322 ? 'door-powered' : 'door-manual');
    for (const edge of match.edges) {
      const data = JSON.parse(readFileSync(edge.file, 'utf8')) as {
        edges: { from: string; to: string; type: string }[];
      };
      expect(
        data.edges.find((e) => e.from === edge.from && e.to === edge.to)?.type
      ).toBe(match.type);
      expect(
        graph.get(edge.from as NodeId)?.find((e) => e.to === edge.to)?.type
      ).toBe(match.type);
      expect(
        graph.get(edge.to as NodeId)?.find((e) => e.to === edge.from)?.type
      ).toBe(match.type);
      reviewed.add([edge.from, edge.to].sort().join('|'));
    }
  }
  for (const [from, edges] of graph)
    for (const edge of edges) {
      if (edge.type === 'door-powered' || edge.type === 'door-manual')
        expect(reviewed.has([from, edge.to].sort().join('|'))).toBe(true);
    }
  expect(
    graph.get('ocon-1-exit-lower-ao' as NodeId)?.every((e) => e.type === 'door')
  ).toBe(true);
});

it('preserves the pre-classification geometry, weights and accessibility evidence', () => {
  const { unchangedGraphSha256 } = JSON.parse(
    readFileSync('tools/outdoor/door-classifications.json', 'utf8')
  ) as { unchangedGraphSha256: Record<string, string> };
  for (const [file, expected] of Object.entries(unchangedGraphSha256)) {
    const data = JSON.parse(readFileSync(file, 'utf8')) as {
      nodes?: unknown[];
      edges: { type: string; [key: string]: unknown }[];
    };
    const unchanged = {
      nodes: data.nodes ?? [],
      edges: data.edges.map((edge) =>
        Object.fromEntries(
          Object.entries(edge).filter(([key]) => key !== 'type')
        )
      )
    };
    expect(
      createHash('sha256').update(JSON.stringify(unchanged)).digest('hex'),
      file
    ).toBe(expected);
  }
});
