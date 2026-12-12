import type { JourneyFeedbackRecord } from './dashboardAnalytics';
import type { GoogleFormDataset, GoogleFormQuestion } from './googleFormsClient';

export const LUCKNOW_CENTER: [number, number] = [26.8467, 80.9462];

const LUCKNOW_LOCALITIES: Record<string, [number, number]> = {
  lucknow: [26.8467, 80.9462],
  hazratganj: [26.8498, 80.9466],
  'gomti nagar': [26.8542, 81.0072],
  'gomti nagar extension': [26.8143, 81.0085],
  'vibhuti khand': [26.8669, 81.0031],
  patrakarpuram: [26.8548, 80.9967],
  'indira nagar': [26.8825, 80.9905],
  charbagh: [26.8318, 80.9212],
  alambagh: [26.8127, 80.8975],
  aminabad: [26.8473, 80.9261],
  mahanagar: [26.8768, 80.9539],
  aliganj: [26.8962, 80.9438],
  jankipuram: [26.9242, 80.9482],
  'vikas nagar': [26.8997, 80.9615],
  rajajipuram: [26.8453, 80.8781],
  ashiyana: [26.7945, 80.9102],
  chinhat: [26.8794, 81.0454],
  telibagh: [26.7745, 80.9429],
  chowk: [26.8632, 80.9096],
  kaiserbagh: [26.8535, 80.9317],
  'nirala nagar': [26.8742, 80.9403],
  kapoorthala: [26.8805, 80.9442],
  'krishna nagar': [26.7966, 80.8881],
  'lda colony': [26.7931, 80.8965],
  'transport nagar': [26.7726, 80.8888],
  'shaheed path': [26.8035, 80.9852],
  'shaheed patha': [26.8035, 80.9852],
  'lucknow university': [26.8669, 80.9355],
  'vrindavan yojna': [26.7689, 80.9665],
  'sushant golf city': [26.7834, 81.0137],
  'faizabad road': [26.8861, 81.0315],
  'munshi pulia': [26.8919, 80.9927],
  polytechnic: [26.8748, 80.9958],
  kamta: [26.8819, 81.0318],
  'singar nagar': [26.8087, 80.8942],
  nishatganj: [26.8662, 80.9565],
  lalbagh: [26.8469, 80.9404],
  husainabad: [26.8744, 80.9061],
  thakurganj: [26.8689, 80.8902],
  'tedhi pulia': [26.8955, 80.9675],
  'khurram nagar': [26.8926, 80.9746],
  aishbagh: [26.8371, 80.9064],
  'badshah nagar': [26.8707, 80.9628],
};

const geocodeCache = new Map<string, [number, number] | null>();

function normalizePlace(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/,?\s*uttar pradesh.*$/i, '')
    .replace(/,?\s*india.*$/i, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const stripped = base.replace(/\s+lucknow$/i, '').trim();
  return stripped || base;
}

export function resolveKnownLucknowCoordinates(
  placeName: string
): [number, number] | null {
  const norm = normalizePlace(placeName);
  if (!norm) return null;

  if (LUCKNOW_LOCALITIES[norm]) {
    return LUCKNOW_LOCALITIES[norm];
  }

  for (const [key, coords] of Object.entries(LUCKNOW_LOCALITIES)) {
    if (key.length >= 4 && (norm.includes(key) || key.includes(norm))) {
      return coords;
    }
  }

  return null;
}

export async function geocodeLucknowLocation(
  placeName: string
): Promise<[number, number] | null> {
  const known = resolveKnownLucknowCoordinates(placeName);
  if (known) return known;

  const key = normalizePlace(placeName);
  if (!key) return null;

  if (geocodeCache.has(key)) {
    return geocodeCache.get(key) ?? null;
  }

  try {
    const query = `${placeName.trim()}, Lucknow, Uttar Pradesh, India`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      geocodeCache.set(key, null);
      return null;
    }
    const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    if (items[0]?.lat && items[0]?.lon) {
      const lat = Number(items[0].lat);
      const lon = Number(items[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const coords: [number, number] = [lat, lon];
        geocodeCache.set(key, coords);
        return coords;
      }
    }
  } catch {
    // Graceful fallback when geocoding fails
  }

  geocodeCache.set(key, null);
  return null;
}

