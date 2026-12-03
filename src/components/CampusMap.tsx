import { useEffect, useState } from 'react';
import { divIcon } from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  Tooltip,
  useMap,
  useMapEvents
} from 'react-leaflet';
import { buildings } from '../buildings/registry';
import { basemap, outlines } from '../campus/campusData';
import type { Journey, LatLng } from '../routing/campusRouting';
import 'leaflet/dist/leaflet.css';

const otherBuildings: Array<{ id: string; name: string; position: LatLng }> = [
  {
    id: 'science',
    name: 'Science Building',
    position: [39.728408, -121.847466]
  },
  {
    id: 'pac',
    name: 'Performing Arts Center',
    position: [39.72857, -121.843883]
  },
  {
    id: 'anh',
    name: 'Arts and Humanities Building',
    position: [39.729258, -121.84311]
  },
  {
    id: 'bss',
    name: 'Behavioral and Social Science Building',
    position: [39.731026, -121.8434]
  }
];

const buildingMarkerPositions: Record<string, LatLng> = {
  oconnell: [39.7275422, -121.8473296],
  acker: [39.7300723, -121.8496037],
  ayres: [39.7306337, -121.8436568],
  butte: [39.7301596, -121.8470547],
  glenn: [39.7293674, -121.8460368],
  holt: [39.7307538, -121.8458457],
  langdon: [39.7272765, -121.8474139],
  modoc: [39.7320142, -121.8447411],
  plumas: [39.7295423, -121.8479378],
  tehama: [39.730237, -121.8482752],
  trinity: [39.7287602, -121.8457135],
  yolo: [39.7284615, -121.8498606]
};

/** Registry id for a graph building id (O'Connell is `ocon` in the graph). */
const registryId = (graphId: string) =>
  Object.values(buildings).find((b) => b.graphBuildingId === graphId)?.id ??
  graphId;

const campusCenter: LatLng = [39.7296, -121.8465];
const esc = (text: string) =>
  text.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
/** Building name badges in the floor maps' style: black for CAD maps, outlined for PDF plans. */
const badge = (name: string, kind: 'cad' | 'pdf' | 'go' | 'soon') =>
  divIcon({
    className: `campus-badge badge-${kind}`,
    html: `<span>${esc(name)}</span>`,
    iconSize: undefined,
    iconAnchor: undefined
  });

/** Buildings that already have a badge; the base map leaves their names out. */
const badged = new Set(otherBuildings.map((b) => b.name.toLowerCase()));

/** The campus drawn like the CAD floor maps; OpenStreetMap data, credited in the corner. */
function BaseMap() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  useEffect(() => {
    map.attributionControl?.addAttribution(
      'Campus data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    );
  }, [map]);
  const quiet = { interactive: false, bubblingMouseEvents: true };
  return (
    <>
      <Polygon
        positions={basemap.green}
        pathOptions={{
          ...quiet,
          stroke: false,
          fillColor: '#e6ece0',
          fillOpacity: 1
        }}
      />
      <Polyline
        positions={basemap.water}
        pathOptions={{ ...quiet, color: '#c9d6dc', weight: 7 }}
      />
      <Polyline
        positions={basemap.roads}
        pathOptions={{ ...quiet, color: '#dcdcd8', weight: 9 }}
      />
      <Polyline
        positions={basemap.paths}
        pathOptions={{ ...quiet, color: '#c4c4bf', weight: 2 }}
      />
      <Polygon
        positions={basemap.buildings.map((b) => b.positions)}
        pathOptions={{
          ...quiet,
          color: '#1f2328',
          weight: 1.5,
          fillColor: '#e0e0e0',
          fillOpacity: 1
        }}
      />
      {zoom >= 17 &&
        basemap.labels
          .filter((label) => !badged.has(label.name.toLowerCase()))
          .map((label) => (
            <Marker
              key={label.name}
              position={label.position}
              interactive={false}
              keyboard={false}
              icon={divIcon({
                className: 'campus-label',
                html: `<span>${esc(label.name)}</span>`,
                iconSize: undefined
              })}
            />
          ))}
    </>
  );
}

function RouteViewport({ positions }: { positions?: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(
      positions?.length ? positions : Object.values(buildingMarkerPositions),
      { padding: [40, 40], maxZoom: 18, animate: false }
    );
  }, [map, positions]);
  return null;
}

