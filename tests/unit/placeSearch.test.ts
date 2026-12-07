import { describe, expect, it } from 'vitest';
import {
  placeName,
  roomsOnFloor,
  searchPlaces
} from '../../src/campus/placeSearch';
import { randomCampusNode } from '../../src/campus/campusData';

describe('place search', () => {
  it('finds an exact room before rooms that only start with the number', () => {
    const [first, ...rest] = searchPlaces('Holt 161');
    expect(first).toMatchObject({
      kind: 'room',
      buildingId: 'holt',
      title: 'Holt Hall 161'
    });
    expect(rest.every((p) => p.buildingId === 'holt')).toBe(true);
    expect(
      searchPlaces('holt 3').every((p) =>
        /Holt Hall 3/.test(p.title + p.detail)
      )
    ).toBe(true);
  });

  it('finds buildings by name and classes by course code', () => {
    expect(searchPlaces('oconnell')[0]).toMatchObject({
      kind: 'building',
      id: 'oconnell'
    });
    const classes = searchPlaces('csci');
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.every((p) => p.kind === 'class')).toBe(true);
    expect(classes[0].id).toMatch(/-room-/);
    expect(searchPlaces('a')).toEqual([]);
    expect(searchPlaces('zzzz')).toEqual([]);
  });

  it('keeps a building page search inside its building', () => {
    const places = searchPlaces('1', { buildingId: 'holt', limit: 50 });
    expect(places.length).toBeGreaterThan(5);
    expect(places.every((p) => p.buildingId === 'holt')).toBe(true);
  });

  it('names rooms, entrances and campus spots', () => {
    const [room] = roomsOnFloor('holt', 2);
    expect(placeName(room.id)).toBe(`Holt Hall ${room.number}`);
    expect(room.node.floorId).toBe(2);
    expect(placeName('holt-1-exit-south-ao')).toBe(
      'Holt Hall entrance, floor 1'
    );
    expect(placeName(randomCampusNode(() => 0.5).id)).toMatch(/^Spot /);
    expect(placeName('nowhere')).toBe('nowhere');
  });
});
