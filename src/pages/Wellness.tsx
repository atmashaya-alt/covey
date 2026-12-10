import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import {
  ageFromSaId, bandForAge, AGE_BANDS,
  buildPillars, overallScore,
  scoreColor, scoreLabel, scoreBand,
  buildProjectedPillars, totalChosenPremium, buildInterventions,
  parseRandAmount, COMPARISON_PILLAR_LABEL, NON_MONETARY_PILLARS,
  type AgeBand, type Pillar, type FnaForScoring, type ChosenOption,
} from '../lib/wellnessScore';

// ─── Pillar → collaborator_insights category mapping ──────────────────────────

const PILLAR_TO_CATEGORY: Record<string, string> = {
  life:    'Life Cover',
  funeral: 'Life Cover',
  ret:     'Retirement Planning',
  ip:      'Disability Cover',
  cd:      'Disability Cover',
  dd:      'Disability Cover',
  est:     'Estate Planning',
  will:    'Estate Planning',
  ef:      'General Finance',
  sti:     'General Finance',
  health:  'General Finance',
};

// ─── Extended type for Wellness page (adds display-only fields) ────────────────

interface FnaSnapshot extends FnaForScoring {
  id: string;
  gap_analysis_sent_at: string;
  client_name: string;
  adviser_executive_summary: string | null;
  // Budget
  gross_monthly_income: number;
  ef_monthly_essential_expenses: number;
  ret_monthly_contribution: number;
  health_total_monthly: number;
  // TFSA
  inv_tfsa_lifetime_used: number;
  // Retirement income target — derived from target capital + drawdown rate,
  // since there's no ret_target_income column on fna_records.
  ret_drawdown_rate: number | null;
  ret_retirement_age: number;
  ret_current_age: number;
  // Education — lump sum the adviser has factored into the life cover need
  lc_education_lump_sum: number;
  // medical_aid_scheme is already in FnaForScoring; no re-declaration needed
}

// ─── Visual helpers ────────────────────────────────────────────────────────────

function fmt(n: number) {
  return 'R ' + Math.round(n).toLocaleString('en-ZA');
}

