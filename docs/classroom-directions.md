# Classroom-to-classroom directions

Select From and To buildings and numbered rooms, then choose Get directions.
A cross-building trip shows both floor maps and the outdoor walk. Click the
destination marker to jump to arrival directions. A same-building trip stays
indoors and opens on the starting floor. Changing a selection clears the route.

## Routing and maps

- `src/graph/graphLoader.ts` loads all floor plans, outdoor paths, and entrance
  connections into a shared campus coordinate frame in feet.
- `src/pathingAdapter.ts` finds the route and generates instructions, including
  turns, distances, doorways, and floor changes. Room journeys can travel from
  the departure building to the campus paths, then enter the destination building.
- `src/routing/campusRouting.ts` lists numbered rooms and prepares the indoor and
  outdoor legs for the UI. It converts outdoor points to latitude and longitude
  and identifies inferred entrance links for the dashed map overlay.
- `src/buildings/registry.ts` matches the twelve building URLs to the graph and
  floor images. O'Connell uses `oconnell` in the URL and `ocon` in the graph.
  Langdon uses `langdon` in the URL and `lang` in the graph.

For known graph node IDs, use `getReadableInstructionsBetweenNodes`.
`getReadableInstructions` accepts coordinates in global campus feet and optional
start and end graph building IDs for snapping.

## Source and limitations

The outdoor paths come from the OpenStreetMap snapshot in `campus-osm.json`.
OpenStreetMap data is © OpenStreetMap contributors and licensed under the Open
Data Commons Open Database License. Routing runs locally in the browser, and
map tiles load from OpenStreetMap. [OpenStreetMap copyright and license](https://www.openstreetmap.org/copyright)

The room list includes offices and other numbered rooms. Entrance positions and
inferred approaches are approximate. Dashed segments show inferred entrance
paths recorded in the review metadata. Check signs on arrival. Door locks,
closures, and step-free access are unverified. [Entrance alignment review](../src/data/outdoor/entrance-alignment-review.md)

## Refresh and verification

Regenerate from the committed source snapshot with
`node tools/outdoor/generate-campus-graph.mjs` and
`node tools/outdoor/align-campus-entrances.mjs`. See the repository README for
preview rendering and review details.

Run `npm run check` to verify formatting, types, coverage, infrastructure, and
the built site in Chromium. The journey tests cover building and room selection,
continuous graph paths, floor changes, and the destination marker handoff.
