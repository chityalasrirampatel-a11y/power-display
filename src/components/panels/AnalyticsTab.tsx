import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Lightbulb, TrendingUp } from 'lucide-react';
import type { Appliance, BillingCycleArchiveRecord, DailyArchiveRecord } from '../../types/meter';
import type { ApplianceEnergyInsight } from '../../engines/budgetEngine';
import type { BillCalculationResult } from '../../types/tariff';

type TimeGranularity = 'hourly' | 'daily' | 'weekly' | 'monthly';

interface AnalyticsTabProps {
  todayHourlyKwh: number[];
  todayKwh: number;
  currentDateIst: string;
  dailyHistory: DailyArchiveRecord[];
  cycleHistory: BillingCycleArchiveRecord[];
  appliances: Appliance[];
  bill: BillCalculationResult;
  insights: ApplianceEnergyInsight;
}

export function AnalyticsTab({
  todayHourlyKwh,
  todayKwh,
  currentDateIst,
  dailyHistory,
  cycleHistory,
  appliances,
  bill,
  insights,
}: AnalyticsTabProps) {
  const [granularity, setGranularity] = useState<TimeGranularity>('hourly');

  const timeSeriesData = useMemo(() => {
    if (granularity === 'hourly') {
      return todayHourlyKwh.map((kwh, hr) => ({
        label: `${String(hr).padStart(2, '0')}:00`,
        kwh: Number(kwh.toFixed(4)),
        cost: Number((kwh * bill.marginalRatePerUnitInr).toFixed(2)),
      }));
    }

    const allDays: Array<{ dateIst: string; totalKwh: number; cost: number }> = [
      ...dailyHistory.map((d) => ({
        dateIst: d.dateIst,
        totalKwh: d.totalKwh,
        cost: d.marginalEnergyCostInr,
      })),
      {
        dateIst: currentDateIst,
        totalKwh: todayKwh,
        cost: todayKwh * bill.marginalRatePerUnitInr,
      },
    ];

    if (granularity === 'daily') {
      return allDays.slice(-14).map((d) => ({
        label: d.dateIst.slice(5),
        kwh: Number(d.totalKwh.toFixed(3)),
        cost: Number(d.cost.toFixed(2)),
      }));
    }

    if (granularity === 'weekly') {
      const weeks = new Map<string, { kwh: number; cost: number }>();
      for (let i = 0; i < allDays.length; i++) {
        const weekIdx = Math.floor(i / 7) + 1;
        const key = `Wk ${weekIdx}`;
        const prev = weeks.get(key) ?? { kwh: 0, cost: 0 };
        prev.kwh += allDays[i].totalKwh;
        prev.cost += allDays[i].cost;
        weeks.set(key, prev);
      }
      return Array.from(weeks.entries()).map(([label, v]) => ({
        label,
        kwh: Number(v.kwh.toFixed(3)),
        cost: Number(v.cost.toFixed(2)),
      }));
    }

    // Monthly: archived cycles + current live month
    const monthly = cycleHistory.map((c) => ({
      label: c.startDateIst.slice(0, 7),
      kwh: Number(c.totalKwh.toFixed(2)),
      cost: Number(c.totalPayableInr.toFixed(2)),
    }));
    monthly.push({
      label: `${currentDateIst.slice(0, 7)} (Cur)`,
      kwh: Number(bill.units.toFixed(2)),
      cost: Number(bill.totalPayableInr.toFixed(2)),
    });
    return monthly;
  }, [
    granularity,
    todayHourlyKwh,
    dailyHistory,
    currentDateIst,
    todayKwh,
    cycleHistory,
    bill,
  ]);

  const applianceChartData = useMemo(
    () =>
      [...appliances]
        .sort((a, b) => b.cycleKwh - a.cycleKwh)
        .map((a) => ({
          name: a.name,
          kwh: Number(a.cycleKwh.toFixed(3)),
          cost: Number((a.cycleKwh * bill.effectiveAverageRateInr).toFixed(2)),
        })),
    [appliances, bill.effectiveAverageRateInr]
  );

  return (
    <div className="space-y-4 text-[15px]">
      {/* Granularity Selector + Time-Series Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-lg font-bold text-slate-900">Consumption Profile (kWh)</h4>
            <p className="text-sm text-slate-500">
              Driven directly by live simulated/archived meter history in IST.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {(['hourly', 'daily', 'weekly', 'monthly'] as TimeGranularity[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[15px] font-semibold capitalize transition ${
                  granularity === g
                    ? 'bg-pine-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeSeriesData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DBE4DD" />
              <XAxis dataKey="label" tick={{ fontSize: 13, fill: '#4A5D52' }} />
              <YAxis tick={{ fontSize: 13, fill: '#4A5D52' }} />
              <Tooltip
                formatter={(value, name) =>
                  name === 'cost' ? [`₹${Number(value).toFixed(2)}`, 'Est. Cost'] : [`${Number(value).toFixed(3)} kWh`, 'Units']
                }
              />
              <Bar dataKey="kwh" fill="#059669" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Appliance Breakdown + Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            <h4 className="text-lg font-bold text-slate-900">
              Appliance-Wise Cycle Consumption (kWh) &amp; Cost
            </h4>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={applianceChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 30, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#DBE4DD" />
                <XAxis type="number" tick={{ fontSize: 13, fill: '#4A5D52' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  interval={0}
                  tick={{ fontSize: 13, fill: '#0F3527' }}
                />
                <Tooltip
                  formatter={(val, name) =>
                    name === 'cost'
                      ? [`₹${Number(val).toFixed(2)}`, 'Est. Cost']
                      : [`${Number(val).toFixed(3)} kWh`, 'Cycle Units']
                  }
                />
                <Bar dataKey="kwh" fill="#0f3527" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4">
          <div className="mb-2.5 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-emerald-700" />
            <h4 className="text-lg font-bold text-slate-900">Energy Saving Suggestions</h4>
          </div>
          {insights.highestAppliance ? (
            <div className="mb-3 rounded-lg border border-emerald-200 bg-white p-2.5">
              <div className="text-sm font-semibold text-slate-500">
                Highest Consumer (Cycle)
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {insights.highestAppliance.name}
              </div>
              <div className="meter-digits text-[15px] font-semibold text-emerald-700">
                {insights.highestAppliance.cycleKwh.toFixed(3)} kWh (
                {insights.topSharePercent.toFixed(0)}% share)
              </div>
            </div>
          ) : (
            <div className="mb-3 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600">
              No cycle consumption recorded yet.
            </div>
          )}

          <ul className="space-y-2 text-[15px] leading-relaxed text-slate-700">
            {insights.suggestions.map((tip, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-pine-900" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
