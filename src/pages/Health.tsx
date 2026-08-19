import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useEngagementTracker } from '../hooks/useEngagementTracker';
import { useCurrentClient } from '../hooks/useCurrentClient';

type PaymentType = 'EMPLOYER' | 'INDIVIDUAL' | '';

type DisclosureState = {
  id?: string;
  has_cover: boolean;
  provider: string;
  dependants: number;
  payment_type: PaymentType;
  dirty: boolean;
  saving: boolean;
};

type DisclosureMap = Record<string, DisclosureState>;

const DEFAULT_DISCLOSURE: DisclosureState = {
  has_cover: false, provider: '', dependants: 0, payment_type: '', dirty: false, saving: false,
};

const PRODUCTS = [
  {
    id: 'MEDICAL_AID',
    icon: '❤️',
    color: '#DC2626',
    name: 'Medical Aid',
    tagline: 'Registered medical scheme with legally mandated minimum benefits',
    what: 'A medical aid is a registered medical scheme regulated under the Medical Schemes Act 131 of 1998 and overseen by the Council for Medical Schemes (CMS). Members pay monthly contributions and can claim for hospitalisation, day-to-day, and chronic medicine benefits depending on the plan option chosen.',
    distinction: 'All registered schemes must cover Prescribed Minimum Benefits (PMBs) — 270 conditions and 25 chronic diseases covered in full regardless of plan. A medical aid cannot refuse membership based on age or health status. This legal protection does not exist with medical insurance.',
    note: 'Medical aid is the gold standard of health cover in South Africa. If you cannot afford a comprehensive plan, a hospital plan is a lower-cost registered scheme option — not medical insurance, which carries far fewer protections.',
  },
  {
    id: 'MEDICAL_INSURANCE',
    icon: '📋',
    color: '#7C3AED',
    name: 'Medical Insurance',
    tagline: 'A short-term insurance product — not a medical scheme',
    what: 'Medical insurance is a for-profit short-term insurance product regulated by the FSCA under the Insurance Act — not the Medical Schemes Act. It covers a defined set of events or benefit limits, is typically cheaper than medical aid, and can be cancelled or restructured by the insurer.',
    distinction: 'PMBs do not apply. The insurer can decline claims outside the defined benefit schedule. Waiting periods may apply and exclusions are broader than medical scheme plans. Medical insurance can be a useful bridge when medical aid is unaffordable — but should never be mistaken for equivalent protection.',
    note: 'If you currently hold medical insurance instead of medical aid, speak to your adviser. The cost difference may be smaller than you think — and the protection gap is significant.',
  },
  {
    id: 'HOSPITAL_PLAN',
    icon: '🏥',
    color: '#059669',
    name: 'Hospital Plan',
    tagline: 'Medical scheme cover restricted to in-hospital events',
    what: 'A hospital plan is a registered medical scheme option that covers hospitalisation only — surgery, ICU, in-hospital specialists, and related in-hospital procedures. It does not cover day-to-day expenses like GP visits, chronic medication, or dental. Because cover is restricted, premiums are lower than comprehensive plans.',
    distinction: 'Despite the lower premium, a hospital plan is still a registered medical scheme and PMBs still apply. In-hospital, you have the same legal protections as a member on a comprehensive plan. Out-of-hospital, you pay out of pocket or from a medical savings account.',
    note: 'Gap cover is especially important on a hospital plan. Specialists charge well above scheme tariff — and without gap cover, you carry that shortfall personally. A R5,000/month hospital plan combined with R400/month gap cover is significantly better protection than a hospital plan alone.',
  },
  {
    id: 'GAP_COVER',
    icon: '🔄',
    color: '#0891B2',
    name: 'Gap Cover',
    tagline: 'Covers the shortfall between what your scheme pays and what specialists charge',
    what: 'Gap cover is a short-term insurance product that pays the difference between your medical scheme\'s benefit rate (typically 100% of medical scheme tariff) and what specialists and anaesthetists actually charge — often 200–400% of tariff. This shortfall, also called a co-payment, can be tens of thousands of rands on a single procedure.',
    distinction: 'Gap cover is not a standalone product — it requires active medical aid membership. Premiums are low (typically R300–R600/month for a family) relative to the financial exposure it eliminates. A single specialist admission without gap cover can produce a co-payment bill of R20,000–R80,000.',
    note: 'If you are on any medical scheme — comprehensive or hospital plan — and you do not have gap cover, you are carrying a significant uninsured financial risk every time you enter a private hospital.',
  },
  {
    id: 'ACCIDENT_COVER',
    icon: '🚑',
    color: '#D97706',
    name: 'Accident Cover',
    tagline: 'A benefit that pays specifically on accidental injury, disability, or death',
    what: 'Accident cover pays a lump sum or daily cash benefit in the event of accidental injury. It typically covers accidental death, accidental permanent disability, and medical costs arising from accidents. It is a standalone short-term insurance product that can complement — but not replace — life cover, disability cover, or medical aid.',
    distinction: 'Accident cover responds only to accidents — not illness. It should not be confused with income protection or comprehensive disability cover. It is most valuable as an affordable supplement for people with high-risk occupations, active lifestyles, or household members at elevated risk of physical injury.',
    note: 'Accident cover is often bundled into other products or employer group schemes. Check your benefits statement — you may already have a level of accident cover you are not aware of.',
  },
];

