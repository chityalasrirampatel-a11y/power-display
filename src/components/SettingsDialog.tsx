import { X } from 'lucide-react';
import type { SimulationSettings } from '../types/meter';

interface SettingsDialogProps {
  open: boolean;
  settings: SimulationSettings;
  onClose: () => void;
  onUpdateSettings: (updater: (prev: SimulationSettings) => SimulationSettings) => void;
}

export function SettingsDialog({
  open,
  settings,
  onClose,
  onUpdateSettings,
}: SettingsDialogProps) {
  if (!open) return null;

  const updateBilling = (patch: Partial<SimulationSettings['billingOptions']>) => {
    onUpdateSettings((prev) => ({
      ...prev,
      billingOptions: { ...prev.billingOptions, ...patch },
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-pine-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-dialog-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 id="settings-dialog-title" className="text-xl font-bold text-slate-900">
              Meter, Billing Cycle &amp; Tariff Options
            </h3>
            <p className="text-[15px] text-slate-500">
              Changes apply to the active simulation mode immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="slim-scroll space-y-5 overflow-y-auto p-5 text-[15px]">
          {/* Connection & Billing Cycle Dates */}
          <div>
            <h4 className="mb-2 text-[15px] font-bold text-slate-600">
              Connection &amp; Billing Cycle (IST)
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="font-semibold text-slate-700">Sanctioned Load (kW)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="20"
                  value={settings.billingOptions.sanctionedLoadKw}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0.5) updateBilling({ sanctionedLoadKw: v });
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Cycle Start Date (IST)</span>
                <input
                  type="date"
                  value={settings.billingCycleStartDateIst}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      onUpdateSettings((prev) => ({
                        ...prev,
                        billingCycleStartDateIst: val,
                      }));
                    }
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Cycle End Date (IST)</span>
                <input
                  type="date"
                  value={settings.billingCycleEndDateIst}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      onUpdateSettings((prev) => ({
                        ...prev,
                        billingCycleEndDateIst: val,
                      }));
                    }
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                />
              </label>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-semibold text-slate-700">
                  Cycle Anchor Day (1–28, for auto-rollover)
                </span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={settings.billingCycleStartDay}
                  onChange={(e) => {
                    const day = Math.max(1, Math.min(28, Math.round(Number(e.target.value) || 1)));
                    onUpdateSettings((prev) => ({ ...prev, billingCycleStartDay: day }));
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">
                  Initial Cumulative Meter Reading (kWh)
                </span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={settings.initialMeterReadingKwh}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value) || 0);
                    onUpdateSettings((prev) => ({ ...prev, initialMeterReadingKwh: v }));
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                />
              </label>
            </div>
          </div>

          {/* Subsidies & Statutory Add-ons */}
          <div>
            <h4 className="mb-2 text-[15px] font-bold text-slate-600">
              Subsidies, Optional Tariffs &amp; Surcharges
            </h4>
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={settings.billingOptions.gruhaJyothiEligible}
                  onChange={(e) => updateBilling({ gruhaJyothiEligible: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Confirmed Gruha Jyothi Scheme Eligibility (&le; 200 units/month zero bill)
                  </div>
                  <div className="text-sm text-slate-500">
                    Per TGERC O.P. No. 6 of 2024: requires valid White Ration / Food Security Card +
                    Aadhaar + Praja Palana linkage. Automatically reverts to normal tariff if cycle
                    exceeds 200 kWh.
                  </div>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={settings.billingOptions.greenTariffOptIn}
                  onChange={(e) => updateBilling({ greenTariffOptIn: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Opt-in Green Energy Tariff (+₹0.66 / kWh)
                  </div>
                  <div className="text-sm text-slate-500">
                    Section 16 of TGERC FY 2026–27 Schedule: optional ₹0.66/unit surcharge for 100%
                    renewable energy sourcing.
                  </div>
                </div>
              </label>

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <label className="block">
                  <span className="font-semibold text-slate-700">
                    FSA / FCA Surcharge (₹/unit, Reg. 2/2023)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={settings.billingOptions.fsaPerUnit}
                    onChange={(e) =>
                      updateBilling({ fsaPerUnit: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="meter-digits mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-lg font-semibold text-slate-900"
                  />
                </label>

                <div className="rounded-lg border border-slate-200 bg-white p-2">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={settings.billingOptions.includeTrueUpRecovery}
                      onChange={(e) =>
                        updateBilling({ includeTrueUpRecovery: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded accent-emerald-600"
                    />
                    <span>Include FY 22-24 True-Up Recovery</span>
                  </label>
                  <p className="mt-1 text-sm text-slate-500">
                    TGERC Order 05.10.2026: ₹0.30/u (mo 1) / ₹0.50/u on 1/12th FY22-24 usage.
                  </p>
                  {settings.billingOptions.includeTrueUpRecovery && (
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={settings.billingOptions.trueUpMonthlyHistoricalKwh}
                        onChange={(e) =>
                          updateBilling({
                            trueUpMonthlyHistoricalKwh: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="meter-digits rounded border border-slate-300 px-1.5 py-1 text-[15px]"
                        title="Historical monthly kWh quantum"
                      />
                      <input
                        type="number"
                        step="0.05"
                        min={0}
                        value={settings.billingOptions.trueUpRatePerUnit}
                        onChange={(e) =>
                          updateBilling({
                            trueUpRatePerUnit: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="meter-digits rounded border border-slate-300 px-1.5 py-1 text-[15px]"
                        title="True-up rate per unit (INR)"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Tariff Mode Selection */}
          <div>
            <h4 className="mb-2 text-[15px] font-bold text-slate-600">
              Tariff Dataset Mode
            </h4>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3">
              <input
                type="checkbox"
                checked={settings.useIllustrativeFallback}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    useIllustrativeFallback: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded accent-amber-600"
              />
              <div>
                <div className="font-semibold text-slate-900">
                  Simulate Illustrative Fallback Tariff (Demo Fallback Only)
                </div>
                <div className="text-sm text-slate-500">
                  Explicitly switches to non-official sample rates labeled &ldquo;Illustrative
                  Fallback&rdquo; to demonstrate fallback labeling when no verified dataset is used.
                </div>
              </div>
            </label>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-pine-900 px-4 py-1.5 text-[15px] font-semibold text-white hover:bg-pine-950"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