export interface DetectedFormMapping {
  areaQuestionId: string;
  timeQuestionId?: string;
  transportQuestionId?: string;
  lightingQuestionId?: string;
  presenceQuestionId?: string;
  comfortQuestionId?: string;
  concernQuestionId?: string;
  behaviourQuestionId?: string;
}

export function detectFormQuestionMapping(
  questions: GoogleFormQuestion[]
): DetectedFormMapping {
  const isPiiHeader = (title: string): boolean =>
    /(email|phone|mobile|name|timestamp|additional\s*comments)/i.test(title);

  const findByKeywords = (
    keywords: string[],
    excludeKeywords: string[] = []
  ): string | undefined => {
    const hit = questions.find((q) => {
      if (isPiiHeader(q.title)) return false;
      const lower = q.title.toLowerCase();
      if (excludeKeywords.some((ex) => lower.includes(ex))) return false;
      return keywords.some((kw) => lower.includes(kw));
    });
    return hit?.questionId;
  };

  const areaQuestionId =
    findByKeywords([
      'area',
      'location',
      'place',
      'locality',
      'neighbourhood',
      'neighborhood',
      'experience information',
      'route',
      'where',
      'zone',
    ]) ||
    questions.find((q) => !isPiiHeader(q.title))?.questionId ||
    questions[0]?.questionId ||
    '';

  return {
    areaQuestionId,
    timeQuestionId: findByKeywords(
      ['time of the day', 'time of travel', 'usually travel', 'time', 'hour', 'when'],
      ['additional']
    ),
    transportQuestionId: findByKeywords([
      'transport',
      'mode',
      'travel by',
      'vehicle',
      'commute',
    ]),
    lightingQuestionId: findByKeywords(['light', 'lighting', 'streetlamp', 'dark']),
    presenceQuestionId: findByKeywords([
      'presence',
      'crowd',
      'people',
      'busy',
      'public',
    ]),
    comfortQuestionId: findByKeywords(
      ['how comfortable', 'comfort score', 'comfort', 'score', 'rating', 'feel'],
      ['factor', 'influence']
    ),
    concernQuestionId: findByKeywords([
      'concern',
      'factor',
      'influence',
      'barrier',
      'issue',
      'problem',
      'challenge',
      'environment',
    ]),
    behaviourQuestionId: findByKeywords([
      'behaviour',
      'behavior',
      'what did you do',
      'action',
      'change',
    ]),
  };
}

export type MobilityDataSource =
  | 'website'
  | 'google_form'
  | 'historical_saved'
  | 'historical_csv';

/**
 * Non-PII unified representation of a mobility survey observation,
 * shared across Website Supabase submissions, live Google Form responses,
 * and imported historical survey CSVs.
 */
export interface NormalizedMobilityRecord {
  id: string;
  source: MobilityDataSource;
  area: string;
  timeOfTravel?: string;
  modeOfTransport?: string;
  lightingCondition?: string;
  publicPresence?: string;
  comfortScore?: number | null;
  environmentalConcern?: string;
  behaviourChange?: string;
  submittedDate?: string;
}

export function parseSubmittedDateKey(raw: string | null | undefined): string | undefined {
  const clean = (raw || '').trim();
  if (!clean) return undefined;

  // ISO date first (YYYY-MM-DD...)
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY or D/M/YYYY (Google Forms / Excel CSV export)
  const dmyMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return undefined;
}

function parseNumericScore(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 1 && raw <= 5 ? raw : null;
  }
  const match = raw.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) && num >= 1 && num <= 5 ? num : null;
}

