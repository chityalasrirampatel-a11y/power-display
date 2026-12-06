import { FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import {
  downloadCsvReport,
  downloadPdfReport,
  type ExportReportContext,
} from '../../engines/exportEngine';
import { formatIstClock } from '../../engines/timeEngine';

interface ReportsTabProps {
  context: ExportReportContext;
}

export function ReportsTab({ context }: ReportsTabProps) {
  const { state, bill, projectedBill, dataset, tariffStatusLabel } = context;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Consumption &amp; Estimated Billing Reports (PDF / CSV)
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Exports full billing period, utility provider, consumed units, slab-wise tariff
              breakdown, appliance totals, statutory charges, estimated payable total, and
              generation date. All exports are explicitly marked as estimates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadCsvReport(context)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void downloadPdfReport(context);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <FileDown className="h-4 w-4" />
              <span>Export PDF Report</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview of Report Contents */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-2">
          <FileText className="h-4 w-4 text-emerald-600" />
          <h4 className="text-sm font-bold text-slate-900">Report Payload Preview</h4>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Provider</div>
            <div className="mt-0.5 font-bold text-slate-900">
              {dataset.utility.code} · {dataset.utility.category}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Billing Period</div>
            <div className="meter-digits mt-0.5 font-bold text-slate-900">
              {state.settings.billingCycleStartDateIst} → {state.settings.billingCycleEndDateIst}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Cycle Units</div>
            <div className="meter-digits mt-0.5 font-bold text-slate-900">
              {bill.units.toFixed(3)} kWh
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Est. Payable / Projected
            </div>
            <div className="meter-digits mt-0.5 font-bold text-emerald-700">
              ₹{bill.totalPayableInr.toFixed(2)} / ₹{projectedBill.totalPayableInr.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="mt-3 text-[11px] text-slate-600">
          Tariff Dataset: <strong>{dataset.financialYear}</strong> (v{dataset.datasetVersion},{' '}
          {tariffStatusLabel}) · Generated: <strong>{formatIstClock(Date.now()).full}</strong>
        </div>
      </div>
    </div>
  );
}
