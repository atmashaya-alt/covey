import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const fmt = (n: number) => 'R ' + Math.round(n).toLocaleString('en-ZA');

function calcMastersFee(estate: number): number {
  if (estate <= 250_000) return 600;
  if (estate <= 500_000) return 1_000;
  if (estate <= 750_000) return 1_500;
  if (estate <= 1_000_000) return 2_000;
  const chunks = Math.ceil((estate - 1_000_000) / 100_000);
  return Math.min(7_000, 2_000 + chunks * 600);
}

function calcConveyancing(propValue: number): number {
  if (propValue <= 100_000) return 4_000;
  if (propValue <= 250_000) return 6_000;
  if (propValue <= 500_000) return 9_000;
  if (propValue <= 1_000_000) return 14_000;
  if (propValue <= 2_000_000) return 22_000;
  if (propValue <= 5_000_000) return 35_000;
  return 55_000;
}

interface Results {
  executorFee: number;
  estateDuty: number;
  mastersFee: number;
  advertising: number;
  conveyancing: number;
  total: number;
  net: number;
  liquidityRisk: boolean;
}

export default function EstateCosts() {
  const { saId } = useCurrentClient();
  const [estate, setEstate] = useState('');
  const [spouse, setSpouse] = useState(false);
  const [hasProperty, setHasProperty] = useState(false);
  const [property, setProperty] = useState('');
  const [results, setResults] = useState<Results | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  function calculate() {
    const e = parseFloat(estate) || 0;
    if (!e) return;
    const p = hasProperty ? (parseFloat(property) || 0) : 0;

    const executorFee = e * 0.035 * 1.15;
    const abatement = spouse ? 7_000_000 : 3_500_000;
    const dutiable = Math.max(0, e - abatement);
    let estateDuty = 0;
    if (dutiable > 0) {
      const at20 = Math.min(dutiable, 30_000_000 - abatement);
      estateDuty = at20 * 0.20 + Math.max(0, dutiable - at20) * 0.25;
    }
    const mastersFee = calcMastersFee(e);
    const advertising = 1_500;
    const conveyancing = p > 0 ? calcConveyancing(p) : 0;
    const total = executorFee + estateDuty + mastersFee + advertising + conveyancing;
    const net = Math.max(0, e - total);

    setResults({
      executorFee, estateDuty, mastersFee, advertising,
      conveyancing, total, net,
      liquidityRisk: total > e * 0.15,
    });
  }

  async function saveToSupabase() {
    if (!results) return;
    setSaving(true);
    await supabase.from('estate_calculator_submissions').insert({
      gross_estate: parseFloat(estate) || 0,
      has_surviving_spouse: spouse,
      property_value: hasProperty ? (parseFloat(property) || 0) : 0,
      executor_fee: results.executorFee,
      estate_duty: results.estateDuty,
      masters_fee: results.mastersFee,
      advertising_cost: results.advertising,
      conveyancing_cost: results.conveyancing,
      total_cost: results.total,
      net_to_beneficiaries: results.net,
      sa_id_number: saId,
      source: 'client_portal',
    });
    setSaved(true);
    setSaving(false);
  }

  const lineItems = results ? [
    { label: "Executor's fees (3.5% + VAT)", value: results.executorFee, color: '#059669' },
    { label: 'Estate duty', value: results.estateDuty, color: '#D97706' },
    { label: "Master's fees", value: results.mastersFee, color: '#059669' },
    { label: 'Advertising costs', value: results.advertising, color: '#059669' },
    ...(results.conveyancing > 0 ? [{ label: 'Conveyancing fees', value: results.conveyancing, color: '#059669' }] : []),
  ] : [];

  return (
    <div className="px-4 py-6 max-w-xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight mb-1" style={{ color: 'var(--deep)' }}>
          Estate Costs Calculator
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>
          Estimate what your estate will cost to wind up — and what your beneficiaries will actually receive.
        </p>
      </div>

      {/* Input card */}
      <div className="rounded-2xl overflow-hidden mb-4"
        style={{ border: '1.5px solid rgba(5,150,105,0.25)', background: 'rgba(5,150,105,0.04)' }}>
        <div className="px-4 py-4 space-y-4">

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--deep)' }}>
              Total gross estate value (ZAR)
            </label>
            <input
              type="number"
              className="w-full px-3 py-2.5 text-sm rounded-xl"
              style={{ border: '1.5px solid rgba(5,150,105,0.2)', background: 'rgba(255,255,255,0.85)', color: 'var(--deep)', outline: 'none' }}
              placeholder="e.g. 5000000"
              value={estate}
              onChange={e => { setEstate(e.target.value); setResults(null); setSaved(false); }}
            />
            <p className="mt-1 text-[10px]" style={{ color: 'var(--text-2)' }}>
              Include property, investments, retirement funds, bank accounts, vehicles
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => { setSpouse(!spouse); setResults(null); setSaved(false); }}
              className={`w-10 h-5 rounded-full transition-all relative ${spouse ? 'bg-emerald-600' : 'bg-gray-200'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${spouse ? 'left-5' : 'left-0.5'}`} />
            </button>
            <span className="text-sm font-medium" style={{ color: 'var(--deep)' }}>
              Surviving spouse inherits
            </span>
          </div>
          <p className="-mt-2 text-[10px]" style={{ color: 'var(--text-2)' }}>
            Doubles the estate duty abatement to R7m (Section 4A portability)
          </p>

          <div className="flex items-center gap-3">
            <button
              onClick={() => { setHasProperty(!hasProperty); setProperty(''); setResults(null); setSaved(false); }}
              className={`w-10 h-5 rounded-full transition-all relative ${hasProperty ? 'bg-emerald-600' : 'bg-gray-200'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${hasProperty ? 'left-5' : 'left-0.5'}`} />
            </button>
            <span className="text-sm font-medium" style={{ color: 'var(--deep)' }}>
              Estate includes immovable property
            </span>
          </div>

          {hasProperty && (
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--deep)' }}>
                Property value (ZAR)
              </label>
              <input
                type="number"
                className="w-full px-3 py-2.5 text-sm rounded-xl"
                style={{ border: '1.5px solid rgba(5,150,105,0.2)', background: 'rgba(255,255,255,0.85)', color: 'var(--deep)', outline: 'none' }}
                placeholder="e.g. 2500000"
                value={property}
                onChange={e => { setProperty(e.target.value); setResults(null); setSaved(false); }}
              />
            </div>
          )}

          <button
            onClick={calculate}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white"
            style={{ background: '#059669' }}
          >
            Calculate estate costs
          </button>
        </div>
      </div>

      {/* Results */}
      {results && (
        <div className="rounded-2xl overflow-hidden"
          style={{ border: '1.5px solid rgba(5,150,105,0.3)', background: 'rgba(5,150,105,0.06)' }}>
          <div className="px-4 pt-4 pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'rgba(5,150,105,0.6)' }}>
              Total estate costs
            </p>
            <p className="text-3xl font-bold" style={{ color: '#DC2626' }}>
              {fmt(results.total)}
            </p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
              {(results.total / (parseFloat(estate) || 1) * 100).toFixed(1)}% of your gross estate
            </p>
          </div>

          <div className="px-4 py-3 space-y-2.5 border-t" style={{ borderColor: 'rgba(5,150,105,0.12)' }}>
            {lineItems.map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between text-sm">
                <span style={{ color: 'var(--text-2)' }}>{label}</span>
                <span className="font-semibold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(value)}</span>
              </div>
            ))}
          </div>

          <div className="mx-4 mb-3 px-3 py-3 rounded-xl" style={{ background: 'rgba(5,150,105,0.08)', border: '1px solid rgba(5,150,105,0.15)' }}>
            <p className="text-xs font-semibold mb-0.5" style={{ color: '#059669' }}>Net to beneficiaries</p>
            <p className="text-2xl font-bold" style={{ color: '#059669' }}>{fmt(results.net)}</p>
          </div>

          {results.liquidityRisk && (
            <div className="mx-4 mb-4 px-3 py-2.5 rounded-xl" style={{ background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.2)' }}>
              <p className="text-xs font-semibold mb-0.5" style={{ color: '#D97706' }}>⚠ Liquidity risk</p>
              <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>
                Estate costs exceed 15% of your estate. These must be paid in cash before assets are transferred. Life cover on an estate plan can fund these costs tax-efficiently.
              </p>
            </div>
          )}

          <div className="mx-4 mb-4 px-3 py-2.5 rounded-xl text-[10px] leading-relaxed" style={{ color: 'rgba(13,44,26,0.4)' }}>
            Estimates only. Executor's fees at 3.5% + 15% VAT. Estate duty abatement R3.5m (R7m with surviving spouse). Master's fees per official tariff. Advertising costs approx. R1,500. Conveyancing fees indicative only. Your adviser will calculate exact figures.
          </div>

          <div className="px-4 pb-4 space-y-2">
            {!saved ? (
              <button
                onClick={saveToSupabase}
                disabled={saving}
                className="w-full py-3 rounded-xl text-sm font-semibold text-white"
                style={{ background: saving ? '#6EE7B7' : '#059669' }}
              >
                {saving ? 'Saving…' : 'Save estimate to my profile'}
              </button>
            ) : (
              <div className="py-3 text-center text-sm font-semibold" style={{ color: '#059669' }}>
                ✓ Saved to your profile
              </div>
            )}
            <a
              href="https://wa.me/27000000000?text=Hi%2C%20I%27ve%20run%20the%20estate%20costs%20calculator%20and%20would%20like%20to%20discuss%20estate%20planning."
              target="_blank" rel="noreferrer"
              className="block w-full py-3 rounded-xl text-sm font-semibold text-center"
              style={{ background: 'rgba(5,150,105,0.1)', color: '#059669', border: '1.5px solid rgba(5,150,105,0.25)' }}
            >
              Discuss with my adviser →
            </a>
          </div>
        </div>
      )}

      <div className="mt-4 px-3 py-3 rounded-xl text-[10px] leading-relaxed text-center" style={{ color: 'rgba(13,44,26,0.3)' }}>
        This calculator is for guidance only and does not constitute financial advice. Partridg3 advisers are independently licensed under the FAIS Act.
      </div>
    </div>
  );
}