export function normalizeSupabaseFeedbackRows(
  rows: JourneyFeedbackRecord[]
): NormalizedMobilityRecord[] {
  const result: NormalizedMobilityRecord[] = [];
  rows.forEach((row, idx) => {
    const area = (row.Area || '').trim();
    if (!area) return;

    result.push({
      id: `web_${idx}`,
      source: 'website',
      area,
      timeOfTravel: (row.Time_of_travel || '').trim() || undefined,
      modeOfTransport: (row.Mode_of_transport || '').trim() || undefined,
      lightingCondition: (row.Lighting_Condition || '').trim() || undefined,
      publicPresence: (row.public_presence || '').trim() || undefined,
      comfortScore: parseNumericScore(row.comfort_score),
      environmentalConcern: (row.Environment_concern || '').trim() || undefined,
      behaviourChange: (row.Behaviour_change || '').trim() || undefined,
      submittedDate: parseSubmittedDateKey(row.created_at),
    });
  });
  return result;
}

export function normalizeGoogleFormRows(
  dataset: GoogleFormDataset,
  mapping: DetectedFormMapping,
  source: 'google_form' | 'historical_saved' = 'google_form'
): NormalizedMobilityRecord[] {
  if (!mapping.areaQuestionId) return [];

  const result: NormalizedMobilityRecord[] = [];
  dataset.responses.forEach((row, idx) => {
    const area = (row.answersByQuestionId[mapping.areaQuestionId] || '').trim();
    if (!area) return;

    const getVal = (qid?: string): string | undefined => {
      if (!qid) return undefined;
      const val = (row.answersByQuestionId[qid] || '').trim();
      return val || undefined;
    };

    result.push({
      id: `${source}_${idx}`,
      source,
      area,
      timeOfTravel: getVal(mapping.timeQuestionId),
      modeOfTransport: getVal(mapping.transportQuestionId),
      lightingCondition: getVal(mapping.lightingQuestionId),
      publicPresence: getVal(mapping.presenceQuestionId),
      comfortScore: parseNumericScore(getVal(mapping.comfortQuestionId)),
      environmentalConcern: getVal(mapping.concernQuestionId),
      behaviourChange: getVal(mapping.behaviourQuestionId),
    });
  });
  return result;
}

function parseCsvMatrix(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export interface ParsedCsvResult {
  records: NormalizedMobilityRecord[];
  areaColumnTitle: string;
  skippedRows: number;
}

export function parseHistoricalCsvToRecords(csvText: string): ParsedCsvResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { records: [], areaColumnTitle: '', skippedRows: 0 };
  }

  const headers = matrix[0];
  const syntheticQuestions: GoogleFormQuestion[] = headers.map((header, idx) => ({
    questionId: `col_${idx}`,
    title: header || `Column ${idx + 1}`,
  }));

  const mapping = detectFormQuestionMapping(syntheticQuestions);
  const areaIdx = Number(mapping.areaQuestionId.replace('col_', ''));
  if (!Number.isInteger(areaIdx) || areaIdx < 0 || areaIdx >= headers.length) {
    return { records: [], areaColumnTitle: '', skippedRows: matrix.length - 1 };
  }

  const indexOf = (qid?: string): number => {
    if (!qid) return -1;
    const idx = Number(qid.replace('col_', ''));
    return Number.isInteger(idx) && idx >= 0 && idx < headers.length ? idx : -1;
  };

  const timeIdx = indexOf(mapping.timeQuestionId);
  const transportIdx = indexOf(mapping.transportQuestionId);
  const lightingIdx = indexOf(mapping.lightingQuestionId);
  const presenceIdx = indexOf(mapping.presenceQuestionId);
  const comfortIdx = indexOf(mapping.comfortQuestionId);
  let concernIdx = indexOf(mapping.concernQuestionId);
  const behaviourIdx = indexOf(mapping.behaviourQuestionId);
  const timestampIdx = headers.findIndex((h) =>
    /(timestamp|submitted|date|created)/i.test(h)
  );

  // Fallback for CSV exports with a blank/missing header on the environmental factors column
  if (concernIdx < 0) {
    const usedIndices = new Set(
      [
        areaIdx,
        timeIdx,
        transportIdx,
        lightingIdx,
        presenceIdx,
        comfortIdx,
        behaviourIdx,
        timestampIdx,
      ].filter((idx) => idx >= 0)
    );
    const factorPattern =
      /(poor lighting|poor visibility|poor road|isolated area|very few people|lack of public transport|lack of security|lack of cctv|felt safe|previous bad experience|unfamiliar area)/i;

    for (let col = 0; col < headers.length; col += 1) {
      if (usedIndices.has(col)) continue;
      const headerLower = (headers[col] || '').toLowerCase();
      if (/(timestamp|occupation|age|money|opportunity|email|name|phone)/.test(headerLower)) {
        continue;
      }
      const hasFactorMatch = matrix
        .slice(1, 25)
        .some((row) => factorPattern.test(row[col] || ''));
      if (hasFactorMatch) {
        concernIdx = col;
        break;
      }
    }
  }

  const records: NormalizedMobilityRecord[] = [];
  let skippedRows = 0;

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const area = (cells[areaIdx] || '').trim();
    if (!area) {
      skippedRows += 1;
      continue;
    }

    const cellAt = (idx: number): string | undefined => {
      if (idx < 0) return undefined;
      const val = (cells[idx] || '').trim();
      return val || undefined;
    };

    records.push({
      id: `csv_${r}`,
      source: 'historical_csv',
      area,
      timeOfTravel: cellAt(timeIdx),
      modeOfTransport: cellAt(transportIdx),
      lightingCondition: cellAt(lightingIdx),
      publicPresence: cellAt(presenceIdx),
      comfortScore: parseNumericScore(cellAt(comfortIdx)),
      environmentalConcern: cellAt(concernIdx),
      behaviourChange: cellAt(behaviourIdx),
      submittedDate: parseSubmittedDateKey(cellAt(timestampIdx)),
    });
  }

  return {
    records,
    areaColumnTitle: headers[areaIdx] || '',
    skippedRows,
  };
}

