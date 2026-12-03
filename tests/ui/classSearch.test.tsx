import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../src/App';
import { buildings } from '../../src/buildings/registry';
import { classes } from '../../src/courses/classSearch';

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

const select = (label: string) =>
  screen.getByLabelText(label) as HTMLSelectElement;

it('finds a class from the planner and routes to it from a spot on campus', () => {
  renderAt('/');
  expect(screen.getByText(/randomly generated for testing/)).toBeTruthy();
  const holtClass = classes.find((c) => c.buildingId === 'holt')!;
  fireEvent.change(screen.getByLabelText('Course, title or room'), {
    target: { value: `Holt ${holtClass.room}` }
  });
  const results = screen.getByRole('list', { name: 'Matching classes' });
  expect(results.textContent).toContain(`Holt Hall ${holtClass.room}`);

  fireEvent.click(
    screen.getAllByRole('button', {
      name: `Go to Holt Hall ${holtClass.room}`
    })[0]
  );
  expect(select('To building').value).toBe('holt');
  expect(select('To room').value).toBe(holtClass.nodeId);

  fireEvent.change(select('From building'), { target: { value: 'campus' } });
  expect(
    screen.getAllByText(/Click the campus map to choose/).length
  ).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Random spot' }));
  expect(screen.getByText(/^Starting near /)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Get directions' }));

  expect(screen.getByText(/^Outdoor walk:/)).toBeTruthy();
  expect(
    screen.getByRole('heading', { name: /^2\. Holt Hall · / })
  ).toBeTruthy();
  expect(screen.queryByRole('heading', { name: /^1\. Leave/ })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Start ▶' }));
  expect(screen.getByText(/^Step 1 of \d+:/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next ▶' }));
  expect(screen.getByText(/^Step 2 of \d+:/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '◀ Back' }));
  expect(screen.getByText(/^Step 1 of \d+:/)).toBeTruthy();
});

it('says when no class matches', () => {
  renderAt('/');
  fireEvent.change(screen.getByLabelText('Course, title or room'), {
    target: { value: 'zzzz' }
  });
  expect(screen.getByText(/No classes match/)).toBeTruthy();
});

it('ignores a destination from another building', () => {
  renderAt('/buildings/holt?to=ocon-1-room-114');
  expect(select('Destination node').value).toBe(
    buildings.holt.demoRoute.destinationNodeId
  );
});
