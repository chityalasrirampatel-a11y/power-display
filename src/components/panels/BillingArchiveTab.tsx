import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { BillingCycleArchiveRecord } from '../../types/meter';
import type { BillCalculationResult, ReconciledDailyAllocation } from '../../types/tariff';

interface BillingArchiveTabProps {
  bill: BillCalculationResult;
  projectedBill: BillCalculationResult;
  projectedUnits: number;
  cycleStartDateIst: string;
  cycleEndDateIst: string;
  remainingDays: number;
  elapsedDays: number;
  totalDays: number;
  sanctionedLoadKw: number;
  reconciliation: {
    allocations: ReconciledDailyAllocation[];
    totalUnreconciledInr: number;
    totalReconciledInr: number;
    totalRepricingDifferenceInr: number;
  };
  cycleHistory: BillingCycleArchiveRecord[];
}

export function BillingArchiveTab({
  bill,
  projectedBill,
  projectedUnits,
  cycleStartDateIst,
  cycleEndDateIst,
  remainingDays,
  elapsedDays,
  totalDays,
  sanctionedLoadKw,
  reconciliation,
  cycleHistory,
}: BillingArchiveTabProps) {
  const hasRepricingShift = Math.abs(reconciliation.totalRepricingDifferenceInr) >= 0.01;

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            ESTIMATE ONLY — Generated from simulated/virtual meter accumulation. Not an official
            TGSPDCL utility invoice.
          </span>
        </div>
        <span className="meter-digits font-bold">
          Day {elapsedDays}/{totalDays} · {remainingDays} days remaining
        </span>
      </div>

      {/* Two-Column Breakdown & Projection */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              Current Cycle Itemized Estimate ({cycleStartDateIst} → {cycleEndDateIst})
            </h4>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {bill.tierId}
            </span>
          </div>

          <div className="space-y-1.5 border-b border-slate-200 pb-3">
            {bill.slabBreakdown.map((slab) => (
              <div key={slab.label} className="flex items-center justify-between text-slate-700">
                <span>
                  {slab.label}{' '}
                  <span className="meter-digits text-slate-500">
                    ({slab.units.toFixed(3)} u × ₹{slab.ratePerUnit.toFixed(2)})
                  </span>
                </span>
                <span className="meter-digits font-semibold text-slate-900">
                  ₹{slab.amountInr.toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="flex justify-between text-slate-700">
              <span>Energy Charges Subtotal</span>
              <span className="meter-digits font-semibold text-slate-900">
                ₹{bill.energyChargesInr.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>
                Fixed Charges ({sanctionedLoadKw.toFixed(1)} kW × ₹{bill.fixedChargeRatePerKw}/kW)
              </span>
              <span className="meter-digits font-semibold text-slate-900">
                ₹{bill.fixedChargesInr.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Customer Charges (slab bracket)</span>
              <span className="meter-digits font-semibold text-slate-900">
                ₹{bill.customerChargesInr.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Electricity Duty (₹0.06/unit)</span>
              <span className="meter-digits font-semibold text-slate-900">
                ₹{bill.electricityDutyInr.toFixed(2)}
              </span>
            </div>
            {bill.fsaChargesInr > 0 && (
              <div className="flex justify-between text-slate-700">
                <span>FSA / FCA Surcharge</span>
                <span className="meter-digits font-semibold text-slate-900">
                  ₹{bill.fsaChargesInr.toFixed(2)}
                </span>
              </div>
            )}
            {bill.greenTariffChargesInr > 0 && (
              <div className="flex justify-between text-slate-700">
                <span>Green Energy Tariff (₹0.66/unit)</span>
                <span className="meter-digits font-semibold text-slate-900">
                  ₹{bill.greenTariffChargesInr.toFixed(2)}
                </span>
              </div>
            )}
            {bill.trueUpChargesInr > 0 && (
              <div className="flex justify-between text-slate-700">
                <span>FY 2022–24 True-Up Recovery</span>
                <span className="meter-digits font-semibold text-slate-900">
                  ₹{bill.trueUpChargesInr.toFixed(2)}
                </span>
              </div>
            )}
            {bill.gruhaJyothiApplied && (
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Gruha Jyothi Zero-Bill Subsidy (&le;200 u)</span>
                <span className="meter-digits">-₹{bill.subsidyAmountInr.toFixed(2)}</span>
              </div>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
              <span>Estimated Total Payable</span>
              <span className="meter-digits text-base text-emerald-700">
                ₹{bill.totalPayableInr.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h4 className="mb-3 text-sm font-bold text-slate-900">
              End-of-Cycle Projection &amp; Threshold Status
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Projected Cycle Units</div>
                <div className="meter-digits mt-1 text-xl font-bold text-slate-900">
                  {projectedUnits.toFixed(1)} <span className="text-xs font-medium">kWh</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Projected Final Bill</div>
                <div className="meter-digits mt-1 text-xl font-bold text-emerald-700">
                  ₹{projectedBill.totalPayableInr.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">Projected tier: {projectedBill.tierId}</div>
              </div>
            </div>

            {bill.nextThresholdUnits !== null && bill.unitsToNextThreshold !== null && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="font-semibold text-slate-800">
                  Next Tariff Boundary: {bill.nextThresholdUnits} kWh (
                  <span className="meter-digits text-amber-700">
                    {bill.unitsToNextThreshold.toFixed(3)} kWh away
                  </span>
                  )
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">{bill.nextThresholdLabel}</div>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-emerald-50/40 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Daily-to-Cycle Energy Reconciliation</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-600">
              {hasRepricingShift
                ? `Crossing a tariff threshold/rate adjustment shifted daily allocations by ₹${reconciliation.totalRepricingDifferenceInr.toFixed(2)}. Daily energy costs below are reconciled proportionally so their sum matches the cycle energy+duty charge (₹${reconciliation.totalReconciledInr.toFixed(2)}).`
                : `Daily energy+duty allocations match the authoritative cycle variable charge (₹${reconciliation.totalReconciledInr.toFixed(2)}) with zero discrepancy.`}
            </p>
          </div>
        </div>
      </div>

      {/* Daily IST Archive & Reconciled Cost Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-2.5 text-sm font-bold text-slate-900">
          Daily IST Consumption &amp; Reconciled Cost Ledger (Current Cycle)
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">IST Date</th>
                <th className="py-2 pr-3 text-right">Consumed (kWh)</th>
                <th className="py-2 pr-3 text-right">Initial Marginal (₹)</th>
                <th className="py-2 pr-3 text-right">Repricing Adj. (₹)</th>
                <th className="py-2 text-right">Reconciled Energy Cost (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reconciliation.allocations.map((row, idx) => (
                <tr key={row.dateIst} className="hover:bg-slate-50">
                  <td className="meter-digits py-2 pr-3 font-semibold text-slate-800">
                    {row.dateIst}
                    {idx === reconciliation.allocations.length - 1 && (
                      <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        LIVE TODAY
                      </span>
                    )}
                  </td>
                  <td className="meter-digits py-2 pr-3 text-right text-slate-900">
                    {row.kwh.toFixed(4)}
                  </td>
                  <td className="meter-digits py-2 pr-3 text-right text-slate-600">
                    ₹{row.marginalEnergyCostAtArchiveInr.toFixed(2)}
                  </td>
                  <td
                    className={`meter-digits py-2 pr-3 text-right font-semibold ${
                      Math.abs(row.repricingAdjustmentInr) >= 0.01
                        ? 'text-amber-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {row.repricingAdjustmentInr >= 0 ? '+' : ''}₹
                    {row.repricingAdjustmentInr.toFixed(2)}
                  </td>
                  <td className="meter-digits py-2 text-right font-bold text-slate-900">
                    ₹{row.reconciledEnergyCostInr.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Closed Billing Cycles Archive */}
      {cycleHistory.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-2.5 text-sm font-bold text-slate-900">
            Archived Billing Cycles ({cycleHistory.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Period (IST)</th>
                  <th className="py-2 pr-3">Tier</th>
                  <th className="py-2 pr-3 text-right">Units (kWh)</th>
                  <th className="py-2 pr-3 text-right">Energy (₹)</th>
                  <th className="py-2 pr-3 text-right">Fixed+Cust+Duty</th>
                  <th className="py-2 text-right">Est. Payable (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...cycleHistory].reverse().map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="meter-digits py-2 pr-3 font-semibold text-slate-800">
                      {c.startDateIst} → {c.endDateIst}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-emerald-700">{c.tierId}</td>
                    <td className="meter-digits py-2 pr-3 text-right">{c.totalKwh.toFixed(3)}</td>
                    <td className="meter-digits py-2 pr-3 text-right">
                      ₹{c.energyChargesInr.toFixed(2)}
                    </td>
                    <td className="meter-digits py-2 pr-3 text-right">
                      ₹{(c.fixedChargesInr + c.customerChargesInr + c.electricityDutyInr).toFixed(2)}
                    </td>
                    <td className="meter-digits py-2 text-right font-bold text-slate-900">
                      ₹{c.totalPayableInr.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
