import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Compass, MapPin, Search } from 'lucide-react';
import { sanitizeErrorText } from '../lib/authErrors';
import type { JourneyFeedbackRecord } from '../lib/dashboardAnalytics';
import {
  analyzeLocationAndBuildRoadmap,
  buildAreaSummaries,
  fetchBundledHistoricalCsv,
  normalizeSupabaseFeedbackRows,
  type AreaMapSummary,
  type LocationAnalysisResult,
  type NormalizedMobilityRecord,
  type SavedSnapshotPayload,
} from '../lib/locationRoadmap';
import { supabase } from '../lib/supabaseClient';
import { FEEDBACK_SUBMITTED_EVENT } from './DashboardSection';

interface ExploreSafetySectionProps {
  onShareExperience: () => void;
  onOpenPlanner?: () => void;
}

export function ExploreSafetySection({
  onShareExperience,
  onOpenPlanner,
}: ExploreSafetySectionProps) {
  // Unified live website submissions (journey_feedback) + historical form CSV
  const [websiteRecords, setWebsiteRecords] = useState<NormalizedMobilityRecord[]>(
    []
  );
  const [websiteError, setWebsiteError] = useState('');
  const [bundledCsvSnapshot, setBundledCsvSnapshot] =
    useState<SavedSnapshotPayload | null>(null);

  // Location & Pattern analysis state
  const [locationQuery, setLocationQuery] = useState('');
  const [startLocationQuery, setStartLocationQuery] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [analysis, setAnalysis] = useState<LocationAnalysisResult | null>(null);

  const loadWebsiteFeedback = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!supabase) {
        if (!options?.silent) {
          setWebsiteError('Website feedback database is currently unavailable.');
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
            `Could not sync live website feedback: ${sanitizeErrorText(
              error.message
            )}`
          );
        } else {
          const normalized = normalizeSupabaseFeedbackRows(
            (data || []) as unknown as JourneyFeedbackRecord[]
          );
          setWebsiteRecords(normalized);
        }
      } catch {
        setWebsiteError('Could not reach website feedback database right now.');
      }
    },
    []
  );

  // Load bundled historical CSV baseline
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

  // Sync live Website journey_feedback automatically on mount & whenever new feedback is submitted
  useEffect(() => {
    void loadWebsiteFeedback();

    if (!supabase) return;

    const channel = supabase
      .channel('unseen-explore-feedback-live')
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

  const historicalCsvRecords = useMemo(
    () => bundledCsvSnapshot?.records ?? [],
    [bundledCsvSnapshot]
  );

  const combinedRecords = useMemo<NormalizedMobilityRecord[]>(
    () => [...websiteRecords, ...historicalCsvRecords],
    [websiteRecords, historicalCsvRecords]
  );

  const areaSummaries: AreaMapSummary[] = useMemo(
    () => buildAreaSummaries(combinedRecords),
    [combinedRecords]
  );

  const runLocationAnalysis = useCallback(
    async (targetLocation: string, optionalStart: string) => {
      setAnalysisError('');
      const cleanTarget = targetLocation.trim();
      if (!cleanTarget) {
        setAnalysisError('Enter a location or area name to analyze.');
        return;
      }

      setLocationQuery(cleanTarget);
      setAnalyzing(true);
      try {
        const result = await analyzeLocationAndBuildRoadmap({
          records: combinedRecords,
          locationQuery: cleanTarget,
          startLocationQuery: optionalStart,
        });
        setAnalysis(result);
      } catch {
        setAnalysisError(
          'Could not complete location analysis. Please try again.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [combinedRecords]
  );

  function handleAnalyzeSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runLocationAnalysis(locationQuery, startLocationQuery);
  }

  return (
    <div className="explore-page" id="explore">
      <section className="section intro-grid">
        <div>
          <p className="eyebrow">EXPLORE SAFETY</p>
          <h2>Understand the journey beyond the destination.</h2>
        </div>
        <div>
          <p>
            Mobility is shaped by many things: lighting, public presence,
            infrastructure, transport access and personal comfort. UNSEEN brings
            these experiences together to support better understanding.
          </p>
        </div>
      </section>

      <section className="section feature-grid">
        <article className="feature-card">
          <span className="feature-number">01</span>
          <h3>Notice patterns</h3>
          <p>
            Explore how travel conditions and experiences can differ across
            locations and times of day.
          </p>
        </article>
        <article className="feature-card">
          <span className="feature-number">02</span>
          <h3>Understand barriers</h3>
          <p>
            Learn about common environmental and practical factors that may affect
            a journey.
          </p>
        </article>
        <article className="feature-card">
          <span className="feature-number">03</span>
          <h3>Make experiences visible</h3>
          <p>
            Share feedback so that individual experiences can contribute to a
            wider picture.
          </p>
        </article>
      </section>

      <section
        className="section explore-map-section"
        aria-label="Explore area patterns and mobility insights"
      >
        <div className="explore-map-header">
          <div>
            <p className="eyebrow">AREA PATTERNS &amp; MOBILITY INSIGHTS</p>
            <h2>Explore reported patterns across Lucknow localities.</h2>
          </div>
          <p className="explore-map-lead">
            Enter a Lucknow locality below to review reported comfort scores,
            common barriers, and practical preparedness notes—or open the Journey
            Planner to view routes on the interactive map.
          </p>
        </div>

        {websiteError && (
          <p className="form-message error" role="alert">
            {websiteError}
          </p>
        )}

        {/* Location Pattern Analyzer */}
        <div className="location-analyzer-card">
          <div className="forms-auth-copy">
            <h3>Analyze Area Patterns</h3>
            <p>
              Enter any Lucknow locality below to filter matching live and
              collected survey responses and inspect local barriers and travel
              guidance.
            </p>
          </div>
          <form className="location-analyzer-form" onSubmit={handleAnalyzeSubmit}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="analyzeLocationInput">
                  Enter location to analyze *
                </label>
                <input
                  id="analyzeLocationInput"
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="e.g. Hazratganj, Lucknow University, Charbagh"
                />
              </div>
              <div className="field">
                <label htmlFor="analyzeStartInput">
                  Starting location (optional)
                </label>
                <input
                  id="analyzeStartInput"
                  type="text"
                  value={startLocationQuery}
                  onChange={(e) => setStartLocationQuery(e.target.value)}
                  placeholder="Defaults to Central Lucknow"
                />
              </div>
            </div>
            <div className="location-analyzer-actions">
              <button
                type="submit"
                className="button button-primary"
                disabled={analyzing}
              >
                <Search size={16} aria-hidden="true" />
                <span>
                  {analyzing ? 'Analyzing responses...' : 'Analyze Location'}
                </span>
              </button>
              {onOpenPlanner && (
                <button
                  type="button"
                  className="button button-outline"
                  onClick={onOpenPlanner}
                >
                  <MapPin size={15} aria-hidden="true" />
                  <span>Open Route Map in Journey Planner</span>
                </button>
              )}
            </div>
          </form>

          {areaSummaries.length > 0 && (
            <div
              className="area-quick-select"
              role="group"
              aria-label="Reported Lucknow areas"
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
                  onClick={() =>
                    void runLocationAnalysis(item.area, startLocationQuery)
                  }
                >
                  <span>{item.area}</span>
                  <span className="tabular-nums">({item.count})</span>
                </button>
              ))}
            </div>
          )}

          {analysisError && (
            <p className="form-message error" role="alert">
              {analysisError}
            </p>
          )}
        </div>

        {/* Location Insights & Guidance */}
        {analysis && (
          <div className="roadmap-results-card" id="locationRoadmap">
            <div className="roadmap-header">
              <div>
                <p className="eyebrow">AREA PATTERN ANALYSIS</p>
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
                  {analysis.matchedCount === 1 ? 'response' : 'responses'} (
                  <span className="tabular-nums">
                    {analysis.matchedWebsiteCount}
                  </span>{' '}
                  live ·{' '}
                  <span className="tabular-nums">
                    {analysis.matchedHistoricalCount}
                  </span>{' '}
                  historical)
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

        {/* Share Your Experience Link to Share Feedback Form */}
        <div className="explore-share-card" id="shareYourExperience">
          <div className="explore-share-copy">
            <h3>Share Your Experience</h3>
            <p>
              Travelled around Lucknow recently? Open the Share Feedback form to
              record your area, travel time, lighting, public presence, and
              comfort level—every new entry automatically updates the route map
              and Dashboard.
            </p>
          </div>
          <button
            type="button"
            className="button button-primary explore-share-btn"
            onClick={onShareExperience}
          >
            <span>Share Your Experience</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
