import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useEngagementTracker } from '../hooks/useEngagementTracker';
import { useCurrentClient } from '../hooks/useCurrentClient';
import {
  ageFromSaId, bandForAge, buildPillars, buildProjectedPillars, parseRandAmount,
  type FnaForScoring, type Pillar, type ChosenOption, type BandWeights,
} from '../lib/wellnessScore';

type Policy = { product_type: string; insurer: string | null; status: string; };

// Which wellnessScore.ts pillar backs each benefit card's ring. income_temp
// and income_perm share the same 'ip' pillar — the engine tracks combined
// income protection, not temp/perm separately — so both cards show the same
// figure with a label making that explicit.
const RING_PILLAR: Record<string, keyof BandWeights> = {
  funeral: 'funeral', life: 'life', severe_illness: 'dd', disability: 'cd',
  income_temp: 'ip', income_perm: 'ip',
};

function MiniRing({ score, color, icon, size = 44 }: { score: number; color: string; icon: string; size?: number }) {
  const r = (size - 6) / 2, cx = size / 2, cy = size / 2, sw = 4;
  const circ = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={`${color}18`} strokeWidth={sw} />
      <circle cx={cx} cy={cy} r={r} fill="none"
        stroke={color} strokeWidth={sw} strokeLinecap="round"
        strokeDasharray={`${Math.min(score, 100) / 100 * circ} ${circ}`}
        strokeDashoffset={circ * 0.25}
        style={{ transition: 'stroke-dasharray 1s cubic-bezier(0.22,1,0.36,1)' }} />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.34}>{icon}</text>
    </svg>
  );
}

const WA = `https://wa.me/${import.meta.env.VITE_WA_NUMBER || '27718810266'}?text=${encodeURIComponent('Hi, I\'d like to discuss my life insurance cover.')}`;

