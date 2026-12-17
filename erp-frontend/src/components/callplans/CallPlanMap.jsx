import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Alert } from 'react-bootstrap';

// Default centre when there are no points yet, per design (Yangon - where most tenants operate).
const DEFAULT_CENTER = [16.8409, 96.1735];

// Unplanned visits get a thick amber ring instead of the usual thin white one - distinct from
// every color in CALL_PLAN_REP_COLOR_PALETTE/outcome colors, so it reads as a flag rather than
// as another rep/outcome.
const UNPLANNED_RING_COLOR = '#e8590c';

// Numbered circular badge instead of Leaflet's default pin, so the marker itself shows the
// visit's actual order (by check-in time) without a separate legend - and avoids the classic
// "default marker icon 404s under a bundler" problem entirely, since nothing references
// leaflet's image assets.
const numberedIcon = (order, color, unplanned) => {
  const border = unplanned ? `3px solid ${UNPLANNED_RING_COLOR}` : '2px solid #fff';
  return L.divIcon({
    className: 'call-plan-marker',
    html: `<div style="background:${color};color:#fff;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 1px 4px rgba(0,0,0,0.4);border:${border};">${order}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });
};

const FitBounds = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 });
  }, [points, map]);
  return null;
};

/**
 * Shared Leaflet map panel for Call Plan (Phase 4) - used by both CallPlanDetails (one plan,
 * colour by outcome) and CallPlansMap (whole company for one day, colour by rep).
 *
 * `points`: [{ id, lat, lng, order, color, groupKey?, title, lines: string[], isUnplanned? }]
 *   - order: the number shown on the marker (actual visit order, not planned sequence)
 *   - groupKey: points sharing a key get connected by one polyline, in array order
 *   - isUnplanned: marker gets an amber ring and the popup gets an "Unplanned" badge
 * `noGpsLabels`: short strings listed below the map for visits with no GPS fix at all.
 */
const CallPlanMap = ({ points, noGpsLabels = [], height = 420 }) => {
  const groups = useMemo(() => {
    const byKey = new Map();
    points.forEach((p) => {
      const key = p.groupKey ?? 'default';
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(p);
    });
    return Array.from(byKey.values());
  }, [points]);

  return (
    <div>
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={points.length ? 13 : 12}
        style={{ height, width: '100%', borderRadius: 8 }}
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        {groups.map((group, i) => (
          <Polyline
            key={i}
            positions={group.map((p) => [p.lat, p.lng])}
            pathOptions={{ color: group[0].color, weight: 3, opacity: 0.6 }}
          />
        ))}
        {points.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={numberedIcon(p.order, p.color, p.isUnplanned)}>
            <Popup>
              <strong>{p.title}</strong>
              {p.isUnplanned && (
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: 2,
                      padding: '1px 6px',
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 600,
                      color: UNPLANNED_RING_COLOR,
                      background: 'rgba(232,89,12,0.15)',
                    }}
                  >
                    Unplanned
                  </span>
                </div>
              )}
              {p.lines.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {points.length === 0 && (
        <Alert variant="info" className="mt-2 mb-0 py-2">
          No check-ins with a GPS fix to show on the map yet.
        </Alert>
      )}
      {noGpsLabels.length > 0 && (
        <div className="mt-2 small text-muted">
          <strong>No GPS:</strong> {noGpsLabels.join(', ')}
        </div>
      )}
    </div>
  );
};

export default CallPlanMap;
