import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

/* ── Types ── */
type Referral = {
  id: string;
  client_full_name: string | null;
  provider_name: string;
  status: string;
  consultation_date: string | null;
  consultation_time: string | null;
  created_at: string;
  client_response_at: string | null;
};

type Tab = 'wills' | 'estate';

/* ── Estate cost helpers ── */
const fmt = (n: number) => 'R ' + Math.round(n).toLocaleString('en-ZA');

function calcMastersFee(e: number): number {
  if (e <= 250_000) return 600;
  if (e <= 500_000) return 1_000;
  if (e <= 750_000) return 1_500;
  if (e <= 1_000_000) return 2_000;
  return Math.min(7_000, 2_000 + Math.ceil((e - 1_000_000) / 100_000) * 600);
}

function calcConveyancing(p: number): number {
  if (p <= 100_000) return 4_000;
  if (p <= 250_000) return 6_000;
  if (p <= 500_000) return 9_000;
  if (p <= 1_000_000) return 14_000;
  if (p <= 2_000_000) return 22_000;
  if (p <= 5_000_000) return 35_000;
  return 55_000;
}

interface EstateResults {
  executorFee: number;
  estateDuty: number;
  mastersFee: number;
  advertising: number;
  conveyancing: number;
  total: number;
  net: number;
  pct: number;
  liquidityRisk: boolean;
}