const BENEFITS = [
  {
    id: 'funeral',
    productTypes: ['FUNERAL'],
    icon: '🕊️',
    color: '#7C3AED',
    name: 'Funeral Cover',
    tagline: 'Immediate cash when your family needs it most',
    what: 'A lump-sum benefit paid within 24–48 hours of death — for the insured person and often for nominated family members.',
    pays: 'On death. No waiting for an estate to wind up. The policy pays directly to the nominated beneficiary.',
    why: 'Funerals in South Africa cost between R15,000 and R80,000. Without cover, families are forced to borrow money, use stokvel savings, or delay the burial. Funeral cover removes that financial panic during the worst week of your family\'s life.',
    note: 'Tip: Check whether your funeral policy covers extended family — parents, siblings, in-laws — and whether the benefit keeps pace with inflation.',
  },
  {
    id: 'life',
    productTypes: ['LIFE'],
    icon: '🛡️',
    color: '#059669',
    name: 'Life Cover',
    tagline: 'Replaces your income and clears your debts when you are gone',
    what: 'A large lump sum paid to your beneficiaries on your death. It is designed to replace years of lost income, settle outstanding debts, and fund your family\'s future.',
    pays: 'On death of the life insured. The lump sum goes to your nominated beneficiaries — not into your estate (which avoids executor fees and delays).',
    why: 'If you earn R35,000 a month and have dependants, your family loses R420,000 a year when you die. A life cover policy of R4–6 million bridges that gap — paying off the home loan, funding school fees, and keeping your household running without you.',
    note: 'Tip: Life cover should be reviewed every time your income grows, you take on new debt, or a dependant is added. Most South Africans are significantly underinsured.',
  },
  {
    id: 'severe_illness',
    productTypes: ['DREAD_DISEASE', 'CRITICAL_ILLNESS', 'SEVERE_ILLNESS'],
    icon: '🩺',
    color: '#DC2626',
    name: 'Severe Illness Cover',
    tagline: 'A lump sum when a diagnosis changes everything',
    what: 'Also called dread disease or critical illness cover. Pays a lump sum on diagnosis of specified severe conditions — cancer, heart attack, stroke, organ failure, and others defined in the policy.',
    pays: 'On diagnosis of a covered condition — not on death. You receive the money while you are alive and can use it however you choose.',
    why: 'A cancer diagnosis does not just bring medical costs — it brings reduced income, lifestyle changes, travel for treatment, home modifications, and often the need for private care. A R1–2 million lump sum gives you financial freedom to focus on recovery without selling assets or going into debt.',
    note: 'Tip: Policies differ significantly on how many conditions are covered and how severe the illness must be before payment triggers. Your adviser compares severity definitions across providers.',
  },
  {
    id: 'disability',
    productTypes: ['DISABILITY', 'DISABILITY_LUMP_SUM'],
    icon: '♿',
    color: '#2563EB',
    name: 'Disability Cover',
    tagline: 'A lump sum if you can never return to your occupation',
    what: 'Pays a lump sum if you become permanently disabled and cannot perform your own occupation. The money is yours to use — pay off debt, modify your home, fund care, or invest for future income.',
    pays: 'On confirmation of permanent disability — typically after a waiting period and medical assessment. The payment is a once-off lump sum, not a monthly income.',
    why: 'A 35-year-old who is permanently disabled loses 30 years of future earnings. A lump sum of R5–8 million can clear a bond, fund a care arrangement, and invest the remainder to generate income — restoring financial independence even when physical independence is lost.',
    note: 'Tip: Disability cover and income protection work together — disability cover is for permanent situations; income protection is for temporary inability to work. Both are necessary.',
  },
  {
    id: 'income_temp',
    productTypes: ['INCOME_PROTECTION', 'INCOME_PROTECTION_TEMP', 'TIP'],
    icon: '💊',
    color: '#0891B2',
    name: 'Income Protection (Temporary)',
    tagline: 'Your salary continues when illness or injury stops you working',
    what: 'Pays a monthly benefit — typically up to 75% of your gross income — for the period you are temporarily unable to work due to illness or injury, until you recover or until the benefit term ends.',
    pays: 'Monthly, after a waiting period (usually 30–90 days depending on your policy). Continues until you return to work or the policy benefit period expires.',
    why: 'Employer sick leave runs out after 3–6 months. If a surgery, accident, or illness keeps you off work for 6–18 months, your bond, car, and school fees do not pause. Temporary income protection keeps everything running while you recover — without burning your savings or taking loans.',
    note: 'Tip: The waiting period you choose directly affects your premium. Longer waiting periods = lower cost. Choose a waiting period your emergency fund can bridge.',
  },
  {
    id: 'income_perm',
    productTypes: ['INCOME_PROTECTION_PERM', 'PIP', 'PERMANENT_DISABILITY_INCOME'],
    icon: '📅',
    color: '#D97706',
    name: 'Income Protection (Permanent)',
    tagline: 'A monthly income for life if you can never work again',
    what: 'Pays a monthly benefit for the rest of your working life — or to a specified age, typically 65 — if you are permanently unable to perform your own occupation. Unlike disability lump sum cover, this pays monthly, not once-off.',
    pays: 'Monthly, ongoing, from confirmation of permanent disability until recovery or until the policy expiry age (usually 65). Benefit increases annually with inflation.',
    why: 'A permanent disability lump sum can be spent or mismanaged. A monthly income that matches your salary gives you predictable financial security for decades. For professionals where human capital is their greatest asset, permanent income protection is essential.',
    note: 'Tip: Own-occupation definitions (you cannot do YOUR specific job) are broader protection than any-occupation definitions (you cannot do any job at all). Your adviser will ensure you get the right definition.',
  },
  {
    id: 'education',
    productTypes: ['EDUCATION', 'EDUCATION_PROTECTOR', 'EDU_COVER'],
    icon: '🎓',
    color: '#0D9488',
    name: 'Education Protector',
    tagline: 'Your children\'s education is funded — no matter what happens to you',
    what: 'Pays either a lump sum or ongoing monthly contributions to fund your children\'s education if you die, become disabled, or are diagnosed with a severe illness. Some policies pay directly to the school or university.',
    pays: 'On a covered event — death, disability, or severe illness of the premium payer. Structured to cover school fees, university costs, and related education expenses for each nominated child.',
    why: 'Education is the most valuable asset you can give your child. Without this cover, a disability or death can force children to drop out of school or give up university aspirations. An education protector ring-fences those costs separately from everything else — so that no matter what happens, your children finish what they started.',
    note: 'Tip: Review the cover amount every 2–3 years. University costs in South Africa increase at roughly 8–10% per year. The amount that feels adequate today may fall short by the time your child gets there.',
  },
];

