/**
 * Minimal ASCII DXF reader: the HEADER units and the model-space entities that cadviz uses.
 * Entities on layers the caller rejects are discarded as soon as their layer is known, so
 * restricted content (telecom, electrical, title blocks, ...) is never kept.
 */

export type Point = { x: number; y: number };

export type Entity =
  | { type: 'LWPOLYLINE' | 'LEADER'; layer: string; points: Point[] }
  | {
      type: 'TEXT' | 'MTEXT' | 'ATTRIB';
      layer: string;
      at: Point;
      text: string;
    }
  | {
      type: 'ARC';
      layer: string;
      center: Point;
      radius: number;
      start: number;
      end: number;
    }
  | { type: 'INSERT'; layer: string; at: Point };

export type Drawing = {
  unitsPerFoot: number;
  entities: Entity[];
  /** Model-space entities per layer, counted for every layer (dropped ones only by their layer name). */
  layerCounts: Record<string, number>;
};

const UNITS_PER_FOOT: Record<number, number> = {
  1: 12,
  2: 1,
  4: 304.8,
  5: 30.48,
  6: 0.3048
};
const KEPT = new Set([
  'LWPOLYLINE',
  'LEADER',
  'TEXT',
  'MTEXT',
  'ATTRIB',
  'ARC',
  'INSERT'
]);

