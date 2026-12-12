import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  MapPin,
  Navigation,
  RotateCcw,
} from 'lucide-react';
import { sanitizeErrorText } from '../lib/authErrors';
import type { JourneyFeedbackRecord } from '../lib/dashboardAnalytics';
import {
  analyzeLocationAndBuildRoadmap,
  buildAreaSummaries,
  fetchBundledHistoricalCsv,
  fetchRoadRouteCoordinates,
  LUCKNOW_CENTER,
  normalizeSupabaseFeedbackRows,
  type AreaMapSummary,
  type LocationAnalysisResult,
  type NormalizedMobilityRecord,
  type RoadRouteResult,
  type SavedSnapshotPayload,
} from '../lib/locationRoadmap';
import { supabase } from '../lib/supabaseClient';
import { FEEDBACK_SUBMITTED_EVENT } from './DashboardSection';

const LUCKNOW_DEFAULT_ZOOM = 12;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function JourneyPlannerSection() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState(false);

  const [journeyStart, setJourneyStart] = useState('');
  const [journeyDestination, setJourneyDestination] = useState('');
  const [journeyTransport, setJourneyTransport] = useState('Public transport');
  const [journeyTime, setJourneyTime] = useState('Morning');
  const [plannerMessage, setPlannerMessage] = useState(
    'Enter a starting point and destination above to preview your route on the Lucknow map and explore community-informed insights for a more prepared journey.'
  );

  // Unified live website submissions (journey_feedback) + historical form CSV
  const [websiteRecords, setWebsiteRecords] = useState<NormalizedMobilityRecord[]>(
    []
  );
  const [bundledCsvSnapshot, setBundledCsvSnapshot] =
    useState<SavedSnapshotPayload | null>(null);
  const [websiteError, setWebsiteError] = useState('');

  const [planningRoute, setPlanningRoute] = useState(false);
  const [analysis, setAnalysis] = useState<LocationAnalysisResult | null>(null);
  const [roadRoute, setRoadRoute] = useState<RoadRouteResult | null>(null);

  const loadWebsiteFeedback = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!supabase) {
        if (!options?.silent) {
          setWebsiteError('Live feedback database is currently unavailable.');
        }
        return;
      }
      setWebsiteError('');

      try {
        let { data, error } = await supabase
          .from('journey_feedback')
          .select(
            'Area, Time_of_travel, Mode_of_transport, Lighting_Condition, public_presence, comfort_score, Environment_concern, Behaviour_change, created_at'
          )
          .order('created_at', { ascending: false });

        if (
          error &&
          error.code === '42703' &&
          error.message.includes('Lighting_Condition')
        ) {
          const fallback = await supabase
            .from('journey_feedback')
            .select(
              'Area, Time_of_travel, Mode_of_transport, public_presence, comfort_score, Environment_concern, Behaviour_change, created_at'
            )
            .order('created_at', { ascending: false });
          data = fallback.data as typeof data;
          error = fallback.error;
        }

        if (error) {
          setWebsiteError(
            `Could not sync live feedback for map markers: ${sanitizeErrorText(
              error.message
            )}`
          );
        } else {
          setWebsiteRecords(
            normalizeSupabaseFeedbackRows(
              (data || []) as unknown as JourneyFeedbackRecord[]
            )
          );
        }
      } catch {
        setWebsiteError(
          'Could not reach live feedback database right now. Historical markers remain available.'
        );
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    void fetchBundledHistoricalCsv().then((snapshot) => {
      if (active && snapshot) {
        setBundledCsvSnapshot(snapshot);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void loadWebsiteFeedback();

    if (!supabase) return;

    const channel = supabase
      .channel('unseen-planner-map-feedback-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'journey_feedback' },
        () => {
          void loadWebsiteFeedback({ silent: true });
        }
      )
      .subscribe();

    const handleLocalSubmit = () => {
      void loadWebsiteFeedback({ silent: true });
    };
    window.addEventListener(FEEDBACK_SUBMITTED_EVENT, handleLocalSubmit);

    return () => {
      window.removeEventListener(FEEDBACK_SUBMITTED_EVENT, handleLocalSubmit);
      supabase?.removeChannel(channel);
    };
  }, [loadWebsiteFeedback]);

  const combinedRecords = useMemo<NormalizedMobilityRecord[]>(
    () => [...websiteRecords, ...(bundledCsvSnapshot?.records ?? [])],
    [websiteRecords, bundledCsvSnapshot]
  );

  const areaSummaries: AreaMapSummary[] = useMemo(
    () => buildAreaSummaries(combinedRecords),
    [combinedRecords]
  );

  // Initialize interactive Leaflet map centred on Lucknow
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) {
      return;
    }

    let loadedAnyTile = false;

    const map = L.map(container, {
      center: LUCKNOW_CENTER,
      zoom: LUCKNOW_DEFAULT_ZOOM,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: true,
      dragging: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
    });

    const tileLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }
    );

    tileLayer.on('tileload', () => {
      loadedAnyTile = true;
      setMapLoaded(true);
      setMapError(false);
    });

    tileLayer.on('tileerror', () => {
      if (!loadedAnyTile) {
        setMapError(true);
      }
    });

    tileLayer.addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    overlayLayerRef.current = overlayGroup;

    mapInstanceRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  const plotJourneyRoute = useCallback(
    async (
      rawStart: string,
      rawDestination: string,
      transportMode: string,
      travelTime: string
    ) => {
      const cleanStart = rawStart.trim();
      const cleanDestination = rawDestination.trim();

      if (!cleanStart && !cleanDestination) {
        setPlannerMessage(
          `Planning for ${travelTime} via ${transportMode}: enter a starting point or destination above to see the route on the map below.`
        );
        return;
      }

      const targetQuery = cleanDestination || cleanStart;
      const startQuery = cleanDestination ? cleanStart : '';

      if (cleanStart && cleanDestination) {
        setPlannerMessage(
          `Route plotted from ${cleanStart} to ${cleanDestination} (${transportMode}, ${travelTime}): review street lighting, transit availability, and community observations along your route below.`
        );
      } else if (cleanDestination) {
        setPlannerMessage(
          `Route plotted to ${cleanDestination} (${transportMode}, ${travelTime}): starting from Central Lucknow unless you add a starting point. Review lighting and local observations below.`
        );
      } else {
        setPlannerMessage(
          `Centered near ${cleanStart} (${transportMode}, ${travelTime}): add a destination above to view the full route corridor and community insights.`
        );
      }

      setPlanningRoute(true);
      try {
        const result = await analyzeLocationAndBuildRoadmap({
          records: combinedRecords,
          locationQuery: targetQuery,
          startLocationQuery: startQuery || undefined,
        });
        setAnalysis(result);

        if (result.targetCoordinates) {
          const startCoords = result.startCoordinates || LUCKNOW_CENTER;
          const route = await fetchRoadRouteCoordinates(
            startCoords,
            result.targetCoordinates
          );
          setRoadRoute(route);
        } else {
          setRoadRoute(null);
        }
      } finally {
        setPlanningRoute(false);
      }
    },
    [combinedRecords]
  );

  // Refresh open route analysis automatically when live records update
  const activeRouteRef = useRef<{
    start: string;
    destination: string;
    transport: string;
    time: string;
  } | null>(null);

  useEffect(() => {
    if (analysis) {
      activeRouteRef.current = {
        start: journeyStart,
        destination: analysis.queryLocation,
        transport: journeyTransport,
        time: journeyTime,
      };
    } else {
      activeRouteRef.current = null;
    }
  }, [analysis, journeyStart, journeyTransport, journeyTime]);

  useEffect(() => {
    const active = activeRouteRef.current;
    if (!active) return;

    let cancelled = false;
    void analyzeLocationAndBuildRoadmap({
      records: combinedRecords,
      locationQuery: active.destination,
      startLocationQuery: active.start.trim() || undefined,
    }).then((updated) => {
      if (!cancelled) {
        setAnalysis(updated);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [combinedRecords]);

  // Draw area markers + active start-to-destination route on the Leaflet map
  useEffect(() => {
    const map = mapInstanceRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();

    if (!analysis && areaSummaries.length === 0) {
      L.circleMarker(LUCKNOW_CENTER, {
        radius: 8,
        color: '#4B3025',
        weight: 2.5,
        fillColor: '#CBB49D',
        fillOpacity: 0.9,
      })
        .addTo(overlay)
        .bindPopup(
          '<strong>Lucknow, Uttar Pradesh, India</strong><br />Enter a start and destination above to view your route.'
        );
      return;
    }

    for (const item of areaSummaries) {
      if (!item.coordinates) continue;
      const isSelected =
        analysis &&
        item.area.toLowerCase().includes(analysis.queryLocation.toLowerCase());

      const marker = L.circleMarker(item.coordinates, {
        radius: Math.min(14, 7 + Math.sqrt(item.count) * 1.8),
        color: isSelected ? '#332720' : '#4B3025',
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? '#B28D6E' : '#CBB49D',
        fillOpacity: 0.9,
      }).addTo(overlay);

      const details = [
        `<strong>${escapeHtml(item.area)}</strong>`,
        `Survey reports: ${item.count}`,
        item.avgComfort !== null ? `Avg comfort: ${item.avgComfort}/5` : null,
        item.topLighting ? `Lighting: ${escapeHtml(item.topLighting)}` : null,
        item.topTime ? `Peak time: ${escapeHtml(item.topTime)}` : null,
      ]
        .filter(Boolean)
        .join('<br />');

      marker.bindPopup(details);
      marker.on('click', () => {
        setJourneyDestination(item.area);
        void plotJourneyRoute(
          journeyStart,
          item.area,
          journeyTransport,
          journeyTime
        );
      });
    }

    if (analysis?.targetCoordinates) {
      const targetCoords = analysis.targetCoordinates;
      const startCoords = analysis.startCoordinates || LUCKNOW_CENTER;

      const sameSpot =
        Math.abs(startCoords[0] - targetCoords[0]) < 0.0015 &&
        Math.abs(startCoords[1] - targetCoords[1]) < 0.0015;

      if (!sameSpot) {
        const pathPoints =
          roadRoute && roadRoute.path.length >= 2
            ? roadRoute.path
            : [startCoords, targetCoords];

        const routeLine = L.polyline(pathPoints, {
          color: '#4B3025',
          weight: roadRoute?.isStreetRoute ? 4.5 : 3.5,
          dashArray: roadRoute?.isStreetRoute ? undefined : '8 7',
          opacity: 0.9,
        }).addTo(overlay);

        L.circleMarker(startCoords, {
          radius: 8,
          color: '#4B3025',
          weight: 2.5,
          fillColor: '#FBF8F3',
          fillOpacity: 1,
        })
          .addTo(overlay)
          .bindPopup(`<strong>Start: ${escapeHtml(analysis.startLabel)}</strong>`);

        const targetPin = L.circleMarker(targetCoords, {
          radius: 11,
          color: '#332720',
          weight: 3,
          fillColor: '#B28D6E',
          fillOpacity: 0.98,
        }).addTo(overlay);

        const popupLines = [
          `<strong>Destination: ${escapeHtml(analysis.queryLocation)}</strong>`,
          roadRoute?.distanceKm !== null && roadRoute?.distanceKm !== undefined
            ? `Route: ~${roadRoute.distanceKm} km${
                roadRoute.durationMin ? ` (${roadRoute.durationMin} min drive)` : ''
              }`
            : null,
          `Matched reports: ${analysis.matchedCount}`,
          analysis.avgComfort !== null
            ? `Avg comfort: ${analysis.avgComfort}/5`
            : null,
        ]
          .filter(Boolean)
          .join('<br />');

        targetPin.bindPopup(popupLines).openPopup();
        map.fitBounds(routeLine.getBounds(), {
          padding: [48, 48],
          maxZoom: 15,
        });
      } else {
        const targetPin = L.circleMarker(targetCoords, {
          radius: 11,
          color: '#332720',
          weight: 3,
          fillColor: '#B28D6E',
          fillOpacity: 0.98,
        }).addTo(overlay);

        targetPin
          .bindPopup(
            `<strong>${escapeHtml(analysis.queryLocation)}</strong><br />Matched reports: ${
              analysis.matchedCount
            }`
          )
          .openPopup();
        map.setView(targetCoords, 13, { animate: true });
      }
    }
  }, [
    areaSummaries,
    analysis,
    roadRoute,
    journeyStart,
    journeyTransport,
    journeyTime,
    plotJourneyRoute,
  ]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void plotJourneyRoute(
      journeyStart,
      journeyDestination,
      journeyTransport,
      journeyTime
    );
  }

  function handleResetView() {
    const map = mapInstanceRef.current;
    if (!map) return;
    setMapError(false);
    map.setView(LUCKNOW_CENTER, LUCKNOW_DEFAULT_ZOOM, { animate: true });
    map.invalidateSize();
  }

  return (
    <section
      className="section planner-section"
      id="planner"
      aria-label="Journey Planner and interactive Lucknow route map"
    >
      <div className="section-heading">
        <p className="eyebrow">JOURNEY PLANNER</p>
        <h2>Plan your route with awareness.</h2>
        <p>
          Enter your starting point and destination below to view the route to
          follow on the interactive Lucknow map alongside real community
          mobility insights and preparedness guidance.
        </p>
      </div>

      <form className="planner-panel" onSubmit={handleFormSubmit}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="journeyStart">Starting point</label>
            <input
              id="journeyStart"
              type="text"
              value={journeyStart}
              onChange={(e) => setJourneyStart(e.target.value)}
              placeholder="e.g. Charbagh, Lucknow University (defaults to Central Lucknow)"
            />
          </div>
          <div className="field">
            <label htmlFor="journeyDestination">Destination</label>
            <input
              id="journeyDestination"
              type="text"
              value={journeyDestination}
              onChange={(e) => setJourneyDestination(e.target.value)}
              placeholder="e.g. Hazratganj, Alambagh, Gomti Nagar"
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="journeyTransport">Mode of transport</label>
            <select
              id="journeyTransport"
              value={journeyTransport}
              onChange={(e) => setJourneyTransport(e.target.value)}
            >
              <option value="Walking">Walking</option>
              <option value="Public transport">Public transport</option>
              <option value="Cab / Auto">Cab / Auto</option>
              <option value="Personal vehicle">Personal vehicle</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="journeyTime">Expected time of travel</label>
            <select
              id="journeyTime"
              value={journeyTime}
              onChange={(e) => setJourneyTime(e.target.value)}
            >
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Night">Night</option>
            </select>
          </div>
        </div>

        <div className="location-analyzer-actions">
          <button
            className="button button-primary"
            id="plannerButton"
            type="submit"
            disabled={planningRoute}
          >
            <Navigation size={16} aria-hidden="true" />
            <span>
              {planningRoute
                ? 'Plotting route...'
                : 'Show route & planning reminder'}
            </span>
          </button>
          {areaSummaries.length > 0 && (
            <span className="analyzer-hint">
              Or pick a Lucknow destination directly:
            </span>
          )}
        </div>

        {areaSummaries.length > 0 && (
          <div
            className="area-quick-select"
            role="group"
            aria-label="Quick-select destination areas in Lucknow"
          >
            {areaSummaries.slice(0, 12).map((item) => (
              <button
                key={item.area}
                type="button"
                className={`area-select-btn ${
                  analysis?.queryLocation.toLowerCase() ===
                  item.area.toLowerCase()
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setJourneyDestination(item.area);
                  void plotJourneyRoute(
                    journeyStart,
                    item.area,
                    journeyTransport,
                    journeyTime
                  );
                }}
              >
                <span>{item.area}</span>
                <span className="tabular-nums">({item.count})</span>
              </button>
            ))}
          </div>
        )}

        <p className="form-message" id="plannerMessage" role="status">
          {plannerMessage}
        </p>

        {websiteError && (
          <p className="form-message error" role="alert">
            {websiteError}
          </p>
        )}
      </form>

      {/* Interactive Lucknow Route Map directly below Journey Planner inputs */}
      <div className="explore-map-frame">
        <div className="explore-map-bar">
          <span className="explore-map-location">
            <MapPin size={15} aria-hidden="true" />
            <span>
              {analysis
                ? `${analysis.startLabel} → ${analysis.queryLocation}`
                : 'Lucknow, Uttar Pradesh, India'}
            </span>
            {roadRoute?.distanceKm !== null &&
              roadRoute?.distanceKm !== undefined && (
                <span className="planner-route-pill tabular-nums">
                  {roadRoute.distanceKm} km
                  {roadRoute.durationMin
                    ? ` · ~${roadRoute.durationMin} min`
                    : ''}
                </span>
              )}
          </span>
          <div className="explore-map-controls">
            <span className="explore-map-hint">
              Click any pin to set destination · Drag &amp; zoom to inspect route
            </span>
            <button
              type="button"
              className="button button-outline explore-map-reset"
              onClick={handleResetView}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset view</span>
            </button>
          </div>
        </div>

        <div className="explore-map-viewport">
          <div
            ref={mapContainerRef}
            className="explore-map-canvas"
            role="region"
            aria-label="Interactive Lucknow route map showing start, destination, and community survey markers"
          />
        </div>

        {!mapLoaded && !mapError && (
          <p className="explore-map-status" role="status">
            Loading interactive route map of Lucknow...
          </p>
        )}
        {mapError && (
          <p
            className="explore-map-status explore-map-status-error"
            role="alert"
          >
            Map tiles could not be loaded right now. Check your internet
            connection and click Reset view to retry.
          </p>
        )}
      </div>

      {/* Step-by-step Corridor Roadmap */}
      {analysis && (
        <div className="roadmap-results-card" id="locationRoadmap">
          <div className="roadmap-header">
            <div>
              <p className="eyebrow">ROUTE ROADMAP &amp; AREA INSIGHTS</p>
              <h3>
                {analysis.startLabel} → {analysis.queryLocation}
              </h3>
            </div>
            <div className="roadmap-metrics">
              <span>
                <strong className="tabular-nums">
                  {analysis.matchedCount}
                </strong>{' '}
                matching{' '}
                {analysis.matchedCount === 1 ? 'response' : 'responses'}
              </span>
              {analysis.avgComfort !== null && (
                <span>
                  <strong className="tabular-nums">
                    {analysis.avgComfort}/5
                  </strong>{' '}
                  avg comfort
                </span>
              )}
              {analysis.topLighting && (
                <span>
                  Lighting: <strong>{analysis.topLighting}</strong>
                </span>
              )}
              {analysis.topTime && (
                <span>
                  Peak time: <strong>{analysis.topTime}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="roadmap-grid">
            {analysis.roadmap.map((step) => (
              <article key={step.stepNumber} className="roadmap-step-card">
                <div className="roadmap-step-top">
                  <span className="feature-number tabular-nums">
                    {step.stepNumber}
                  </span>
                  <Compass size={15} aria-hidden="true" />
                </div>
                <h4>{step.title}</h4>
                <p>{step.guidance}</p>
                <small>{step.evidence}</small>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
