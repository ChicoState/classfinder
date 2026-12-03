import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { planJourney } from '../routing/campusRouting';
import { placeName } from '../campus/placeSearch';
import { buildTrip } from '../directions/trip';
import TripMap from '../components/TripMap';

/** Every step of a trip, one at a time: a map, the instruction, and a 1…n strip. */
export default function DirectionsPage() {
  const [params] = useSearchParams();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const trip = useMemo(() => {
    const journey = from && to ? planJourney(from, to) : null;
    return journey && buildTrip(journey);
  }, [from, to]);
  const [index, setIndex] = useState(0);
  const count = trip?.steps.length ?? 0;
  const go = (i: number) => setIndex(Math.max(0, Math.min(count - 1, i)));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest?.('input, textarea')) return;
      if (event.key === 'ArrowRight')
        setIndex((i) => Math.min(count - 1, i + 1));
      if (event.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);

  const edit = `/?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  if (!trip) {
    return (
      <div className="home-page">
        <main className="page-content">
          <section className="welcome-panel notice-panel">
            <div className="welcome-copy">
              <p className="eyebrow">Directions</p>
              <h1>No route found</h1>
              <p className="intro">
                Choose a start and a destination on the campus map first.
              </p>
              <Link className="back-link" to={edit}>
                ◀ Plan a trip
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const step = trip.steps[index];
  const minutes = Math.max(1, Math.round(trip.feet / 270));
  return (
    <div className="home-page">
      <main className="page-content">
        <section
          className="welcome-panel directions-panel"
          aria-labelledby="directions-title"
        >
          <header className="directions-head">
            <Link className="back-link" to={edit}>
              ◀ Edit trip
            </Link>
            <div>
              <p className="eyebrow">Directions</p>
              <h1 id="directions-title">
                {placeName(from)} <span aria-hidden="true">→</span>
                <span className="visually-hidden"> to </span> {placeName(to)}
              </h1>
              <p className="directions-summary">
                About {Math.round(trip.feet)} ft · {minutes} min walk · {count}{' '}
                steps
              </p>
            </div>
          </header>
          <div className="step-panel">
            <figure className="campus-map-frame step-visual">
              <TripMap
                trip={trip}
                index={index}
                label={`Step ${index + 1} map: ${step.place}`}
              />
            </figure>
            <div className="step-text welcome-copy">
              <p className="eyebrow">
                Step {index + 1} of {count}
              </p>
              <p className="step-place">{step.place}</p>
              <p className="step-instruction" aria-live="polite">
                {step.instruction}
              </p>
              {step.feet > 0 && (
                <p className="step-distance">
                  About {Math.round(step.feet)} ft
                </p>
              )}
              <div className="step-buttons">
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  disabled={index === 0}
                >
                  ◀ Back
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  disabled={index === count - 1}
                >
                  Next ▶
                </button>
              </div>
            </div>
          </div>
          <nav className="step-strip" aria-label="Steps">
            {trip.groups.map((group) => (
              <div className="step-group" key={group.first}>
                <span className="step-group-label">{group.place}</span>
                <ol start={group.first + 1}>
                  {Array.from({ length: group.count }, (_, k) => {
                    const i = group.first + k;
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          aria-current={i === index ? 'step' : undefined}
                          aria-label={`Step ${i + 1}: ${trip.steps[i].instruction}`}
                          onClick={() => setIndex(i)}
                        >
                          {i + 1}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </nav>
          <p className="route-caveat">
            Routes use reference floor plans and OpenStreetMap paths. Entrance
            matches are approximate. Check signs on arrival. Step-free access
            and live closures are not verified.
          </p>
        </section>
      </main>
    </div>
  );
}
