import { useState } from 'react';
import {
  AirVent,
  Cpu,
  Droplets,
  Flame,
  Laptop,
  Lightbulb,
  PlugZap,
  Plus,
  Power,
  Refrigerator,
  Trash2,
  Tv,
  WashingMachine,
  Wind,
} from 'lucide-react';
import type { Appliance, ApplianceCategory } from '../types/meter';
import { formatDurationHms } from '../engines/timeEngine';

interface ApplianceGridProps {
  appliances: Appliance[];
  marginalRatePerUnitInr: number;
  disabled: boolean;
  onToggle: (id: string) => void;
  onUpdateWatts: (id: string, watts: number) => void;
  onAddCustom: (name: string, watts: number, category: ApplianceCategory) => void;
  onRemoveCustom: (id: string) => void;
  onSetAll: (turnOn: boolean) => void;
}

function getApplianceIcon(name: string, category: ApplianceCategory) {
  const lower = name.toLowerCase();
  if (lower.includes('fan')) return Wind;
  if (lower.includes('ac') || lower.includes('air conditioner')) return AirVent;
  if (lower.includes('tv') || lower.includes('television')) return Tv;
  if (lower.includes('fridge') || lower.includes('refrigerator')) return Refrigerator;
  if (lower.includes('laptop')) return Laptop;
  if (lower.includes('washing')) return WashingMachine;
  if (lower.includes('heater')) return Flame;
  if (lower.includes('motor')) return Droplets;
  if (lower.includes('led') || lower.includes('light')) return Lightbulb;
  if (category === 'computing') return Cpu;
  return PlugZap;
}

export function ApplianceGrid({
  appliances,
  marginalRatePerUnitInr,
  disabled,
  onToggle,
  onUpdateWatts,
  onAddCustom,
  onRemoveCustom,
  onSetAll,
}: ApplianceGridProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customWatts, setCustomWatts] = useState('120');

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const wattsNum = Number(customWatts);
    if (!customName.trim() || !Number.isFinite(wattsNum) || wattsNum <= 0) return;
    onAddCustom(customName.trim(), wattsNum, 'custom');
    setCustomName('');
    setCustomWatts('120');
    setShowAddForm(false);
  };

  return (
    <section
      className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
      aria-label="Virtual Household Appliances"
    >
      {/* Toolbar */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Household Appliances ({appliances.length})
          </h2>
          <span className="hidden text-xs text-slate-500 sm:inline">
            Toggle switches or edit wattage (W) for instant load &amp; cost updates
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSetAll(false)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Power className="h-3 w-3" />
            All Off
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3 w-3" />
            Add Custom
          </button>
        </div>
      </div>

      {/* Inline Custom Appliance Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-2"
        >
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Appliance name (e.g. Microwave)"
            maxLength={36}
            className="min-w-[160px] flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
            required
          />
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={25000}
              value={customWatts}
              onChange={(e) => setCustomWatts(e.target.value)}
              className="meter-digits w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
              aria-label="Custom appliance wattage"
              required
            />
            <span className="text-xs font-semibold text-slate-600">W</span>
          </div>
          <button
            type="submit"
            className="cursor-pointer rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Add &amp; Turn On
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm(false)}
            className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Appliance Grid */}
      <div className="slim-scroll grid flex-1 grid-cols-1 gap-2 overflow-y-auto pr-0.5 md:grid-cols-2">
        {appliances.map((app) => {
          const Icon = getApplianceIcon(app.name, app.category);
          const estTodayCost = app.todayKwh * marginalRatePerUnitInr;

          return (
            <div
              key={app.id}
              data-testid={`appliance-card-${app.id}`}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                app.isOn
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              {/* Left: Switch + Icon + Name */}
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={app.isOn}
                  aria-label={`Toggle ${app.name}`}
                  disabled={disabled}
                  onClick={() => onToggle(app.id)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                    app.isOn ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      app.isOn ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>

                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                    app.isOn
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200/80 text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-semibold text-slate-900 sm:text-[13px]">
                      {app.name}
                    </span>
                    {!app.isDefault && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemoveCustom(app.id)}
                        className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove custom appliance"
                        aria-label={`Remove ${app.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="meter-digits text-[11px] text-slate-500">
                    Run: {formatDurationHms(app.todayRuntimeMs)}
                  </div>
                </div>
              </div>

              {/* Right: Editable Watts + Today kWh + Est Cost */}
              <div className="flex shrink-0 items-center gap-2.5">
                <label className="flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5">
                  <input
                    type="number"
                    min={1}
                    max={25000}
                    disabled={disabled}
                    value={app.watts}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        onUpdateWatts(app.id, val);
                      }
                    }}
                    aria-label={`${app.name} wattage in Watts`}
                    className="meter-digits w-12 bg-transparent text-right text-xs font-semibold text-slate-900 focus:outline-none"
                  />
                  <span className="text-[10px] font-bold text-slate-500">W</span>
                </label>

                <div className="min-w-[82px] text-right leading-tight">
                  <div className="meter-digits text-xs font-semibold text-slate-900">
                    {app.todayKwh.toFixed(3)} <span className="text-[10px] text-slate-500">kWh</span>
                  </div>
                  <div className="meter-digits text-[11px] font-semibold text-emerald-700">
                    ₹{estTodayCost.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
