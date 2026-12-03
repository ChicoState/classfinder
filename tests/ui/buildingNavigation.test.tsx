import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../src/App';

afterEach(cleanup);

it.each(['/', '/map'])('renders the campus entry at %s', (path) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
  expect(screen.getByText(/Find your way to class/)).toBeTruthy();
});

it('offers recovery from an unavailable building', () => {
  render(
    <MemoryRouter initialEntries={['/buildings/unknown']}>
      <App />
    </MemoryRouter>
  );
  expect(
    screen.getByRole('heading', { name: 'Building unavailable' })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: 'Back to campus map' }));
  expect(screen.getByText(/Find your way to class/)).toBeTruthy();
});

it('searches rooms in the building and updates the route', () => {
  render(
    <MemoryRouter initialEntries={['/buildings/oconnell']}>
      <App />
    </MemoryRouter>
  );
  expect(screen.getByText(/O.Connell Technology Center entrance/)).toBeTruthy();
  expect(document.querySelector('.route-line')).not.toBeNull();

  // Search only offers rooms in this building.
  fireEvent.click(screen.getByRole('button', { name: 'Change to' }));
  fireEvent.change(screen.getByLabelText('To'), {
    target: { value: 'holt 1' }
  });
  expect(screen.queryByRole('list', { name: 'To matches' })).toBeNull();
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '114' } });
  const results = screen.getByRole('list', { name: 'To matches' });
  expect(results.textContent).not.toMatch(/Holt|Ayres/);
  fireEvent.click(
    screen.getByRole('button', { name: /^O.Connell Technology Center 114,/ })
  );
  expect(document.querySelector('.route-line')).not.toBeNull();
  expect(screen.getByRole('status').textContent).toMatch(/ft indoors/);

  // Picking on the floor map: the From end becomes the same room.
  fireEvent.click(screen.getByRole('button', { name: 'Change from' }));
  expect(screen.getByRole('status').textContent).toMatch(/Click a room/);
  fireEvent.click(screen.getByRole('button', { name: 'Start at room 114' }));
  expect(document.querySelector('.route-line')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('You are already there.');
});