export interface AreaMapSummary {
  area: string;
  count: number;
  websiteCount: number;
  historicalCount: number;
  avgComfort: number | null;
  topTime: string | null;
  topLighting: string | null;
  topTransport: string | null;
  topPresence: string | null;
  coordinates: [number, number] | null;
}

export interface RoadmapStep {
  stepNumber: string;
  title: string;
  guidance: string;
  evidence: string;
}

export interface LocationAnalysisResult {
  queryLocation: string;
  matchedCount: number;
  matchedWebsiteCount: number;
  matchedHistoricalCount: number;
  totalResponses: number;
  totalWebsiteResponses: number;
  totalHistoricalResponses: number;
  avgComfort: number | null;
  topTime: string | null;
  topLighting: string | null;
  topPresence: string | null;
  topTransport: string | null;
  concernSummary: string[];
  behaviourSummary: string[];
  targetCoordinates: [number, number] | null;
  startLabel: string;
  startCoordinates: [number, number] | null;
  roadmap: RoadmapStep[];
}

function getTopValue(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const clean = raw.trim();
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [val, count] of counts.entries()) {
    if (count > bestCount) {
      best = val;
      bestCount = count;
    }
  }
  return best;
}

function summarizeValues(values: string[], limit = 3): string[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const clean = raw.trim();
    if (!clean) continue;
    const parts = clean.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.length <= 60) {
        counts.set(part, (counts.get(part) ?? 0) + 1);
      }
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => `${label} (${count})`);
}

export function buildAreaSummaries(
  records: NormalizedMobilityRecord[]
): AreaMapSummary[] {
  const buckets = new Map<
    string,
    {
      displayName: string;
      count: number;
      websiteCount: number;
      historicalCount: number;
      scores: number[];
      times: string[];
      lightings: string[];
      transports: string[];
      presences: string[];
    }
  >();

  for (const row of records) {
    const areaRaw = row.area.trim();
    if (!areaRaw) continue;
    const key = normalizePlace(areaRaw) || areaRaw.toLowerCase();

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        displayName: areaRaw,
        count: 0,
        websiteCount: 0,
        historicalCount: 0,
        scores: [],
        times: [],
        lightings: [],
        transports: [],
        presences: [],
      };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (row.source === 'website') {
      bucket.websiteCount += 1;
    } else {
      bucket.historicalCount += 1;
    }

    if (row.comfortScore !== null && row.comfortScore !== undefined) {
      bucket.scores.push(row.comfortScore);
    }
    if (row.timeOfTravel) bucket.times.push(row.timeOfTravel);
    if (row.lightingCondition) bucket.lightings.push(row.lightingCondition);
    if (row.modeOfTransport) bucket.transports.push(row.modeOfTransport);
    if (row.publicPresence) bucket.presences.push(row.publicPresence);
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .map((bucket) => ({
      area: bucket.displayName,
      count: bucket.count,
      websiteCount: bucket.websiteCount,
      historicalCount: bucket.historicalCount,
      avgComfort:
        bucket.scores.length > 0
          ? Number(
              (
                bucket.scores.reduce((sum, s) => sum + s, 0) /
                bucket.scores.length
              ).toFixed(1)
            )
          : null,
      topTime: getTopValue(bucket.times),
      topLighting: getTopValue(bucket.lightings),
      topTransport: getTopValue(bucket.transports),
      topPresence: getTopValue(bucket.presences),
      coordinates: resolveKnownLucknowCoordinates(bucket.displayName),
    }));
}

