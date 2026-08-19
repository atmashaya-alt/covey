import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useEngagementTracker } from '../hooks/useEngagementTracker';
import { useCurrentClient } from '../hooks/useCurrentClient';
import {
  answersToScore,
  scoreToCategory,
  RISK_LABELS,
  WRAPPER_META,
  PURPOSE_LABELS,
  SOURCE_LABELS,
  type RiskCategory,
  type WrapperType,
} from '../lib/investmentHelpers';
import { catScore, scoreColor } from '../lib/wellnessScore';

type Tab = 'risk' | 'goals' | 'plan';

type RetirementFna = {
  ret_fv_savings: number | null;
  ret_fv_contributions: number | null;
  ret_target_capital: number | null;
  ret_retirement_age: number | null;
  ret_adviser_notes: string | null;
};

function fmtR(n: number) {
  return 'R ' + Math.round(n).toLocaleString('en-ZA');
}

const QUESTIONS = [
  {
    q: 'How would you describe your investment experience?',
    options: [
      'I have never invested before',
      'I have basic savings accounts only',
      'I have invested in unit trusts or an RA',
      'I actively invest across multiple asset classes',
    ],
  },
  {
    q: 'If your investment dropped 20% in value over 3 months, what would you do?',
    options: [
      'Sell everything immediately to prevent further loss',
      'Sell some and move to safer assets',
      'Hold and wait for recovery',
      'Buy more — this is a buying opportunity',
    ],
  },
  {
    q: 'How important is it that you can access your investment at any time?',
    options: [
      'Essential — I may need it at any moment',
      'Quite important — I may need it within 1 year',
      'Somewhat — I could wait 3–5 years if needed',
      'Not important — this money is locked away for the long term',
    ],
  },
  {
    q: 'What is your primary investment objective?',
    options: [
      'Protect my capital at all costs',
      'Generate stable income with modest growth',
      'Balanced growth and income over time',
      'Maximum long-term capital growth',
    ],
  },
  {
    q: 'How do you react when you see stock market news of a major crash?',
    options: [
      'Very anxious — I would move money to cash immediately',
      'Concerned — I would review my portfolio closely',
      'Calm — I understand markets recover over time',
      'Excited — downturns are investment opportunities',
    ],
  },
  {
    q: 'What best describes your investment time horizon?',
    options: [
      'Less than 2 years',
      '2 to 5 years',
      '5 to 10 years',
      'More than 10 years',
    ],
  },
];

const RETURN_OPTIONS = ['CPI+2%', 'CPI+4%', 'CPI+6%', '10%+ per annum', 'Market-linked (no target)'];
const PURPOSE_OPTIONS = [
  { value: 'RETIREMENT', label: 'Retirement savings' },
  { value: 'EDUCATION',  label: 'Education funding' },
  { value: 'PROPERTY',   label: 'Property purchase' },
  { value: 'WEALTH',     label: 'Long-term wealth building' },
  { value: 'INCOME',     label: 'Supplementary income' },
  { value: 'EMERGENCY',  label: 'Emergency / liquidity fund' },
  { value: 'OTHER',      label: 'Other' },
];
const SOURCE_OPTIONS = [
  { value: 'SAVINGS',       label: 'Personal savings' },
  { value: 'INHERITANCE',   label: 'Inheritance / gift' },
  { value: 'SALE_OF_ASSET', label: 'Sale of an asset' },
  { value: 'BONUS',         label: 'Employment bonus / windfall' },
  { value: 'BUSINESS',      label: 'Business proceeds' },
  { value: 'OTHER',         label: 'Other' },
];
const TAX_BRACKETS = [18, 26, 31, 36, 39, 41, 45];

interface Profile {
  id?: string;
  risk_score?: number;
  risk_category?: RiskCategory;
  risk_answers?: { q: number; a: number }[];
  targeted_return?: string;
  investment_term_years?: number;
  amount_type?: string;
  investment_amount?: number;
  recurring_frequency?: string;
  source_of_funds?: string;
  source_of_funds_detail?: string;
  investment_purpose?: string;
  investment_purpose_detail?: string;
  estimated_tax_bracket?: number;
}