/* ── Status pill ── */
function StatusPill({ status }: { status: string }) {
  const MAP: Record<string, { bg: string; color: string; label: string }> = {
    CLIENT_ACCEPTED:  { bg: 'rgba(96,165,250,.12)',  color: '#3B82F6', label: 'Accepted' },
    SENT_TO_PROVIDER: { bg: 'rgba(96,165,250,.12)',  color: '#3B82F6', label: 'Sent to Specialist' },
    BOOKED:           { bg: 'rgba(5,150,105,.10)',   color: '#059669', label: 'Booked' },
    COMPLETED:        { bg: 'rgba(5,150,105,.10)',   color: '#059669', label: 'Completed' },
    CLIENT_DECLINED:  { bg: 'rgba(239,68,68,.10)',   color: '#DC2626', label: 'Declined' },
  };
  const s = MAP[status] ?? { bg: 'rgba(0,0,0,.06)', color: '#6B7280', label: status.replace(/_/g, ' ') };
  return (
    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
      style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

/* ── Estate Calculator tab ── */
function EstateCalcTab({ saId }: { saId: string | null }) {
  const [estate, setEstate] = useState('');
  const [spouse, setSpouse] = useState(false);
  const [hasProperty, setHasProperty] = useState(false);
  const [property, setProperty] = useState('');
  const [results, setResults] = useState<EstateResults | null>(null);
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
      pct: total / e * 100,
      liquidityRisk: total > e * 0.15,
    });
    setSaved(false);
  }

  async function saveResult() {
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

  const inputStyle = {
    border: '1.5px solid rgba(5,150,105,0.2)',
    background: 'rgba(255,255,255,0.85)',
    color: 'var(--deep)',
    outline: 'none',
  } as const;

  return (
    <div className="space-y-4">
      <p className="text-sm" style={{ color: 'var(--text-2)' }}>
        Estimate what your estate will cost to wind up — and what your beneficiaries will actually receive.
      </p>

      {/* Inputs */}
      <div className="rounded-2xl overflow-hidden"
        style={{ border: '1.5px solid rgba(5,150,105,0.25)', background: 'rgba(5,150,105,0.04)' }}>
        <div className="px-4 py-4 space-y-4">

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--deep)' }}>
              Total gross estate value (ZAR)
            </label>
            <input
              type="number"
              className="w-full px-3 py-2.5 text-sm rounded-xl"
              style={inputStyle}
              placeholder="e.g. 5 000 000"
              value={estate}
              onChange={e => { setEstate(e.target.value); setResults(null); }}
            />
            <p className="mt-1 text-[10px]" style={{ color: 'var(--text-2)' }}>
              Include property, investments, RAs, bank accounts, vehicles
            </p>
          </div>

          {/* Spouse toggle */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => { setSpouse(!spouse); setResults(null); }}
              className={`w-10 h-5 rounded-full transition-all relative flex-shrink-0 ${spouse ? 'bg-emerald-600' : 'bg-gray-200'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${spouse ? 'left-5' : 'left-0.5'}`} />
            </button>
            <div>
              <span className="text-sm font-medium" style={{ color: 'var(--deep)' }}>Surviving spouse inherits</span>
              <p className="text-[10px]" style={{ color: 'var(--text-2)' }}>Doubles abatement to R7m (Section 4A)</p>
            </div>
          </div>

          {/* Property toggle */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => { setHasProperty(!hasProperty); setProperty(''); setResults(null); }}
              className={`w-10 h-5 rounded-full transition-all relative flex-shrink-0 ${hasProperty ? 'bg-emerald-600' : 'bg-gray-200'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${hasProperty ? 'left-5' : 'left-0.5'}`} />
            </button>
            <span className="text-sm font-medium" style={{ color: 'var(--deep)' }}>Estate includes property</span>
          </div>

          {hasProperty && (
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--deep)' }}>
                Property value (ZAR)
              </label>
              <input
                type="number"
                className="w-full px-3 py-2.5 text-sm rounded-xl"
                style={inputStyle}
                placeholder="e.g. 2 500 000"
                value={property}
                onChange={e => { setProperty(e.target.value); setResults(null); }}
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
            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'rgba(220,38,38,0.6)' }}>
              Total estate costs
            </p>
            <p className="text-3xl font-bold" style={{ color: '#DC2626' }}>{fmt(results.total)}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
              {results.pct.toFixed(1)}% of your gross estate
            </p>
          </div>

          <div className="px-4 py-3 space-y-2.5 border-t" style={{ borderColor: 'rgba(5,150,105,0.12)' }}>
            {[
              ["Executor's fees (3.5% + VAT)", results.executorFee],
              ['Estate duty', results.estateDuty],
              ["Master's fees", results.mastersFee],
              ['Advertising costs', results.advertising],
              ...(results.conveyancing > 0 ? [['Conveyancing fees', results.conveyancing]] : []),
            ].map(([label, value]) => (
              <div key={label as string} className="flex items-center justify-between text-sm">
                <span style={{ color: 'var(--text-2)' }}>{label as string}</span>
                <span className="font-semibold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(value as number)}</span>
              </div>
            ))}
          </div>

          <div className="mx-4 mb-3 px-3 py-3 rounded-xl" style={{ background: 'rgba(5,150,105,0.08)', border: '1px solid rgba(5,150,105,0.15)' }}>
            <p className="text-xs font-semibold mb-0.5" style={{ color: '#059669' }}>Net to beneficiaries</p>
            <p className="text-2xl font-bold" style={{ color: '#059669' }}>{fmt(results.net)}</p>
          </div>

          {results.liquidityRisk && (
            <div className="mx-4 mb-3 px-3 py-2.5 rounded-xl" style={{ background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.2)' }}>
              <p className="text-xs font-semibold mb-0.5" style={{ color: '#D97706' }}>⚠ Liquidity risk</p>
              <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>
                Estate costs exceed 15% of your estate and must be paid in cash before any asset transfers. Estate cover funded by life insurance can solve this — speak to your adviser.
              </p>
            </div>
          )}

          <div className="px-4 pb-4 space-y-2">
            {!saved ? (
              <button
                onClick={saveResult}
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
              href="https://wa.me/27718810266?text=Hi%2C%20I%27ve%20run%20the%20estate%20costs%20calculator%20and%20would%20like%20to%20discuss%20estate%20planning."
              target="_blank" rel="noreferrer"
              className="block w-full py-3 rounded-xl text-sm font-semibold text-center"
              style={{ background: 'rgba(5,150,105,0.1)', color: '#059669', border: '1.5px solid rgba(5,150,105,0.25)' }}
            >
              Discuss with my adviser →
            </a>
          </div>

          <p className="px-4 pb-4 text-[10px] leading-relaxed" style={{ color: 'rgba(13,44,26,0.35)' }}>
            Estimates only. Executor's fees 3.5% + 15% VAT. Estate duty abatement R3.5m / R7m (Section 4A). Master's fees per official tariff. Not financial advice.
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Main page ── */
export default function WillsReferral() {
  const { saId, loading: clientLoading } = useCurrentClient();
  const [tab, setTab] = useState<Tab>('wills');
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    async function load() {
      const { data } = await supabase
        .from('wills_referrals')
        .select('id,client_full_name,provider_name,status,consultation_date,consultation_time,created_at,client_response_at')
        .eq('client_sa_id', saId)
        .order('created_at', { ascending: false });

      setReferrals((data as Referral[]) || []);
      setLoading(false);
    }
    load();
  }, [saId, clientLoading]);

  async function respond(id: string, accept: boolean) {
    setActing(id);
    const now = new Date().toISOString();
    const updates: Record<string, string> = {
      status: accept ? 'CLIENT_ACCEPTED' : 'CLIENT_DECLINED',
      client_response_at: now,
      updated_at: now,
    };
    if (accept) updates.provider_notified_at = now;

    const { error } = await supabase.from('wills_referrals').update(updates).eq('id', id);
    if (!error) {
      setReferrals(rs =>
        rs.map(r => r.id === id ? { ...r, status: updates.status, client_response_at: now } : r)
      );
    }
    setActing(null);
  }

  const pending = referrals.filter(r => r.status === 'PENDING_CLIENT');
  const responded = referrals.filter(r => r.status !== 'PENDING_CLIENT');

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Page header */}
      <div className="mb-5">
        <h1 className="text-xl font-bold" style={{ color: 'var(--deep)' }}>Wills &amp; Estate</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
          Manage your wills consultation and estimate your estate costs.
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex mb-6 rounded-xl overflow-hidden"
        style={{ border: '1.5px solid rgba(5,150,105,0.2)', background: 'rgba(5,150,105,0.04)' }}>
        {([
          { key: 'wills', label: '📜 Wills Referral', badge: pending.length },
          { key: 'estate', label: '🧮 Estate Costs' },
        ] as { key: Tab; label: string; badge?: number }[]).map(({ key, label, badge }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="flex-1 py-2.5 text-sm font-semibold transition-all relative"
            style={{
              background: tab === key ? '#059669' : 'transparent',
              color: tab === key ? '#fff' : '#059669',
            }}
          >
            {label}
            {badge && badge > 0 ? (
              <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 text-[9px] font-bold rounded-full"
                style={{ background: tab === key ? 'rgba(255,255,255,0.25)' : 'rgba(217,119,6,0.15)', color: tab === key ? '#fff' : '#D97706' }}>
                {badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Wills Referral tab */}
      {tab === 'wills' && (
        <div className="space-y-6">
          {referrals.length === 0 && (
            <div className="text-center py-16">
              <div className="text-4xl mb-3">📜</div>
              <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>No referrals yet</div>
              <div className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                When your adviser sends you a wills consultation invite, it will appear here.
              </div>
            </div>
          )}

          {pending.map(r => (
            <div key={r.id} className="rounded-2xl overflow-hidden"
              style={{ border: '1.5px solid rgba(5,150,105,0.25)', background: 'rgba(5,150,105,0.04)' }}>
              <div className="px-5 py-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: '#059669' }}>
                      Action Required
                    </div>
                    <div className="text-base font-bold" style={{ color: 'var(--deep)' }}>
                      Wills &amp; Estate Plan Consultation
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{ background: 'rgba(251,191,36,0.12)', color: '#D97706' }}>
                    Pending
                  </span>
                </div>

                <div className="space-y-1.5 mb-4 text-sm" style={{ color: 'var(--text-2)' }}>
                  <div className="flex gap-2">
                    <span className="w-5 text-center">🏢</span>
                    <span>Referred to: <strong style={{ color: 'var(--deep)' }}>{r.provider_name}</strong></span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-5 text-center">📅</span>
                    <span>Received: {new Date(r.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  </div>
                </div>

                <p className="text-xs mb-5 leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  Your adviser has identified that you do not have a valid will in place. A consultation with our wills specialist will help you draft and formalise your will and estate plan. There is no obligation to proceed after the consultation.
                </p>

                <div className="flex gap-3">
                  <button
                    onClick={() => respond(r.id, true)}
                    disabled={acting === r.id}
                    className="flex-1 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-opacity"
                    style={{ background: '#059669', color: '#fff' }}>
                    {acting === r.id ? 'Processing…' : 'Accept — Book Consultation'}
                  </button>
                  <button
                    onClick={() => respond(r.id, false)}
                    disabled={acting === r.id}
                    className="px-4 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-opacity"
                    style={{ border: '1px solid rgba(0,0,0,0.1)', color: 'var(--text-2)', background: 'transparent' }}>
                    Decline
                  </button>
                </div>
              </div>
            </div>
          ))}

          {responded.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>History</div>
              {responded.map(r => (
                <div key={r.id} className="rounded-2xl px-5 py-4"
                  style={{ background: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.06)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>
                      Wills &amp; Estate Consultation
                    </div>
                    <StatusPill status={r.status} />
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-2)' }}>
                    {r.provider_name}
                    {r.consultation_date && (
                      <span> · Booked {r.consultation_date}{r.consultation_time ? ` at ${r.consultation_time}` : ''}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Estate Calculator tab */}
      {tab === 'estate' && <EstateCalcTab saId={saId} />}
    </div>
  );
}
