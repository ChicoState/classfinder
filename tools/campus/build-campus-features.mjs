// Builds src/campus/campus-features.json: the campus background (buildings,
// lawns, water, roads, footpaths) from the bundled OpenStreetMap snapshot, in the
// runtime campus frame (feet, X east, Y north), for the styled campus map.
//
//   node tools/campus/build-campus-features.mjs
//
// Buildings with indoor graphs are tagged with their graph building id by
// testing which footprint contains the building's floor-1 graph nodes, so the
// match does not depend on OpenStreetMap names. Data: © OpenStreetMap
// contributors, ODbL 1.0.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';

const OUT = 'src/campus/campus-features.json';
const alignment = JSON.parse(readFileSync('src/graph/campusAlignment.json'));
const frame = alignment.globalFrame;
const p = frame.outdoorProjection;
const k = p.radiansPerDegree * p.feetPerMeter;
const project = ({ lat, lon }) => [
  Math.round((lon - frame.longitude) * p.eastRadiusMeters * k * 2) / 2,
  Math.round((lat - frame.latitude) * p.northRadiusMeters * k * 2) / 2
];

const ways = [
  ...JSON.parse(readFileSync('campus-osm.json')).elements,
  // Holt and Plumas outlines: untagged ways whose building tag is on a relation.
  ...JSON.parse(readFileSync('tools/outdoor/remaining-footprints-osm.json'))
    .elements.filter((e) => e.type === 'way')
    .map((w) => ({ ...w, tags: { building: 'yes', ...w.tags } }))
].filter((w) => w.type === 'way' && w.geometry?.length >= 2);

// Same transform as src/graph/coordinates.ts toGlobalPosition.
function toGlobal({ x, y }, buildingId) {
  const t = alignment.buildings[buildingId];
  return t ? [t.a * x - t.b * y + t.tx, t.b * x + t.a * y + t.ty] : null;
}

function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

// Floor-1 node positions of every building with an indoor graph, in campus feet.
const indoor = {};
for (const id of readdirSync('src/data')) {
  if (!alignment.buildings[id]) continue;
  try {
    const g = JSON.parse(readFileSync(`src/data/${id}/floor-1.json`));
    indoor[id] = g.nodes.map((n) => toGlobal(n.position, id)).filter(Boolean);
  } catch {
    // no floor 1 graph
  }
}

const buildings = [];
const green = [];
const water = [];
const paths = [];
const roads = [];
for (const way of ways) {
  const tags = way.tags ?? {};
  const pts = way.geometry.map(project);
  const closed =
    way.geometry.length > 3 &&
    way.geometry[0].lat === way.geometry.at(-1).lat &&
    way.geometry[0].lon === way.geometry.at(-1).lon;
  if (tags.building && closed) {
    const ring = pts.slice(0, -1);
    const graphId = Object.keys(indoor).find((id) => {
      const inside = indoor[id].filter((q) => contains(ring, q)).length;
      return inside >= Math.max(3, indoor[id].length * 0.3);
    });
    buildings.push({
      ...(tags.name ? { name: tags.name } : {}),
      ...(graphId ? { graphId } : {}),
      ring
    });
  } else if (
    closed &&
    ([
      'grass',
      'meadow',
      'forest',
      'recreation_ground',
      'village_green'
    ].includes(tags.landuse) ||
      ['park', 'garden', 'pitch'].includes(tags.leisure) ||
      ['wood', 'scrub', 'grassland'].includes(tags.natural))
  ) {
    green.push(pts.slice(0, -1));
  } else if (tags.waterway || tags.natural === 'water') {
    water.push(pts);
  } else if (
    ['footway', 'path', 'steps', 'cycleway', 'pedestrian'].includes(
      tags.highway
    )
  ) {
    paths.push(pts);
  } else if (
    [
      'service',
      'residential',
      'tertiary',
      'secondary',
      'primary',
      'unclassified'
    ].includes(tags.highway)
  ) {
    roads.push(pts);
  }
}

// Prefer one footprint per indoor building: the largest match.
const area = (r) =>
  Math.abs(
    r.reduce((s, [x, y], i) => {
      const [x2, y2] = r[(i + 1) % r.length];
      return s + x * y2 - x2 * y;
    }, 0)
  ) / 2;
for (const id of Object.keys(indoor)) {
  const matches = buildings.filter((b) => b.graphId === id);
  matches
    .sort((a, b) => area(b.ring) - area(a.ring))
    .slice(1)
    .forEach((b) => delete b.graphId);
}

const features = {
  attribution: '© OpenStreetMap contributors (ODbL 1.0)',
  source: 'campus-osm.json and tools/outdoor/remaining-footprints-osm.json',
  generatedBy: 'tools/campus/build-campus-features.mjs',
  buildings,
  green,
  water,
  paths,
  roads
};
mkdirSync('src/campus', { recursive: true });
writeFileSync(
  OUT,
  await format(JSON.stringify(features), {
    ...(await resolveConfig(OUT)),
    parser: 'json',
    printWidth: 4000
  })
);
const matched = buildings.filter((b) => b.graphId).map((b) => b.graphId);
console.log(
  `wrote ${OUT}: ${buildings.length} buildings (indoor: ${matched.sort().join(', ')}), ` +
    `${green.length} green, ${water.length} water, ${paths.length} paths, ${roads.length} roads`
);
const missing = Object.keys(indoor).filter((id) => !matched.includes(id));
if (missing.length) console.log(`no footprint matched: ${missing.join(', ')}`);