const WA = `https://wa.me/${import.meta.env.VITE_WA_NUMBER || '27000000000'}?text=${encodeURIComponent('Hi, I\'d like to discuss my health cover.')}`;

export default function Health() {
  const navigate = useNavigate();
  useEngagementTracker('health');
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [disclosures, setDisclosures] = useState<DisclosureMap>(() =>
    Object.fromEntries(PRODUCTS.map(p => [p.id, { ...DEFAULT_DISCLOSURE }]))
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fna, setFna] = useState<{ id: string; adviser_id: string } | null>(null);
  const [clientName, setClientName] = useState<string | undefined>();

  useEffect(() => {
    if (clientLoading) return;
    async function load() {
      if (!user) { setLoading(false); return; }
      if (!saId) { setLoading(false); return; }

      const [discRes, fnaRes, clientRes] = await Promise.all([
        supabase.from('health_disclosures').select('*').eq('sa_id_number', saId),
        supabase.from('fna_records').select('id, adviser_id').eq('client_sa_id', saId)
          .order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('clients').select('full_name').eq('sa_id_number', saId).maybeSingle(),
      ]);
      const data = discRes.data;
      if (fnaRes.data) setFna(fnaRes.data as { id: string; adviser_id: string });
      setClientName((clientRes.data as { full_name?: string } | null)?.full_name);

      if (data && data.length > 0) {
        setDisclosures(prev => {
          const next = { ...prev };
          for (const row of data) {
            next[row.product_type] = {
              id: row.id,
              has_cover: true,
              provider: row.provider || '',
              dependants: row.dependants ?? 0,
              payment_type: (row.payment_type || '') as PaymentType,
              dirty: false,
              saving: false,
            };
          }
          return next;
        });
      }
      setLoading(false);
    }
    load();
  }, [clientLoading, user, saId]);

  // Derives the wellness engine's health flags from the client's own disclosures
  // and pushes them onto their FNA record — health_disclosures was previously a
  // dead end that never reached fna_records or the adviser.
  async function syncHealthFlags(next: DisclosureMap) {
    if (!fna || !saId) return;
    const hasMedAid = next.MEDICAL_AID.has_cover || next.MEDICAL_INSURANCE.has_cover || next.HOSPITAL_PLAN.has_cover;
    const hasGap = next.GAP_COVER.has_cover;
    const flags = {
      health_has_health_insurance: hasMedAid,
      health_has_gap_cover: hasGap,
      health_uninsured_flag: !hasMedAid,
      health_gap_flag: hasMedAid && !hasGap,
    };
    await supabase.from('fna_records').update(flags).eq('id', fna.id);
    const userName = (user?.user_metadata?.full_name as string | undefined) || clientName || 'Client';
    await supabase.from('fna_client_notifications').insert({
      fna_id:         fna.id,
      adviser_id:     fna.adviser_id,
      client_sa_id:   saId,
      client_name:    clientName ?? saId,
      message:        `${userName} updated their health & medical cover disclosures on Covey.`,
      fields_updated: ['Health Cover'],
      read:           false,
    });
  }

  function update(productId: string, patch: Partial<DisclosureState>) {
    setDisclosures(prev => ({
      ...prev,
      [productId]: { ...prev[productId], ...patch, dirty: true },
    }));
  }

  function toggleCover(productId: string) {
    const current = disclosures[productId];
    if (current.has_cover) {
      // turning off — delete from DB if saved
      if (current.id && saId) {
        supabase.from('health_disclosures').delete().eq('id', current.id);
      }
      const next = { ...disclosures, [productId]: { ...DEFAULT_DISCLOSURE } };
      setDisclosures(next);
      syncHealthFlags(next);
    } else {
      setDisclosures(prev => ({
        ...prev,
        [productId]: { ...prev[productId], has_cover: true, dirty: true },
      }));
    }
  }

  async function save(productId: string) {
    if (!saId) return;
    const d = disclosures[productId];
    setDisclosures(prev => ({ ...prev, [productId]: { ...prev[productId], saving: true } }));

    const payload = {
      sa_id_number: saId,
      product_type: productId,
      provider: d.provider || null,
      dependants: d.dependants,
      payment_type: d.payment_type || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = d.id
      ? await supabase.from('health_disclosures').update(payload).eq('id', d.id).select().single()
      : await supabase.from('health_disclosures').insert(payload).select().single();

    if (!error && data) {
      const next = { ...disclosures, [productId]: { ...disclosures[productId], id: data.id, dirty: false, saving: false } };
      setDisclosures(next);
      syncHealthFlags(next);
    } else {
      setDisclosures(prev => ({ ...prev, [productId]: { ...prev[productId], saving: false } }));
    }
  }

  const coveredCount = PRODUCTS.filter(p => disclosures[p.id]?.has_cover).length;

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
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl"
          style={{ background: 'rgba(220,38,38,0.10)', border: '1px solid rgba(220,38,38,0.18)' }}>❤️</div>
        <div>
          <h1 className="text-xl font-bold leading-tight" style={{ color: 'var(--deep)' }}>Health Cover</h1>
          <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>5 product types · {coveredCount} disclosed</p>
        </div>
      </div>
      <p className="text-sm mb-5 leading-relaxed" style={{ color: 'var(--text-2)' }}>
        Health cover in South Africa spans five distinct product types — each with different legal protections, benefit structures, and gaps. Tell us what you have so your adviser can see the full picture.
      </p>

      {/* Product cards */}
      <div className="space-y-3">
        {PRODUCTS.map(p => {
          const d = disclosures[p.id];
          const isOpen = expanded === p.id;

          return (
            <div key={p.id} className="rounded-2xl overflow-hidden transition-all"
              style={{
                border: d.has_cover ? `1.5px solid ${p.color}30` : '1px solid rgba(13,44,26,0.08)',
                background: d.has_cover ? `${p.color}05` : 'rgba(255,255,255,0.75)',
              }}>

              {/* Card header */}
              <button className="w-full text-left px-4 py-4" onClick={() => setExpanded(isOpen ? null : p.id)}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0 mt-0.5"
                    style={{ background: `${p.color}15`, border: `1px solid ${p.color}20` }}>
                    {p.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold leading-tight" style={{ color: 'var(--deep)' }}>{p.name}</div>
                        <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>{p.tagline}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {d.has_cover && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                            style={{ background: `${p.color}15`, color: p.color, border: `1px solid ${p.color}25` }}>
                            Disclosed
                          </span>
                        )}
                        <span className="text-[10px]" style={{ color: 'var(--text-2)', opacity: 0.5 }}>
                          {isOpen ? '▲' : '▼'}
                        </span>
                      </div>
                    </div>
                    {d.has_cover && d.provider && (
                      <div className="mt-1 text-[10px] font-semibold" style={{ color: p.color }}>
                        {d.provider}{d.payment_type === 'EMPLOYER' ? ' · Employer paid' : d.payment_type === 'INDIVIDUAL' ? ' · Individual' : ''}
                        {d.dependants > 0 ? ` · ${d.dependants} dependant${d.dependants !== 1 ? 's' : ''}` : ''}
                      </div>
                    )}
                  </div>
                </div>
              </button>

              {/* Expanded content */}
              {isOpen && (
                <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: `${p.color}15` }}>
                  <div className="pt-3 space-y-3">

                    {/* What it is */}
                    <div className="p-3 rounded-xl" style={{ background: `${p.color}08` }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: p.color }}>What it is</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{p.what}</p>
                    </div>

                    {/* Key distinction */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(13,44,26,0.03)', border: '1px solid rgba(13,44,26,0.06)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>Key distinction</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{p.distinction}</p>
                    </div>

                    {/* Adviser note */}
                    <div className="p-3 rounded-xl flex gap-2" style={{ background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)' }}>
                      <span className="text-sm flex-shrink-0">💡</span>
                      <p className="text-[11px] leading-relaxed" style={{ color: '#92672A' }}>{p.note}</p>
                    </div>
                  </div>

                  {/* ── Disclosure toggle ── */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between py-3 px-3 rounded-xl"
                      style={{ background: d.has_cover ? `${p.color}08` : 'rgba(13,44,26,0.03)', border: `1px solid ${d.has_cover ? p.color + '20' : 'rgba(13,44,26,0.07)'}` }}>
                      <span className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>
                        I have {p.name}
                      </span>
                      <button
                        onClick={() => toggleCover(p.id)}
                        className="w-12 h-6 rounded-full transition-all relative flex-shrink-0"
                        style={{ background: d.has_cover ? p.color : 'rgba(13,44,26,0.15)' }}
                      >
                        <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all"
                          style={{ left: d.has_cover ? 'calc(100% - 22px)' : '2px' }} />
                      </button>
                    </div>

                    {/* Disclosure fields */}
                    {d.has_cover && (
                      <div className="mt-3 space-y-3">

                        {/* Provider */}
                        <div>
                          <label className="text-[10px] font-semibold mb-1.5 block" style={{ color: 'var(--text-2)' }}>
                            Provider / scheme name
                          </label>
                          <input
                            type="text"
                            value={d.provider}
                            onChange={e => update(p.id, { provider: e.target.value })}
                            placeholder={
                              p.id === 'MEDICAL_AID' ? 'e.g. Discovery, Bonitas, Momentum' :
                              p.id === 'MEDICAL_INSURANCE' ? 'e.g. Clientele, 1Life, Stangen' :
                              p.id === 'HOSPITAL_PLAN' ? 'e.g. Discovery KeyCare, Medihelp Core' :
                              p.id === 'GAP_COVER' ? 'e.g. Turnberry, Sirago, Zestlife, Stratum' :
                              'e.g. Old Mutual, Liberty, Guardrisk'
                            }
                            className="w-full px-3 py-2.5 rounded-xl text-sm outline-none"
                            style={{ border: '1px solid rgba(13,44,26,0.12)', background: '#fff', color: 'var(--deep)' }}
                          />
                        </div>

                        {/* Dependants */}
                        <div>
                          <label className="text-[10px] font-semibold mb-1.5 block" style={{ color: 'var(--text-2)' }}>
                            Dependants on this plan
                          </label>
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => update(p.id, { dependants: Math.max(0, d.dependants - 1) })}
                              className="w-9 h-9 rounded-xl font-bold text-lg flex items-center justify-center flex-shrink-0 transition-colors"
                              style={{ background: d.dependants > 0 ? `${p.color}15` : 'rgba(13,44,26,0.05)', color: d.dependants > 0 ? p.color : '#9CA3AF' }}
                            >−</button>
                            <div className="flex-1 text-center">
                              <div className="text-2xl font-black" style={{ color: 'var(--deep)' }}>{d.dependants}</div>
                              <div className="text-[10px]" style={{ color: 'var(--text-2)' }}>
                                {d.dependants === 0 ? 'Main member only' : d.dependants === 1 ? '1 dependant' : `${d.dependants} dependants`}
                              </div>
                            </div>
                            <button
                              onClick={() => update(p.id, { dependants: Math.min(10, d.dependants + 1) })}
                              className="w-9 h-9 rounded-xl font-bold text-lg flex items-center justify-center flex-shrink-0 transition-colors"
                              style={{ background: `${p.color}15`, color: p.color }}
                            >+</button>
                          </div>
                        </div>

                        {/* Payment type */}
                        <div>
                          <label className="text-[10px] font-semibold mb-1.5 block" style={{ color: 'var(--text-2)' }}>
                            Who pays the premium?
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {(['EMPLOYER', 'INDIVIDUAL'] as PaymentType[]).map(pt => (
                              <button
                                key={pt}
                                onClick={() => update(p.id, { payment_type: pt })}
                                className="py-2.5 rounded-xl text-xs font-semibold transition-all"
                                style={{
                                  background: d.payment_type === pt ? p.color : 'rgba(255,255,255,0.8)',
                                  color: d.payment_type === pt ? '#fff' : 'var(--text-2)',
                                  border: d.payment_type === pt ? 'none' : '1px solid rgba(13,44,26,0.10)',
                                }}
                              >
                                {pt === 'EMPLOYER' ? '🏢 Employer paid' : '👤 Individual / own'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Save button */}
                        {d.dirty && (
                          <button
                            onClick={() => save(p.id)}
                            disabled={d.saving}
                            className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity"
                            style={{ background: p.color, opacity: d.saving ? 0.6 : 1 }}
                          >
                            {d.saving ? 'Saving…' : 'Save'}
                          </button>
                        )}

                        {!d.dirty && d.id && (
                          <div className="text-center text-[10px] font-semibold" style={{ color: p.color }}>
                            ✓ Saved
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom CTA */}
      <div className="mt-6 p-4 rounded-2xl" style={{ background: 'rgba(220,38,38,0.05)', border: '1.5px solid rgba(220,38,38,0.18)' }}>
        <p className="text-sm font-bold mb-1" style={{ color: 'var(--deep)' }}>
          {coveredCount === 0 ? 'Not sure what you have?' : coveredCount < 3 ? 'You may have gaps in your health cover' : 'Review your health cover with an adviser'}
        </p>
        <p className="text-xs mb-4 leading-relaxed" style={{ color: 'var(--text-2)' }}>
          {coveredCount === 0
            ? 'Many South Africans are unsure exactly what health products they hold — especially when some are employer-provided. Your adviser can review your benefits statement and give you a clear picture.'
            : 'Your adviser will review what you have disclosed, check your plan options and benefit levels, and identify any gaps — including whether you need gap cover, a plan upgrade, or a top-up product.'}
        </p>
        <a href={WA} target="_blank" rel="noreferrer"
          className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl text-sm font-semibold text-white"
          style={{ background: '#DC2626' }}>
          Discuss my health cover →
        </a>
      </div>

      <p className="mt-4 text-[10px] text-center leading-relaxed px-2" style={{ color: 'rgba(13,44,26,0.3)' }}>
        This page is for educational purposes only and does not constitute financial advice. All Partridg3 advisers are independently licensed under the FAIS Act (No. 37 of 2002).
      </p>
    </div>
  );
}
