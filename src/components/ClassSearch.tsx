import { useState } from 'react';
import { Link } from 'react-router';
import {
  directionsLink,
  formatTime,
  scheduleInfo,
  searchClasses,
  type ClassSection
} from '../courses/classSearch';

/** Without onChoose, results link to directions; with it, they set the planner's destination. */
export default function ClassSearch({
  onChoose
}: {
  onChoose?: (section: ClassSection) => void;
}) {
  const [query, setQuery] = useState('');
  const results = searchClasses(query);

  return (
    <section className="class-search" aria-labelledby="class-search-title">
      <h2 id="class-search-title">Find your class</h2>
      <label className="class-search-input">
        Course, title or room
        <input
          type="search"
          value={query}
          placeholder="e.g. CSCI 430"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {scheduleInfo.sample && (
        <p className="sample-note">
          Sample schedule: these classes are randomly generated for testing and
          are not real Chico State classes.
        </p>
      )}
      {query.trim().length >= 2 && results.length === 0 && (
        <p role="status">No classes match “{query.trim()}”.</p>
      )}
      {results.length > 0 && (
        <ul className="class-results" aria-label="Matching classes">
          {results.map((section) => {
            const link = directionsLink(section);
            return (
              <li key={`${section.code}-${section.section}`}>
                <div>
                  <strong>
                    {section.code}-{section.section}
                  </strong>{' '}
                  {section.title}
                </div>
                <div className="class-meta">
                  {section.days} {formatTime(section.start)}–
                  {formatTime(section.end)} · {section.building} {section.room}{' '}
                  (floor {section.floor})
                </div>
                {onChoose ? (
                  <button
                    type="button"
                    aria-label={`Go to ${section.building} ${section.room}`}
                    onClick={() => {
                      onChoose(section);
                      setQuery('');
                    }}
                  >
                    Go here
                  </button>
                ) : link ? (
                  <Link
                    to={link}
                    aria-label={`Directions to ${section.building} ${section.room}`}
                  >
                    Directions
                  </Link>
                ) : (
                  <span className="class-meta">Indoor map coming soon</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
