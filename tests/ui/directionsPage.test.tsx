import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import App from '../../src/App';

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

const current = () =>
  document.querySelector('.step-strip [aria-current="step"]')!.textContent;

describe('directions page', () => {
  it('shows one step at a time with a numbered strip grouped by place', () => {
    renderAt('/directions?from=ocon-1-room-114&to=lang-2-room-206');
    expect(
      screen.getByRole('heading', {
        name: /O.Connell Technology Center 114 to Langdon Engineering Center 206/
      })
    ).toBeTruthy();
    const strip = screen.getByRole('navigation', { name: 'Steps' });
    const buttons = strip.querySelectorAll('button');
    expect(
      screen.getByText(`${buttons.length} steps`, { exact: false })
    ).toBeTruthy();
    expect(strip.textContent).toMatch(/O.Connell Technology Center · floor 1/);
    expect(strip.textContent).toMatch(/Outdoors/);
    expect(strip.textContent).toMatch(/Langdon Engineering Center · floor 2/);

    expect(current()).toBe('1');
    expect(screen.getByText(`Step 1 of ${buttons.length}`)).toBeTruthy();
    const map = screen.getByRole('img', { name: /^Step 1 map: O.Connell/ });
    const facing = map.getAttribute('data-facing');
    expect(facing).toMatch(/^[NESW]$/);
    expect(screen.getByRole('button', { name: '◀ Back' })).toHaveProperty(
      'disabled',
      true
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next ▶' }));
    expect(current()).toBe('2');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(current()).toBe('3');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(current()).toBe('2');

    const outdoor = [...buttons].findIndex((b) =>
      b.closest('.step-group')!.textContent!.startsWith('Outdoors')
    );
    fireEvent.click(buttons[outdoor]);
    const outdoorMap = screen.getByRole('img', { name: /Outdoors/ });
    // One orientation for the whole trip.
    expect(outdoorMap.getAttribute('data-facing')).toBe(facing);
    expect(outdoorMap.querySelector('.trip-step')).not.toBeNull();

    fireEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByText(/arrive at Room 206\.$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next ▶' })).toHaveProperty(
      'disabled',
      true
    );
    expect(
      document.querySelector('.trip-map-svg image')!.getAttribute('href')
    ).toMatch(/lang/i);
    expect(
      screen.getByRole('link', { name: '◀ Edit trip' }).getAttribute('href')
    ).toBe('/?from=ocon-1-room-114&to=lang-2-room-206');
  });

  it('places Holt steps on its upright CAD map', () => {
    renderAt('/directions?from=holt-2-room-201&to=holt-1-room-161');
    const image = document.querySelector('.trip-map-svg image')!;
    expect(image.getAttribute('href')).toMatch(/floor-2-[NESW]\.svg/);
    const [a, b] = image
      .getAttribute('transform')!
      .slice(7, -1)
      .split(' ')
      .map(Number);
    expect(a).toBeGreaterThan(0);
    expect(Math.abs(b / a)).toBeLessThan(0.05);
  });

  it('explains when there is no route', () => {
    renderAt('/directions?from=nowhere&to=holt-1-room-161');
    expect(
      screen.getByRole('heading', { name: 'No route found' })
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: '◀ Plan a trip' })).toBeTruthy();
  });
});
