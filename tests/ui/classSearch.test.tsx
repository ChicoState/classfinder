import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../src/App';
import { classes } from '../../src/courses/classSearch';

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

it('finds a class from the home page and routes to its room', () => {
  renderAt('/');
  expect(screen.getByText(/randomly generated for testing/)).toBeTruthy();
  const holtClass = classes.find((c) => c.buildingId === 'holt')!;
  fireEvent.click(
    screen.getByRole('button', { name: 'Random spot on campus' })
  );
  fireEvent.change(screen.getByLabelText('To'), {
    target: { value: holtClass.code }
  });
  fireEvent.click(
    screen.getAllByRole('button', {
      name: new RegExp(`Holt Hall ${holtClass.room}$`)
    })[0]
  );
  expect(screen.getByText(`Holt Hall ${holtClass.room}`)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toMatch(/^About \d+ ft/);
  fireEvent.click(screen.getByRole('link', { name: 'Directions ▶' }));
  expect(screen.getByText(/^Step 1 of \d+$/)).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Steps' }).textContent).toMatch(
    /Outdoors.*Holt Hall · floor/
  );
});

it('says when nothing matches', () => {
  renderAt('/');
  fireEvent.change(screen.getByLabelText('From'), {
    target: { value: 'zzzz' }
  });
  expect(screen.getByText(/No class, room or building matches/)).toBeTruthy();
});

it('ignores a destination from another building', () => {
  renderAt('/buildings/holt?to=ocon-1-room-114');
  expect(screen.queryByText(/O.Connell/)).toBeNull();
  expect(screen.getByLabelText('To: Holt Hall entrance, floor 1')).toBeTruthy();
});

it('takes a destination in the building from the link', () => {
  renderAt('/buildings/holt?to=holt-1-room-161');
  expect(screen.getByLabelText('To: Holt Hall 161')).toBeTruthy();
});
