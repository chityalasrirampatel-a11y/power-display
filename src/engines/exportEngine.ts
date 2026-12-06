import type { Appliance, SimulationState } from '../types/meter';
import type { BillCalculationResult, TariffDataset } from '../types/tariff';
import { formatDurationHms, formatIstClock } from './timeEngine';

export interface ExportReportContext {
  state: SimulationState;
  bill: BillCalculationResult;
  projectedBill: BillCalculationResult;
  dataset: TariffDataset;
  tariffStatusLabel: string;
}

function escapeCsv(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsvReportContent(ctx: ExportReportContext): string {
  const { state, bill, projectedBill, dataset, tariffStatusLabel } = ctx;
  const generatedIst = formatIstClock(Date.now()).full;
  const simIst = formatIstClock(state.simTimeMs).full;
  const rows: (string | number)[][] = [
    ['SMART ELECTRICITY METER - ESTIMATED CONSUMPTION & BILLING REPORT'],
    ['Disclaimer', 'ESTIMATE ONLY - Virtual simulation / non-invoice estimate. Not an official utility bill.'],
    ['Generated At', generatedIst],
    ['Simulation Mode', state.mode === 'demo' ? `Accelerated Demo (${state.speedMultiplier}x)` : 'Real-Time Virtual Meter'],
    ['Simulation Clock', simIst],
    ['Provider', `${dataset.utility.code} (${dataset.utility.name})`],
    ['Category', dataset.utility.category],
    ['Tariff Dataset', `${dataset.financialYear} (v${dataset.datasetVersion}) - ${tariffStatusLabel}`],
    ['Billing Period (IST)', `${state.settings.billingCycleStartDateIst} to ${state.settings.billingCycleEndDateIst}`],
    ['Sanctioned Load (kW)', state.settings.billingOptions.sanctionedLoadKw.toFixed(2)],
    [],
    ['BILLING CYCLE SUMMARY'],
    ['Today Consumed Units (kWh)', state.todayKwh.toFixed(4)],
    ['Cycle Consumed Units (kWh)', bill.units.toFixed(4)],
    ['Cumulative Meter Reading (kWh)', (state.settings.initialMeterReadingKwh + state.lifetimeKwh).toFixed(4)],
    ['Applicable Tariff Tier', bill.tierLabel],
    ['Energy Charges (INR)', bill.energyChargesInr.toFixed(2)],
    ['Fixed Charges (INR)', bill.fixedChargesInr.toFixed(2)],
    ['Customer Charges (INR)', bill.customerChargesInr.toFixed(2)],
    ['Electricity Duty (INR)', bill.electricityDutyInr.toFixed(2)],
    ['FSA / FCA Charges (INR)', bill.fsaChargesInr.toFixed(2)],
    ['Green Tariff Charges (INR)', bill.greenTariffChargesInr.toFixed(2)],
    ['True-Up Recovery (INR)', bill.trueUpChargesInr.toFixed(2)],
    ['Gruha Jyothi Subsidy (INR)', bill.subsidyAmountInr.toFixed(2)],
    ['Estimated Payable Total (INR)', bill.totalPayableInr.toFixed(2)],
    ['Projected End-of-Cycle Bill (INR)', projectedBill.totalPayableInr.toFixed(2)],
    [],
    ['SLAB BREAKDOWN'],
    ['Slab', 'Units (kWh)', 'Rate (INR/Unit)', 'Amount (INR)'],
    ...bill.slabBreakdown.map((s) => [s.label, s.units.toFixed(4), s.ratePerUnit.toFixed(2), s.amountInr.toFixed(2)]),
    [],
    ['APPLIANCE CONSUMPTION (CURRENT CYCLE & TODAY)'],
    ['Appliance', 'Power (W)', 'State', 'Today Runtime', 'Today (kWh)', 'Cycle (kWh)', 'Est Cycle Energy Cost (INR)'],
    ...state.appliances.map((app: Appliance) => [
      app.name,
      app.watts,
      app.isOn ? 'ON' : 'OFF',
      formatDurationHms(app.todayRuntimeMs),
      app.todayKwh.toFixed(4),
      app.cycleKwh.toFixed(4),
      (app.cycleKwh * bill.effectiveAverageRateInr).toFixed(2),
    ]),
  ];

  return rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n');
}

export function downloadCsvReport(ctx: ExportReportContext): void {
  const csv = buildCsvReportContent(ctx);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TGSPDCL-SmartMeter-Estimate-${ctx.state.currentDateIst}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadPdfReport(ctx: ExportReportContext): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { state, bill, projectedBill, dataset, tariffStatusLabel } = ctx;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const generatedIst = formatIstClock(Date.now()).full;
  let y = 44;
  const left = 42;
  const right = 553;

  const line = (text: string, size = 10, bold = false, color: [number, number, number] = [15, 23, 42]) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(text, left, y);
    y += size + 6;
  };

  const kvRow = (label: string, val: string, bold = false) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(label, left, y);
    doc.text(val, right, y, { align: 'right' });
    y += 15;
  };

  line('SMART ELECTRICITY METER — CONSUMPTION & BILLING ESTIMATE', 14, true, [5, 150, 105]);
  line('NON-INVOICE ESTIMATE: Virtual simulation / real-time estimate, not an official utility bill.', 9, true, [180, 83, 9]);
  y += 4;

  kvRow('Utility & Category', `${dataset.utility.code} · ${dataset.utility.category}`);
  kvRow('Tariff Schedule', `${dataset.financialYear} (v${dataset.datasetVersion}) · ${tariffStatusLabel}`);
  kvRow('Billing Period (IST)', `${state.settings.billingCycleStartDateIst} to ${state.settings.billingCycleEndDateIst}`);
  kvRow('Generated On', generatedIst);
  kvRow('Simulation Mode', state.mode === 'demo' ? `Accelerated Demo (${state.speedMultiplier}x)` : 'Real-Time Virtual Meter');
  kvRow('Sanctioned Load', `${state.settings.billingOptions.sanctionedLoadKw.toFixed(2)} kW`);

  y += 6;
  doc.setDrawColor(203, 213, 225);
  doc.line(left, y, right, y);
  y += 14;

  line('BILLING CYCLE BREAKDOWN', 11, true, [15, 23, 42]);
  kvRow('Today Consumed Units', `${state.todayKwh.toFixed(3)} kWh`);
  kvRow('Billing Cycle Units', `${bill.units.toFixed(3)} kWh`);
  kvRow('Cumulative Meter Reading', `${(state.settings.initialMeterReadingKwh + state.lifetimeKwh).toFixed(3)} kWh`);
  kvRow('Applicable Tier', bill.tierLabel);
  kvRow('Energy Charges', `INR ${bill.energyChargesInr.toFixed(2)}`);
  kvRow(`Fixed Charges (INR ${bill.fixedChargeRatePerKw}/kW)`, `INR ${bill.fixedChargesInr.toFixed(2)}`);
  kvRow('Customer Charges', `INR ${bill.customerChargesInr.toFixed(2)}`);
  kvRow('Electricity Duty (INR 0.06/u)', `INR ${bill.electricityDutyInr.toFixed(2)}`);
  kvRow('Other Charges (FSA / Green / True-Up)', `INR ${(bill.fsaChargesInr + bill.greenTariffChargesInr + bill.trueUpChargesInr).toFixed(2)}`);
  kvRow('Gruha Jyothi Subsidy', `- INR ${bill.subsidyAmountInr.toFixed(2)}`);
  kvRow('ESTIMATED TOTAL PAYABLE', `INR ${bill.totalPayableInr.toFixed(2)}`, true);
  kvRow('Projected Final Cycle Bill', `INR ${projectedBill.totalPayableInr.toFixed(2)}`);

  y += 8;
  doc.line(left, y, right, y);
  y += 14;

  line('TARIFF SLAB ALLOCATION', 11, true, [15, 23, 42]);
  for (const s of bill.slabBreakdown) {
    kvRow(`${s.label} (${s.units.toFixed(3)} u @ INR ${s.ratePerUnit.toFixed(2)}/u)`, `INR ${s.amountInr.toFixed(2)}`);
  }

  y += 8;
  doc.line(left, y, right, y);
  y += 14;

  line('APPLIANCE CONSUMPTION SUMMARY', 11, true, [15, 23, 42]);
  for (const app of state.appliances) {
    kvRow(
      `${app.name} (${app.watts} W, ${app.isOn ? 'ON' : 'OFF'})`,
      `Today ${app.todayKwh.toFixed(3)} kWh | Cycle ${app.cycleKwh.toFixed(3)} kWh`
    );
  }

  doc.save(`TGSPDCL-SmartMeter-Estimate-${state.currentDateIst}.pdf`);
}
