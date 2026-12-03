// Class search over the bundled schedule. The schedule is a randomly generated
// sample (see tools/courses/generate-sample-schedule.mjs) until a real
// Chico State export is available; swap the JSON file and nothing else changes.
import schedule from './sample-schedule.json';
import { buildings } from '../buildings/registry';

export type ClassSection = (typeof schedule.classes)[number];

export const scheduleInfo = {
  term: schedule.term,
  sample: schedule.sample,
  note: schedule.note
};
export const classes: ClassSection[] = schedule.classes;

const compact = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

function score(section: ClassSection, query: string): number {
  const code = compact(section.code);
  const q = compact(query);
  if (code === q || compact(section.code + section.section) === q) return 4;
  if (code.startsWith(q)) return 3;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const title = section.title.toLowerCase();
  if (words.every((word) => title.includes(word))) return 2;
  // Numbers match the start of the room number ("holt 1" -> 1xx rooms); words match the building.
  const building = section.building.toLowerCase();
  const room = section.room.toLowerCase();
  if (
    words.every((word) =>
      /^\d/.test(word) ? room.startsWith(word) : building.includes(word)
    )
  ) {
    return 1;
  }
  return 0;
}

/**
 * Classes matching a course code ("CSCI 430", "csci430"), a subject ("math"),
 * title words ("software eng") or a place ("holt 161"), best matches first.
 */
export function searchClasses(query: string, limit = 8): ClassSection[] {
  if (compact(query).length < 2) return [];
  return classes
    .map((section) => ({ section, score: score(section, query) }))
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.section.code.localeCompare(b.section.code, undefined, {
          numeric: true
        }) ||
        a.section.section.localeCompare(b.section.section)
    )
    .slice(0, limit)
    .map(({ section }) => section);
}

/** Link to indoor directions for a class, or null if its building has no indoor map yet. */
export function directionsLink(section: ClassSection): string | null {
  const building = Object.values(buildings).find(
    (b) => b.graphBuildingId === section.buildingId
  );
  return building
    ? `/buildings/${building.id}?to=${encodeURIComponent(section.nodeId)}`
    : null;
}

/** "13:30" -> "1:30 pm" */
export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