function formatSourceBreakdown(websiteCount: number, historicalCount: number): string {
  const parts: string[] = [];
  if (websiteCount > 0) {
    parts.push(`${websiteCount} from website feedback`);
  }
  if (historicalCount > 0) {
    parts.push(`${historicalCount} from historical/Google Form`);
  }
  return parts.join(' + ');
}

export async function analyzeLocationAndBuildRoadmap(params: {
  records: NormalizedMobilityRecord[];
  locationQuery: string;
  startLocationQuery?: string;
}): Promise<LocationAnalysisResult> {
  const { records, locationQuery, startLocationQuery } = params;
  const cleanQuery = locationQuery.trim();
  const normQuery = normalizePlace(cleanQuery);

  const totalWebsiteResponses = records.filter((r) => r.source === 'website').length;
  const totalHistoricalResponses = records.length - totalWebsiteResponses;

  const matchedRows = normQuery
    ? records.filter((row) => {
        const normArea = normalizePlace(row.area);
        if (!normArea) return false;
        return normArea.includes(normQuery) || normQuery.includes(normArea);
      })
    : [];

  const matchedWebsiteCount = matchedRows.filter((r) => r.source === 'website').length;
  const matchedHistoricalCount = matchedRows.length - matchedWebsiteCount;

  const scores: number[] = [];
  const times: string[] = [];
  const lightings: string[] = [];
  const presences: string[] = [];
  const transports: string[] = [];
  const concerns: string[] = [];
  const behaviours: string[] = [];

  for (const row of matchedRows) {
    if (row.comfortScore !== null && row.comfortScore !== undefined) {
      scores.push(row.comfortScore);
    }
    if (row.timeOfTravel) times.push(row.timeOfTravel);
    if (row.lightingCondition) lightings.push(row.lightingCondition);
    if (row.publicPresence) presences.push(row.publicPresence);
    if (row.modeOfTransport) transports.push(row.modeOfTransport);
    if (row.environmentalConcern) concerns.push(row.environmentalConcern);
    if (row.behaviourChange) behaviours.push(row.behaviourChange);
  }

  const avgComfort =
    scores.length > 0
      ? Number((scores.reduce((s, n) => s + n, 0) / scores.length).toFixed(1))
      : null;
  const topTime = getTopValue(times);
  const topLighting = getTopValue(lightings);
  const topPresence = getTopValue(presences);
  const topTransport = getTopValue(transports);
  const concernSummary = summarizeValues(concerns);
  const behaviourSummary = summarizeValues(behaviours);

  const [targetCoordinates, resolvedStart] = await Promise.all([
    geocodeLucknowLocation(cleanQuery),
    startLocationQuery?.trim()
      ? geocodeLucknowLocation(startLocationQuery.trim())
      : Promise.resolve(LUCKNOW_CENTER),
  ]);

  const startLabel = startLocationQuery?.trim()
    ? startLocationQuery.trim()
    : 'Central Lucknow';

  const breakdown = formatSourceBreakdown(
    matchedWebsiteCount,
    matchedHistoricalCount
  );

  const roadmap: RoadmapStep[] =
    matchedRows.length === 0
      ? [
          {
            stepNumber: '01.',
            title: `Check baseline conditions for ${cleanQuery}`,
            guidance:
              records.length === 0
                ? `No website or historical responses are available yet for "${cleanQuery}". Stick to well-lit main roads and verify local transit options before starting out.`
                : `No responses matched "${cleanQuery}" across the ${records.length} combined records yet. Stick to well-lit main roads and verify local transit options before starting out.`,
            evidence: `0 of ${records.length} responses (${totalWebsiteResponses} website, ${totalHistoricalResponses} historical/Google Form) matched "${cleanQuery}".`,
          },
          {
            stepNumber: '02.',
            title: 'Plan transport and arrival window',
            guidance:
              'Confirm return transport availability and prefer active, populated pickup points—especially during evening or night hours.',
            evidence: 'No location-specific transport pattern recorded yet.',
          },
          {
            stepNumber: '03.',
            title: 'Share trip details with a trusted contact',
            guidance:
              'Keep live location or expected arrival times shared with someone you trust when travelling through an unfamiliar area.',
            evidence: 'Standard journey preparedness step.',
          },
          {
            stepNumber: '04.',
            title: 'Add this location to community insight',
            guidance: `After completing your trip through ${cleanQuery}, use Share Your Experience below so future travellers benefit from live website observations.`,
            evidence: 'Live Share Feedback entries automatically merge with historical records.',
          },
        ]
      : [
          {
            stepNumber: '01.',
            title: 'Time window & comfort expectation',
            guidance:
              avgComfort !== null && avgComfort < 3
                ? `Responses for ${cleanQuery} average ${avgComfort}/5 comfort${
                    topTime ? ` (most reported around ${topTime})` : ''
                  }. Prefer daylight or busier hours and plan ahead before heading out.`
                : `Matched responses for ${cleanQuery}${
                    avgComfort !== null ? ` average ${avgComfort}/5 comfort` : ''
                  }${
                    topTime ? ` with most journeys reported during ${topTime}` : ''
                  }. Align your trip timing with active hours.`,
            evidence: `Based on ${matchedRows.length} matching ${
              matchedRows.length === 1 ? 'response' : 'responses'
            }${breakdown ? ` (${breakdown})` : ''}.`,
          },
          {
            stepNumber: '02.',
            title: 'Lighting & street visibility',
            guidance:
              topLighting &&
              (topLighting.toLowerCase().includes('poor') ||
                topLighting.toLowerCase().includes('average'))
                ? `Street lighting around ${cleanQuery} is most commonly reported as "${topLighting}". Stay along lit main stretches and avoid unlit shortcuts after dusk.`
                : topLighting
                ? `Lighting around ${cleanQuery} is most commonly noted as "${topLighting}". Still inspect connecting lanes and stops along your specific stretch.`
                : `Check street illumination along connecting lanes and transit stops around ${cleanQuery} before evening travel.`,
            evidence: topLighting
              ? `Most common lighting report: ${topLighting}.`
              : 'Lighting detail not specified in matched responses.',
          },
          {
            stepNumber: '03.',
            title: 'Transport mode & public presence',
            guidance: `${
              topTransport
                ? `Travellers most frequently reported using ${topTransport}`
                : 'Choose reliable, direct transport'
            } around ${cleanQuery}${
              topPresence ? `, where public presence is noted as "${topPresence}"` : ''
            }. Use busy, well-populated boarding and drop-off points.`,
            evidence:
              [
                topTransport ? `Mode: ${topTransport}` : null,
                topPresence ? `Public presence: ${topPresence}` : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Based on matched travel context.',
          },
          {
            stepNumber: '04.',
            title: 'Preparedness from combined community notes',
            guidance:
              concernSummary.length > 0
                ? `Reported focus areas here include ${concernSummary.join(
                    ', '
                  )}. Plan buffer time, keep emergency contacts ready, and adjust your path if local conditions feel off.`
                : behaviourSummary.length > 0
                ? `Previous travellers noted adjustments such as ${behaviourSummary.join(
                    ', '
                  )}. Stay flexible and rely on real-time local judgement.`
                : `Keep a trusted contact informed and rely on real-time local awareness when navigating ${cleanQuery}.`,
            evidence:
              'Roadmap brings together live Share Feedback and community survey patterns to support prepared travel.',
          },
        ];

  return {
    queryLocation: cleanQuery,
    matchedCount: matchedRows.length,
    matchedWebsiteCount,
    matchedHistoricalCount,
    totalResponses: records.length,
    totalWebsiteResponses,
    totalHistoricalResponses,
    avgComfort,
    topTime,
    topLighting,
    topPresence,
    topTransport,
    concernSummary,
    behaviourSummary,
    targetCoordinates,
    startLabel,
    startCoordinates: resolvedStart,
    roadmap,
  };
}

export const HISTORICAL_STORAGE_KEYS = {
  googleFormInput: 'unseen_google_form_input_v1',
  savedGoogleForm: 'unseen_saved_google_form_v1',
  historicalCsv: 'unseen_historical_csv_v1',
} as const;

export const HISTORICAL_DATA_UPDATED_EVENT = 'unseen:historical-data-updated';

export interface SavedSnapshotPayload {
  title: string;
  savedAt: string;
  records: NormalizedMobilityRecord[];
}

export function readStoredSnapshot(
  key: string,
  fallbackSource: 'historical_saved' | 'historical_csv'
): SavedSnapshotPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSnapshotPayload>;
    if (!parsed || !Array.isArray(parsed.records)) return null;

    const cleanRecords: NormalizedMobilityRecord[] = parsed.records
      .filter(
        (r): r is NormalizedMobilityRecord =>
          Boolean(r && typeof r.area === 'string' && r.area.trim().length > 0)
      )
      .map((r, idx) => ({
        id: typeof r.id === 'string' ? r.id : `${fallbackSource}_${idx}`,
        source: fallbackSource,
        area: r.area.trim(),
        timeOfTravel:
          typeof r.timeOfTravel === 'string' ? r.timeOfTravel : undefined,
        modeOfTransport:
          typeof r.modeOfTransport === 'string' ? r.modeOfTransport : undefined,
        lightingCondition:
          typeof r.lightingCondition === 'string'
            ? r.lightingCondition
            : undefined,
        publicPresence:
          typeof r.publicPresence === 'string' ? r.publicPresence : undefined,
        comfortScore:
          typeof r.comfortScore === 'number' &&
          Number.isFinite(r.comfortScore) &&
          r.comfortScore >= 1 &&
          r.comfortScore <= 5
            ? r.comfortScore
            : null,
        environmentalConcern:
          typeof r.environmentalConcern === 'string'
            ? r.environmentalConcern
            : undefined,
        behaviourChange:
          typeof r.behaviourChange === 'string' ? r.behaviourChange : undefined,
        submittedDate:
          typeof r.submittedDate === 'string' ? r.submittedDate : undefined,
      }));

    return {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title
          : 'Saved Historical Form Data',
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
      records: cleanRecords,
    };
  } catch {
    return null;
  }
}

