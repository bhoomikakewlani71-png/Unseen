export interface JourneyFeedbackRecord {
  Area: string | null;
  Time_of_travel: string | null;
  Mode_of_transport: string | null;
  Lighting_Condition?: string | null;
  public_presence: string | null;
  comfort_score: number | string | null;
  Environment_concern: string | null;
  Behaviour_change: string | null;
  created_at?: string | null;
}

export interface ChartDatum {
  label: string;
  count: number;
  pct: number;
  avgScore?: number | null;
}

export interface TrendDatum {
  dateKey: string;
  label: string;
  count: number;
}

export interface DashboardInsights {
  executiveSummary: string;
  kpiTotalSubtext: string;
  kpiComfortSubtext: string;
  kpiAreasSubtext: string;
  kpiConcernsSubtext: string;
  lighting: string;
  publicPresence: string;
  behaviour: string;
  concerns: string;
  areas: string;
  transport: string;
  travelTime: string;
  trend: string;
}

export interface DashboardMetrics {
  totalResponses: number;
  averageComfortScore: string;
  averageComfortNumeric: number | null;
  validComfortCount: number;
  totalAreasCovered: number;
  totalEnvironmentalConcernResponses: number;
  mostReportedArea: string;
  mostCommonTravelTime: string;
  mostCommonTransportMode: string;
  mostReportedEnvironmentalConcern: string;
  lightingConditions: ChartDatum[];
  publicPresence: ChartDatum[];
  behaviourChanges: ChartDatum[];
  behaviourRespondentCount: number;
  environmentalConcerns: ChartDatum[];
  responsesByArea: ChartDatum[];
  travelTimeDistribution: ChartDatum[];
  modeOfTransport: ChartDatum[];
  surveyResponseTrend: TrendDatum[];
  insights: DashboardInsights;
}

function normalizeLabelKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

function toDisplayLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function isBlankOrInvalidAnswer(raw: string | null | undefined): boolean {
  const clean = normalizeLabelKey(raw || '');
  if (!clean) return true;
  return /^(no|none|nothing|nil|n\/a|na|-+|—)$/.test(clean);
}

/**
 * Tallies single-value columns while merging case differences and ignoring blanks.
 */
function tallyCanonical(
  values: Array<string | null | undefined>,
  ignoreInvalid = true
): ChartDatum[] {
  const counts = new Map<string, { display: string; count: number }>();
  let total = 0;

  for (const val of values) {
    if (ignoreInvalid ? isBlankOrInvalidAnswer(val) : !toDisplayLabel(val || '')) {
      continue;
    }
    const display = toDisplayLabel(val || '');
    const key = normalizeLabelKey(display);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { display, count: 1 });
    }
    total += 1;
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => ({
      label: entry.display,
      count: entry.count,
      pct: total > 0 ? Math.round((entry.count / total) * 100) : 0,
    }));
}

/**
 * Tallies actual responses from multi-select or single-select survey fields
 * without inventing categories. Each mention is counted once per respondent.
 */
function tallySplitActualResponses(
  values: Array<string | null | undefined>
): { items: ChartDatum[]; respondentCount: number } {
  const counts = new Map<string, { display: string; count: number }>();
  let respondentCount = 0;

  for (const raw of values) {
    if (isBlankOrInvalidAnswer(raw)) continue;

    const parts = (raw || '')
      .split(/[,;]/)
      .map((p) => toDisplayLabel(p))
      .filter((p) => !isBlankOrInvalidAnswer(p));

    if (parts.length === 0) continue;

    const seenInRow = new Set<string>();
    let rowHadValid = false;

    for (const part of parts) {
      const key = normalizeLabelKey(part);
      if (seenInRow.has(key)) continue;
      seenInRow.add(key);
      rowHadValid = true;

      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { display: part, count: 1 });
      }
    }

    if (rowHadValid) {
      respondentCount += 1;
    }
  }

  return {
    respondentCount,
    items: Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .map((entry) => ({
        label: entry.display,
        count: entry.count,
        pct:
          respondentCount > 0
            ? Math.round((entry.count / respondentCount) * 100)
            : 0,
      })),
  };
}

function parseComfortScore(raw: number | string | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isNaN(num) || num < 1 || num > 5) return null;
  return num;
}

function parseDateKey(raw: string | null | undefined): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;

  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmyMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

function formatTrendDateLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function computeDashboardMetrics(
  rows: JourneyFeedbackRecord[]
): DashboardMetrics {
  const totalResponses = rows.length;

  // Area-wise responses (distinct valid Areas)
  const responsesByArea = tallyCanonical(
    rows.map((r) => r.Area),
    true
  );
  const totalAreasCovered = responsesByArea.length;

  // Comfort score KPI
  const validComfortScores = rows
    .map((r) => parseComfortScore(r.comfort_score))
    .filter((s): s is number => s !== null);
  const validComfortCount = validComfortScores.length;
  const averageComfortNumeric =
    validComfortCount > 0
      ? Number(
          (
            validComfortScores.reduce((a, b) => a + b, 0) / validComfortCount
          ).toFixed(1)
        )
      : null;
  const averageComfortScore =
    averageComfortNumeric !== null ? `${averageComfortNumeric.toFixed(1)} / 5` : '—';

  // Environmental Concern valid record count & exact factor breakdown
  const validConcernRecords = rows.filter(
    (r) => !isBlankOrInvalidAnswer(r.Environment_concern)
  );
  const totalEnvironmentalConcernResponses = validConcernRecords.length;
  const { items: environmentalConcerns } = tallySplitActualResponses(
    rows.map((r) => r.Environment_concern)
  );

  // Behaviour Changes exact breakdown
  const { items: behaviourChanges, respondentCount: behaviourRespondentCount } =
    tallySplitActualResponses(rows.map((r) => r.Behaviour_change));

  // Lighting Conditions (Lighting_Condition)
  const lightingConditions = tallyCanonical(
    rows.map((r) => r.Lighting_Condition),
    true
  );

  // Public Presence (public_presence)
  const publicPresence = tallyCanonical(
    rows.map((r) => r.public_presence),
    true
  );

  // Mode of Transport (Mode_of_transport)
  const modeOfTransport = tallyCanonical(
    rows.map((r) => r.Mode_of_transport),
    true
  );

  // Time of Travel (Time_of_travel) ordered naturally
  const rawTimeTallies = tallyCanonical(
    rows.map((r) => r.Time_of_travel),
    true
  );
  const timeOrder = ['morning', 'afternoon', 'evening', 'night'];
  const travelTimeDistribution = rawTimeTallies.slice().sort((a, b) => {
    const idxA = timeOrder.indexOf(a.label.toLowerCase());
    const idxB = timeOrder.indexOf(b.label.toLowerCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return b.count - a.count;
  });

  // Survey Response Trend (created_at / Timestamp calendar dates)
  const trendMap = new Map<string, number>();
  for (const row of rows) {
    const dateKey = parseDateKey(row.created_at);
    if (!dateKey) continue;
    trendMap.set(dateKey, (trendMap.get(dateKey) ?? 0) + 1);
  }
  const surveyResponseTrend: TrendDatum[] = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, count]) => ({
      dateKey,
      label: formatTrendDateLabel(dateKey),
      count,
    }));

  // Summary winners
  const topArea = responsesByArea[0];
  const secondArea = responsesByArea[1];
  const topTime = travelTimeDistribution.slice().sort((a, b) => b.count - a.count)[0];
  const topMode = modeOfTransport[0];
  const topConcern = environmentalConcerns[0];
  const secondConcern = environmentalConcerns[1];
  const topLighting = lightingConditions[0];
  const topPresence = publicPresence[0];
  const topBehaviour = behaviourChanges[0];

  // Morning vs Evening/Night comparison for Time of Travel narrative
  const morningCount =
    travelTimeDistribution.find((t) => t.label.toLowerCase() === 'morning')?.count ?? 0;
  const nightCount =
    travelTimeDistribution.find((t) => t.label.toLowerCase() === 'night')?.count ?? 0;
  const eveningCount =
    travelTimeDistribution.find((t) => t.label.toLowerCase() === 'evening')?.count ?? 0;
  const totalTimeResponses = travelTimeDistribution.reduce((s, d) => s + d.count, 0);

  // Peak trend day
  const peakTrendDay = surveyResponseTrend
    .slice()
    .sort((a, b) => b.count - a.count)[0];

  const comfortDescriptor =
    averageComfortNumeric === null
      ? 'No comfort ratings submitted yet'
      : averageComfortNumeric < 2.5
      ? 'Low comfort — travellers frequently feel uneasy'
      : averageComfortNumeric < 3.4
      ? 'Below-comfortable average (1–5 scale) across trips'
      : 'Generally comfortable across reported journeys';

  const noChangeEntry = behaviourChanges.find((b) =>
    /no change/i.test(b.label)
  );
  const adaptedCount =
    behaviourRespondentCount > 0 && noChangeEntry
      ? Math.max(0, behaviourRespondentCount - noChangeEntry.count)
      : behaviourRespondentCount;
  const adaptedPct =
    behaviourRespondentCount > 0
      ? Math.round((adaptedCount / behaviourRespondentCount) * 100)
      : 0;

  const executiveSummary =
    totalResponses === 0
      ? 'No survey records are available yet. Submit via Share Feedback to begin generating live community intelligence.'
      : `Across ${totalResponses} combined survey responses covering ${totalAreasCovered} ${
          totalAreasCovered === 1 ? 'locality' : 'localities'
        }, journey comfort averages ${averageComfortScore}${
          topArea ? ` with ${topArea.label} accounting for ${topArea.pct}% of reports` : ''
        }${
          topConcern
            ? ` and "${topConcern.label}" emerging as the #1 environmental factor (${topConcern.pct}%)`
            : ''
        }.`;

  const insights: DashboardInsights = {
    executiveSummary,
    kpiTotalSubtext:
      totalResponses > 0
        ? 'Combined live & historical survey records'
        : 'Waiting for first recorded submission',
    kpiComfortSubtext: comfortDescriptor,
    kpiAreasSubtext: topArea
      ? `${topArea.label} leads (${topArea.count} responses, ${topArea.pct}%)`
      : 'Distinct Lucknow areas reported',
    kpiConcernsSubtext:
      totalResponses > 0
        ? `${Math.round(
            (totalEnvironmentalConcernResponses / totalResponses) * 100
          )}% of respondents gave a valid factor response`
        : 'Valid Environment_concern entries',
    lighting: topLighting
      ? `"${topLighting.label}" is the most reported street lighting condition (${topLighting.pct}% of ${lightingConditions.reduce(
          (s, d) => s + d.count,
          0
        )} lighting answers).`
      : 'Awaiting live Share Feedback submissions with Lighting Condition.',
    publicPresence: topPresence
      ? `"${topPresence.label}" public presence accounts for ${topPresence.pct}% of responses along reported routes.`
      : 'Awaiting live Share Feedback submissions with Public Presence.',
    behaviour:
      topBehaviour && behaviourRespondentCount > 0
        ? `${adaptedPct}% of respondents altered their trip (led by "${topBehaviour.label}" at ${topBehaviour.count} mentions).`
        : 'No valid behaviour-change responses recorded yet.',
    concerns: topConcern
      ? `"${topConcern.label}" was flagged in ${topConcern.pct}% of concern responses${
          secondConcern
            ? `, followed by "${secondConcern.label}" (${secondConcern.pct}%)`
            : ''
        }.`
      : 'No valid environmental concern responses recorded yet.',
    areas: topArea
      ? `${topArea.label} alone represents ${topArea.pct}% of responses (${topArea.count})${
          secondArea ? `, ahead of ${secondArea.label} (${secondArea.count})` : ''
        }.`
      : 'No area responses recorded yet.',
    transport: topMode
      ? `"${topMode.label}" is the most used mode of transport (${topMode.pct}% of transport responses).`
      : 'Awaiting live Share Feedback submissions with Mode of Transport.',
    travelTime:
      totalTimeResponses > 0 && topTime
        ? `${topTime.label} is the most reported travel window (${topTime.pct}%), with Morning (${morningCount}) vs. Evening/Night (${
            eveningCount + nightCount
          }) responses.`
        : 'No valid travel-time responses recorded yet.',
    trend: peakTrendDay
      ? `Peak volume reached ${peakTrendDay.count} responses on ${peakTrendDay.label} across ${surveyResponseTrend.length} recorded ${
          surveyResponseTrend.length === 1 ? 'day' : 'days'
        }.`
      : 'Daily trend populates automatically as dated responses arrive.',
  };

  return {
    totalResponses,
    averageComfortScore,
    averageComfortNumeric,
    validComfortCount,
    totalAreasCovered,
    totalEnvironmentalConcernResponses,
    mostReportedArea: topArea?.label || '—',
    mostCommonTravelTime: topTime?.label || '—',
    mostCommonTransportMode: topMode?.label || '—',
    mostReportedEnvironmentalConcern: topConcern?.label || '—',
    lightingConditions,
    publicPresence,
    behaviourChanges,
    behaviourRespondentCount,
    environmentalConcerns,
    responsesByArea,
    travelTimeDistribution,
    modeOfTransport,
    surveyResponseTrend,
    insights,
  };
}
