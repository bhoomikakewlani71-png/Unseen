import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { sanitizeErrorText } from '../lib/authErrors';
import {
  computeDashboardMetrics,
  type ChartDatum,
  type JourneyFeedbackRecord,
  type TrendDatum,
} from '../lib/dashboardAnalytics';
import {
  fetchBundledHistoricalCsv,
  toDashboardFeedbackRecords,
  type SavedSnapshotPayload,
} from '../lib/locationRoadmap';
import { supabase } from '../lib/supabaseClient';

export const FEEDBACK_SUBMITTED_EVENT = 'unseen:feedback-submitted';

const CHART_PALETTE = [
  '#4B3025',
  '#70513F',
  '#9C775E',
  '#B28D6E',
  '#CBB49D',
  '#87624C',
  '#D8C3AD',
  '#5D4031',
];

function PowerBiDonutChart({
  title,
  columnLabel,
  insight,
  data,
  emptyText,
}: {
  title: string;
  columnLabel: string;
  insight: string;
  data: ChartDatum[];
  emptyText: string;
}) {
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const total = data.reduce((sum, item) => sum + item.count, 0);

  const radius = 56;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let offset = 0;
    return data.map((item, idx) => {
      const fraction = total > 0 ? item.count / total : 0;
      const length = fraction * circumference;
      const seg = {
        ...item,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        dashArray: `${Math.max(0, length - 1.5)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [data, total, circumference]);

  const activeItem =
    segments.find((s) => s.label === activeLabel) || segments[0] || null;

  return (
    <article className="pbi-chart-card">
      <div className="pbi-chart-head">
        <div>
          <h3>{title}</h3>
          <span className="pbi-column-tag">{columnLabel}</span>
        </div>
      </div>

      <p className="pbi-insight-strip">{insight}</p>

      {total === 0 ? (
        <div className="pbi-chart-empty">{emptyText}</div>
      ) : (
        <div className="pbi-donut-layout">
          <div className="pbi-donut-wrap">
            <svg
              viewBox="0 0 160 160"
              className="pbi-donut-svg"
              role="img"
              aria-label={`${title} donut chart with ${total} total responses`}
            >
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#E8D8C7"
                strokeWidth={strokeWidth}
              />
              <g transform="rotate(-90 80 80)">
                {segments.map((seg) => {
                  const isHighlighted =
                    !activeLabel || activeLabel === seg.label;
                  return (
                    <circle
                      key={seg.label}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={
                        activeLabel === seg.label ? strokeWidth + 3 : strokeWidth
                      }
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      opacity={isHighlighted ? 1 : 0.45}
                      className="pbi-donut-segment"
                      onMouseEnter={() => setActiveLabel(seg.label)}
                      onMouseLeave={() => setActiveLabel(null)}
                      onClick={() =>
                        setActiveLabel((prev) =>
                          prev === seg.label ? null : seg.label
                        )
                      }
                    />
                  );
                })}
              </g>
            </svg>
            <div className="pbi-donut-center">
              <strong className="tabular-nums">
                {activeLabel && activeItem ? `${activeItem.pct}%` : total}
              </strong>
              <span>
                {activeLabel && activeItem ? activeItem.label : 'Responses'}
              </span>
            </div>
          </div>

          <div className="pbi-legend-list">
            {segments.map((seg) => {
              const isSelected = activeLabel === seg.label;
              return (
                <button
                  key={seg.label}
                  type="button"
                  className={`pbi-legend-item ${isSelected ? 'active' : ''}`}
                  onMouseEnter={() => setActiveLabel(seg.label)}
                  onMouseLeave={() => setActiveLabel(null)}
                  onClick={() =>
                    setActiveLabel((prev) =>
                      prev === seg.label ? null : seg.label
                    )
                  }
                >
                  <span className="pbi-legend-left">
                    <span
                      className="pbi-legend-swatch"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <span className="pbi-legend-label">{seg.label}</span>
                  </span>
                  <span className="pbi-legend-val tabular-nums">
                    {seg.count} ({seg.pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}

function PowerBiBarChart({
  title,
  columnLabel,
  insight,
  data,
  emptyText,
  maxItems = 12,
}: {
  title: string;
  columnLabel: string;
  insight: string;
  data: ChartDatum[];
  emptyText: string;
  maxItems?: number;
}) {
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const visibleData = data.slice(0, maxItems);
  const maxCount = visibleData.reduce(
    (max, item) => (item.count > max ? item.count : max),
    0
  );

  return (
    <article className="pbi-chart-card">
      <div className="pbi-chart-head">
        <div>
          <h3>{title}</h3>
          <span className="pbi-column-tag">{columnLabel}</span>
        </div>
      </div>

      <p className="pbi-insight-strip">{insight}</p>

      {visibleData.length === 0 ? (
        <div className="pbi-chart-empty">{emptyText}</div>
      ) : (
        <div className="pbi-bar-list">
          {visibleData.map((item, idx) => {
            const isSelected = activeLabel === item.label;
            const barWidthPct =
              maxCount > 0 ? Math.max(4, Math.round((item.count / maxCount) * 100)) : 0;
            const barColor = CHART_PALETTE[idx % CHART_PALETTE.length];

            return (
              <div
                key={item.label}
                className={`pbi-bar-row ${isSelected ? 'active' : ''}`}
                onMouseEnter={() => setActiveLabel(item.label)}
                onMouseLeave={() => setActiveLabel(null)}
                onClick={() =>
                  setActiveLabel((prev) =>
                    prev === item.label ? null : item.label
                  )
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveLabel((prev) =>
                      prev === item.label ? null : item.label
                    );
                  }
                }}
                aria-label={`${item.label}: ${item.count} responses (${item.pct}%)`}
              >
                <div className="pbi-bar-top">
                  <span className="pbi-bar-name">{item.label}</span>
                  <span className="pbi-bar-count tabular-nums">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
                <div className="pbi-bar-track">
                  <div
                    className="pbi-bar-fill"
                    style={{
                      width: `${barWidthPct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

function PowerBiTrendChart({
  title,
  columnLabel,
  insight,
  data,
  emptyText,
  wide = false,
}: {
  title: string;
  columnLabel: string;
  insight: string;
  data: TrendDatum[];
  emptyText: string;
  wide?: boolean;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const width = wide ? 760 : 460;
  const height = 210;
  const padLeft = 34;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = data.reduce((m, d) => (d.count > m ? d.count : m), 1);

  const points = useMemo(() => {
    if (data.length === 0) return [];
    return data.map((d, idx) => {
      const x =
        data.length === 1
          ? padLeft + innerW / 2
          : padLeft + (idx / (data.length - 1)) * innerW;
      const y = padTop + innerH - (d.count / maxVal) * innerH;
      return { ...d, x, y };
    });
  }, [data, innerW, innerH, maxVal]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    return points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length < 2) return '';
    const baseLineY = padTop + innerH;
    return `${linePath} L ${points[points.length - 1].x.toFixed(
      1
    )} ${baseLineY} L ${points[0].x.toFixed(1)} ${baseLineY} Z`;
  }, [points, linePath, innerH]);

  const activePoint =
    points.find((p) => p.dateKey === selectedKey) ||
    points[points.length - 1] ||
    null;

  return (
    <article className={`pbi-chart-card${wide ? ' pbi-chart-card-wide' : ''}`}>
      <div className="pbi-chart-head">
        <div>
          <h3>{title}</h3>
          <span className="pbi-column-tag">{columnLabel}</span>
        </div>
        {activePoint && (
          <div className="pbi-trend-badge tabular-nums">
            {activePoint.label}: <strong>{activePoint.count}</strong>
          </div>
        )}
      </div>

      <p className="pbi-insight-strip">{insight}</p>

      {data.length === 0 ? (
        <div className="pbi-chart-empty">{emptyText}</div>
      ) : (
        <div className="pbi-trend-wrap">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="pbi-trend-svg"
            role="img"
            aria-label={`${title} showing response volume across ${data.length} dates`}
          >
            {[0, 0.5, 1].map((step) => {
              const gridY = padTop + innerH - step * innerH;
              const val = Math.round(step * maxVal);
              return (
                <g key={step}>
                  <line
                    x1={padLeft}
                    y1={gridY}
                    x2={width - padRight}
                    y2={gridY}
                    stroke="#E8D8C7"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={padLeft - 8}
                    y={gridY + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#70513F"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="rgba(178, 141, 110, 0.25)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#4B3025"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((pt) => {
              const isSelected = activePoint?.dateKey === pt.dateKey;
              return (
                <g
                  key={pt.dateKey}
                  className="pbi-trend-point"
                  onMouseEnter={() => setSelectedKey(pt.dateKey)}
                  onClick={() => setSelectedKey(pt.dateKey)}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 6.5 : 4.5}
                    fill={isSelected ? '#4B3025' : '#FBF8F3'}
                    stroke="#4B3025"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 11}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#332720"
                  >
                    {pt.count}
                  </text>
                  <text
                    x={pt.x}
                    y={height - 12}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#70513F"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </article>
  );
}

export function DashboardSection() {
  const [websiteRows, setWebsiteRows] = useState<JourneyFeedbackRecord[]>([]);
  const [bundledCsvSnapshot, setBundledCsvSnapshot] =
    useState<SavedSnapshotPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');

  const historicalRecords = useMemo(
    () => bundledCsvSnapshot?.records ?? [],
    [bundledCsvSnapshot]
  );

  const loadFeedbackData = useCallback(async (options?: { silent?: boolean }) => {
    if (!supabase) {
      setLoading(false);
      setErrorText(
        'Database connection is currently unavailable. Please verify your Supabase configuration.'
      );
      return;
    }

    if (!options?.silent) {
      setLoading(true);
    }
    setErrorText('');

    try {
      // Query only non-PII fields using exact Supabase column names (never select Additional_comments)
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
        setErrorText(
          `Unable to load survey responses from the database: ${sanitizeErrorText(
            error.message
          )}`
        );
      } else {
        setWebsiteRows((data || []) as unknown as JourneyFeedbackRecord[]);
      }
    } catch {
      setErrorText(
        'Unable to reach the survey database right now. Please check your connection and try again later.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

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
    void loadFeedbackData();

    if (!supabase) return;

    const channel = supabase
      .channel('unseen-journey-feedback-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'journey_feedback' },
        () => {
          void loadFeedbackData({ silent: true });
        }
      )
      .subscribe();

    const handleLocalSubmit = () => {
      void loadFeedbackData({ silent: true });
    };
    window.addEventListener(FEEDBACK_SUBMITTED_EVENT, handleLocalSubmit);

    return () => {
      window.removeEventListener(FEEDBACK_SUBMITTED_EVENT, handleLocalSubmit);
      supabase?.removeChannel(channel);
    };
  }, [loadFeedbackData]);

  const combinedRows = useMemo(
    () => [...websiteRows, ...toDashboardFeedbackRecords(historicalRecords)],
    [websiteRows, historicalRecords]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(combinedRows),
    [combinedRows]
  );

  return (
    <section className="section pbi-dashboard-section" id="dashboard">
      <div className="pbi-dashboard-head">
        <div>
          <p className="eyebrow">WOMEN&apos;S MOBILITY &amp; SAFETY INTELLIGENCE</p>
          <h2>UNSEEN Analytics Dashboard</h2>
          <p className="pbi-dashboard-lead">
            Live community feedback from Share Feedback combined with collected
            historical survey records—organized so every KPI and chart tells the
            story at a glance.
          </p>
        </div>
      </div>

      {errorText ? (
        <div className="dashboard-status dashboard-status-error" role="alert">
          {errorText}
        </div>
      ) : loading && combinedRows.length === 0 ? (
        <div className="dashboard-loading-panel" role="status" aria-live="polite">
          Loading community mobility intelligence...
        </div>
      ) : metrics.totalResponses === 0 ? (
        <div className="dashboard-empty-panel" role="status">
          <h3>No survey responses recorded yet.</h3>
          <p>
            Submit an entry on Share Feedback to populate the live KPI cards and
            analytical charts automatically.
          </p>
          <a className="button button-primary" href="#feedback">
            Share Feedback
          </a>
        </div>
      ) : (
        <>
          {/* 1. Four Power BI KPI Cards in First Row */}
          <div
            className="pbi-kpi-row"
            aria-label="Key Mobility Performance Indicators"
          >
            <article className="pbi-kpi-card">
              <span className="pbi-kpi-label">
                Total Survey Responses (Live &amp; Historical)
              </span>
              <h3 className="pbi-kpi-value tabular-nums">
                {metrics.totalResponses}
              </h3>
              <p className="pbi-kpi-story">
                {websiteRows.length} live website · {historicalRecords.length}{' '}
                historical
              </p>
            </article>

            <article className="pbi-kpi-card">
              <span className="pbi-kpi-label">Average Comfort Score</span>
              <h3 className="pbi-kpi-value tabular-nums">
                {metrics.averageComfortScore}
              </h3>
              <p className="pbi-kpi-story">{metrics.insights.kpiComfortSubtext}</p>
            </article>

            <article className="pbi-kpi-card">
              <span className="pbi-kpi-label">Total Areas Covered</span>
              <h3 className="pbi-kpi-value tabular-nums">
                {metrics.totalAreasCovered}
              </h3>
              <p className="pbi-kpi-story">{metrics.insights.kpiAreasSubtext}</p>
            </article>

            <article className="pbi-kpi-card">
              <span className="pbi-kpi-label">
                Total Environmental Concern Responses
              </span>
              <h3 className="pbi-kpi-value tabular-nums">
                {metrics.totalEnvironmentalConcernResponses}
              </h3>
              <p className="pbi-kpi-story">
                {metrics.insights.kpiConcernsSubtext}
              </p>
            </article>
          </div>

          {/* 2. Analytical Charts in Exact Layout Order */}
          <div className="pbi-chart-grid">
            <PowerBiDonutChart
              title="Lighting Conditions"
              columnLabel="Column: Lighting_Condition"
              insight={metrics.insights.lighting}
              data={metrics.lightingConditions}
              emptyText="No lighting condition responses submitted in live website feedback yet."
            />

            <PowerBiDonutChart
              title="Public Presence"
              columnLabel="Column: public_presence"
              insight={metrics.insights.publicPresence}
              data={metrics.publicPresence}
              emptyText="No public presence responses submitted in live website feedback yet."
            />

            <PowerBiBarChart
              title="Behaviour Changes"
              columnLabel="Column: Behaviour_change"
              insight={metrics.insights.behaviour}
              data={metrics.behaviourChanges}
              emptyText="No behaviour change responses recorded yet."
            />

            <PowerBiBarChart
              title="Environmental Concerns"
              columnLabel="Column: Environment_concern"
              insight={metrics.insights.concerns}
              data={metrics.environmentalConcerns}
              emptyText="No environmental concern responses recorded yet."
            />

            <PowerBiBarChart
              title="Area-wise Responses"
              columnLabel="Column: Area"
              insight={metrics.insights.areas}
              data={metrics.responsesByArea}
              emptyText="No area responses recorded yet."
            />

            <PowerBiDonutChart
              title="Time of Travel"
              columnLabel="Column: Time_of_travel"
              insight={metrics.insights.travelTime}
              data={metrics.travelTimeDistribution}
              emptyText="No travel time responses recorded yet."
            />

            <PowerBiTrendChart
              title="Survey Response Trend"
              columnLabel="Column: created_at / Timestamp"
              insight={metrics.insights.trend}
              data={metrics.surveyResponseTrend}
              emptyText="No dated survey responses recorded yet."
              wide
            />
          </div>
        </>
      )}
    </section>
  );
}