export function writeStoredSnapshot(
  key: string,
  payload: SavedSnapshotPayload | null
) {
  if (typeof window === 'undefined') return;
  try {
    if (!payload) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(payload));
    }
    window.dispatchEvent(new CustomEvent(HISTORICAL_DATA_UPDATED_EVENT));
  } catch {
    // Ignore storage quota / privacy mode issues
  }
}

export function readAllStoredHistoricalRecords(
  bundledCsvSnapshot: SavedSnapshotPayload | null = null
): {
  googleSnapshot: SavedSnapshotPayload | null;
  csvSnapshot: SavedSnapshotPayload | null;
  combinedHistoricalRecords: NormalizedMobilityRecord[];
} {
  const googleSnapshot = readStoredSnapshot(
    HISTORICAL_STORAGE_KEYS.savedGoogleForm,
    'historical_saved'
  );
  const csvSnapshot = readStoredSnapshot(
    HISTORICAL_STORAGE_KEYS.historicalCsv,
    'historical_csv'
  );

  // Use user-imported CSV if present; otherwise fall back to the bundled historical form CSV.
  // Never double-count bundled CSV when a saved/synced Google Form snapshot covers the same baseline.
  const effectiveCsvRecords =
    csvSnapshot?.records ??
    (!googleSnapshot ? bundledCsvSnapshot?.records ?? [] : []);

  return {
    googleSnapshot,
    csvSnapshot,
    combinedHistoricalRecords: [
      ...(googleSnapshot?.records ?? []),
      ...effectiveCsvRecords,
    ],
  };
}

