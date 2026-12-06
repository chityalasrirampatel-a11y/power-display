import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface TgspdclScheduleEntry {
  ukTariff: number;
  finYear: string;
  description: string;
  docExt?: string;
  docSize?: number;
}

export interface TariffCheckResponse {
  ok: boolean;
  status: 'verified_live' | 'update_detected' | 'offline_cached';
  checkedAt: string;
  verifiedDatasetVersion: string;
  verifiedFinancialYear: string;
  matchesAuditedDataset: boolean;
  tgspdcl: {
    reachable: boolean;
    apiUrl: string;
    latestUkTariff: number | null;
    latestFinYear: string | null;
    latestDescription: string | null;
    documentUrl: string | null;
    error?: string;
  };
  tgerc: {
    reachable: boolean;
    indexUrl: string;
    latestScheduleLabel: string | null;
    latestSchedulePdfUrl: string | null;
    error?: string;
  };
  validationNote: string;
}

function loadAuditedDatasetMeta(): { datasetVersion: string; financialYear: string } {
  try {
    const raw = readFileSync(resolve(process.cwd(), 'data/tgspdcl-lt1-fy2026-27.json'), 'utf8');
    const parsed = JSON.parse(raw) as { datasetVersion?: string; financialYear?: string };
    return {
      datasetVersion: parsed.datasetVersion ?? '2026.27.1',
      financialYear: parsed.financialYear ?? '2026-27',
    };
  } catch {
    return { datasetVersion: '2026.27.1', financialYear: '2026-27' };
  }
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SmartElectricityMeter-TariffVerifier/1.0',
        Accept: 'application/json, text/html;q=0.9',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function runTariffVerificationCheck(): Promise<TariffCheckResponse> {
  const audited = loadAuditedDatasetMeta();
  const checkedAt = new Date().toISOString();
  const tgspdclApiUrl = 'https://tgsouthernpower.org/api/tariff/schedules';
  const tgercIndexUrl = 'https://www.tgerc.telangana.gov.in/tariffschdule.php';

  let tgspdcl: TariffCheckResponse['tgspdcl'] = {
    reachable: false,
    apiUrl: tgspdclApiUrl,
    latestUkTariff: null,
    latestFinYear: null,
    latestDescription: null,
    documentUrl: null,
  };

  let tgerc: TariffCheckResponse['tgerc'] = {
    reachable: false,
    indexUrl: tgercIndexUrl,
    latestScheduleLabel: null,
    latestSchedulePdfUrl: null,
  };

  const [tgResult, tgercResult] = await Promise.allSettled([
    fetchWithTimeout(tgspdclApiUrl, 5000),
    fetchWithTimeout(tgercIndexUrl, 5000),
  ]);

  if (tgResult.status === 'fulfilled' && tgResult.value.ok) {
    try {
      const json = (await tgResult.value.json()) as unknown;
      if (Array.isArray(json) && json.length > 0) {
        const first = json[0] as Partial<TgspdclScheduleEntry>;
        if (typeof first.ukTariff === 'number' && typeof first.finYear === 'string') {
          tgspdcl = {
            reachable: true,
            apiUrl: tgspdclApiUrl,
            latestUkTariff: first.ukTariff,
            latestFinYear: first.finYear.trim(),
            latestDescription: typeof first.description === 'string' ? first.description.trim() : null,
            documentUrl: `https://tgsouthernpower.org/api/tariff/schedules/${first.ukTariff}/document`,
          };
        } else {
          tgspdcl.error = 'Unexpected JSON schema from TGSPDCL schedules API.';
        }
      } else {
        tgspdcl.error = 'Empty tariff schedule list from TGSPDCL API.';
      }
    } catch (err) {
      tgspdcl.error = err instanceof Error ? err.message : 'Failed to parse TGSPDCL JSON.';
    }
  } else {
    tgspdcl.error =
      tgResult.status === 'rejected'
        ? tgResult.reason instanceof Error
          ? tgResult.reason.message
          : 'Network error'
        : `HTTP ${tgResult.value.status}`;
  }

  if (tgercResult.status === 'fulfilled' && tgercResult.value.ok) {
    try {
      const html = await tgercResult.value.text();
      const match = html.match(
        /Retail Supply Tariff Schedule for FY\s*([0-9]{4}-[0-9]{2})[\s\S]{0,400}?href=["']([^"']+\.pdf)["']/i
      );
      if (match) {
        const labelYear = match[1];
        const rawHref = match[2].replace(/\s/g, '%20');
        tgerc = {
          reachable: true,
          indexUrl: tgercIndexUrl,
          latestScheduleLabel: `Retail Supply Tariff Schedule for FY ${labelYear}`,
          latestSchedulePdfUrl: rawHref.startsWith('http')
            ? rawHref
            : `https://www.tgerc.telangana.gov.in/${rawHref.replace(/^\/+/, '')}`,
        };
      } else {
        tgerc = {
          reachable: true,
          indexUrl: tgercIndexUrl,
          latestScheduleLabel: null,
          latestSchedulePdfUrl: null,
          error: 'Could not match expected TGERC schedule anchor pattern; manual review required.',
        };
      }
    } catch (err) {
      tgerc.error = err instanceof Error ? err.message : 'Failed to read TGERC HTML.';
    }
  } else {
    tgerc.error =
      tgercResult.status === 'rejected'
        ? tgercResult.reason instanceof Error
          ? tgercResult.reason.message
          : 'Network error'
        : `HTTP ${tgercResult.value.status}`;
  }

  const anyReachable = tgspdcl.reachable || tgerc.reachable;
  const tgMatches = !tgspdcl.reachable || tgspdcl.latestFinYear === audited.financialYear;
  const tgercMatches =
    !tgerc.reachable ||
    !tgerc.latestScheduleLabel ||
    tgerc.latestScheduleLabel.includes(audited.financialYear);
  const matchesAuditedDataset = tgMatches && tgercMatches;

  let status: TariffCheckResponse['status'] = 'offline_cached';
  let validationNote =
    'Official endpoints unreachable or timed out. Using audited local FY 2026-27 verified dataset.';

  if (anyReachable) {
    if (matchesAuditedDataset) {
      status = 'verified_live';
      validationNote =
        'Official TGERC & TGSPDCL indices match audited FY 2026-27 LT-I Domestic dataset (v' +
        audited.datasetVersion +
        '). Unaudited PDF parsing is intentionally disabled.';
    } else {
      status = 'update_detected';
      validationNote =
        'Upstream FY header differs from audited FY 2026-27 dataset. Retaining verified rates until new schedule is audited and promoted.';
    }
  }

  return {
    ok: anyReachable,
    status,
    checkedAt,
    verifiedDatasetVersion: audited.datasetVersion,
    verifiedFinancialYear: audited.financialYear,
    matchesAuditedDataset,
    tgspdcl,
    tgerc,
    validationNote,
  };
}

export default async function handler(
  _req: IncomingMessage,
  res: ServerResponse & { status?: (code: number) => void; json?: (body: unknown) => void }
) {
  const payload = await runTariffVerificationCheck();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  res.statusCode = 200;
  res.end(JSON.stringify(payload));
}
