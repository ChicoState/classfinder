import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import JourneyPlanner from '../../src/components/JourneyPlanner';

// Leaflet needs a browser renderer; exercise the real map in the e2e suite.
vi.mock('../../src/components/CampusMap', () => ({
  default: ({
    journey,
    onOpenBuilding,
    caption
  }: {
    journey: { outdoor: object | null } | null;
    onOpenBuilding: (id: string) => void;
    caption: string;
  }) => (
    <div>
      <p>{journey?.outdoor ? 'Campus route' : 'Campus map'}</p>
      <p>{caption}</p>
      <button onClick={() => onOpenBuilding('holt')}>Holt on the map</button>
      <button onClick={() => onOpenBuilding('langdon')}>
        Langdon on the map
      </button>
    </div>
  )
}));
afterEach(cleanup);

const renderPlanner = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <JourneyPlanner />
    </MemoryRouter>
  );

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

const directionsLink = () =>
  screen.queryByRole('link', { name: 'Directions ▶' }) as HTMLAnchorElement;

describe('journey planner', () => {
  it('offers directions as soon as both ends are chosen', () => {
    renderPlanner();
    expect(directionsLink()).toBeNull();
    choose('From', 'oconnell 114', /O.Connell Technology Center 114/);
    choose('To', 'langdon 206', /Langdon Engineering Center 206/);
    expect(screen.getByRole('status').textContent).toMatch(
      /^About \d+ ft · \d+ steps\.$/
    );
    expect(screen.getByText('Campus route')).toBeTruthy();
    expect(directionsLink().getAttribute('href')).toBe(
      '/directions?from=ocon-1-room-114&to=lang-2-room-206'
    );
    expect(
      screen.queryByRole('heading', { name: 'Your directions' })
    ).toBeNull();
  });

  it('shows the route inside a building in the map window, then goes back out', () => {
    renderPlanner('/?from=ocon-1-room-114&to=lang-2-room-206');
    expect(directionsLink()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Langdon on the map' }));
    expect(screen.getByText(/your route inside/)).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Langdon Engineering Center, floor 1/ })
    ).toBeTruthy();
    expect(document.querySelector('.route-line')).not.toBeNull();
    fireEvent.click(screen.getAllByRole('tab', { name: 'Floor 2' }).at(-1)!);
    expect(
      screen.getByRole('img', { name: /Langdon Engineering Center, floor 2/ })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '◀ Campus' }));
    expect(screen.getByText('Campus route')).toBeTruthy();
  });

  it('clears directions when an end is changed', () => {
    renderPlanner('/?from=ocon-2-room-208&to=ocon-1-room-114');
    expect(screen.getByText(/O.Connell Technology Center 208/)).toBeTruthy();
    expect(directionsLink()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change to' }));
    expect(screen.getByLabelText('To')).toBeTruthy();
    expect(directionsLink()).toBeNull();
    expect(
      screen.getByText(/Click a building to choose your destination/)
    ).toBeTruthy();
  });

  it('ignores unknown places in the link', () => {
    renderPlanner('/?from=nowhere&to=ocon-1-room-114');
    expect(screen.getByLabelText('From')).toBeTruthy();
    expect(directionsLink()).toBeNull();
  });

  it('picks rooms on a building map inside the map window', () => {
    renderPlanner();
    expect(
      screen
        .getByRole('button', { name: 'Pick from on the map' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Holt on the map' }));
    expect(screen.getByText(/click the room where you start/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Floor 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start at room 201' }));
    expect(screen.getByText('Holt Hall 201')).toBeTruthy();

    // A building chosen in search opens the same view for that end.
    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: 'holt' }
    });
    fireEvent.click(
      screen.getByRole('button', { name: /^Holt Hall, Building/ })
    );
    expect(screen.getByText(/click your destination room/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '◀ Campus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Holt on the map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to room 101' }));
    expect(screen.getByText('Holt Hall 101')).toBeTruthy();
    expect(directionsLink()).toBeTruthy();
  });

  it('starts from a random spot on campus', () => {
    renderPlanner();
    fireEvent.click(
      screen.getByRole('button', { name: 'Random spot on campus' })
    );
    expect(screen.getByText(/^Spot (near|on)/)).toBeTruthy();
    choose('To', 'holt 304', /Holt Hall 304/);
    expect(directionsLink().getAttribute('href')).toMatch(
      /^\/directions\?from=.+&to=holt-3-room-304/
    );
  });
});
