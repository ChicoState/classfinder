import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import JourneyPlanner from '../../src/components/JourneyPlanner';

// Leaflet needs a browser renderer; exercise its real marker in the e2e suite.
vi.mock('../../src/components/CampusMap', () => ({
  default: ({
    journey,
    onEnter,
    onPickBuilding
  }: {
    journey: { outdoor: object | null } | null;
    onEnter: () => void;
    onPickBuilding?: (id: string) => void;
  }) =>
    journey?.outdoor ? (
      <button onClick={onEnter}>Destination building node</button>
    ) : onPickBuilding ? (
      <button onClick={() => onPickBuilding('holt')}>Holt on the map</button>
    ) : (
      <div>Campus map</div>
    )
}));
afterEach(cleanup);

function choose(field: 'From' | 'To', query: string, result: RegExp) {
  fireEvent.change(screen.getByLabelText(field), {
    target: { value: query }
  });
  fireEvent.click(
    screen
      .getAllByRole('button', { name: result })
      .find((button) => button.closest(`[aria-label="${field} matches"]`))!
  );
}

function chooseRoute(
  to = 'langdon 206',
  result = /Langdon Engineering Center 206/
) {
  choose('From', 'oconnell 114', /O.Connell Technology Center 114/);
  choose('To', to, result);
}

describe('journey planner', () => {
  it('shows both building maps as soon as both ends are chosen', () => {
    render(<JourneyPlanner />);
    chooseRoute();
    expect(
      screen.getByRole('img', { name: /O.Connell Technology Center, floor 1/ })
    ).toBeTruthy();
    expect(document.querySelector('details')).toBeNull();
    expect(
      screen.getByRole('heading', { name: /1. Leave O.Connell/ })
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: /3\. Langdon/ })).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Langdon Engineering Center, floor 1/ })
    ).toBeTruthy();
    fireEvent.click(screen.getAllByRole('tab', { name: 'Floor 2' }).at(-1)!);
    expect(
      screen.getByRole('img', { name: /Langdon Engineering Center, floor 2/ })
    ).toBeTruthy();
  });

  it('shows same-building directions and starts at the room floor', () => {
    render(<JourneyPlanner />);
    choose('From', 'oconnell 208', /O.Connell Technology Center 208/);
    choose('To', 'oconnell 114', /O.Connell Technology Center 114/);
    expect(screen.getByRole('status').textContent).toMatch(/same building/);
    expect(
      screen.getByRole('img', { name: /O.Connell Technology Center, floor 2/ })
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Destination building node' })
    ).toBeNull();
  });

  it('clears directions when an end is changed', () => {
    render(<JourneyPlanner />);
    chooseRoute();
    fireEvent.click(
      screen.getByRole('button', { name: 'Destination building node' })
    );
    expect(screen.getByText(/O.Connell Technology Center 114/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change to' }));
    expect(screen.getByLabelText('To')).toBeTruthy();
    expect(
      screen.queryByRole('heading', { name: 'Your directions' })
    ).toBeNull();
  });

  it('picks a room on a building map inside the map frame', () => {
    render(<JourneyPlanner />);
    expect(
      screen
        .getByRole('button', { name: 'Pick from on the map' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Holt on the map' }));
    expect(
      screen.getByText(/Click the room in Holt Hall where you start/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Floor 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start at room 201' }));
    expect(screen.getByText('Holt Hall 201')).toBeTruthy();

    // A building chosen in search opens the same floor picker for that end.
    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: 'holt' }
    });
    fireEvent.click(
      screen.getByRole('button', { name: /^Holt Hall, Building/ })
    );
    expect(
      screen.getByText(/Click your destination room in Holt Hall/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '◀ Campus map' }));
    expect(
      screen.getByRole('button', { name: 'Holt on the map' })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Holt on the map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to room 101' }));
    expect(
      screen.getByRole('heading', { name: /Holt Hall · Room 101/ })
    ).toBeTruthy();
  });

  it('starts from a random spot on campus with no departure leg', () => {
    render(<JourneyPlanner />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Random spot on campus' })
    );
    expect(screen.getByText(/^Spot (near|on)/)).toBeTruthy();
    choose('To', 'holt 304', /Holt Hall 304/);
    expect(screen.getByRole('status').textContent).toMatch(/^Outdoor walk/);
    expect(screen.queryByRole('heading', { name: /^1\. Leave/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start ▶' }));
    expect(screen.getByText(/^Step 1 of \d+:/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next ▶' }));
    expect(screen.getByText(/^Step 2 of \d+:/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '◀ Back' }));
    expect(screen.getByText(/^Step 1 of \d+:/)).toBeTruthy();
  });
});