export const BUNDLED_HISTORICAL_CSV_PATH =
  '/assets/aistudio/Aicw_form_excel__-_Form_responses_1__2__c934d1e1.csv';

let bundledCsvPromise: Promise<SavedSnapshotPayload | null> | null = null;

export async function fetchBundledHistoricalCsv(): Promise<SavedSnapshotPayload | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }
  if (!bundledCsvPromise) {
    bundledCsvPromise = fetch(BUNDLED_HISTORICAL_CSV_PATH, {
      headers: { Accept: 'text/csv,text/plain,*/*' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const text = await res.text();
        const parsed = parseHistoricalCsvToRecords(text);
        if (parsed.records.length === 0) return null;
        return {
          title: 'Google Form Responses (Baseline CSV)',
          savedAt: 'bundled',
          records: parsed.records,
        };
      })
      .catch(() => null);
  }
  return bundledCsvPromise;
}

export function toDashboardFeedbackRecords(
  records: NormalizedMobilityRecord[]
): JourneyFeedbackRecord[] {
  return records.map((rec) => ({
    Area: rec.area || null,
    Time_of_travel: rec.timeOfTravel || null,
    Mode_of_transport: rec.modeOfTransport || null,
    Lighting_Condition: rec.lightingCondition || null,
    public_presence: rec.publicPresence || null,
    comfort_score:
      rec.comfortScore !== null && rec.comfortScore !== undefined
        ? rec.comfortScore
        : null,
    Environment_concern: rec.environmentalConcern || null,
    Behaviour_change: rec.behaviourChange || null,
    created_at: rec.submittedDate || null,
  }));
}