export default function Life() {
  const navigate = useNavigate();
  const { trackExpand } = useEngagementTracker('life');
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pillars, setPillars] = useState<Pillar[] | null>(null);
  const { saId, loading: clientLoading } = useCurrentClient();

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    async function load() {
      const [policyRes, fnaRes] = await Promise.all([
        supabase.from('policies').select('product_type,insurer,status').eq('client_sa_id', saId!).neq('status', 'CANCELLED'),
        supabase.from('fna_records').select(`
            id,
            lc_existing_cover, employer_group_life,
            lc_system_recommendation, lc_adviser_recommendation,
            dd_existing_cover, dd_system_recommendation, dd_adviser_recommendation,
            cd_existing_cover, cd_system_recommendation, cd_adviser_recommendation,
            tip_existing_monthly_benefit, tip_system_recommendation, tip_adviser_recommendation,
            pip_existing_monthly_benefit, pip_system_recommendation, pip_adviser_recommendation,
            ret_fv_savings, ret_fv_contributions, ret_target_capital,
            ef_existing_liquid_savings, ef_system_recommendation, ef_adviser_recommendation,
            est_liquid_assets, est_life_cover_in_estate, est_total_settlement,
            will_exists, will_last_updated,
            employer_group_ip_monthly, employer_group_disability_monthly, employer_group_funeral,
            fna_funeral_members(existing_cover, recommended_cover),
            sti_vehicles_insured, sti_buildings_insured, sti_contents_insured, sti_portables_insured,
            sti_uninsured_flag, sti_underinsured_flag,
            health_has_gap_cover, health_has_health_insurance, health_gap_flag, health_uninsured_flag
          `)
          .eq('client_sa_id', saId!)
          .order('created_at', { ascending: false })
          .limit(1)
          .single(),
      ]);

      setPolicies((policyRes.data as Policy[]) || []);

      if (fnaRes.data) {
        const fna = fnaRes.data as unknown as FnaForScoring & { id: string };
        const band = bandForAge(ageFromSaId(saId!));
        const base = buildPillars(fna, band);

        const { data: compData } = await supabase
          .from('fna_policy_comparisons').select('pillar, options, chosen_option_label')
          .eq('fna_id', fna.id).not('chosen_option_label', 'is', null).neq('chosen_option_label', '');
        const chosen: ChosenOption[] = [];
        (compData || []).forEach((row: { pillar: string; options: unknown; chosen_option_label: string }) => {
          const opts = Array.isArray(row.options) ? row.options as { label: string; provider: string; product: string; cover: string; premium: string }[] : [];
          const picked = opts.find(o => o.label === row.chosen_option_label);
          if (picked) {
            chosen.push({
              pillar: row.pillar, provider: picked.provider, product: picked.product,
              cover: parseRandAmount(picked.cover), premium: parseRandAmount(picked.premium),
            });
          }
        });

        setPillars(chosen.length ? buildProjectedPillars(base, chosen) : base);
      }

      setLoading(false);
    }
    load();
  }, [clientLoading, saId]);

  function ringFor(benefitId: string): Pillar | null {
    const key = RING_PILLAR[benefitId];
    if (!key || !pillars) return null;
    const p = pillars.find(x => x.key === key);
    if (!p || p.notApplicable || p.need === null || p.need <= 0) return null;
    return p;
  }

  function getPolicy(productTypes: string[]) {
    return policies.find(p => productTypes.includes(p.product_type));
  }

  const activeCount = BENEFITS.filter(b => getPolicy(b.productTypes)).length;

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Back */}
      <button
        onClick={() => navigate('/dashboard')}
        className="flex items-center gap-1.5 text-xs mb-5 transition-colors"
        style={{ color: 'var(--text-2)' }}
      >
        ← Back
      </button>

      {/* Header */}
      <div className="mb-5">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl"
            style={{ background: 'rgba(5,150,105,0.12)', border: '1px solid rgba(5,150,105,0.2)' }}>
            🛡️
          </div>
          <div>
            <h1 className="text-xl font-bold leading-tight" style={{ color: 'var(--deep)' }}>Life Insurance</h1>
            <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>7 benefits · {activeCount} active</p>
          </div>
        </div>
        <p className="text-sm mt-3 leading-relaxed" style={{ color: 'var(--text-2)' }}>
          Life insurance is not one product — it is seven distinct benefits that each protect against a different risk. Understanding what each one does helps you have a more informed conversation with your adviser about where your gaps are.
        </p>
      </div>

      {/* Coverage bar */}
      {activeCount > 0 && (
        <div className="mb-5 p-4 rounded-2xl" style={{ background: 'rgba(5,150,105,0.06)', border: '1.5px solid rgba(5,150,105,0.2)' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--deep)' }}>Benefits in place</span>
            <span className="text-xs font-bold" style={{ color: '#059669' }}>{activeCount} of {BENEFITS.length}</span>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'rgba(5,150,105,0.12)' }}>
            <div
              className="h-2 rounded-full transition-all"
              style={{ width: `${(activeCount / BENEFITS.length) * 100}%`, background: 'linear-gradient(90deg,#059669,#34D399)' }}
            />
          </div>
        </div>
      )}

      {/* Benefit cards */}
      <div className="space-y-3">
        {BENEFITS.map(b => {
          const policy = getPolicy(b.productTypes);
          const isActive = !!policy;
          const isOpen = expanded === b.id;
          const ring = ringFor(b.id);
          const ringPct = ring?.score ?? null;
          const isIpPillar = RING_PILLAR[b.id] === 'ip';

          return (
            <div
              key={b.id}
              className="rounded-2xl overflow-hidden transition-all"
              style={{
                border: isActive ? `1.5px solid ${b.color}30` : '1px solid rgba(13,44,26,0.08)',
                background: isActive ? `${b.color}06` : 'rgba(255,255,255,0.7)',
                boxShadow: isActive ? `0 2px 12px ${b.color}10` : 'none',
              }}
            >
              {/* Card header — always visible */}
              <button
                className="w-full text-left px-4 py-4"
                onClick={() => { if (!isOpen) trackExpand(b.id); setExpanded(isOpen ? null : b.id); }}
              >
                <div className="flex items-start gap-3">
                  {ring ? (
                    <MiniRing score={ringPct ?? 0} color={b.color} icon={b.icon} />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0 mt-0.5"
                      style={{ background: `${b.color}15`, border: `1px solid ${b.color}20` }}
                    >
                      {b.icon}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold leading-tight" style={{ color: 'var(--deep)' }}>{b.name}</div>
                        <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>{b.tagline}</div>
                        {ring && (
                          <div className="text-[10px] font-semibold mt-1" style={{ color: b.color }}>
                            {ringPct}% of recommended cover in place
                            {isIpPillar && ' · combined temporary + permanent'}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {isActive ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                            style={{ background: `${b.color}15`, color: b.color, border: `1px solid ${b.color}25` }}>
                            Active
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                            style={{ background: 'rgba(156,163,175,0.15)', color: '#9CA3AF', border: '1px solid rgba(156,163,175,0.2)' }}>
                            Not in place
                          </span>
                        )}
                        <span className="text-[10px]" style={{ color: 'var(--text-2)', opacity: 0.5 }}>
                          {isOpen ? '▲' : '▼'}
                        </span>
                      </div>
                    </div>
                    {isActive && policy?.insurer && (
                      <div className="mt-1.5 text-[10px] font-semibold" style={{ color: b.color }}>
                        {policy.insurer}
                      </div>
                    )}
                  </div>
                </div>
              </button>

              {/* Expanded detail */}
              {isOpen && (
                <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: `${b.color}15` }}>

                  <div className="pt-3 space-y-3">
                    {/* What it is */}
                    <div className="p-3 rounded-xl" style={{ background: `${b.color}08` }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: b.color }}>
                        What it is
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.what}</p>
                    </div>

                    {/* When it pays */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(13,44,26,0.03)', border: '1px solid rgba(13,44,26,0.06)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>
                        When it pays
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.pays}</p>
                    </div>

                    {/* Why it matters */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(13,44,26,0.03)', border: '1px solid rgba(13,44,26,0.06)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>
                        Why it matters
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.why}</p>
                    </div>

                    {/* Adviser tip */}
                    <div className="p-3 rounded-xl flex gap-2" style={{ background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)' }}>
                      <span className="text-sm flex-shrink-0">💡</span>
                      <p className="text-[11px] leading-relaxed" style={{ color: '#92672A' }}>{b.note}</p>
                    </div>
                  </div>

                  {/* CTA */}
                  <a
                    href={WA}
                    target="_blank" rel="noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold"
                    style={{
                      background: isActive ? `${b.color}10` : '#059669',
                      color: isActive ? b.color : '#fff',
                      border: isActive ? `1.5px solid ${b.color}25` : 'none',
                    }}
                  >
                    {isActive ? `Discuss my ${b.name} →` : `Ask about ${b.name} →`}
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Group benefits link */}
      <div className="mt-5">
        <button
          onClick={() => navigate('/group-benefits')}
          className="w-full p-4 rounded-2xl text-left flex items-center gap-3 transition-all"
          style={{ background: 'rgba(124,58,237,0.05)', border: '1.5px solid rgba(124,58,237,0.18)' }}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
            style={{ background: 'rgba(124,58,237,0.12)' }}>🏢</div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>Corporate / Group Benefits</div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>Review what your employer provides — and where the gaps are</div>
          </div>
          <span className="text-sm flex-shrink-0" style={{ color: '#7C3AED' }}>→</span>
        </button>
      </div>

      {/* Policy schedules — uploaded from Documents, not here */}
      <button
        onClick={() => navigate('/documents')}
        className="w-full mt-5 p-4 rounded-2xl text-left flex items-center gap-3 transition-all"
        style={{ background: 'rgba(5,150,105,0.04)', border: '1.5px solid rgba(5,150,105,0.18)' }}
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
          style={{ background: 'rgba(5,150,105,0.12)' }}>📄</div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>Policy Schedules</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>Upload and view your life policy documents in Documents</div>
        </div>
        <span className="text-sm flex-shrink-0" style={{ color: '#059669' }}>→</span>
      </button>

      {/* Bottom CTA */}
      <div className="mt-5 p-4 rounded-2xl text-center" style={{ background: 'rgba(5,150,105,0.06)', border: '1.5px solid rgba(5,150,105,0.2)' }}>
        <p className="text-sm font-semibold mb-1" style={{ color: 'var(--deep)' }}>Not sure what you need?</p>
        <p className="text-xs mb-4" style={{ color: 'var(--text-2)' }}>
          Your adviser runs a full Financial Needs Analysis that calculates the exact cover amount required for each benefit — based on your income, dependants, debts, and goals.
        </p>
        <a
          href={WA}
          target="_blank" rel="noreferrer"
          className="inline-block px-6 py-3 rounded-xl text-sm font-semibold text-white"
          style={{ background: '#059669' }}
        >
          Discuss my life cover →
        </a>
      </div>

      <p className="mt-4 text-[10px] text-center leading-relaxed px-2" style={{ color: 'rgba(13,44,26,0.3)' }}>
        This page is for educational purposes only and does not constitute financial advice. All Partridg3 advisers are independently licensed under the FAIS Act (No. 37 of 2002).
      </p>
    </div>
  );
}
