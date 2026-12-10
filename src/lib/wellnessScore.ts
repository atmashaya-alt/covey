// Shared financial wellness scoring logic.
// Used by Wellness.tsx (display + persistence) and Profile.tsx (re-score after cover update).

// The fna_records columns buildPillars() needs. Shared so Wellness.tsx and
// Priorities.tsx select exactly the same shape.
export const FNA_SCORING_SELECT = `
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
`;

// ─── Age from SA ID ────────────────────────────────────────────────────────────

export function ageFromSaId(saId: string): number | null {
  if (!saId || saId.length < 6) return null;
  const yy = parseInt(saId.substring(0, 2), 10);
  const mm = parseInt(saId.substring(2, 4), 10);
  const dd = parseInt(saId.substring(4, 6), 10);
  if (isNaN(yy) || isNaN(mm) || isNaN(dd)) return null;
  const currentYY = new Date().getFullYear() % 100;
  const century = yy > currentYY ? 1900 : 2000;
  const dob = new Date(century + yy, mm - 1, dd);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

// ─── Age bands ─────────────────────────────────────────────────────────────────

export interface BandWeights {
  life: number; ret: number; ip: number; cd: number;
  dd: number; ef: number; est: number; funeral: number; will: number;
  sti: number; health: number;
}

export interface AgeBand {
  key: string;
  label: string;
  range: [number, number];
  tagline: string;
  rationale: string;
  weights: BandWeights;
}

export const AGE_BANDS: AgeBand[] = [
  {
    key: 'foundation',
    label: 'Foundation',
    range: [20, 35],
    tagline: 'Ages 20–35',
    rationale: "Your primary asset is your earning power. Income protection and disability cover are the most critical pillars — a young professional's future income can exceed R15M at replacement cost. Retirement is weighted heavily because every rand contributed now has 30+ years of compound growth ahead of it.",
    weights: { ip: 22, ret: 20, cd: 15, ef: 15, life: 10, dd: 8, est: 5, will: 3, funeral: 2, health: 8, sti: 5 },
  },
  {
    key: 'building',
    label: 'Building',
    range: [36, 50],
    tagline: 'Ages 36–50',
    rationale: 'Peak family responsibility. Bond, school fees, and dependants are at their highest — life cover becomes the #1 pillar. Dread disease rises sharply because SA insurer data shows a 2–3× increase in claim frequency from age 35. Retirement urgency rises as the compounding window narrows.',
    weights: { life: 22, ip: 20, ret: 15, dd: 11, cd: 9, ef: 8, est: 6, will: 5, funeral: 4, health: 8, sti: 5 },
  },
  {
    key: 'preservation',
    label: 'Preservation',
    range: [51, 65],
    tagline: 'Ages 51–65',
    rationale: 'This is the final compounding window before retirement. Retirement fund optimisation is the priority. Dread disease is at its highest incidence. Estate and succession planning become urgent — a will, beneficiary nominations, and estate liquidity should be in place before retirement. Income protection declines as most policies terminate at 65.',
    weights: { ret: 25, dd: 18, est: 12, will: 12, life: 8, ef: 8, ip: 6, cd: 6, funeral: 5, health: 8, sti: 5 },
  },
  {
    key: 'legacy',
    label: 'Legacy',
    range: [66, 150],
    tagline: 'Ages 66+',
    rationale: 'Income protection and capital disability are no longer relevant — focus shifts entirely to retirement drawdown sustainability, estate duty planning, and funeral cover. A 12–24 month liquid cash buffer outside your living annuity is the primary defence against sequence-of-returns risk in early retirement.',
    weights: { ret: 25, est: 20, ef: 15, funeral: 12, dd: 10, cd: 8, will: 5, life: 5, ip: 0, health: 8, sti: 5 },
  },
];

export function bandForAge(age: number | null): AgeBand {
  if (age !== null) {
    for (const b of AGE_BANDS) {
      if (age >= b.range[0] && age <= b.range[1]) return b;
    }
  }
  return AGE_BANDS[1];
}

// ─── FNA data shape needed for scoring ─────────────────────────────────────────

export interface FnaForScoring {
  lc_existing_cover: number;
  employer_group_life: number;
  lc_system_recommendation: number | null;
  lc_adviser_recommendation: number | null;
  lc_adviser_motivation?: string | null;
  dd_existing_cover: number;
  dd_system_recommendation: number | null;
  dd_adviser_recommendation: number | null;
  dd_adviser_motivation?: string | null;
  cd_existing_cover: number;
  cd_system_recommendation: number | null;
  cd_adviser_recommendation: number | null;
  cd_adviser_motivation?: string | null;
  tip_existing_monthly_benefit: number;
  tip_system_recommendation: number | null;
  tip_adviser_recommendation: number | null;
  tip_adviser_motivation?: string | null;
  pip_existing_monthly_benefit: number;
  pip_system_recommendation: number | null;
  pip_adviser_recommendation: number | null;
  pip_adviser_motivation?: string | null;
  ret_fv_savings: number | null;
  ret_fv_contributions: number | null;
  ret_target_capital: number | null;
  ret_adviser_notes?: string | null;
  ef_existing_liquid_savings: number;
  ef_system_recommendation: number | null;
  ef_adviser_recommendation: number | null;
  ef_adviser_motivation?: string | null;
  est_liquid_assets: number;
  est_life_cover_in_estate: number;
  est_total_settlement: number | null;
  est_adviser_notes?: string | null;
  will_exists: boolean;
  will_last_updated: string | null;
  fna_funeral_members: { existing_cover: number; recommended_cover: number }[];
  employer_group_ip_monthly: number | null;
  employer_group_disability_monthly: number | null;
  employer_group_funeral: number | null;
  // Short-term insurance
  sti_vehicles_insured: boolean;
  sti_buildings_insured: boolean;
  sti_contents_insured: boolean;
  sti_portables_insured: boolean;
  sti_total_monthly: number;
  sti_uninsured_flag: boolean;
  sti_underinsured_flag: boolean;
  // Health cover
  health_has_gap_cover: boolean;
  health_has_health_insurance: boolean;
  health_gap_flag: boolean;
  health_uninsured_flag: boolean;
}

// ─── Pillar type ────────────────────────────────────────────────────────────────

export interface Pillar {
  key: keyof BandWeights;
  label: string;
  icon: string;
  color: string;
  weight: number;
  score: number | null;
  notApplicable?: boolean;
  has: number;
  need: number | null;
  monthly: boolean;
  sublabel?: string;
  adviserSet?: boolean;
  groupCredit?: string;
  motivation?: string;
}

// ─── Scoring helpers ────────────────────────────────────────────────────────────

export function bestRec(...vals: (number | null | undefined)[]): number | null {
  for (const v of vals) {
    if (v != null && v > 0) return v;
  }
  return null;
}

export function catScore(has: number, need: number | null): number | null {
  if (!need || need <= 0) return null;
  return Math.min(100, Math.round((has / need) * 100));
}

export function buildPillars(fna: FnaForScoring, band: AgeBand): Pillar[] {
  const w = band.weights;

  const lc_rec = bestRec(fna.lc_adviser_recommendation, fna.lc_system_recommendation);
  const dd_rec = bestRec(fna.dd_adviser_recommendation, fna.dd_system_recommendation);
  const cd_rec = bestRec(fna.cd_adviser_recommendation, fna.cd_system_recommendation);
  const ef_rec = bestRec(fna.ef_adviser_recommendation, fna.ef_system_recommendation);

  const tipA = fna.tip_adviser_recommendation ?? 0;
  const pipA = fna.pip_adviser_recommendation ?? 0;
  const tipS = fna.tip_system_recommendation  ?? 0;
  const pipS = fna.pip_system_recommendation  ?? 0;
  const ip_rec_adviser = tipA + pipA > 0 ? tipA + pipA : null;
  const ip_rec_system  = tipS + pipS > 0 ? tipS + pipS : null;
  const ip_rec = bestRec(ip_rec_adviser, ip_rec_system);

  const grpIp = fna.employer_group_ip_monthly ?? 0;
  const grpCd = fna.employer_group_disability_monthly ?? 0;
  // Group / employer funeral benefit (fna_records.employer_group_funeral) —
  // captured on the adviser FNA (Step 0 group benefits) and via the offline
  // client intake workbook. Credited to the funeral pillar's "has" total.
  const grpFn = fna.employer_group_funeral ?? 0;

  const lc_has  = (fna.lc_existing_cover || 0) + (fna.employer_group_life || 0);
  const ip_has  = (fna.tip_existing_monthly_benefit || 0) + (fna.pip_existing_monthly_benefit || 0) + grpIp;
  const cd_has  = (fna.cd_existing_cover || 0) + grpCd;
  const ret_has = (fna.ret_fv_savings || 0) + (fna.ret_fv_contributions || 0);
  const est_has = (fna.est_liquid_assets || 0) + (fna.est_life_cover_in_estate || 0);

  const members = fna.fna_funeral_members || [];
  const fn_has  = members.reduce((s, m) => s + (m.existing_cover  || 0), 0) + grpFn;
  const fn_rec  = members.reduce((s, m) => s + (m.recommended_cover || 0), 0);

  return [
    {
      key: 'life', label: 'Life Cover', icon: '🛡️', color: '#059669', monthly: false,
      weight: w.life, notApplicable: w.life === 0,
      has: lc_has, need: lc_rec,
      score: w.life === 0 ? null : catScore(lc_has, lc_rec),
      adviserSet: !!(fna.lc_adviser_recommendation && fna.lc_adviser_recommendation > 0),
      sublabel: fna.employer_group_life > 0 ? 'Includes group life benefit' : undefined,
      groupCredit: fna.employer_group_life > 0 ? `Group life: R ${Math.round(fna.employer_group_life).toLocaleString('en-ZA')}` : undefined,
      motivation: fna.lc_adviser_motivation ?? undefined,
    },
    {
      key: 'ip', label: 'Income Protection', icon: '💼', color: '#D97706', monthly: true,
      weight: w.ip, notApplicable: w.ip === 0,
      has: ip_has, need: ip_rec,
      score: w.ip === 0 ? null : catScore(ip_has, ip_rec),
      adviserSet: !!ip_rec_adviser,
      sublabel: w.ip === 0 ? 'Not applicable post-retirement' : 'Short-term + long-term combined',
      groupCredit: grpIp > 0 ? `Group IP: R ${Math.round(grpIp).toLocaleString('en-ZA')}/mo` : undefined,
      motivation: fna.tip_adviser_motivation ?? fna.pip_adviser_motivation ?? undefined,
    },
    {
      key: 'ret', label: 'Retirement', icon: '🌅', color: '#0891B2', monthly: false,
      weight: w.ret, notApplicable: w.ret === 0,
      has: ret_has, need: fna.ret_target_capital,
      score: w.ret === 0 ? null : catScore(ret_has, fna.ret_target_capital),
      sublabel: 'Projected value vs retirement target',
      motivation: fna.ret_adviser_notes ?? undefined,
    },
    {
      key: 'cd', label: 'Capital Disability', icon: '♿', color: '#2563EB', monthly: false,
      weight: w.cd, notApplicable: w.cd === 0,
      has: cd_has, need: cd_rec,
      score: w.cd === 0 ? null : catScore(cd_has, cd_rec),
      adviserSet: !!(fna.cd_adviser_recommendation && fna.cd_adviser_recommendation > 0),
      groupCredit: grpCd > 0 ? `Group CD: R ${Math.round(grpCd).toLocaleString('en-ZA')}` : undefined,
      motivation: fna.cd_adviser_motivation ?? undefined,
    },
    {
      key: 'dd', label: 'Dread Disease', icon: '❤️‍🩹', color: '#DC2626', monthly: false,
      weight: w.dd, notApplicable: w.dd === 0,
      has: fna.dd_existing_cover || 0, need: dd_rec,
      score: w.dd === 0 ? null : catScore(fna.dd_existing_cover || 0, dd_rec),
      adviserSet: !!(fna.dd_adviser_recommendation && fna.dd_adviser_recommendation > 0),
      sublabel: w.dd >= 15 ? 'Highest incidence risk at your life stage' : undefined,
      motivation: fna.dd_adviser_motivation ?? undefined,
    },
    {
      key: 'ef', label: 'Emergency Fund', icon: '🏦', color: '#065F46', monthly: false,
      weight: w.ef, notApplicable: w.ef === 0,
      has: fna.ef_existing_liquid_savings || 0, need: ef_rec,
      score: w.ef === 0 ? null : catScore(fna.ef_existing_liquid_savings || 0, ef_rec),
      adviserSet: !!(fna.ef_adviser_recommendation && fna.ef_adviser_recommendation > 0),
      motivation: fna.ef_adviser_motivation ?? undefined,
    },
    {
      key: 'est', label: 'Estate Liquidity', icon: '⚖️', color: '#7C3AED', monthly: false,
      weight: w.est, notApplicable: w.est === 0,
      has: est_has, need: fna.est_total_settlement,
      score: w.est === 0 ? null : catScore(est_has, fna.est_total_settlement),
      sublabel: 'Liquid assets vs estate settlement cost',
      motivation: fna.est_adviser_notes ?? undefined,
    },
    {
      key: 'funeral', label: 'Funeral Cover', icon: '🕊️', color: '#374151', monthly: false,
      weight: w.funeral, notApplicable: w.funeral === 0,
      has: fn_has, need: fn_rec > 0 ? fn_rec : null,
      score: w.funeral === 0 ? null : (fn_rec > 0 ? catScore(fn_has, fn_rec) : null),
      sublabel: members.length > 0 ? `${members.length} member${members.length !== 1 ? 's' : ''} assessed` : undefined,
      groupCredit: grpFn > 0 ? `Employer funeral: R ${Math.round(grpFn).toLocaleString('en-ZA')}` : undefined,
    },
    (() => {
      // 3-tier will scoring:
      //   0  = no will at all
      //   50 = will exists but last updated >5 years ago (may be stale — beneficiaries, assets changed)
      //   100 = will exists and last updated within the past 5 years
      let willScore: number | null = null;
      let willSublabel: string;
      if (!fna.will_exists) {
        willScore = 0;
        willSublabel = 'No will on record — estate will follow intestate succession';
      } else if (fna.will_last_updated) {
        const updatedYear = new Date(fna.will_last_updated).getFullYear();
        const age = new Date().getFullYear() - updatedYear;
        if (age > 5) {
          willScore = 50;
          willSublabel = `Will last updated ${age} years ago — review recommended`;
        } else {
          willScore = 100;
          willSublabel = `Will in place and recently updated (${updatedYear})`;
        }
      } else {
        willScore = 75;
        willSublabel = 'Will exists — no update date on record';
      }
      return {
        key: 'will' as keyof BandWeights, label: 'Will & Testament', icon: '📜', color: '#92400E', monthly: false,
        weight: w.will, notApplicable: w.will === 0,
        has: fna.will_exists ? 1 : 0, need: 1,
        score: w.will === 0 ? null : willScore,
        sublabel: willSublabel,
      };
    })(),
    (() => {
      const stiCovered = [fna.sti_vehicles_insured, fna.sti_buildings_insured, fna.sti_contents_insured, fna.sti_portables_insured].filter(Boolean).length;
      const stiAssessed = stiCovered > 0 || (fna.sti_total_monthly ?? 0) > 0 || fna.sti_uninsured_flag || fna.sti_underinsured_flag;
      const stiScore = !stiAssessed ? null : fna.sti_uninsured_flag ? 25 : fna.sti_underinsured_flag ? 60 : 100;
      return {
        key: 'sti' as keyof BandWeights, label: 'Short-term Insurance', icon: '🏠', color: '#B45309', monthly: false,
        weight: w.sti, notApplicable: w.sti === 0,
        has: stiCovered, need: stiAssessed ? 4 : null,
        score: w.sti === 0 ? null : stiScore,
        sublabel: stiAssessed
          ? (fna.sti_uninsured_flag ? 'Uninsured assets identified' : fna.sti_underinsured_flag ? 'Some assets underinsured' : `${stiCovered} of 4 categories covered`)
          : 'Not yet assessed by adviser',
      };
    })(),
    (() => {
      const hasMedAid = fna.health_has_health_insurance;
      const healthAssessed = hasMedAid || fna.health_uninsured_flag || fna.health_gap_flag;
      const healthScore = !healthAssessed ? null : fna.health_uninsured_flag ? 0 : fna.health_gap_flag ? 65 : 100;
      return {
        key: 'health' as keyof BandWeights, label: 'Health Cover', icon: '❤️', color: '#BE185D', monthly: false,
        weight: w.health, notApplicable: w.health === 0,
        has: hasMedAid ? (fna.health_has_gap_cover ? 2 : 1) : 0, need: healthAssessed ? 2 : null,
        score: w.health === 0 ? null : healthScore,
        sublabel: healthAssessed
          ? (fna.health_uninsured_flag ? 'No medical aid — uninsured' : fna.health_gap_flag ? 'Medical aid without gap cover' : fna.health_has_gap_cover ? 'Medical aid + gap cover' : 'Medical aid only')
          : 'Not yet assessed by adviser',
      };
    })(),
  ];
}

export function overallScore(pillars: Pillar[]): number {
  const active = pillars.filter(p => p.score !== null && !p.notApplicable && p.weight > 0);
  if (active.length === 0) return 0;
  const totalWeight = active.reduce((s, p) => s + p.weight, 0);
  const weightedSum = active.reduce((s, p) => s + p.score! * p.weight, 0);
  return Math.round(weightedSum / totalWeight);
}

export function scoreColor(s: number): string {
  if (s >= 90) return '#047857';
  if (s >= 67) return '#059669';
  if (s >= 34) return '#D97706';
  return '#DC2626';
}

export function scoreLabel(s: number): string {
  if (s >= 90) return 'Excellent';
  if (s >= 67) return 'Good';
  if (s >= 34) return 'Developing';
  return 'Needs attention';
}

// ─── Projected score — "based on what you're leaning toward" ──────────────────
//
// The wellness score above reflects cover already IN FORCE — it's always low
// pre-implementation, even once quotes are in, because none of it has been
// bought yet. This section answers a different question: if the client goes
// ahead with the quotes they've been comparing (fna_policy_comparisons,
// chosen_option_label), where would that actually put them? Partial
// implementation (e.g. life cover only, not dread disease) should move the
// score partway there, not all-or-nothing.

// fna_policy_comparisons.pillar uses a different key set than the scoring
// pillars above (mirrors the labels PostQuote.tsx and Acknowledgement.tsx
// show the adviser/client) — 'education' has no equivalent scoring pillar
// and is intentionally left unmapped.
export const COMPARISON_PILLAR_TO_SCORE_KEY: Record<string, keyof BandWeights> = {
  life_cover: 'life', dread_disease: 'dd', capital_disability: 'cd',
  income_protection: 'ip', funeral: 'funeral', retirement: 'ret', emergency_fund: 'ef',
};

export const COMPARISON_PILLAR_LABEL: Record<string, string> = {
  life_cover: 'Life Cover', dread_disease: 'Dread Disease', capital_disability: 'Capital Disability',
  income_protection: 'Income Protection', funeral: 'Funeral Cover', education: 'Education',
  retirement: 'Retirement', emergency_fund: 'Emergency Fund',
};

export interface ChosenOption {
  pillar: string;   // fna_policy_comparisons pillar key, e.g. 'life_cover'
  provider: string;
  product: string;
  cover: number;    // parsed from the adviser's free-text quote entry
  premium: number;  // parsed the same way — see parseRandAmount()
}

// Adviser-entered quote fields (options[].cover / .premium on
// fna_policy_comparisons) are free text, not structured currency — strip
// everything but digits and the decimal point. Returns 0 (not null) for
// anything unparseable so callers can sum safely.
export function parseRandAmount(raw: string | null | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

// Applies chosen-option cover on top of existing cover per pillar and
// rescolres. A pillar with no chosen option, or that's not applicable /
// has no recommendation target, is returned unchanged.
export function buildProjectedPillars(base: Pillar[], chosen: ChosenOption[]): Pillar[] {
  const addByKey: Record<string, number> = {};
  chosen.forEach(c => {
    const key = COMPARISON_PILLAR_TO_SCORE_KEY[c.pillar];
    if (key) addByKey[key] = (addByKey[key] || 0) + c.cover;
  });
  return base.map(p => {
    const addCover = addByKey[p.key];
    if (!addCover || p.notApplicable || !p.need || p.need <= 0) return p;
    const newHas = p.has + addCover;
    return { ...p, has: newHas, score: catScore(newHas, p.need) };
  });
}

export function totalChosenPremium(chosen: ChosenOption[]): number {
  return chosen.reduce((s, c) => s + c.premium, 0);
}

export interface Intervention {
  pillarKey: string;      // scoring pillar key (life, dd, cd, ...)
  label: string;
  icon: string;
  remainingGap: number;
  monthly: boolean;
  estAdditionalPremium: number | null; // null when there's no quote to extrapolate a rate from
}

// What's still needed to close the gap to 100%, after the projected
// (not-yet-purchased) cover is applied. Where a chosen quote exists for that
// pillar, the additional premium is extrapolated from that quote's own
// premium-to-cover ratio — a real, adviser-entered rate, not a guess pulled
// from nowhere. Pillars with no quote at all show the gap with no premium
// estimate, since there's genuinely no rate to extrapolate from.
// will/sti/health are scored on a 0–1 / count / flag basis, not rand —
// their "need" (1, 4, 2) isn't a cover gap and would render as nonsense
// like "+R 1" if treated as one.
export const NON_MONETARY_PILLARS = new Set<keyof BandWeights>(['will', 'sti', 'health']);

export function buildInterventions(projectedPillars: Pillar[], chosen: ChosenOption[]): Intervention[] {
  const chosenByKey: Record<string, ChosenOption> = {};
  chosen.forEach(c => {
    const key = COMPARISON_PILLAR_TO_SCORE_KEY[c.pillar];
    if (key) chosenByKey[key] = c;
  });
  return projectedPillars
    .filter(p => !p.notApplicable && !NON_MONETARY_PILLARS.has(p.key) && p.need && p.need > 0 && p.has < p.need)
    .map(p => {
      const gap = p.need! - p.has;
      const co = chosenByKey[p.key];
      const estAdditionalPremium = (co && co.cover > 0 && co.premium > 0)
        ? Math.round((gap / co.cover) * co.premium)
        : null;
      return { pillarKey: p.key, label: p.label, icon: p.icon, remainingGap: gap, monthly: p.monthly, estAdditionalPremium };
    })
    .sort((a, b) => b.remainingGap - a.remainingGap);
}

export function scoreBand(s: number): string {
  if (s >= 90) return 'Your financial protection is well aligned with your FNA recommendations.';
  if (s >= 67) return 'A solid foundation. A few areas still need strengthening before your next appointment.';
  if (s >= 34) return 'Important gaps exist. Your adviser will walk you through solutions at the presentation.';
  return 'Your FNA identified significant protection gaps. Your next appointment is a priority.';
}