export interface RoadRouteResult {
  path: [number, number][];
  distanceKm: number | null;
  durationMin: number | null;
  isStreetRoute: boolean;
}

const routeCache = new Map<string, RoadRouteResult>();

export async function fetchRoadRouteCoordinates(
  startCoords: [number, number],
  targetCoords: [number, number]
): Promise<RoadRouteResult> {
  const fallback: RoadRouteResult = {
    path: [startCoords, targetCoords],
    distanceKm: null,
    durationMin: null,
    isStreetRoute: false,
  };

  const sameSpot =
    Math.abs(startCoords[0] - targetCoords[0]) < 0.0015 &&
    Math.abs(startCoords[1] - targetCoords[1]) < 0.0015;
  if (sameSpot) {
    return fallback;
  }

  const cacheKey = `${startCoords[0].toFixed(4)},${startCoords[1].toFixed(
    4
  )}->${targetCoords[0].toFixed(4)},${targetCoords[1].toFixed(4)}`;
  const cached = routeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (typeof fetch !== 'function') {
    return fallback;
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof setTimeout === 'function'
      ? setTimeout(() => controller.abort(), 3500)
      : null;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${startCoords[1]},${startCoords[0]};${targetCoords[1]},${targetCoords[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) {
      return fallback;
    }

    const payload = (await res.json()) as {
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const route = payload.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const latLngPath: [number, number][] = coords
        .filter(
          (pt): pt is [number, number] =>
            Array.isArray(pt) &&
            pt.length >= 2 &&
            Number.isFinite(pt[0]) &&
            Number.isFinite(pt[1])
        )
        .map(([lon, lat]) => [lat, lon]);

      if (latLngPath.length >= 2) {
        const result: RoadRouteResult = {
          path: latLngPath,
          distanceKm:
            typeof route?.distance === 'number' && Number.isFinite(route.distance)
              ? Number((route.distance / 1000).toFixed(1))
              : null,
          durationMin:
            typeof route?.duration === 'number' && Number.isFinite(route.duration)
              ? Math.max(1, Math.round(route.duration / 60))
              : null,
          isStreetRoute: true,
        };
        routeCache.set(cacheKey, result);
        return result;
      }
    }
  } catch {
    // Graceful fallback to direct corridor line
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }

  return fallback;
}