/** Plain text from MTEXT markup: paragraphs become new lines; fonts, colours and braces are dropped. */
export function plainText(raw: string): string {
  return raw
    .replace(/\\P/g, '\n')
    .replace(/\\[ACcFfHhpQTW][^;]*;/g, '')
    .replace(/\\[LlOoKk]/g, '')
    .replace(/\\~/g, ' ')
    .replace(/%%[uUoO]/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

/**
 * Reads a DXF file's text. keepLayer(layer) decides which entities are kept; INSERT attributes on
 * layer "0" take the layer of their block reference, like the drawing shows them.
 */
export function readDxf(
  text: string,
  keepLayer: (layer: string) => boolean
): Drawing {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2)
    pairs.push([Number(lines[i]), lines[i + 1].trim()]);

  let unitsPerFoot = 12;
  const units = pairs.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  if (units >= 0)
    unitsPerFoot = UNITS_PER_FOOT[Number(pairs[units + 1]?.[1])] ?? 12;

  const start = pairs.findIndex(
    ([c, v], i) =>
      c === 2 && v === 'ENTITIES' && pairs[i - 1]?.[1] === 'SECTION'
  );
  const entities: Entity[] = [];
  const layerCounts: Record<string, number> = {};
  if (start < 0) return { unitsPerFoot, entities, layerCounts };

  let insertLayer = '';
  for (let i = start + 1; i < pairs.length && pairs[i][1] !== 'ENDSEC'; ) {
    const type = pairs[i][1];
    const group: Array<[number, string]> = [];
    for (i++; i < pairs.length && pairs[i][0] !== 0; i++) group.push(pairs[i]);
    let layer = group.find(([c]) => c === 8)?.[1] ?? '0';
    if (!['SEQEND', 'VERTEX'].includes(type)) {
      layerCounts[layer] = (layerCounts[layer] ?? 0) + 1;
    }
    if (!KEPT.has(type)) continue;
    if (type === 'INSERT') insertLayer = layer;
    if (type === 'ATTRIB' && layer === '0') layer = insertLayer;
    if (!keepLayer(layer)) continue; // dropped unread
    const entity = toEntity(type, layer, group);
    if (entity) entities.push(entity);
  }
  return { unitsPerFoot, entities, layerCounts };
}

function toEntity(
  type: string,
  layer: string,
  group: Array<[number, string]>
): Entity | null {
  const num = (code: number) =>
    Number(group.find(([c]) => c === code)?.[1] ?? 0);
  const at = { x: num(10), y: num(20) };
  switch (type) {
    case 'LWPOLYLINE':
    case 'LEADER': {
      const xs = group.filter(([c]) => c === 10).map(([, v]) => Number(v));
      const ys = group.filter(([c]) => c === 20).map(([, v]) => Number(v));
      return { type, layer, points: xs.map((x, k) => ({ x, y: ys[k] ?? 0 })) };
    }
    case 'TEXT':
    case 'ATTRIB':
      return {
        type,
        layer,
        at,
        text: (group.find(([c]) => c === 1)?.[1] ?? '').trim()
      };
    case 'MTEXT': {
      const raw = group
        .filter(([c]) => c === 3 || c === 1)
        .map(([, v]) => v)
        .join('');
      return { type, layer, at, text: plainText(raw) };
    }
    case 'ARC': {
      // Arcs drawn with a flipped extrusion (0, 0, -1) are mirrored in x.
      const flip = num(230) < 0;
      const center = { x: flip ? -at.x : at.x, y: at.y };
      const [s, e] = flip ? [180 - num(51), 180 - num(50)] : [num(50), num(51)];
      return { type, layer, center, radius: num(40), start: s, end: e };
    }
    default:
      return { type: 'INSERT', layer, at };
  }
}

/** One stroke of a drawing's linework, in drawing units. */
export type Stroke = { layer: string; points: Point[] };

const LINEWORK = new Set([
  'LINE',
  'LWPOLYLINE',
  'POLYLINE',
  'ARC',
  'CIRCLE',
  'INSERT'
]);

/**
 * The drawing's linework for a before/after comparison: lines, polylines, arcs, circles and
 * block references (expanded), on every layer keepLayer accepts. Text of any kind is never read,
 * and entities on rejected layers (and blocks placed on them) are skipped before their values
 * are parsed, exactly as readDxf does.
 */
export function readLinework(
  text: string,
  keepLayer: (layer: string) => boolean
): { unitsPerFoot: number; strokes: Stroke[] } {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2)
    pairs.push([Number(lines[i]), lines[i + 1].trim()]);
  let unitsPerFoot = 12;
  const units = pairs.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  if (units >= 0)
    unitsPerFoot = UNITS_PER_FOOT[Number(pairs[units + 1]?.[1])] ?? 12;

  type Raw = { type: string; group: Array<[number, string]> };
  const section = (name: string) => {
    const start = pairs.findIndex(
      ([c, v], i) => c === 2 && v === name && pairs[i - 1]?.[1] === 'SECTION'
    );
    const out: Raw[] = [];
    if (start < 0) return out;
    for (let i = start + 1; i < pairs.length && pairs[i][1] !== 'ENDSEC'; ) {
      const type = pairs[i][1];
      const group: Array<[number, string]> = [];
      for (i++; i < pairs.length && pairs[i][0] !== 0; i++)
        group.push(pairs[i]);
      out.push({ type, group });
    }
    return out;
  };

  // Block definitions: entities between BLOCK and ENDBLK, by block name.
  const blocks = new Map<string, Raw[]>();
  let current: Raw[] | null = null;
  for (const raw of section('BLOCKS')) {
    if (raw.type === 'BLOCK') {
      current = [];
      blocks.set(raw.group.find(([c]) => c === 2)?.[1] ?? '', current);
    } else if (raw.type === 'ENDBLK') current = null;
    else current?.push(raw);
  }

  const strokes: Stroke[] = [];
  type M = [number, number, number, number, number, number];
  const at = (m: M, p: Point): Point => ({
    x: m[0] * p.x + m[2] * p.y + m[4],
    y: m[1] * p.x + m[3] * p.y + m[5]
  });
  const arcPoints = (
    cx: number,
    cy: number,
    r: number,
    a0: number,
    a1: number
  ) => {
    let sweep = a1 - a0;
    while (sweep <= 0) sweep += 360;
    const steps = Math.max(4, Math.ceil(sweep / 10));
    return Array.from({ length: steps + 1 }, (_, k) => {
      const a = ((a0 + (sweep * k) / steps) * Math.PI) / 180;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
  };

  const walk = (list: Raw[], m: M, parentLayer: string, depth: number) => {
    let polyline: Stroke | null = null;
    for (const { type, group } of list) {
      if (type === 'VERTEX' && polyline) {
        const x = Number(group.find(([c]) => c === 10)?.[1] ?? 0);
        const y = Number(group.find(([c]) => c === 20)?.[1] ?? 0);
        polyline.points.push(at(m, { x, y }));
        continue;
      }
      if (type === 'SEQEND') {
        if (polyline && polyline.points.length > 1) strokes.push(polyline);
        polyline = null;
        continue;
      }
      if (!LINEWORK.has(type)) continue; // text, hatches, dimensions text: never read
      let layer = group.find(([c]) => c === 8)?.[1] ?? '0';
      if (layer === '0' && parentLayer) layer = parentLayer;
      if (!keepLayer(layer)) continue; // dropped unread
      const num = (code: number) =>
        Number(group.find(([c]) => c === code)?.[1] ?? 0);
      const flip = num(230) < 0;
      const local = (x: number, y: number) => at(m, { x: flip ? -x : x, y });
      switch (type) {
        case 'LINE':
          strokes.push({
            layer,
            points: [local(num(10), num(20)), local(num(11), num(21))]
          });
          break;
        case 'LWPOLYLINE': {
          const xs = group.filter(([c]) => c === 10).map(([, v]) => Number(v));
          const ys = group.filter(([c]) => c === 20).map(([, v]) => Number(v));
          const points = xs.map((x, k) => local(x, ys[k] ?? 0));
          if (num(70) & 1 && points.length > 2) points.push(points[0]);
          if (points.length > 1) strokes.push({ layer, points });
          break;
        }
        case 'POLYLINE':
          polyline = { layer, points: [] };
          break;
        case 'ARC':
        case 'CIRCLE': {
          const [a0, a1] =
            type === 'CIRCLE'
              ? [0, 360]
              : flip
                ? [180 - num(51), 180 - num(50)]
                : [num(50), num(51)];
          const cx = flip ? -num(10) : num(10);
          strokes.push({
            layer,
            points: arcPoints(cx, num(20), num(40), a0, a1).map((p) => at(m, p))
          });
          break;
        }
        case 'INSERT': {
          const block = blocks.get(group.find(([c]) => c === 2)?.[1] ?? '');
          if (!block || depth > 4) break;
          const sx = num(41) || 1;
          const sy = num(42) || 1;
          const r = (num(50) * Math.PI) / 180;
          const [cos, sin] = [Math.cos(r), Math.sin(r)];
          const place: M = [
            cos * sx,
            sin * sx,
            -sin * sy,
            cos * sy,
            num(10),
            num(20)
          ];
          const inner: M = [
            m[0] * place[0] + m[2] * place[1],
            m[1] * place[0] + m[3] * place[1],
            m[0] * place[2] + m[2] * place[3],
            m[1] * place[2] + m[3] * place[3],
            m[0] * place[4] + m[2] * place[5] + m[4],
            m[1] * place[4] + m[3] * place[5] + m[5]
          ];
          walk(block, inner, layer, depth + 1);
          break;
        }
      }
    }
  };
  walk(section('ENTITIES'), [1, 0, 0, 1, 0, 0], '', 0);
  return { unitsPerFoot, strokes };
}
