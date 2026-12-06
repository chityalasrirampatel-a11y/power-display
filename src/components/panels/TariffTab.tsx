import { CheckCircle2, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import type { SimulationSettings } from '../../types/meter';
import type {
  ManualTariffOverrides,
  TariffDataset,
  TariffSourceStatus,
  TariffVerificationState,
} from '../../types/tariff';
import { OFFICIAL_TGSPDCL_DATASET, createDefaultManualOverrides } from '../../engines/tariffEngine';

interface TariffTabProps {
  dataset: TariffDataset;
  effectiveStatus: TariffSourceStatus;
  statusLabel: string;
  verification: TariffVerificationState;
  isVerifying: boolean;
  settings: SimulationSettings;
  onTriggerVerification: () => void;
  onUpdateSettings: (updater: (prev: SimulationSettings) => SimulationSettings) => void;
}

export function TariffTab({
  dataset,
  effectiveStatus,
  statusLabel,
  verification,
  isVerifying,
  settings,
  onTriggerVerification,
  onUpdateSettings,
}: TariffTabProps) {
  const manual = settings.manualOverrides;

  const updateManual = (patch: Partial<ManualTariffOverrides>) => {
    onUpdateSettings((prev) => ({
      ...prev,
      manualOverrides: { ...prev.manualOverrides, ...patch },
    }));
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Verification Status Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {effectiveStatus === 'verified_live' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600" />
            )}
            <h4 className="text-sm font-bold text-slate-900">{statusLabel}</h4>
            <span className="meter-digits rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              v{dataset.datasetVersion}
            </span>
          </div>
          <p className="text-slate-600">{verification.message}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
            <span>
              Effective: <strong>{dataset.effectiveFrom}</strong> to{' '}
              <strong>{dataset.effectiveTo}</strong>
            </span>
            <span>
              Last Verified:{' '}
              <strong>
                {verification.lastVerifiedAt
                  ? new Date(verification.lastVerifiedAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })
                  : 'Never'}
              </strong>
            </span>
            {verification.lastCheckedAt && (
              <span>
                Last Live Check:{' '}
                <strong>
                  {new Date(verification.lastCheckedAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </strong>
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isVerifying}
          onClick={onTriggerVerification}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
          <span>{isVerifying ? 'Checking Official Sources...' : 'Check Official Sources'}</span>
        </button>
      </div>

      {/* Official Source Links */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-2 text-sm font-bold text-slate-900">
          Verified Official Source Metadata ({dataset.utility.code} · {dataset.utility.category})
        </h4>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[
            {
              label: 'TGERC Retail Supply Tariff Schedule FY 2026-27 (PDF)',
              url: dataset.sourceMetadata.primaryScheduleUrl,
            },
            {
              label: 'TGSPDCL Schedule #69 PDF (RST. CSS FY 2026-27)',
              url: dataset.sourceMetadata.tgspdclSchedulePdfUrl,
            },
            {
              label: 'TGERC Tariff Schedule Index',
              url: dataset.sourceMetadata.tgercScheduleIndexUrl,
            },
            {
              label: 'TGERC Current Year Tariff Orders',
              url: dataset.sourceMetadata.tgercOrdersIndexUrl,
            },
          ].map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <span className="truncate">{src.label}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            </a>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Note: {dataset.sourceMetadata.tgspdclLegacyPdfNote}
        </p>
      </div>

      {/* Slab & Charge Tables */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-900">
            Active Energy &amp; Fixed Charge Tiers ({dataset.financialYear})
          </h4>
          <p className="mb-2.5 text-[11px] text-slate-600">{dataset.methodology.description}</p>
          <div className="space-y-3">
            {dataset.tiers.map((tier) => (
              <div key={tier.id} className="rounded-lg border border-slate-200 p-2.5">
                <div className="mb-1.5 font-bold text-slate-900">{tier.label}</div>
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <th className="py-1">Slab</th>
                      <th className="py-1 text-right">Energy (₹/u)</th>
                      <th className="py-1 text-right">Fixed (₹/kW/mo)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tier.slabs.map((s) => (
                      <tr key={s.label}>
                        <td className="py-1 text-slate-700">{s.label}</td>
                        <td className="meter-digits py-1 text-right font-semibold text-slate-900">
                          ₹{s.ratePerUnit.toFixed(2)}
                        </td>
                        <td className="meter-digits py-1 text-right text-slate-700">
                          ₹
                          {s.from >= (tier.highUsageFixedChargeThresholdUnits ?? 999999)
                            ? (tier.highUsageFixedChargePerKw ?? tier.fixedChargePerKw).toFixed(0)
                            : tier.fixedChargePerKw.toFixed(0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h4 className="mb-2 text-sm font-bold text-slate-900">
              Customer Charges &amp; Electricity Duty
            </h4>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                  <th className="py-1">Monthly Units Bracket</th>
                  <th className="py-1 text-right">Customer Charge (₹/mo)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.customerChargeBrackets.map((b) => (
                  <tr key={b.label}>
                    <td className="py-1 text-slate-700">{b.label}</td>
                    <td className="meter-digits py-1 text-right font-semibold text-slate-900">
                      ₹{b.chargeInr.toFixed(0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
              <strong>Electricity Duty:</strong> ₹
              {dataset.statutoryCharges.electricityDutyPerUnit.toFixed(2)}/kWh (
              {dataset.statutoryCharges.electricityDutyBasis})
            </div>
          </div>

          {/* Manual Tariff Configuration */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-900">
                <input
                  type="checkbox"
                  checked={manual.enabled}
                  onChange={(e) => updateManual({ enabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-amber-600"
                />
                <span>Manual Tariff Rate Override</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    manualOverrides: createDefaultManualOverrides(OFFICIAL_TGSPDCL_DATASET),
                  }))
                }
                className="cursor-pointer text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Reset to Official Rates
              </button>
            </div>

            <div
              className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${
                manual.enabled ? '' : 'pointer-events-none opacity-55'
              }`}
            >
              {(
                [
                  ['tierARate0To50', 'LT-I(A) 0-50'],
                  ['tierARate51To100', 'LT-I(A) 51-100'],
                  ['tierBRate0To100', 'LT-I(B)i 0-100'],
                  ['tierBRate101To200', 'LT-I(B)i 101-200'],
                  ['tierCRate0To200', 'LT-I(B)ii 0-200'],
                  ['tierCRate201To300', 'LT-I(B)ii 201-300'],
                  ['tierCRate301To400', 'LT-I(B)ii 301-400'],
                  ['tierCRate401To800', 'LT-I(B)ii 401-800'],
                  ['tierCRateAbove800', 'LT-I(B)ii >800'],
                  ['fixedChargePerKwUpTo800', 'Fixed <=800/kW'],
                  ['fixedChargePerKwAbove800', 'Fixed >800/kW'],
                  ['electricityDutyPerUnit', 'Duty (₹/u)'],
                ] as Array<[keyof ManualTariffOverrides, string]>
              ).map(([field, label]) => (
                <label key={field} className="block">
                  <span className="text-[10px] font-semibold text-slate-600">{label}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={Number(manual[field])}
                    onChange={(e) => updateManual({ [field]: Number(e.target.value) || 0 })}
                    className="meter-digits mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
