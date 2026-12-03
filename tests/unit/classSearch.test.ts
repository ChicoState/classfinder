import { describe, expect, it } from 'vitest';
import {
  classes,
  directionsLink,
  formatTime,
  scheduleInfo,
  searchClasses
} from '../../src/courses/classSearch';
import { loadGraphFromData } from '../../src/graph/graphLoader';
import type { NodeId } from '../../src/lib/graph';

const [, nodes] = loadGraphFromData();

describe('sample schedule', () => {
  it('is marked as sample data', () => {
    expect(scheduleInfo.sample).toBe(true);
    expect(scheduleInfo.note).toMatch(/not real/i);
    expect(classes.length).toBeGreaterThan(100);
  });

  it('puts every class in a real room of the bundled graphs', () => {
    for (const section of classes) {
      const node = nodes.get(section.nodeId as NodeId);
      expect(node, section.nodeId).toBeDefined();
      expect(node!.buildingId).toBe(section.buildingId);
      expect(node!.floorId).toBe(section.floor);
      expect(section.nodeId).toBe(
        `${section.buildingId}-${section.floor}-room-${section.room}`
      );
    }
  });

  it('never books two classes in one room at the same time', () => {
    const slots = classes.map((c) => `${c.nodeId} ${c.days} ${c.start}`);
    expect(new Set(slots).size).toBe(slots.length);
  });
});

describe('searchClasses', () => {
  it('finds a course by code with or without spaces, and by section', () => {
    const [first] = searchClasses('CSCI 430');
    expect(first.code).toBe('CSCI 430');
    expect(searchClasses('csci430')[0].code).toBe('CSCI 430');
    expect(searchClasses(`CSCI 430-${first.section}`)[0]).toEqual(first);
  });

  it('matches subjects, title words and places, best first', () => {
    expect(searchClasses('math').every((c) => c.code.startsWith('MATH'))).toBe(
      true
    );
    expect(searchClasses('software eng')[0].title).toBe('Software Engineering');
    const somewhere = classes[0];
    const [byPlace] = searchClasses(
      `${somewhere.building.split(' ')[0]} ${somewhere.room}`,
      50
    ).filter((c) => c.nodeId === somewhere.nodeId);
    expect(byPlace).toBeDefined();
  });

  it('matches room numbers from their start', () => {
    const results = searchClasses('Holt Hall 1', 100);
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every((c) => c.building === 'Holt Hall' && c.room.startsWith('1'))
    ).toBe(true);
  });

  it('ignores very short or unknown queries and respects the limit', () => {
    expect(searchClasses('')).toEqual([]);
    expect(searchClasses(' c ')).toEqual([]);
    expect(searchClasses('zzzz')).toEqual([]);
    expect(searchClasses('CSCI', 3)).toHaveLength(3);
  });
});

describe('class helpers', () => {
  it('links every class to directions inside its building', () => {
    const holt = classes.find((c) => c.buildingId === 'holt')!;
    expect(directionsLink(holt)).toBe(
      `/buildings/holt?to=${encodeURIComponent(holt.nodeId)}`
    );
    const ocon = classes.find((c) => c.buildingId === 'ocon')!;
    expect(directionsLink(ocon)).toMatch(/^\/buildings\/oconnell\?to=/);
    for (const section of classes)
      expect(directionsLink(section)).not.toBeNull();
    expect(
      directionsLink({ ...holt, buildingId: 'nowhere' } as typeof holt)
    ).toBeNull();
  });

  it('formats 24-hour times for people', () => {
    expect(formatTime('08:00')).toBe('8:00 am');
    expect(formatTime('12:30')).toBe('12:30 pm');
    expect(formatTime('17:05')).toBe('5:05 pm');
    expect(formatTime('00:15')).toBe('12:15 am');
  });
});