interface Recommendation {
  id: string;
  created_at: string;
  wrapper: WrapperType;
  wrapper_detail?: string;
  rationale: string;
  status: string;
  suggested_wrapper?: WrapperType;
}

interface ChangeLog {
  id: string;
  logged_at: string;
  changed_by: string;
  change_summary: string;
}

export default function Investment() {
  const navigate = useNavigate();
  useEngagementTracker('investment');
  const { saId: hookSaId, loading: clientLoading } = useCurrentClient();
  const saId = hookSaId || '';
  const [tab, setTab] = useState<Tab>('risk');
  const [clientName, setClientName] = useState('');
  const [loading, setLoading] = useState(true);

  // Risk profile state
  const [answers, setAnswers] = useState<number[]>(Array(QUESTIONS.length).fill(0));
  const [answeredAll, setAnsweredAll] = useState(false);
  const [riskSaving, setRiskSaving] = useState(false);
  const [riskSaved, setRiskSaved] = useState(false);
  const [profile, setProfile] = useState<Profile>({});

  // Goals state
  const [goals, setGoals] = useState({
    targeted_return: '',
    investment_term_years: 5,
    amount_type: 'LUMP_SUM' as 'LUMP_SUM' | 'RECURRING',
    investment_amount: 0,
    recurring_frequency: 'MONTHLY',
    source_of_funds: '',
    source_of_funds_detail: '',
    investment_purpose: '',
    investment_purpose_detail: '',
    estimated_tax_bracket: 26,
  });
  const [goalsDirty, setGoalsDirty] = useState(false);
  const [goalsSaving, setGoalsSaving] = useState(false);
  const [goalsSaved, setGoalsSaved] = useState(false);

  // Plan state
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [changeLog, setChangeLog] = useState<ChangeLog[]>([]);

  // Retirement — reuses the same has/need engine as Life.tsx's risk-benefit
  // rings, sourced from fna_records (a separate concern from the risk
  // profile / goals / plan above, which live in investment_profiles).
  const [retirement, setRetirement] = useState<RetirementFna | null>(null);

  useEffect(() => {
    if (clientLoading) return;
    if (!hookSaId) { setLoading(false); return; }

    async function load(id: string) {
      const { data: client } = await supabase
        .from('clients')
        .select('full_name')
        .eq('sa_id_number', id)
        .maybeSingle();
      setClientName(client?.full_name || '');

      const [{ data: prof }, { data: recs }, { data: logs }, { data: fnaRet }] = await Promise.all([
        supabase.from('investment_profiles').select('*').eq('sa_id_number', id).maybeSingle(),
        supabase.from('investment_recommendations').select('*').eq('sa_id_number', id).order('created_at', { ascending: false }),
        supabase.from('investment_change_log').select('*').eq('sa_id_number', id).order('logged_at', { ascending: false }).limit(20),
        supabase.from('fna_records')
          .select('ret_fv_savings, ret_fv_contributions, ret_target_capital, ret_retirement_age, ret_adviser_notes')
          .eq('client_sa_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (fnaRet) setRetirement(fnaRet as RetirementFna);

      if (prof) {
        setProfile(prof);
        if (prof.risk_answers) {
          const savedAnswers = Array(QUESTIONS.length).fill(1);
          (prof.risk_answers as { q: number; a: number }[]).forEach(({ q, a }) => {
            savedAnswers[q] = a;
          });
          setAnswers(savedAnswers);
          setAnsweredAll(true);
        }
        setGoals({
          targeted_return: prof.targeted_return || '',
          investment_term_years: prof.investment_term_years || 5,
          amount_type: (prof.amount_type as 'LUMP_SUM' | 'RECURRING') || 'LUMP_SUM',
          investment_amount: prof.investment_amount || 0,
          recurring_frequency: prof.recurring_frequency || 'MONTHLY',
          source_of_funds: prof.source_of_funds || '',
          source_of_funds_detail: prof.source_of_funds_detail || '',
          investment_purpose: prof.investment_purpose || '',
          investment_purpose_detail: prof.investment_purpose_detail || '',
          estimated_tax_bracket: prof.estimated_tax_bracket || 26,
        });
      }

      if (recs && recs.length > 0) setRecommendation(recs[0] as Recommendation);
      if (logs) setChangeLog(logs as ChangeLog[]);
      setLoading(false);
    }
    load(hookSaId);
  }, [hookSaId, clientLoading]);

  function setAnswer(qi: number, ai: number) {
    const next = [...answers];
    next[qi] = ai + 1; // 1-4 scale
    setAnswers(next);
    setAnsweredAll(next.every(a => a > 0));
    setRiskSaved(false);
  }

  async function saveRiskProfile() {
    if (!answeredAll) return;
    setRiskSaving(true);
    const score = answersToScore(answers);
    const category = scoreToCategory(score);
    const riskAnswers = answers.map((a, i) => ({ q: i, a }));

    const payload = {
      sa_id_number: saId,
      risk_score: score,
      risk_category: category,
      risk_answers: riskAnswers,
      updated_at: new Date().toISOString(),
    };

    let savedId = profile.id;
    if (profile.id) {
      await supabase.from('investment_profiles').update(payload).eq('id', profile.id);
    } else {
      const { data } = await supabase.from('investment_profiles').insert(payload).select().single();
      savedId = data?.id;
    }

    await supabase.from('investment_change_log').insert({
      sa_id_number: saId,
      changed_by: 'CLIENT',
      entity_type: 'PROFILE',
      entity_id: savedId,
      change_summary: `Risk profile updated: ${RISK_LABELS[category].label} (score ${score})`,
      snapshot: payload,
    });

    setProfile(p => ({ ...p, ...payload, id: savedId }));
    setRiskSaving(false);
    setRiskSaved(true);
  }

  async function saveGoals() {
    setGoalsSaving(true);
    const payload = { ...goals, sa_id_number: saId, updated_at: new Date().toISOString() };

    let savedId = profile.id;
    if (profile.id) {
      await supabase.from('investment_profiles').update(goals).eq('id', profile.id);
    } else {
      const { data } = await supabase.from('investment_profiles').insert(payload).select().single();
      savedId = data?.id;
    }

    await supabase.from('investment_change_log').insert({
      sa_id_number: saId,
      changed_by: 'CLIENT',
      entity_type: 'PROFILE',
      entity_id: savedId,
      change_summary: `Investment goals updated: ${PURPOSE_LABELS[goals.investment_purpose] || 'goal'}, ${goals.investment_term_years}yr, ${goals.amount_type === 'LUMP_SUM' ? 'lump sum' : `monthly`} R${goals.investment_amount?.toLocaleString('en-ZA') || 0}`,
      snapshot: payload,
    });

    setProfile(p => ({ ...p, ...goals, id: savedId }));
    setGoalsDirty(false);
    setGoalsSaving(false);
    setGoalsSaved(true);
  }

  function updateGoal<K extends keyof typeof goals>(key: K, value: typeof goals[K]) {
    setGoals(g => ({ ...g, [key]: value }));
    setGoalsDirty(true);
    setGoalsSaved(false);
  }

  const score = answeredAll ? answersToScore(answers) : null;
  const category = score !== null ? scoreToCategory(score) : null;
  const riskMeta = category ? RISK_LABELS[category] : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-[#C9A96E] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-20">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/dashboard')}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(201,169,110,0.15)' }}
        >
          <span className="text-[#C9A96E] text-lg">←</span>
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#0D2C1A]">Investment Planning</h1>
          <p className="text-sm text-gray-500">Risk profile · Investment goals · Your plan</p>
        </div>
      </div>

      {/* Retirement — has/need ring, same engine as the risk-benefit rings on Life.tsx */}
      {retirement && (retirement.ret_target_capital ?? 0) > 0 && (() => {
        const has = (retirement.ret_fv_savings || 0) + (retirement.ret_fv_contributions || 0);
        const need = retirement.ret_target_capital!;
        const pct = catScore(has, need) ?? 0;
        const col = scoreColor(pct);
        return (
          <div className="rounded-2xl p-4 mb-6" style={{ background: 'rgba(13,44,26,0.03)', border: '1px solid rgba(13,44,26,0.08)' }}>
            <div className="flex items-center gap-3 mb-3">
              <svg width="44" height="44" viewBox="0 0 44 44" className="flex-shrink-0">
                <circle cx="22" cy="22" r="19" fill="none" stroke={`${col}18`} strokeWidth="4" />
                <circle cx="22" cy="22" r="19" fill="none" stroke={col} strokeWidth="4" strokeLinecap="round"
                  strokeDasharray={`${Math.min(pct, 100) / 100 * (2 * Math.PI * 19)} ${2 * Math.PI * 19}`}
                  strokeDashoffset={2 * Math.PI * 19 * 0.25} />
                <text x="22" y="22" textAnchor="middle" dominantBaseline="central" fontSize="15">🌅</text>
              </svg>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[#0D2C1A]">Retirement</div>
                <div className="text-[11px] font-semibold" style={{ color: col }}>
                  {pct}% of target retirement capital{retirement.ret_retirement_age ? ` by age ${retirement.ret_retirement_age}` : ''}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl px-3 py-2.5 text-center" style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.1)' }}>
                <div className="text-[8px] font-bold uppercase tracking-wide mb-1 text-[#059669]">Projected</div>
                <div className="text-[13px] font-extrabold text-[#0D2C1A]">{fmtR(has)}</div>
              </div>
              <div className="rounded-xl px-3 py-2.5 text-center" style={{ background: 'rgba(13,44,26,0.04)', border: '1px solid rgba(13,44,26,0.07)' }}>
                <div className="text-[8px] font-bold uppercase tracking-wide mb-1 text-gray-500">Target</div>
                <div className="text-[13px] font-extrabold text-[#0D2C1A]">{fmtR(need)}</div>
              </div>
            </div>
            {retirement.ret_adviser_notes && (
              <p className="text-[10px] leading-relaxed text-gray-500 mt-3 pt-3" style={{ borderTop: '1px solid rgba(13,44,26,0.06)' }}>
                {retirement.ret_adviser_notes}
              </p>
            )}
          </div>
        );
      })()}

      {/* Tabs */}
      <div className="flex rounded-xl overflow-hidden mb-6 border border-gray-200">
        {([
          { id: 'risk' as Tab,  label: '📊 Risk Profile' },
          { id: 'goals' as Tab, label: '🎯 Goals' },
          { id: 'plan' as Tab,  label: '📋 My Plan' },
        ] as { id: Tab; label: string }[]).map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="flex-1 py-3 text-sm font-semibold transition-all"
            style={{
              background: tab === t.id ? '#0D2C1A' : 'white',
              color: tab === t.id ? 'white' : '#6B7280',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── RISK PROFILE TAB ── */}
      {tab === 'risk' && (
        <div className="space-y-6">
          <div
            className="rounded-2xl p-4 border"
            style={{ background: 'rgba(201,169,110,0.08)', borderColor: 'rgba(201,169,110,0.3)' }}
          >
            <p className="text-sm text-[#6B4E1A] font-medium">
              📊 Answer 6 questions honestly. Your risk profile helps your adviser select the investment wrapper and portfolio that truly fits you — not just what sounds good.
            </p>
          </div>

          {QUESTIONS.map((q, qi) => (
            <div key={qi} className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <p className="font-semibold text-[#0D2C1A] text-sm leading-snug">
                  <span className="text-[#C9A96E] font-bold mr-2">{qi + 1}.</span>
                  {q.q}
                </p>
              </div>
              <div className="p-3 space-y-2">
                {q.options.map((opt, oi) => {
                  const selected = answers[qi] === oi + 1;
                  return (
                    <button
                      key={oi}
                      onClick={() => setAnswer(qi, oi)}
                      className="w-full text-left px-4 py-3 rounded-xl text-sm transition-all"
                      style={{
                        background: selected ? '#0D2C1A' : 'rgba(13,44,26,0.04)',
                        color: selected ? 'white' : '#374151',
                        fontWeight: selected ? 600 : 400,
                      }}
                    >
                      <span
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-xs mr-3"
                        style={{
                          background: selected ? 'rgba(255,255,255,0.2)' : 'rgba(13,44,26,0.1)',
                          color: selected ? 'white' : '#6B7280',
                        }}
                      >
                        {String.fromCharCode(65 + oi)}
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Result */}
          {answeredAll && riskMeta && (
            <div
              className="rounded-2xl p-5 border"
              style={{ background: riskMeta.bg, borderColor: riskMeta.color + '40' }}
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: riskMeta.color }}>Your Risk Profile</p>
                  <p className="text-2xl font-bold text-[#0D2C1A]">{riskMeta.label}</p>
                </div>
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold text-white"
                  style={{ background: riskMeta.color }}
                >
                  {score}
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-white/60 mb-3">
                <div
                  className="h-2 rounded-full transition-all"
                  style={{ width: `${score}%`, background: riskMeta.color }}
                />
              </div>
              <p className="text-sm text-gray-700">{riskMeta.desc}</p>
            </div>
          )}

          <button
            onClick={saveRiskProfile}
            disabled={!answeredAll || riskSaving}
            className="w-full py-4 rounded-2xl font-bold text-white text-sm transition-all"
            style={{
              background: answeredAll ? '#0C3A1C' : '#D1D5DB',
              opacity: riskSaving ? 0.7 : 1,
            }}
          >
            {riskSaving ? 'Saving…' : riskSaved ? '✓ Risk Profile Saved' : 'Save Risk Profile'}
          </button>

          {profile.risk_category && !riskSaved && (
            <div className="text-center text-sm text-gray-500">
              Last saved: <span className="font-semibold text-[#059669]">{RISK_LABELS[profile.risk_category as RiskCategory]?.label}</span> (score {profile.risk_score})
            </div>
          )}
        </div>
      )}

      {/* ── GOALS TAB ── */}
      {tab === 'goals' && (
        <div className="space-y-5">
          <div
            className="rounded-2xl p-4 border"
            style={{ background: 'rgba(5,150,105,0.06)', borderColor: 'rgba(5,150,105,0.25)' }}
          >
            <p className="text-sm text-[#065F46] font-medium">
              🎯 Tell us what you want to achieve. This information — combined with your risk profile and tax bracket — helps your adviser recommend the most appropriate investment wrapper.
            </p>
          </div>

          {/* Purpose */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
            <p className="text-sm font-bold text-[#0D2C1A] mb-3">What is the purpose of this investment?</p>
            <div className="grid grid-cols-2 gap-2">
              {PURPOSE_OPTIONS.map(p => (
                <button
                  key={p.value}
                  onClick={() => updateGoal('investment_purpose', p.value)}
                  className="py-2.5 px-3 rounded-xl text-xs font-semibold text-left transition-all"
                  style={{
                    background: goals.investment_purpose === p.value ? '#0D2C1A' : 'rgba(13,44,26,0.05)',
                    color: goals.investment_purpose === p.value ? 'white' : '#374151',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {goals.investment_purpose === 'OTHER' && (
              <input
                className="mt-3 w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#059669]"
                placeholder="Describe your goal…"
                value={goals.investment_purpose_detail}
                onChange={e => updateGoal('investment_purpose_detail', e.target.value)}
              />
            )}
          </div>

          {/* Targeted return & term */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 space-y-4">
            <div>
              <p className="text-sm font-bold text-[#0D2C1A] mb-2">Targeted annual return</p>
              <div className="grid grid-cols-3 gap-2">
                {RETURN_OPTIONS.map(r => (
                  <button
                    key={r}
                    onClick={() => updateGoal('targeted_return', r)}
                    className="py-2 px-2 rounded-xl text-xs font-semibold text-center transition-all"
                    style={{
                      background: goals.targeted_return === r ? '#C9A96E' : 'rgba(201,169,110,0.1)',
                      color: goals.targeted_return === r ? 'white' : '#6B4E1A',
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[#0D2C1A] mb-1">Investment term</p>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min={1}
                  max={40}
                  value={goals.investment_term_years}
                  onChange={e => updateGoal('investment_term_years', +e.target.value)}
                  className="flex-1 accent-[#0D2C1A]"
                />
                <span className="text-2xl font-bold text-[#0D2C1A] min-w-[4rem] text-right">
                  {goals.investment_term_years} yr{goals.investment_term_years !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Amount */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 space-y-4">
            <p className="text-sm font-bold text-[#0D2C1A]">How will you invest?</p>
            <div className="flex rounded-xl overflow-hidden border border-gray-200">
              {(['LUMP_SUM', 'RECURRING'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => updateGoal('amount_type', t)}
                  className="flex-1 py-3 text-sm font-semibold transition-all"
                  style={{
                    background: goals.amount_type === t ? '#0D2C1A' : 'white',
                    color: goals.amount_type === t ? 'white' : '#6B7280',
                  }}
                >
                  {t === 'LUMP_SUM' ? '💰 Lump Sum' : '🔄 Monthly Debit'}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Amount (ZAR)
              </label>
              <div className="relative mt-1">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R</span>
                <input
                  type="number"
                  className="w-full border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  placeholder="0"
                  value={goals.investment_amount || ''}
                  onChange={e => updateGoal('investment_amount', +e.target.value)}
                />
              </div>
            </div>
            {goals.amount_type === 'RECURRING' && (
              <div className="flex gap-2">
                {(['MONTHLY', 'QUARTERLY', 'ANNUALLY'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => updateGoal('recurring_frequency', f)}
                    className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all"
                    style={{
                      background: goals.recurring_frequency === f ? '#059669' : 'rgba(5,150,105,0.08)',
                      color: goals.recurring_frequency === f ? 'white' : '#065F46',
                    }}
                  >
                    {f.charAt(0) + f.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Source of funds */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
            <p className="text-sm font-bold text-[#0D2C1A] mb-3">Source of funds</p>
            <div className="grid grid-cols-2 gap-2">
              {SOURCE_OPTIONS.map(s => (
                <button
                  key={s.value}
                  onClick={() => updateGoal('source_of_funds', s.value)}
                  className="py-2.5 px-3 rounded-xl text-xs font-semibold text-left transition-all"
                  style={{
                    background: goals.source_of_funds === s.value ? '#0D2C1A' : 'rgba(13,44,26,0.05)',
                    color: goals.source_of_funds === s.value ? 'white' : '#374151',
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {(goals.source_of_funds === 'SALE_OF_ASSET' || goals.source_of_funds === 'OTHER' || goals.source_of_funds === 'BUSINESS') && (
              <input
                className="mt-3 w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#059669]"
                placeholder="Please specify…"
                value={goals.source_of_funds_detail}
                onChange={e => updateGoal('source_of_funds_detail', e.target.value)}
              />
            )}
          </div>

          {/* Tax bracket */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
            <p className="text-sm font-bold text-[#0D2C1A] mb-1">Estimated marginal tax bracket</p>
            <p className="text-xs text-gray-500 mb-3">This is used to determine which investment wrapper is most tax-efficient for your situation.</p>
            <div className="flex flex-wrap gap-2">
              {TAX_BRACKETS.map(b => (
                <button
                  key={b}
                  onClick={() => updateGoal('estimated_tax_bracket', b)}
                  className="px-4 py-2 rounded-xl text-sm font-bold transition-all"
                  style={{
                    background: goals.estimated_tax_bracket === b ? '#7C3AED' : 'rgba(124,58,237,0.08)',
                    color: goals.estimated_tax_bracket === b ? 'white' : '#5B21B6',
                  }}
                >
                  {b}%
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={saveGoals}
            disabled={!goalsDirty || goalsSaving}
            className="w-full py-4 rounded-2xl font-bold text-white text-sm transition-all"
            style={{
              background: goalsDirty ? '#0C3A1C' : '#D1D5DB',
              opacity: goalsSaving ? 0.7 : 1,
            }}
          >
            {goalsSaving ? 'Saving…' : goalsSaved ? '✓ Goals Saved' : 'Save Investment Goals'}
          </button>
        </div>
      )}

      {/* ── MY PLAN TAB ── */}
      {tab === 'plan' && (
        <div className="space-y-5">
          {!recommendation ? (
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-8 text-center">
              <div className="text-5xl mb-4">⏳</div>
              <h3 className="font-bold text-[#0D2C1A] mb-2">Awaiting adviser recommendation</h3>
              <p className="text-sm text-gray-500 mb-6">
                Complete your risk profile and investment goals — your adviser will review and confirm the recommended investment wrapper and strategy for you.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setTab('risk')}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold border border-[#0D2C1A] text-[#0D2C1A]"
                >
                  Risk Profile
                </button>
                <button
                  onClick={() => setTab('goals')}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[#0D2C1A] text-white"
                >
                  Investment Goals
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Status chip */}
              <div className="flex items-center gap-2">
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide"
                  style={{
                    background: recommendation.status === 'CONFIRMED' ? 'rgba(5,150,105,0.15)' : 'rgba(201,169,110,0.2)',
                    color: recommendation.status === 'CONFIRMED' ? '#059669' : '#92610C',
                  }}
                >
                  {recommendation.status === 'CONFIRMED' ? '✓ Confirmed' : '📝 Draft'}
                </span>
                <span className="text-xs text-gray-400">
                  {new Date(recommendation.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>

              {/* Wrapper card */}
              {(() => {
                const meta = WRAPPER_META[recommendation.wrapper] || WRAPPER_META['OTHER'];
                return (
                  <div
                    className="rounded-2xl p-5 border"
                    style={{ background: meta.color + '12', borderColor: meta.color + '40' }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: meta.color }}>
                      Recommended Wrapper
                    </p>
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-3xl">{meta.icon}</span>
                      <h2 className="text-xl font-bold text-[#0D2C1A]">{meta.label}</h2>
                    </div>
                    {recommendation.wrapper_detail && (
                      <p className="text-sm text-gray-600">{recommendation.wrapper_detail}</p>
                    )}
                  </div>
                );
              })()}

              {/* Rationale */}
              <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-3">
                  Adviser Rationale
                </p>
                <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                  {recommendation.rationale}
                </div>
              </div>

              {/* FAIS disclosure */}
              <div
                className="rounded-xl p-4 border"
                style={{ background: 'rgba(201,169,110,0.06)', borderColor: 'rgba(201,169,110,0.25)' }}
              >
                <p className="text-xs text-[#6B4E1A]">
                  <span className="font-semibold">FAIS Disclosure:</span> This recommendation was prepared by a licensed financial adviser under the Financial Advisory and Intermediary Services Act 37 of 2002. It is based on your personal financial profile, disclosed information, and applicable legislation. The recommendation does not constitute a guarantee of returns.
                </p>
              </div>
            </>
          )}

          {/* Change log */}
          {changeLog.length > 0 && (
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <p className="text-sm font-bold text-[#0D2C1A]">Activity Log</p>
              </div>
              <div className="divide-y divide-gray-50">
                {changeLog.map(log => (
                  <div key={log.id} className="px-5 py-3 flex items-start gap-3">
                    <span
                      className="mt-0.5 px-2 py-0.5 rounded-full text-xs font-bold"
                      style={{
                        background: log.changed_by === 'ADVISER' ? 'rgba(124,58,237,0.1)' : 'rgba(5,150,105,0.1)',
                        color: log.changed_by === 'ADVISER' ? '#7C3AED' : '#059669',
                      }}
                    >
                      {log.changed_by === 'ADVISER' ? '👤 Adviser' : '📱 You'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-700">{log.change_summary}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {new Date(log.logged_at).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* WhatsApp CTA */}
          <a
            href="https://wa.me/27000000000?text=Hi%20Partridg3%2C%20I%27d%20like%20to%20discuss%20my%20investment%20plan."
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl font-bold text-white text-sm"
            style={{ background: '#25D366' }}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
              <path d="M12 0C5.373 0 0 5.373 0 12c0 2.115.554 4.103 1.523 5.828L0 24l6.338-1.498A11.946 11.946 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 01-5.007-1.371l-.36-.213-3.727.881.927-3.618-.235-.372A9.818 9.818 0 1112 21.818z"/>
            </svg>
            Chat to my adviser about my investment plan
          </a>
        </div>
      )}
    </div>
  );
}