function WellnessRing({ score }: { score: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame: number;
    const start = performance.now();
    const duration = 1400;
    function step(now: number) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(eased * score));
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [score]);

  const r = 80, cx = 96, cy = 96, sw = 14;
  const circ = 2 * Math.PI * r;
  const col = scoreColor(score);
  const filled = (display / 100) * circ;

  return (
    <div className="relative flex-shrink-0" style={{ width: 192, height: 192 }}>
      <svg viewBox="0 0 192 192" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(13,31,25,0.055)" strokeWidth={sw} />
        <circle cx={cx} cy={cy} r={r} fill="none"
          stroke={col} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={`${filled} ${circ}`}
          style={{ filter: `drop-shadow(0 0 9px ${col}4D)` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-black tabular-nums leading-none" style={{ fontSize: 48, letterSpacing: '-0.03em', color: col }}>
          {display}<span style={{ fontSize: 21, fontWeight: 800 }}>%</span>
        </div>
        <div className="text-[9px] font-bold uppercase tracking-widest mt-1.5" style={{ color: 'var(--text-2)' }}>
          Protected
        </div>
      </div>
    </div>
  );
}

function PillarRow({ p }: { p: Pillar }) {
  const s = p.score;
  const col = s !== null ? scoreColor(s) : '#9CA3AF';
  const unit = p.monthly ? '/mo' : '';

  if (p.notApplicable) {
    return (
      <div className="py-3.5" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-base flex-shrink-0 opacity-30"
            style={{ background: `${p.color}08` }}>
            {p.icon}
          </div>
          <div className="flex-1">
            <span className="text-[12px] font-medium opacity-40" style={{ color: 'var(--deep)' }}>{p.label}</span>
            <div className="text-[9px] opacity-30" style={{ color: 'var(--text-2)' }}>
              {p.sublabel ?? 'Not applicable at this life stage'}
            </div>
          </div>
          <span className="text-[9px] italic opacity-30" style={{ color: 'var(--text-2)' }}>N/A</span>
        </div>
      </div>
    );
  }

  return (
    <div className="py-4" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
      <div className="flex items-start justify-between mb-2 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-base flex-shrink-0"
            style={{ background: `${p.color}12`, border: `1px solid ${p.color}20` }}>
            {p.icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[13px] font-semibold" style={{ color: 'var(--deep)' }}>{p.label}</span>
              {p.adviserSet && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{ background: 'rgba(5,150,105,0.08)', color: '#059669', border: '1px solid rgba(5,150,105,0.15)' }}>
                  Adviser rec
                </span>
              )}
              {p.groupCredit && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{ background: 'rgba(37,99,235,0.07)', color: '#2563EB', border: '1px solid rgba(37,99,235,0.12)' }}>
                  Group benefit included
                </span>
              )}
            </div>
            {p.sublabel && (
              <div className="text-[9px] mt-0.5" style={{ color: 'var(--text-2)' }}>{p.sublabel}</div>
            )}
            {p.groupCredit && (
              <div className="text-[9px] mt-0.5 font-medium" style={{ color: '#2563EB' }}>
                {p.groupCredit}
              </div>
            )}
          </div>
        </div>
        <div className="flex-shrink-0 text-right">
          {s !== null ? (
            <div>
              <span className="text-[15px] font-bold tabular-nums" style={{ color: col }}>{s}%</span>
              <div className="text-[8px] mt-0.5" style={{ color: 'var(--text-2)' }}>{p.weight}% weight</div>
            </div>
          ) : (
            <span className="text-[11px]" style={{ color: '#9CA3AF' }}>Not assessed</span>
          )}
        </div>
      </div>

      {p.need && p.need > 0 ? (
        <>
          <div className="w-full rounded-full h-2 overflow-hidden mb-2"
            style={{ background: 'rgba(13,31,25,0.07)' }}>
            <div className="h-2 rounded-full"
              style={{
                width: `${s ?? 0}%`,
                background: s !== null && s >= 100
                  ? `linear-gradient(90deg, ${col}, #047857)`
                  : col,
                transition: 'width 1.2s cubic-bezier(0.22,1,0.36,1)',
              }} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[9px]" style={{ color: 'var(--text-2)' }}>
              Have: <strong style={{ color: 'var(--deep)', fontVariantNumeric: 'tabular-nums' }}>
                {p.has > 0 ? fmt(p.has) + unit : 'None'}
              </strong>
            </span>
            <span className="text-[9px]" style={{ color: 'var(--text-2)' }}>
              Recommended: <strong style={{ color: 'var(--deep)', fontVariantNumeric: 'tabular-nums' }}>
                {fmt(p.need)}{unit}
              </strong>
            </span>
          </div>
        </>
      ) : (
        <div className="text-[10px] mt-1" style={{ color: '#9CA3AF' }}>
          {p.key === 'will'
            ? 'Ask your adviser about getting a will drafted.'
            : 'Not yet assessed — no recommendation on record.'}
        </div>
      )}
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function Wellness() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [fna,             setFna]             = useState<FnaSnapshot | null>(null);
  const [band,            setBand]            = useState<AgeBand>(AGE_BANDS[1]);
  const [age,             setAge]             = useState<number | null>(null);
  const [loading,         setLoading]         = useState(true);
  const [noFna,           setNoFna]           = useState(false);
  const [contextInsights, setContextInsights] = useState<{ id: string; title: string; body: string; category: string }[]>([]);
  const [chosenOptions,   setChosenOptions]   = useState<ChosenOption[]>([]);
  const [weightsOpen,     setWeightsOpen]     = useState(false);
  const [opportunitiesOpen, setOpportunitiesOpen] = useState(false);
  const [pillarsOpen,     setPillarsOpen]     = useState(false);

  useEffect(() => {
    if (clientLoading) return;
    async function load() {
      if (!user) return;
      const id: string = saId ?? '';
      const clientAge = ageFromSaId(id);
      setAge(clientAge);
      setBand(bandForAge(clientAge));

      if (!id) { setNoFna(true); setLoading(false); return; }

      const { data } = await supabase
        .from('fna_records')
        .select(`
          id,
          lc_existing_cover, employer_group_life,
          lc_system_recommendation, lc_adviser_recommendation, lc_adviser_motivation,
          dd_existing_cover, dd_system_recommendation, dd_adviser_recommendation, dd_adviser_motivation,
          cd_existing_cover, cd_system_recommendation, cd_adviser_recommendation, cd_adviser_motivation,
          tip_existing_monthly_benefit, tip_system_recommendation, tip_adviser_recommendation, tip_adviser_motivation,
          pip_existing_monthly_benefit, pip_system_recommendation, pip_adviser_recommendation, pip_adviser_motivation,
          ret_fv_savings, ret_fv_contributions, ret_target_capital, ret_drawdown_rate,
          ret_monthly_contribution, ret_current_age, ret_retirement_age, ret_adviser_notes,
          ef_existing_liquid_savings, ef_system_recommendation, ef_adviser_recommendation, ef_adviser_motivation,
          ef_monthly_essential_expenses,
          est_liquid_assets, est_life_cover_in_estate, est_total_settlement, est_adviser_notes,
          will_exists, will_last_updated,
          gap_analysis_sent_at, client_name, adviser_executive_summary,
          gross_monthly_income, health_total_monthly,
          inv_tfsa_lifetime_used, lc_education_lump_sum,
          employer_group_ip_monthly, employer_group_disability_monthly, employer_group_funeral,
          fna_funeral_members(existing_cover, recommended_cover),
          sti_vehicles_insured, sti_buildings_insured, sti_contents_insured, sti_portables_insured,
          sti_total_monthly, sti_uninsured_flag, sti_underinsured_flag,
          health_has_gap_cover, health_has_health_insurance, health_gap_flag, health_uninsured_flag
        `)
        .eq('client_sa_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (data) {
        const snap = data as FnaSnapshot;
        setFna(snap);

        // Quotes the client is leaning toward — chosen_option_label set on a
        // comparison means an option's been picked, whether or not the case
        // has actually been submitted/activated yet.
        const { data: comparisons } = await supabase
          .from('fna_policy_comparisons')
          .select('pillar, options, chosen_option_label')
          .eq('fna_id', snap.id)
          .not('chosen_option_label', 'is', null)
          .neq('chosen_option_label', '');
        const chosen: ChosenOption[] = [];
        (comparisons || []).forEach((row: { pillar: string; options: unknown; chosen_option_label: string }) => {
          const opts = Array.isArray(row.options) ? row.options as { label: string; provider: string; product: string; cover: string; premium: string }[] : [];
          const picked = opts.find(o => o.label === row.chosen_option_label);
          if (picked) {
            chosen.push({
              pillar: row.pillar, provider: picked.provider, product: picked.product,
              cover: parseRandAmount(picked.cover), premium: parseRandAmount(picked.premium),
            });
          }
        });
        setChosenOptions(chosen);

        // Persist the computed score to clients table
        const b = bandForAge(clientAge);
        const pillars = buildPillars(snap, b);
        const score = overallScore(pillars);
        supabase.from('clients').update({
          wellness_score: score,
          wellness_score_updated_at: new Date().toISOString(),
        }).eq('sa_id_number', id).then(() => {});
        // Contextual insights matched to client's top gap pillars (reuse b + pillars already computed)
        const gapCategories = [...new Set(
          pillars
            .filter(p => p.score !== null && !p.notApplicable && (p.score ?? 100) < 80 && p.weight > 0)
            .sort((a, x) => (a.score ?? 0) - (x.score ?? 0))
            .slice(0, 3)
            .map(p => PILLAR_TO_CATEGORY[p.key])
            .filter(Boolean),
        )];
        if (gapCategories.length > 0) {
          const { data: ins } = await supabase
            .from('collaborator_insights')
            .select('id,title,body,category')
            .eq('status', 'APPROVED')
            .in('category', gapCategories)
            .limit(3);
          if (ins?.length) setContextInsights(ins as { id: string; title: string; body: string; category: string }[]);
        }
      } else {
        setNoFna(true);
      }
      setLoading(false);
    }
    load();
  }, [clientLoading, user, saId]);

  // Computed here (unconditionally, before the early returns below) so this
  // stays a hook — previously recomputed inline after the returns, meaning
  // it re-ran on every render including ones triggered by unrelated state.
  const pillars = useMemo(() => (fna ? buildPillars(fna, band) : []), [fna, band]);
  const total   = useMemo(() => (fna ? overallScore(pillars) : 0), [fna, pillars]);

  // "Based on what you're leaning toward" — projected score if the quotes
  // the client has picked go ahead, plus what it'd still take to close the
  // rest of the gap.
  const projectedPillars = useMemo(
    () => (chosenOptions.length ? buildProjectedPillars(pillars, chosenOptions) : pillars),
    [pillars, chosenOptions],
  );
  const projectedTotal   = useMemo(() => overallScore(projectedPillars), [projectedPillars]);
  const totalPremium     = useMemo(() => totalChosenPremium(chosenOptions), [chosenOptions]);
  const interventions    = useMemo(
    () => (chosenOptions.length ? buildInterventions(projectedPillars, chosenOptions) : []),
    [projectedPillars, chosenOptions],
  );

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="skeleton h-16 rounded-2xl" />
      ))}
    </div>
  );

  if (noFna || !fna) return (
    <div className="px-4 pt-14 max-w-lg mx-auto text-center">
      <div className="text-5xl mb-4">📋</div>
      <h2 className="text-lg font-bold mb-2" style={{ color: 'var(--deep)' }}>
        No FNA on record yet
      </h2>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
        Your Financial Needs Analysis session with your adviser hasn't been captured yet.
        Once your FNA is complete your wellness score and gap analysis will appear here automatically.
      </p>
    </div>
  );

  const active  = pillars.filter(p => p.score !== null && !p.notApplicable && p.weight > 0);
  const gaps    = pillars
    .filter(p => p.score !== null && !p.notApplicable && p.weight > 0 && p.score < 100)
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));

  const sentDate = fna.gap_analysis_sent_at
    ? new Date(fna.gap_analysis_sent_at).toLocaleDateString('en-ZA', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : '';

  const hasAnyGroupBenefit = !!(
    fna.employer_group_life || fna.employer_group_ip_monthly || fna.employer_group_disability_monthly
    || fna.employer_group_funeral
  );

  return (
    <div className="px-4 pt-5 pb-8 max-w-lg mx-auto">

      {/* Header */}
      <div className="mb-5 fade-up">
        <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
          My Financial Plan
        </div>
        <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--deep)' }}>
          {fna.client_name ? `${fna.client_name.split(' ')[0]}'s Financial Picture` : 'Your Financial Picture'}
        </h1>
        {sentDate && (
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>
            Based on FNA completed {sentDate} · {active.length} of {pillars.filter(p => !p.notApplicable).length} pillars assessed
          </p>
        )}
      </div>

      {/* Adviser's executive summary — the plain-language "why" behind everything below */}
      {fna.adviser_executive_summary && (
        <div className="card p-5 mb-4 fade-up"
          style={{ background: 'linear-gradient(155deg, rgba(255,255,255,0.9), rgba(255,255,255,0.78))' }}>
          <div className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--text-2)' }}>
            From your adviser
          </div>
          <p className="text-[12px] leading-relaxed whitespace-pre-line" style={{ color: 'var(--deep)' }}>
            {fna.adviser_executive_summary}
          </p>
        </div>
      )}

      {/* Score ring */}
      <div className="card p-5 mb-4 fade-up delay-1">
        <div className="text-[10px] font-bold uppercase tracking-widest mb-5 text-center" style={{ color: 'var(--text-2)' }}>
          Your Wellness Score
        </div>
        <div className="flex flex-col items-center">
          <WellnessRing score={total} />
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full"
            style={{ background: `${scoreColor(total)}14`, border: `1px solid ${scoreColor(total)}30` }}>
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: scoreColor(total) }} />
            <span className="text-[11px] font-bold" style={{ color: scoreColor(total) }}>{scoreLabel(total)}</span>
          </div>
          <p className="text-[11px] max-w-[260px] leading-relaxed text-center mt-3" style={{ color: 'var(--text-2)' }}>
            {scoreBand(total)}
          </p>
        </div>
        <div className="mt-5 pt-4 grid grid-cols-3"
          style={{ borderTop: '1px solid rgba(13,31,25,0.06)' }}>
          {[
            { label: 'Assessed', value: active.length, suffix: `of ${pillars.filter(p => !p.notApplicable).length} pillars` },
            { label: 'At 100%',  value: pillars.filter(p => p.score === 100).length, suffix: pillars.filter(p => p.score === 100).length === 1 ? 'pillar' : 'pillars' },
            { label: 'Gaps',     value: gaps.length, suffix: gaps.length === 1 ? 'area' : 'areas' },
          ].map(({ label, value, suffix }, i) => (
            <div key={label} className="text-center px-1"
              style={{ borderLeft: i > 0 ? '1px solid rgba(13,31,25,0.06)' : 'none' }}>
              <div className="text-xl font-extrabold tabular-nums leading-none" style={{ color: 'var(--deep)' }}>{value}</div>
              <div className="text-[10px] font-bold mt-1.5" style={{ color: 'var(--deep)' }}>{label}</div>
              <div className="text-[8px] mt-0.5" style={{ color: 'var(--text-2)' }}>{suffix}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Based on what you're leaning toward — projected score if the
          client's chosen quotes go ahead, not just cover already in force */}
      {chosenOptions.length > 0 && (
        <div className="card p-5 mb-4 fade-up delay-1"
          style={{ background: 'linear-gradient(155deg, rgba(5,150,105,0.06), rgba(5,150,105,0.01))', border: '1px solid rgba(5,150,105,0.15)' }}>
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
            Based on what you're leaning toward
          </div>
          <p className="text-[11px] mb-4 leading-relaxed" style={{ color: 'var(--text-2)' }}>
            If you go ahead with the quotes below, here's where that puts you.
          </p>

          <div className="flex items-center justify-center gap-4 mb-4">
            <div className="text-center">
              <div className="text-2xl font-bold tabular-nums" style={{ color: scoreColor(total) }}>{total}%</div>
              <div className="text-[9px]" style={{ color: 'var(--text-2)' }}>Today</div>
            </div>
            <div className="text-xl" style={{ color: 'var(--text-2)' }}>→</div>
            <div className="text-center">
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: scoreColor(projectedTotal) }}>{projectedTotal}%</div>
              <div className="text-[9px] font-semibold" style={{ color: '#059669' }}>With these solutions</div>
            </div>
          </div>

          <div className="space-y-0 mb-3">
            {chosenOptions.map((c, i) => (
              <div key={`${c.pillar}-${i}`} className="flex items-center justify-between py-2"
                style={{ borderBottom: i < chosenOptions.length - 1 ? '1px solid rgba(13,31,25,0.06)' : 'none' }}>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>
                    {COMPARISON_PILLAR_LABEL[c.pillar] ?? c.pillar}
                  </div>
                  <div className="text-[9px]" style={{ color: 'var(--text-2)' }}>{c.provider} {c.product && `— ${c.product}`}</div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>{c.cover > 0 ? fmt(c.cover) : '—'}</div>
                  {c.premium > 0 && <div className="text-[9px] tabular-nums" style={{ color: 'var(--text-2)' }}>{fmt(c.premium)}/mo</div>}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl px-3 py-2.5 mb-1"
            style={{ background: 'rgba(5,150,105,0.08)', border: '1px solid rgba(5,150,105,0.15)' }}>
            <span className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>Total premium</span>
            <span className="text-[14px] font-extrabold tabular-nums" style={{ color: '#059669' }}>{fmt(totalPremium)}/mo</span>
          </div>

          {interventions.length > 0 && (
            <div className="mt-4 pt-4" style={{ borderTop: '1px solid rgba(13,31,25,0.08)' }}>
              <div className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--text-2)' }}>
                To reach 100% protection
              </div>
              <div className="space-y-2">
                {interventions.map(iv => (
                  <div key={iv.pillarKey} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm flex-shrink-0">{iv.icon}</span>
                      <span className="text-[11px]" style={{ color: 'var(--deep)' }}>{iv.label}</span>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-[10px] font-semibold tabular-nums" style={{ color: 'var(--text-2)' }}>
                        +{fmt(iv.remainingGap)}{iv.monthly ? '/mo' : ''}
                      </div>
                      {iv.estAdditionalPremium != null ? (
                        <div className="text-[9px] tabular-nums" style={{ color: '#D97706' }}>~{fmt(iv.estAdditionalPremium)}/mo more</div>
                      ) : (
                        <div className="text-[9px]" style={{ color: 'var(--text-2)' }}>quote needed</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[9px] mt-3 leading-relaxed" style={{ color: 'rgba(13,31,25,0.35)' }}>
                Additional premium is estimated from your chosen quotes' own rate per rand of cover — not a fresh quote. Your adviser will confirm actual pricing.
              </p>
            </div>
          )}
        </div>
      )}

      {/* What this means for you — human narrative */}
      {fna.gross_monthly_income > 0 && (() => {
        const annualIncome  = fna.gross_monthly_income * 12;
        const lifeCover     = Math.max(fna.lc_adviser_recommendation ?? 0, fna.lc_system_recommendation ?? 0);
        const lifeYears     = lifeCover > 0 && annualIncome > 0 ? Math.round(lifeCover / annualIncome) : 0;
        const ipMonthly     = Math.max(fna.tip_adviser_recommendation ?? 0, fna.pip_adviser_recommendation ?? 0);
        const ipPct         = ipMonthly > 0 ? Math.round((ipMonthly / fna.gross_monthly_income) * 100) : 0;
        // No ret_target_income column exists — derive a monthly income target
        // from the target retirement capital and the drawdown rate the FNA
        // used. ret_drawdown_rate is stored as a decimal fraction in the DB
        // (numeric(5,4) DEFAULT 0.035 — i.e. already 3.5%, not 3.5).
        const retTarget     = fna.ret_target_capital && fna.ret_drawdown_rate
          ? Math.round((fna.ret_target_capital * fna.ret_drawdown_rate) / 12)
          : null;
        const retAge        = fna.ret_retirement_age;

        const bullets = [
          lifeYears > 0 && lifeCover > 0 && {
            icon: '🛡️',
            text: `${fmt(lifeCover)} life cover — ${lifeYears} ${lifeYears === 1 ? 'year' : 'years'} of income replacement for your family if anything happens to you.`,
          },
          ipPct > 0 && {
            icon: '💼',
            text: `${ipPct}% of your income protected if you're unable to work — your family's lifestyle, preserved.`,
          },
          retTarget && retAge && {
            icon: '🌅',
            text: `Targeting ${fmt(retTarget)}/month in retirement at age ${retAge} — financial freedom on your terms.`,
          },
        ].filter(Boolean) as { icon: string; text: string }[];

        if (bullets.length === 0) return null;
        return (
          <div className="card p-5 mb-4 fade-up delay-1"
            style={{ background: 'linear-gradient(135deg, rgba(5,150,105,0.04), rgba(5,150,105,0.01))', border: '1px solid rgba(5,150,105,0.10)' }}>
            <div className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
              What this means for you
            </div>
            <div className="space-y-3">
              {bullets.map((b, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <span className="text-base flex-shrink-0 mt-0.5">{b.icon}</span>
                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--deep)' }}>{b.text}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* What you need to reach 100% */}
      {gaps.length > 0 && (
        <div className="card p-5 mb-4 fade-up delay-2">
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
            What you need to reach 100%
          </div>
          <p className="text-[11px] mb-4 leading-relaxed" style={{ color: 'var(--text-2)' }}>
            The cover and benefits below are what your FNA recommends to fully protect you and your family.
            These are benefit amounts — not premiums. Your adviser will source the best-priced solutions at your next appointment.
          </p>
          <div className="space-y-0">
            {gaps
              .filter(p => p.need && p.need > 0)
              .map((p, i, arr) => {
                const gap = p.need! - p.has;
                const unit = p.monthly ? '/mo' : '';
                return (
                  <div key={p.key}
                    className="py-3.5"
                    style={{ borderBottom: i < arr.length - 1 ? '1px solid rgba(13,31,25,0.06)' : 'none' }}>
                    <div className="flex items-center gap-3 mb-2.5">
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center text-base flex-shrink-0"
                        style={{ background: `${p.color}12`, border: `1px solid ${p.color}18` }}>
                        {p.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-semibold" style={{ color: 'var(--deep)' }}>{p.label}</div>
                        <div className="text-[9px]" style={{ color: 'var(--text-2)' }}>{p.weight}% of your wellness score</div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-[11px] font-bold tabular-nums" style={{ color: p.color }}>
                          {p.score}% covered
                        </div>
                      </div>
                    </div>

                    {NON_MONETARY_PILLARS.has(p.key) ? (
                      <div className="rounded-xl px-3 py-2.5"
                        style={{ background: `${p.color}08`, border: `1px solid ${p.color}18` }}>
                        <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: p.color }}>Status</div>
                        <div className="text-[11px] font-semibold" style={{ color: 'var(--deep)' }}>{p.sublabel}</div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl px-3 py-2.5 text-center"
                          style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.1)' }}>
                          <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: '#059669' }}>You have</div>
                          <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>
                            {p.has > 0 ? fmt(p.has) + unit : 'None'}
                          </div>
                        </div>
                        <div className="rounded-xl px-3 py-2.5 text-center"
                          style={{ background: 'rgba(13,31,25,0.04)', border: '1px solid rgba(13,31,25,0.07)' }}>
                          <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--text-2)' }}>You need</div>
                          <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>
                            {fmt(p.need!)}{unit}
                          </div>
                        </div>
                        <div className="rounded-xl px-3 py-2.5 text-center"
                          style={{ background: `${p.color}08`, border: `1px solid ${p.color}18` }}>
                          <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: p.color }}>Gap</div>
                          <div className="text-[11px] font-bold tabular-nums" style={{ color: p.color }}>
                            {gap > 0 ? fmt(gap) + unit : '✓ Met'}
                          </div>
                        </div>
                      </div>
                    )}
                    {p.motivation && (
                      <div className="mt-2.5 rounded-xl px-3 py-2.5"
                        style={{ background: 'rgba(13,31,25,0.03)', border: '1px solid rgba(13,31,25,0.06)' }}>
                        <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--text-2)' }}>Why</div>
                        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--deep)' }}>{p.motivation}</p>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          <div className="mt-4 pt-3 text-[9px] leading-relaxed"
            style={{ borderTop: '1px solid rgba(13,31,25,0.06)', color: 'rgba(13,31,25,0.35)' }}>
            Benefit amounts only. No premiums are shown here. Your adviser will present full premium detail
            at your presentation appointment after comparing solutions from multiple insurers.
          </div>

          {/* Why these weights — collapsed by default to keep the card focused */}
          <button
            onClick={() => setWeightsOpen(o => !o)}
            className="w-full flex items-center justify-between gap-2 mt-3 pt-3"
            style={{ borderTop: '1px solid rgba(13,31,25,0.06)' }}
          >
            <span className="text-[10px] font-semibold" style={{ color: 'var(--emerald)' }}>
              Why these weights?
            </span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
              style={{ flexShrink: 0, transition: 'transform 0.15s', transform: weightsOpen ? 'rotate(180deg)' : 'none' }}>
              <path d="M6 9l6 6 6-6" stroke="var(--emerald)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {weightsOpen && (
            <div className="mt-2.5 rounded-xl px-3 py-3" style={{ background: 'rgba(5,150,105,0.05)', border: '1px solid rgba(5,150,105,0.12)' }}>
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>
                  {band.label} stage · {band.tagline}
                </span>
                {age !== null && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold"
                    style={{ background: 'rgba(5,150,105,0.1)', color: '#059669' }}>
                    Age {age}
                  </span>
                )}
              </div>
              <p className="text-[10px] leading-relaxed mb-2" style={{ color: 'var(--text-2)' }}>
                {band.rationale}
              </p>
              <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                Pillar weights are calibrated to your <strong style={{ color: 'var(--emerald)' }}>
                {band.label.toLowerCase()} life stage</strong>. They shift as you move through life —
                a client at 28 should prioritise income protection; the same client at 58 should prioritise
                retirement and estate planning. Your adviser will present tailored solutions at your next appointment.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Group benefits note */}
      {hasAnyGroupBenefit && (
        <div className="rounded-2xl px-4 py-3 mb-4 fade-up delay-2"
          style={{ background: 'rgba(37,99,235,0.04)', border: '1px solid rgba(37,99,235,0.1)' }}>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm">🏢</span>
            <span className="text-[11px] font-bold" style={{ color: '#2563EB' }}>
              Employer group benefits included
            </span>
          </div>
          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
            Your score includes confirmed employer/group scheme benefits. These count toward your coverage
            just like individual policies — your workplace benefits are protecting you.
          </p>
        </div>
      )}

      {/* Budget & Cashflow */}
      {fna.gross_monthly_income > 0 && (
        <div className="card px-5 pt-4 pb-4 mb-4 fade-up delay-3">
          <div className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
            Budget & Cashflow
          </div>
          <div className="space-y-0">
            {[
              { label: 'Gross monthly income',      value:  fna.gross_monthly_income,                    sign: '+', color: '#059669' },
              { label: 'Living expenses',           value: -(fna.ef_monthly_essential_expenses || 0),    sign: '−', color: '#DC2626' },
              { label: 'Medical aid',               value: -(fna.health_total_monthly || 0), sign: '−', color: '#DC2626' },
              { label: 'Retirement savings',        value: -(fna.ret_monthly_contribution || 0),         sign: '−', color: '#DC2626' },
            ].map((row, i, arr) => row.value !== 0 && (
              <div key={row.label} className="flex items-center justify-between py-2.5"
                style={{ borderBottom: i < arr.length - 1 ? '1px solid rgba(13,31,25,0.06)' : 'none' }}>
                <span className="text-[12px]" style={{ color: 'var(--deep)' }}>{row.label}</span>
                <span className="text-[13px] font-bold tabular-nums" style={{ color: row.color }}>
                  {row.sign} {fmt(Math.abs(row.value))}
                </span>
              </div>
            ))}
          </div>
          {(() => {
            const free = fna.gross_monthly_income
              - (fna.ef_monthly_essential_expenses || 0)
              - (fna.health_total_monthly || 0)
              - (fna.ret_monthly_contribution || 0);
            return (
              <div className="mt-3 pt-3 flex items-center justify-between rounded-xl px-3 py-2.5"
                style={{ background: free > 0 ? 'rgba(5,150,105,0.07)' : 'rgba(220,38,38,0.06)', border: `1px solid ${free > 0 ? 'rgba(5,150,105,0.15)' : 'rgba(220,38,38,0.15)'}` }}>
                <span className="text-[12px] font-bold" style={{ color: 'var(--deep)' }}>
                  Available for protection
                </span>
                <span className="text-[15px] font-extrabold tabular-nums" style={{ color: free > 0 ? '#059669' : '#DC2626' }}>
                  {free > 0 ? '+' : '−'} {fmt(Math.abs(free))} /mo
                </span>
              </div>
            );
          })()}
          <p className="text-[9px] mt-3 leading-relaxed" style={{ color: 'var(--text-2)' }}>
            Our goal is maximum protection at the least possible premium. Your adviser will only recommend solutions that fit comfortably within this available amount.
          </p>
        </div>
      )}

      {/* Opportunities — benefits not yet taken, collapsed by default */}
      {(() => {
        const showWill      = !fna.will_exists;
        const showTfsa      = fna.inv_tfsa_lifetime_used != null;
        const showEducation = (fna.lc_education_lump_sum || 0) > 0;
        const count = [showWill, showTfsa, showEducation].filter(Boolean).length;
        if (count === 0) return null;

        // TFSA limits per SARS (sars.gov.za/types-of-tax/personal-income-tax/tax-free-investments):
        // annual limit increased R36,000 → R46,000 effective 1 March 2026 (2027 year of assessment).
        // Lifetime limit remains R500,000. Verify against SARS before relying on this elsewhere —
        // these figures change by Budget Speech, not on a fixed schedule.
        const tfsaUsed      = fna.inv_tfsa_lifetime_used || 0;
        const tfsaLimit     = 500000;
        const tfsaAnnualLimit = 46000;
        const tfsaRemaining = Math.max(0, tfsaLimit - tfsaUsed);
        const tfsaPct       = Math.min(100, Math.round((tfsaUsed / tfsaLimit) * 100));
        const tfsaAnnualRoom = Math.min(tfsaRemaining, tfsaAnnualLimit);
        const tfsaProjectedGrowth = Math.round(tfsaAnnualRoom * Math.pow(1.10, 10));

        return (
          <div className="mb-4 fade-up delay-3">
            <button
              onClick={() => setOpportunitiesOpen(o => !o)}
              className="w-full card p-4 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3">
                <div className="text-xl flex-shrink-0">🌱</div>
                <div>
                  <div className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>Opportunities</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>
                    {count} benefit{count !== 1 ? 's' : ''} you haven't taken yet
                  </div>
                </div>
              </div>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                style={{ flexShrink: 0, transition: 'transform 0.15s', transform: opportunitiesOpen ? 'rotate(180deg)' : 'none' }}>
                <path d="M6 9l6 6 6-6" stroke="var(--text-2)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {opportunitiesOpen && (
              <div className="space-y-3 mt-3">
                {/* Will Step Zero */}
                {showWill && (
                  <div className="rounded-2xl px-4 py-4"
                    style={{ background: 'rgba(124,58,237,0.05)', border: '1px solid rgba(124,58,237,0.15)' }}>
                    <div className="flex items-start gap-3">
                      <div className="text-xl flex-shrink-0">📜</div>
                      <div className="flex-1">
                        <div className="text-[12px] font-bold mb-1" style={{ color: '#7C3AED' }}>Step Zero — Get a Will</div>
                        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                          No will has been recorded. Without one, your estate is distributed by the Intestate Succession Act — not your wishes. This is the single most important step before any other planning.
                        </p>
                        <div className="mt-2 text-[10px] font-semibold" style={{ color: '#7C3AED' }}>
                          Ask your adviser to refer you to a wills specialist. →
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TFSA Opportunity */}
                {showTfsa && (
                  <div className="card px-5 pt-4 pb-4">
                    <div className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
                      TFSA Opportunity
                    </div>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div className="rounded-xl px-3 py-2.5 text-center"
                        style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.1)' }}>
                        <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: '#059669' }}>Used</div>
                        <div className="text-[13px] font-extrabold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(tfsaUsed)}</div>
                      </div>
                      <div className="rounded-xl px-3 py-2.5 text-center"
                        style={{ background: 'rgba(201,169,110,0.08)', border: '1px solid rgba(201,169,110,0.2)' }}>
                        <div className="text-[8px] font-bold uppercase tracking-wide mb-1" style={{ color: '#C9A96E' }}>Remaining</div>
                        <div className="text-[13px] font-extrabold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(tfsaRemaining)}</div>
                      </div>
                    </div>
                    <div className="w-full rounded-full h-2 overflow-hidden mb-2"
                      style={{ background: 'rgba(13,31,25,0.07)' }}>
                      <div className="h-2 rounded-full"
                        style={{ width: `${tfsaPct}%`, background: 'linear-gradient(90deg,#059669,#34D399)', transition: 'width 1s ease' }} />
                    </div>
                    <div className="flex justify-between text-[9px] mb-3" style={{ color: 'var(--text-2)' }}>
                      <span>{tfsaPct}% of lifetime allowance used</span>
                      <span>Limit: {fmt(tfsaLimit)}</span>
                    </div>
                    {tfsaRemaining > 0 && (
                      <div className="rounded-xl px-3 py-3"
                        style={{ background: 'rgba(5,150,105,0.05)', border: '1px solid rgba(5,150,105,0.12)' }}>
                        <div className="text-[10px] font-bold mb-1" style={{ color: '#059669' }}>
                          {fmt(tfsaAnnualRoom)}/year available · tax-free
                        </div>
                        <p className="text-[9px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                          At 10% annual growth, {fmt(tfsaAnnualRoom)} contributed this year becomes approximately {fmt(tfsaProjectedGrowth)} in 10 years — completely tax-free. Every unused year is an allowance you never get back.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Education funding opportunity */}
                {showEducation && (
                  <div className="rounded-2xl px-4 py-4"
                    style={{ background: 'rgba(13,148,136,0.05)', border: '1px solid rgba(13,148,136,0.18)' }}>
                    <div className="flex items-start gap-3">
                      <div className="text-xl flex-shrink-0">🎓</div>
                      <div className="flex-1">
                        <div className="text-[12px] font-bold mb-1" style={{ color: '#0D9488' }}>Education Funding</div>
                        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                          Your FNA has factored {fmt(fna.lc_education_lump_sum)} for your children's education into your life cover need.
                          If you have an existing investment or savings that isn't already earmarked for something else,
                          you could allocate it toward this goal instead of relying on life cover alone.
                        </p>
                        <div className="mt-2 text-[10px] font-semibold" style={{ color: '#0D9488' }}>
                          Discuss allocating an existing investment or savings with your adviser — this can be recorded in your Record of Advice. →
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Contextual Insights from Collaborator Hub */}
      {contextInsights.length > 0 && (
        <div className="mb-4 fade-up delay-3">
          <div className="text-[10px] font-bold uppercase tracking-widest mb-3 px-1" style={{ color: 'var(--text-2)' }}>
            Insights for you
          </div>
          <div className="space-y-3">
            {contextInsights.map(ins => (
              <div key={ins.id} className="card p-4">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                    style={{ background: 'rgba(5,150,105,0.08)', color: '#059669', border: '1px solid rgba(5,150,105,0.15)' }}>
                    {ins.category}
                  </span>
                  <span className="text-[9px]" style={{ color: 'var(--text-2)' }}>From a licensed Partridg3 professional</span>
                </div>
                <div className="text-[13px] font-bold leading-snug mb-1.5" style={{ color: 'var(--deep)' }}>
                  {ins.title}
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  {ins.body.length > 180 ? ins.body.slice(0, 180) + '…' : ins.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pillars — collapsed by default, the summary cards above already
          carry the headline numbers; this is the detail view for anyone
          who wants to see every pillar's weighting. */}
      <div className="card px-5 py-1 mb-4 fade-up delay-3 overflow-hidden">
        <button
          onClick={() => setPillarsOpen(o => !o)}
          className="w-full flex items-center justify-between gap-3 py-4"
        >
          <div className="text-left">
            <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
              All pillars
            </div>
            <div className="text-[12px] font-semibold mt-0.5" style={{ color: 'var(--deep)' }}>
              {band.label} weighting · {pillars.filter(p => !p.notApplicable).length} categories
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-[10px] font-semibold" style={{ color: 'var(--emerald)' }}>
              {pillarsOpen ? 'Hide' : 'View all'}
            </span>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
              style={{ transition: 'transform 0.2s', transform: pillarsOpen ? 'rotate(180deg)' : 'none' }}>
              <path d="M6 9l6 6 6-6" stroke="var(--emerald)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </button>
        {pillarsOpen && (
          <div className="pb-1">
            {pillars.map(p => <PillarRow key={p.key} p={p} />)}
            <div className="py-3 text-[9px]" style={{ color: 'var(--text-2)' }}>
              Weights reflect your life stage priorities. Pillars marked N/A are excluded from your score.
              Categories not yet assessed are excluded but the remaining weights are redistributed proportionally.
            </div>
          </div>
        )}
      </div>

      {/* Priority gaps */}
      {gaps.length > 0 && (
        <div className="card-hero p-5 fade-up delay-4">
          <div className="text-[10px] font-bold uppercase tracking-widest mb-3"
            style={{ color: 'rgba(52,211,153,0.5)' }}>
            Priority gaps · {gaps.length} area{gaps.length !== 1 ? 's' : ''}
          </div>
          <div className="space-y-3">
            {gaps.map(p => (
              <div key={p.key} className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                  style={{ background: 'rgba(255,255,255,0.06)' }}>
                  {p.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-semibold text-white">{p.label}</div>
                  <div className="w-full rounded-full h-1 mt-1 overflow-hidden"
                    style={{ background: 'rgba(255,255,255,0.08)' }}>
                    <div className="h-1 rounded-full"
                      style={{
                        width: `${p.score}%`,
                        background: scoreColor(p.score!),
                        transition: 'width 1.2s cubic-bezier(0.22,1,0.36,1)',
                      }} />
                  </div>
                </div>
                <div className="flex-shrink-0 text-right">
                  <div className="text-[13px] font-bold tabular-nums" style={{ color: scoreColor(p.score!) }}>
                    {p.score}%
                  </div>
                  <div className="text-[8px]" style={{ color: 'rgba(255,255,255,0.3)' }}>
                    {p.weight}% wt
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3.5 text-[10px] leading-relaxed"
            style={{ borderTop: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.35)' }}>
            Sorted worst-first. Your adviser will address each gap with full benefit and premium detail
            at your next appointment. This is a picture of your financial position, not advice.
          </div>
        </div>
      )}

      {gaps.length > 0 && (
        <a href="/priorities"
          className="card p-4 flex items-center justify-between gap-3 fade-up delay-4 no-underline">
          <div className="min-w-0">
            <div className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>Which of these matter most?</div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>
              Rank your gaps before your adviser requests quotes.
            </div>
          </div>
          <span className="text-[12px] font-semibold flex-shrink-0" style={{ color: 'var(--accent, #059669)' }}>Set priorities →</span>
        </a>
      )}

      {gaps.length === 0 && active.length > 0 && (
        <div className="card p-5 text-center fade-up delay-4">
          <div className="text-3xl mb-2">🎯</div>
          <div className="text-[13px] font-bold mb-1" style={{ color: 'var(--deep)' }}>
            Full coverage across all assessed pillars
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-2)' }}>
            Every assessed category meets the recommended level for your life stage. Your adviser will confirm this at your review.
          </div>
        </div>
      )}
    </div>
  );
}
