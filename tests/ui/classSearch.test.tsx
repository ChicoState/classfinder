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

it('searches classes from the home page and opens directions to the room', () => {
  renderAt('/');
  expect(screen.getByText(/randomly generated for testing/)).toBeTruthy();
  const holtClass = classes.find((c) => c.buildingId === 'holt')!;
  fireEvent.change(screen.getByLabelText('Course, title or room'), {
    target: { value: `Holt ${holtClass.room}` }
  });
  const results = screen.getByRole('list', { name: 'Matching classes' });
  expect(results.textContent).toContain(`Holt Hall ${holtClass.room}`);

  fireEvent.click(
    screen.getAllByRole('link', {
      name: `Directions to Holt Hall ${holtClass.room}`
    })[0]
  );
  expect(screen.getByRole('heading', { name: 'Holt Hall' })).toBeTruthy();
  expect(
    (screen.getByLabelText('Destination node') as HTMLSelectElement).value
  ).toBe(holtClass.nodeId);
  expect(document.querySelector('.route-line')).not.toBeNull();
});

it('says when nothing matches and when a building has no indoor map yet', () => {
  renderAt('/');
  const input = screen.getByLabelText('Course, title or room');
  fireEvent.change(input, { target: { value: 'zzzz' } });
  expect(screen.getByRole('status').textContent).toContain('No classes match');
  const elsewhere = classes.find(
    (c) => !['holt', 'ocon'].includes(c.buildingId)
  )!;
  fireEvent.change(input, {
    target: { value: `${elsewhere.building} ${elsewhere.room}` }
  });
  expect(screen.getAllByText('Indoor map coming soon').length).toBeGreaterThan(
    0
  );
});

it('ignores a destination from another building', () => {
  renderAt('/buildings/holt?to=ocon-1-room-114');
  expect(
    (screen.getByLabelText('Destination node') as HTMLSelectElement).value
  ).toBe('holt-1-room-161');
});
