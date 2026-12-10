import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type Tab = 'assets' | 'why' | 'broker';

type Asset = {
  id: string;
  category: string;
  description: string;
  estimated_value: number;
  is_insured: boolean;
  insurer: string | null;
  notes: string | null;
  created_at: string;
};

const CATEGORIES = [
  { id: 'vehicle',     label: 'Vehicle',              icon: '🚗' },
  { id: 'home',        label: 'Home Contents',        icon: '🛋️' },
  { id: 'building',    label: 'Building / Property',  icon: '🏗️' },
  { id: 'portable',    label: 'Portable Possessions', icon: '💎' },
  { id: 'electronics', label: 'Electronics',          icon: '💻' },
  { id: 'other',       label: 'Other',                icon: '📦' },
];

const CAT_META = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

const WA = `https://wa.me/${import.meta.env.VITE_WA_NUMBER || '27718810266'}?text=${encodeURIComponent('Hi, I\'d like to review my short-term insurance cover.')}`;

function fmt(n: number) {
  return 'R ' + n.toLocaleString('en-ZA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

export default function ShortTerm() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('assets');
  const { saId, loading: clientLoading } = useCurrentClient();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  // Add asset form state
  const [showForm, setShowForm] = useState(false);
  const [cat, setCat] = useState('vehicle');
  const [desc, setDesc] = useState('');
  const [value, setValue] = useState('');
  const [insured, setInsured] = useState(false);
  const [insurer, setInsurer] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    async function load() {
      const { data: assetData } = await supabase
        .from('short_term_assets').select('*').eq('sa_id_number', saId!).order('created_at', { ascending: false });
      setAssets((assetData as Asset[]) || []);
      setLoading(false);
    }
    load();
  }, [clientLoading, saId]);

  async function addAsset() {
    if (!saId || !desc.trim() || !value) return;
    setSaving(true);
    const { data, error } = await supabase.from('short_term_assets').insert({
      sa_id_number: saId,
      category: cat,
      description: desc.trim(),
      estimated_value: parseFloat(value),
      is_insured: insured,
      insurer: insured && insurer.trim() ? insurer.trim() : null,
    }).select().single();
    if (!error && data) {
      setAssets(prev => [data as Asset, ...prev]);
      setDesc(''); setValue(''); setInsured(false); setInsurer('');
      setShowForm(false);
    }
    setSaving(false);
  }

  async function deleteAsset(id: string) {
    setDeleteId(id);
    await supabase.from('short_term_assets').delete().eq('id', id);
    setAssets(prev => prev.filter(a => a.id !== id));
    setDeleteId(null);
  }

  const totalValue   = assets.reduce((s, a) => s + a.estimated_value, 0);
  const insuredValue = assets.filter(a => a.is_insured).reduce((s, a) => s + a.estimated_value, 0);
  const gapValue     = totalValue - insuredValue;

  if (loading) return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Back */}
      <button onClick={() => navigate('/dashboard')} className="flex items-center gap-1.5 text-xs mb-5 transition-colors" style={{ color: 'var(--text-2)' }}>
        ← Back
      </button>

      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl"
          style={{ background: 'rgba(37,99,235,0.10)', border: '1px solid rgba(37,99,235,0.18)' }}>🏠</div>
        <div>
          <h1 className="text-xl font-bold leading-tight" style={{ color: 'var(--deep)' }}>Short-term Insurance</h1>
          <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>Assets · Policy schedules · Why it matters</p>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1.5 mb-5 p-1 rounded-2xl" style={{ background: 'rgba(13,44,26,0.05)' }}>
        {([['assets','📦 My Assets'],['why','💡 Why Cover?'],['broker','🤝 My Broker']] as [Tab,string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className="flex-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition-all"
            style={{
              background: tab === t ? '#2563EB' : 'transparent',
              color: tab === t ? '#fff' : 'var(--text-2)',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* ─── TAB: MY ASSETS ─── */}
      {tab === 'assets' && (
        <div className="space-y-4">

          {/* Coverage summary */}
          {assets.length > 0 && (
            <div className="p-4 rounded-2xl" style={{ background: 'rgba(37,99,235,0.05)', border: '1.5px solid rgba(37,99,235,0.15)' }}>
              <div className="text-[10px] font-bold uppercase tracking-wider mb-3" style={{ color: '#2563EB' }}>Asset overview</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-base font-black" style={{ color: 'var(--deep)' }}>{assets.length}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-2)' }}>Assets logged</div>
                </div>
                <div>
                  <div className="text-base font-black" style={{ color: '#059669' }}>{fmt(insuredValue)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-2)' }}>Insured value</div>
                </div>
                <div>
                  <div className="text-base font-black" style={{ color: gapValue > 0 ? '#DC2626' : '#9CA3AF' }}>{fmt(gapValue)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-2)' }}>Uninsured gap</div>
                </div>
              </div>
              {gapValue > 0 && (
                <div className="mt-3 p-2.5 rounded-xl text-[11px] leading-snug" style={{ background: 'rgba(220,38,38,0.07)', color: '#B91C1C' }}>
                  ⚠️ You have {fmt(gapValue)} in assets that are not covered. A single incident could wipe that out with no recourse.
                </div>
              )}
            </div>
          )}

          {/* Asset list */}
          {assets.length > 0 && (
            <div className="space-y-2">
              {assets.map(a => {
                const meta = CAT_META[a.category] || { icon: '📦', label: a.category };
                return (
                  <div key={a.id} className="px-4 py-3 rounded-2xl flex items-start gap-3"
                    style={{ background: 'rgba(255,255,255,0.75)', border: '1px solid rgba(13,44,26,0.08)' }}>
                    <span className="text-xl mt-0.5 flex-shrink-0">{meta.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold leading-tight" style={{ color: 'var(--deep)' }}>{a.description}</div>
                          <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-2)' }}>{meta.label}</div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>{fmt(a.estimated_value)}</div>
                          <div className="text-[9px] font-bold px-1.5 py-0.5 rounded-full mt-0.5 inline-block"
                            style={{
                              background: a.is_insured ? 'rgba(5,150,105,0.1)' : 'rgba(220,38,38,0.08)',
                              color: a.is_insured ? '#059669' : '#DC2626',
                            }}>
                            {a.is_insured ? `✓ ${a.insurer || 'Insured'}` : 'Not insured'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => deleteAsset(a.id)}
                      className="flex-shrink-0 text-gray-300 hover:text-red-400 transition-colors text-xs mt-0.5"
                      disabled={deleteId === a.id}
                    >
                      {deleteId === a.id ? '…' : '✕'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add asset */}
          {!showForm ? (
            <button
              onClick={() => setShowForm(true)}
              className="w-full py-3.5 rounded-2xl text-sm font-semibold border-2 border-dashed transition-colors"
              style={{ borderColor: 'rgba(37,99,235,0.25)', color: '#2563EB', background: 'rgba(37,99,235,0.03)' }}
            >
              + Log an asset or possession
            </button>
          ) : (
            <div className="p-4 rounded-2xl space-y-3" style={{ background: 'rgba(37,99,235,0.04)', border: '1.5px solid rgba(37,99,235,0.18)' }}>
              <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>Log an asset</div>

              {/* Category selector */}
              <div className="grid grid-cols-3 gap-1.5">
                {CATEGORIES.map(c => (
                  <button key={c.id} onClick={() => setCat(c.id)}
                    className="flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl text-[10px] font-semibold transition-all"
                    style={{
                      background: cat === c.id ? '#2563EB' : 'rgba(255,255,255,0.6)',
                      color: cat === c.id ? '#fff' : 'var(--text-2)',
                      border: cat === c.id ? 'none' : '1px solid rgba(13,44,26,0.08)',
                    }}>
                    <span className="text-base leading-none">{c.icon}</span>
                    {c.label}
                  </button>
                ))}
              </div>

              {/* Description */}
              <div>
                <label className="text-[10px] font-semibold mb-1 block" style={{ color: 'var(--text-2)' }}>Description</label>
                <input
                  type="text" value={desc} onChange={e => setDesc(e.target.value)}
                  placeholder={cat === 'vehicle' ? 'e.g. 2021 Toyota Fortuner' : cat === 'portable' ? 'e.g. Rolex Submariner' : 'Describe the item'}
                  className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                  style={{ border: '1px solid rgba(13,44,26,0.12)', background: '#fff', color: 'var(--deep)' }}
                />
              </div>

              {/* Value */}
              <div>
                <label className="text-[10px] font-semibold mb-1 block" style={{ color: 'var(--text-2)' }}>Estimated value (R)</label>
                <input
                  type="number" value={value} onChange={e => setValue(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                  style={{ border: '1px solid rgba(13,44,26,0.12)', background: '#fff', color: 'var(--deep)' }}
                />
              </div>

              {/* Insured toggle */}
              <div className="flex items-center justify-between py-2">
                <span className="text-sm" style={{ color: 'var(--deep)' }}>Is this currently insured?</span>
                <button
                  onClick={() => setInsured(v => !v)}
                  className="w-12 h-6 rounded-full transition-all relative"
                  style={{ background: insured ? '#2563EB' : 'rgba(13,44,26,0.12)' }}
                >
                  <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all"
                    style={{ left: insured ? 'calc(100% - 22px)' : '2px' }} />
                </button>
              </div>

              {insured && (
                <div>
                  <label className="text-[10px] font-semibold mb-1 block" style={{ color: 'var(--text-2)' }}>Insurer (optional)</label>
                  <input
                    type="text" value={insurer} onChange={e => setInsurer(e.target.value)}
                    placeholder="e.g. Santam, OUTsurance, King Price"
                    className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                    style={{ border: '1px solid rgba(13,44,26,0.12)', background: '#fff', color: 'var(--deep)' }}
                  />
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button onClick={() => setShowForm(false)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ background: 'rgba(13,44,26,0.06)', color: 'var(--text-2)' }}>
                  Cancel
                </button>
                <button
                  onClick={addAsset}
                  disabled={saving || !desc.trim() || !value}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity"
                  style={{ background: '#2563EB', opacity: (!desc.trim() || !value) ? 0.4 : 1 }}
                >
                  {saving ? 'Saving…' : 'Save asset'}
                </button>
              </div>
            </div>
          )}

          {/* Policy schedules — uploaded from Documents, not here */}
          <button
            onClick={() => navigate('/documents')}
            className="w-full p-4 rounded-2xl text-left flex items-center gap-3 transition-all"
            style={{ border: '1.5px solid rgba(37,99,235,0.18)', background: 'rgba(37,99,235,0.03)' }}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
              style={{ background: 'rgba(37,99,235,0.12)' }}>📄</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>Policy Schedules</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>Upload and view your short-term policy documents in Documents</div>
            </div>
            <span className="text-sm flex-shrink-0" style={{ color: '#2563EB' }}>→</span>
          </button>

          {/* WhatsApp CTA */}
          <a href={WA} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl text-sm font-semibold text-white"
            style={{ background: '#059669' }}>
            Review my short-term cover with an adviser →
          </a>
        </div>
      )}

      {/* ─── TAB: WHY COVER? ─── */}
      {tab === 'why' && (
        <div className="space-y-4">

          {/* Hero stat */}
          <div className="p-5 rounded-2xl text-center"
            style={{ background: 'linear-gradient(135deg,#1E3A8A,#2563EB)', color: '#fff' }}>
            <div className="text-4xl font-black mb-1">1 in 3</div>
            <div className="text-sm font-semibold opacity-90">South African homes is burgled</div>
            <div className="text-[11px] opacity-70 mt-1">And a vehicle is stolen somewhere in SA every 45 seconds</div>
          </div>

          {/* Scenario cards */}
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>Real scenarios</div>

          {[
            {
              icon: '🚗',
              title: 'Your car is stolen at 2am',
              body: 'You wake up, it\'s gone. You still have to get to work, make school pick-ups, and service your bond. Without comprehensive cover, you start from zero — often still paying off a car you no longer have.',
              cost: 'Average replacement cost: R320,000',
              color: '#2563EB',
            },
            {
              icon: '💧',
              title: 'The geyser bursts on a Saturday',
              body: 'R15,000 in ceiling and floor damage — plus an emergency plumber at weekend rates. Without home contents cover, this wipes out 2–3 months of savings in a single morning.',
              cost: 'Average geyser incident cost: R12,000–R25,000',
              color: '#0891B2',
            },
            {
              icon: '📱',
              title: 'Your phone is snatched at a robot',
              body: 'R18,000 flagship phone. You\'re still on a 24-month payment plan. Without portable possessions cover, you pay for a device you no longer have while buying a replacement.',
              cost: 'Average high-end phone theft value: R15,000–R22,000',
              color: '#7C3AED',
            },
            {
              icon: '🔥',
              title: 'A fire guts your home contents',
              body: 'Everything inside your home — furniture, appliances, clothing, electronics — costs far more to replace than most people estimate. The average home contents replacement is R400,000–R800,000 for a middle-class household.',
              cost: 'Average contents replacement: R500,000+',
              color: '#DC2626',
            },
          ].map(s => (
            <div key={s.title} className="p-4 rounded-2xl" style={{ background: `${s.color}07`, border: `1.5px solid ${s.color}20` }}>
              <div className="flex items-start gap-3">
                <span className="text-2xl flex-shrink-0">{s.icon}</span>
                <div>
                  <div className="text-sm font-bold mb-1" style={{ color: 'var(--deep)' }}>{s.title}</div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>{s.body}</p>
                  <div className="mt-2 text-[10px] font-bold" style={{ color: s.color }}>{s.cost}</div>
                </div>
              </div>
            </div>
          ))}

          {/* The real risk */}
          <div className="p-4 rounded-2xl" style={{ background: 'rgba(201,169,110,0.08)', border: '1.5px solid rgba(201,169,110,0.25)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: '#92672A' }}>The real risk</div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--deep)' }}>
              Most people do not insure at full replacement value. They insure at what they think the item is worth today — or they do not insure at all. This is called being <strong>underinsured</strong>, and it means that at claim stage, the insurer applies average clauses and pays only a fraction.
            </p>
            <p className="text-sm leading-relaxed mt-2" style={{ color: 'var(--deep)' }}>
              Short-term insurance is not a luxury. It is the mechanism that protects the assets you have spent years accumulating from being wiped out by a single event you had no control over.
            </p>
          </div>

          <a href={WA} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl text-sm font-semibold text-white"
            style={{ background: '#2563EB' }}>
            Check my cover with an adviser →
          </a>
        </div>
      )}

      {/* ─── TAB: MY BROKER ─── */}
      {tab === 'broker' && (
        <div className="space-y-4">

          {/* Hero */}
          <div className="p-5 rounded-2xl"
            style={{ background: 'linear-gradient(135deg,#064E3B,#059669)', color: '#fff' }}>
            <div className="text-lg font-black mb-1 leading-tight">Why your broker matters more than you think</div>
            <p className="text-[12px] opacity-85 leading-relaxed">
              A direct insurer can only sell you one product. Your Partridg3 adviser is independent — they shop the entire market on your behalf, every time.
            </p>
          </div>

          {/* 4 pillars */}
          {[
            {
              icon: '🔍',
              title: 'We shop the whole market',
              body: 'An insurer\'s call centre can only sell you their products. Your Partridg3 adviser compares quotes across multiple insurers — Santam, OUTsurance, King Price, Hollard, and more — to find the right cover at the right price for your specific situation.',
              highlight: 'Independence means no product bias. Ever.',
              color: '#059669',
            },
            {
              icon: '🥊',
              title: 'We fight your claim for you',
              body: 'When you suffer a loss, the last thing you want is to navigate an insurer\'s claims process alone while stressed, grieving, or displaced. Your broker handles the claim from registration to payout — and knows when to challenge a rejection or escalation delay.',
              highlight: 'Most people only discover their cover was inadequate at claim stage. Your broker makes sure you never get that surprise.',
              color: '#2563EB',
            },
            {
              icon: '📄',
              title: 'We read the fine print so you don\'t have to',
              body: 'Policy wording is dense and deliberately technical. A broker understands what excess clauses, average clauses, all-risks extensions, and exclusion schedules actually mean — and whether the policy you have will actually pay out in the scenario you\'re insuring against.',
              highlight: 'Cover that doesn\'t pay is not cover.',
              color: '#7C3AED',
            },
            {
              icon: '📈',
              title: 'We adjust as your life changes',
              body: 'Got a new vehicle? Moved house? Started a home office? Bought jewellery? Got married? Each of these events changes your risk profile. Your broker reviews your cover regularly and makes sure it keeps pace with your life — so you\'re never paying for cover you don\'t need or exposed on cover you do.',
              highlight: 'Annual reviews are free. Replacing an uninsured asset is not.',
              color: '#D97706',
            },
          ].map(p => (
            <div key={p.title} className="p-4 rounded-2xl" style={{ background: `${p.color}06`, border: `1.5px solid ${p.color}18` }}>
              <div className="flex items-start gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
                  style={{ background: `${p.color}15` }}>{p.icon}</div>
                <div className="text-sm font-bold pt-1.5" style={{ color: 'var(--deep)' }}>{p.title}</div>
              </div>
              <p className="text-xs leading-relaxed mb-2" style={{ color: 'var(--text-2)' }}>{p.body}</p>
              <div className="px-3 py-2 rounded-lg text-[11px] font-semibold" style={{ background: `${p.color}10`, color: p.color }}>
                {p.highlight}
              </div>
            </div>
          ))}

          {/* Stat */}
          <div className="p-4 rounded-2xl text-center" style={{ background: 'rgba(13,44,26,0.04)', border: '1px solid rgba(13,44,26,0.08)' }}>
            <div className="text-3xl font-black mb-1" style={{ color: 'var(--deep)' }}>78%</div>
            <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>of SA vehicle owners are underinsured</div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>They only find out when the claim comes in short</p>
          </div>

          <a href={WA} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl text-sm font-semibold text-white"
            style={{ background: '#059669' }}>
            Speak to my Partridg3 adviser →
          </a>

          <p className="text-[10px] text-center leading-relaxed" style={{ color: 'rgba(13,44,26,0.3)' }}>
            All Partridg3 advisers are independently licensed under the FAIS Act (No. 37 of 2002) and regulated by the FSCA. This page is for educational purposes only and does not constitute financial advice.
          </p>
        </div>
      )}
    </div>
  );
}
