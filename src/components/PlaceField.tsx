import { useId, useState } from 'react';
import type { Place } from '../campus/placeSearch';

/**
 * A route endpoint: type a class, room number or building, or pick it on the
 * map. Shows the chosen place with a Change button once set.
 */
export default function PlaceField({
  label,
  placeholder,
  chosen,
  search,
  picking,
  onChoose,
  onClear,
  onPickOnMap
}: {
  label: string;
  placeholder: string;
  /** Name of the chosen place, if any. */
  chosen?: string;
  search: (query: string) => Place[];
  /** This field is the one the map is choosing for. */
  picking: boolean;
  onChoose: (place: Place) => void;
  onClear: () => void;
  onPickOnMap: () => void;
}) {
  const [query, setQuery] = useState('');
  const results = search(query);
  const listId = useId();

  return (
    <div className={`place-field${picking ? ' is-picking' : ''}`}>
      {chosen ? (
        <div className="place-chosen">
          <span className="place-label">{label}</span>
          <strong aria-label={`${label}: ${chosen}`}>{chosen}</strong>
          <button
            type="button"
            onClick={() => {
              onClear();
              setQuery('');
            }}
            aria-label={`Change ${label.toLowerCase()}`}
          >
            Change
          </button>
        </div>
      ) : (
        <>
          <label className="place-input">
            <span className="place-label">{label}</span>
            <input
              type="search"
              value={query}
              placeholder={placeholder}
              autoComplete="off"
              aria-controls={listId}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="pick-on-map"
            aria-pressed={picking}
            onClick={onPickOnMap}
            aria-label={`Pick ${label.toLowerCase()} on the map`}
          >
            {picking ? 'Picking on map…' : 'Pick on map'}
          </button>
        </>
      )}
      {!chosen && query.trim().length >= 2 && results.length === 0 && (
        <p className="place-empty">No class, room or building matches.</p>
      )}
      {!chosen && results.length > 0 && (
        <ul
          id={listId}
          className="place-results"
          aria-label={`${label} matches`}
        >
          {results.map((place) => (
            <li key={`${place.kind}-${place.id}-${place.title}`}>
              <button
                type="button"
                aria-label={`${place.title}, ${place.detail}`}
                onClick={() => {
                  onChoose(place);
                  setQuery('');
                }}
              >
                <span className={`place-kind kind-${place.kind}`}>
                  {place.kind}
                </span>
                <span className="place-title">{place.title}</span>
                <span className="place-detail">{place.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
