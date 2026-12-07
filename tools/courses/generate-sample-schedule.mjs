// Writes src/courses/sample-schedule.json: randomly generated classes placed in
// real numbered rooms from the bundled floor graphs. It is a proof-of-concept
// stand-in for a real Chico State schedule export; none of these classes are real.
//
//   node tools/courses/generate-sample-schedule.mjs
//
// The output is deterministic (fixed seed), so re-running it changes nothing
// unless the floor graphs change.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const DATA = 'src/data';
const OUT = 'src/courses/sample-schedule.json';

const BUILDINGS = {
  acker: 'Acker Gymnasium',
  ayres: 'Ayres Hall',
  butte: 'Butte Hall',
  glenn: 'Glenn Hall',
  holt: 'Holt Hall',
  lang: 'Langdon Hall',
  modoc: 'Modoc Hall',
  ocon: "O'Connell Technology Center",
  plumas: 'Plumas Hall',
  tehama: 'Tehama Hall',
  trinity: 'Trinity Hall',
  yolo: 'Yolo Hall'
};

const COURSES = [
  ['ANTH', 113, 'Cultural Anthropology'],
  ['ARTS', 122, 'Drawing I'],
  ['BIOL', 151, 'Principles of Biology'],
  ['BIOL', 342, 'Genetics'],
  ['CHEM', 111, 'General Chemistry I'],
  ['CHEM', 270, 'Organic Chemistry'],
  ['CMST', 131, 'Speech Communication'],
  ['CSCI', 111, 'Programming and Algorithms I'],
  ['CSCI', 211, 'Programming and Algorithms II'],
  ['CSCI', 311, 'Algorithms and Data Structures'],
  ['CSCI', 430, 'Software Engineering'],
  ['ECON', 102, 'Principles of Microeconomics'],
  ['EECE', 211, 'Linear Circuits I'],
  ['ENGL', 130, 'Academic Writing'],
  ['ENGL', 241, 'Introduction to Literature'],
  ['GEOS', 102, 'Physical Geology'],
  ['HIST', 130, 'United States History'],
  ['KINE', 160, 'Fitness for Life'],
  ['MATH', 120, 'Analytic Geometry and Calculus'],
  ['MATH', 121, 'Calculus II'],
  ['MATH', 350, 'Introduction to Probability'],
  ['MECH', 140, 'Engineering Graphics'],
  ['MUSC', 101, 'Music Fundamentals'],
  ['PHYS', 204, 'Physics for Students of Science'],
  ['POLS', 155, 'American Government'],
  ['PSYC', 101, 'Introduction to Psychology'],
  ['SOCI', 100, 'Principles of Sociology'],
  ['STAT', 200, 'Elementary Statistics']
];

const SLOTS = [
  ...['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00'].map(
    (start) => ({ days: 'MWF', start, minutes: 50 })
  ),
  ...['08:00', '09:30', '11:00', '12:30', '14:00', '15:30', '17:00'].map(
    (start) => ({ days: 'TR', start, minutes: 75 })
  )
];

// mulberry32: small, fast, seeded.
let seed = 430;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (list) => list[Math.floor(random() * list.length)];

function endTime(start, minutes) {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Numbered rooms (not 101A-style sub-rooms or extra doors) from the graphs. */
function rooms() {
  const found = [];
  for (const buildingId of Object.keys(BUILDINGS)) {
    const files = readdirSync(join(DATA, buildingId))
      .filter((f) => /^floor-\d+\.json$/.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const file of files) {
      const graph = JSON.parse(readFileSync(join(DATA, buildingId, file)));
      for (const node of graph.nodes ?? []) {
        // Exactly "<building>-<floor>-room-<number>": not hallway nodes such as
        // "yolo-2-hall-room-262" or extra doors such as "holt-1-room-169-north-door".
        const match = new RegExp(
          `^${buildingId}-${node.floorId}-room-(\\d+)$`
        ).exec(node.id);
        if (match && node.buildingId === buildingId) {
          found.push({
            buildingId,
            floor: node.floorId,
            room: match[1],
            nodeId: node.id
          });
        }
      }
    }
  }
  return found;
}

const classes = [];
const sections = new Map();
for (const place of rooms()) {
  if (random() > 0.22) continue; // about one room in five hosts classes
  const used = new Set();
  const count = 1 + Math.floor(random() * 2);
  for (let i = 0; i < count; i++) {
    const slot = pick(SLOTS);
    const key = `${slot.days} ${slot.start}`;
    if (used.has(key)) continue; // one class per room and time
    used.add(key);
    const [subject, number, title] = pick(COURSES);
    const code = `${subject} ${number}`;
    const section = (sections.get(code) ?? 0) + 1;
    sections.set(code, section);
    classes.push({
      code,
      section: String(section).padStart(2, '0'),
      title,
      days: slot.days,
      start: slot.start,
      end: endTime(slot.start, slot.minutes),
      buildingId: place.buildingId,
      building: BUILDINGS[place.buildingId],
      floor: place.floor,
      room: place.room,
      nodeId: place.nodeId
    });
  }
}
classes.sort(
  (a, b) =>
    a.code.localeCompare(b.code, undefined, { numeric: true }) ||
    a.section.localeCompare(b.section)
);

const schedule = {
  term: 'Sample term',
  sample: true,
  note: 'Randomly generated classes in real rooms, for a proof of concept. Not real Chico State classes.',
  generatedBy: 'tools/courses/generate-sample-schedule.mjs',
  classes
};
const text = await format(JSON.stringify(schedule), {
  ...(await resolveConfig(OUT)),
  parser: 'json'
});
writeFileSync(OUT, text);
console.log(`wrote ${classes.length} sample classes to ${OUT}`);