function ZoomWatch({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  return null;
}

/** Map clicks while choosing a starting spot. */
function PickHandler({ onPick }: { onPick: (position: LatLng) => void }) {
  useMapEvents({
    click: (event) => onPick([event.latlng.lat, event.latlng.lng])
  });
  return null;
}

export default function CampusMap({
  journey = null,
  start,
  onPick,
  onOpenBuilding,
  caption
}: {
  journey?: Journey | null;
  /** A starting spot picked on the map. */
  start?: LatLng;
  /** When set, clicking open ground picks a spot there. */
  onPick?: (position: LatLng) => void;
  /** Clicking a building opens it (registry id). */
  onOpenBuilding?: (buildingId: string) => void;
  caption?: string;
}) {
  const outdoor = journey?.outdoor;
  // Render unmapped entrance approaches separately as dashed lines.
  const segments: LatLng[][] = [];
  if (outdoor) {
    for (let i = 1; i < outdoor.positions.length; i++) {
      const a = outdoor.positions[i - 1];
      const b = outdoor.positions[i];
      if (
        !outdoor.approaches.some(
          ([c, d]) => (a === c && b === d) || (a === d && b === c)
        )
      )
        segments.push([a, b]);
    }
  }
  const [zoom, setZoom] = useState(16);
  const open = (id: string) =>
    onOpenBuilding ? { click: () => onOpenBuilding(id) } : undefined;
  return (
    <div className={`campus-map${onPick ? ' picking' : ''}`}>
      <MapContainer
        center={campusCenter}
        zoom={16}
        minZoom={15}
        maxZoom={20}
        maxBounds={[
          [39.7225, -121.8565],
          [39.7365, -121.836]
        ]}
        scrollWheelZoom
        className="campus-map-canvas"
      >
        <BaseMap />
        <ZoomWatch onZoom={setZoom} />
        <RouteViewport positions={outdoor?.positions} />
        {onPick && <PickHandler onPick={onPick} />}
        {outlines.map((outline, index) => {
          const id = registryId(outline.graphId);
          return (
            <Polygon
              key={`${outline.graphId}-${index}`}
              positions={outline.positions}
              eventHandlers={open(id)}
              pathOptions={
                outline.cad
                  ? {
                      bubblingMouseEvents: false,
                      color: '#000000',
                      weight: 4,
                      fillColor: '#ffffff',
                      fillOpacity: 1
                    }
                  : {
                      bubblingMouseEvents: false,
                      color: '#1f2328',
                      weight: 2.5,
                      dashArray: '6 4',
                      fillColor: '#ffffff',
                      fillOpacity: 1
                    }
              }
            >
              <Tooltip sticky>
                {`${buildings[id]?.name ?? outline.graphId}: ${
                  outline.cad
                    ? 'floor maps from Facilities CAD'
                    : 'PDF floor plans; polished CAD map pending'
                }`}
              </Tooltip>
            </Polygon>
          );
        })}
        {outdoor && (
          <>
            <Polyline
              positions={segments}
              pathOptions={{ color: '#b82d24', weight: 5 }}
            />
            {outdoor.approaches.map((positions, index) => (
              <Polyline
                key={index}
                positions={positions}
                pathOptions={{ color: '#b82d24', weight: 5, dashArray: '5 8' }}
              />
            ))}
          </>
        )}
        {start && (
          <CircleMarker
            center={start}
            radius={9}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#17624f',
              fillOpacity: 1
            }}
          >
            <Tooltip permanent direction="top">
              Start
            </Tooltip>
          </CircleMarker>
        )}
        {(zoom >= 17 ? otherBuildings : []).map((building) => (
          <Marker
            key={building.id}
            position={building.position}
            icon={badge(building.name, 'soon')}
            title={building.name}
          >
            <Popup>
              <strong>{building.name}</strong>
              <br />
              Indoor map coming soon
            </Popup>
          </Marker>
        ))}
        {Object.entries(buildingMarkerPositions).map(([id, position]) => {
          const destination = !!outdoor && journey?.to.buildingId === id;
          const title = destination
            ? `Continue indoors at ${buildings[id].name}`
            : buildings[id].name;
          return (
            <Marker
              key={`${id}-${destination}`}
              position={destination ? outdoor.positions.at(-1)! : position}
              icon={badge(
                destination
                  ? `${buildings[id].name} · see inside ▸`
                  : buildings[id].name,
                destination ? 'go' : id === 'holt' ? 'cad' : 'pdf'
              )}
              title={title}
              alt={title}
              ref={(marker) => {
                marker?.getElement()?.setAttribute('aria-label', title);
              }}
              eventHandlers={open(id)}
            />
          );
        })}
      </MapContainer>
      <figcaption>
        {caption ??
          'Click a building to look inside. Solid outline: floor maps from Facilities CAD.'}
      </figcaption>
    </div>
  );
}
