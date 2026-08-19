export type RiskCategory = 'CONSERVATIVE' | 'MOD_CONSERVATIVE' | 'MODERATE' | 'MOD_AGGRESSIVE' | 'AGGRESSIVE';
export type WrapperType = 'RA' | 'ENDOWMENT' | 'TFSA' | 'UNIT_TRUST' | 'LIVING_ANNUITY' | 'COMBINATION' | 'OTHER';

// TFSA limits per SARS (sars.gov.za/types-of-tax/personal-income-tax/tax-free-investments):
// annual limit R36,000 → R46,000 effective 1 March 2026 (2026/27 year of assessment) — matches
// SARS_CURRENT in adviser-app/practice-manager-portal's fnaCalc.ts. client-portal can't import
// that (separate app), so this is kept in sync by hand — check SARS before the next Budget Speech.
export const TFSA_ANNUAL_LIMIT = 46000;
export const TFSA_LIFETIME_LIMIT = 500000;

export const RISK_LABELS: Record<RiskCategory, { label: string; color: string; bg: string; desc: string }> = {
  CONSERVATIVE:     { label: 'Conservative',          color: '#059669', bg: 'rgba(5,150,105,0.1)',   desc: 'Capital preservation is your priority. You prefer stable, predictable returns and are uncomfortable with significant fluctuations in your investment value.' },
  MOD_CONSERVATIVE: { label: 'Moderate Conservative', color: '#0891B2', bg: 'rgba(8,145,178,0.1)',   desc: 'You are willing to accept modest risk for slightly higher returns. Capital protection remains important, but you understand some short-term fluctuation is normal.' },
  MODERATE:         { label: 'Moderate',               color: '#D97706', bg: 'rgba(217,119,6,0.1)',   desc: 'You seek a balance between growth and stability. You can tolerate moderate fluctuations over your investment horizon in exchange for better long-term returns.' },
  MOD_AGGRESSIVE:   { label: 'Moderate Aggressive',   color: '#7C3AED', bg: 'rgba(124,58,237,0.1)',  desc: 'Growth is your primary objective. You are comfortable with significant short-term fluctuations, understanding that equity-heavy portfolios deliver superior long-term returns.' },
  AGGRESSIVE:       { label: 'Aggressive',             color: '#DC2626', bg: 'rgba(220,38,38,0.1)',   desc: 'Maximum growth is your goal. You can absorb substantial short-term losses and have a long investment horizon. Equity and offshore exposure are appropriate for your profile.' },
};

export const WRAPPER_META: Record<WrapperType, { label: string; icon: string; color: string }> = {
  RA:             { label: 'Retirement Annuity (RA)',        icon: '🏦', color: '#059669' },
  ENDOWMENT:      { label: 'Endowment Policy',               icon: '📃', color: '#7C3AED' },
  TFSA:           { label: 'Tax-Free Savings Account (TFSA)',icon: '🟢', color: '#0891B2' },
  UNIT_TRUST:     { label: 'Unit Trust (Direct)',             icon: '📈', color: '#D97706' },
  LIVING_ANNUITY: { label: 'Living Annuity',                 icon: '🔄', color: '#DC2626' },
  COMBINATION:    { label: 'Combination of wrappers',        icon: '⚡', color: '#0D9488' },
  OTHER:          { label: 'Other',                           icon: '📋', color: '#6B7280' },
};

export function scoreToCategory(score: number): RiskCategory {
  if (score <= 25) return 'CONSERVATIVE';
  if (score <= 45) return 'MOD_CONSERVATIVE';
  if (score <= 65) return 'MODERATE';
  if (score <= 80) return 'MOD_AGGRESSIVE';
  return 'AGGRESSIVE';
}

export function answersToScore(answers: number[]): number {
  const raw = answers.reduce((s, a) => s + a, 0);
  const min = answers.length;
  const max = answers.length * 4;
  return Math.round(((raw - min) / (max - min)) * 100);
}

export function suggestWrapper(opts: {
  riskCategory: RiskCategory;
  termYears: number;
  purpose: string;
  taxBracket: number;
  amountType: string;
}): { wrapper: WrapperType; detail: string } {
  const { riskCategory, termYears, purpose, taxBracket, amountType } = opts;

  // Post-retirement income
  if (purpose === 'INCOME' && termYears < 3) return { wrapper: 'LIVING_ANNUITY', detail: 'Living Annuity — post-retirement income drawdown' };

  // Retirement savings — RA is primary for tax deduction
  if (purpose === 'RETIREMENT' && termYears >= 5) {
    if (taxBracket >= 31) return { wrapper: 'COMBINATION', detail: 'RA (primary) + TFSA (secondary) — maximise tax deduction and tax-free growth' };
    return { wrapper: 'RA', detail: 'Retirement Annuity — tax-deductible contributions, tax-free growth inside fund' };
  }

  // High-tax investor, medium-to-long term — Endowment wins
  if (taxBracket >= 36 && termYears >= 5) return { wrapper: 'ENDOWMENT', detail: 'Endowment — taxed at 30% inside fund vs your personal rate; no tax at maturity' };

  // TFSA — efficient for most long-term non-retirement goals when within limits
  if (termYears >= 3 && taxBracket >= 26 && purpose !== 'EMERGENCY') return { wrapper: 'TFSA', detail: `TFSA — all growth completely tax-free; R${TFSA_ANNUAL_LIMIT.toLocaleString('en-ZA')}/year and R${TFSA_LIFETIME_LIMIT.toLocaleString('en-ZA')} lifetime limit` };

  // Short term or needs liquidity
  if (termYears < 3 || purpose === 'EMERGENCY' || riskCategory === 'CONSERVATIVE') {
    return { wrapper: 'UNIT_TRUST', detail: 'Unit Trust — full liquidity, diversified, no restriction period' };
  }

  return { wrapper: 'UNIT_TRUST', detail: 'Unit Trust — appropriate for your goal, term and risk profile' };
}

export function generateNarrative(opts: {
  clientName: string;
  wrapper: WrapperType;
  wrapperDetail: string;
  riskCategory: RiskCategory;
  riskLabel: string;
  taxBracket: number;
  termYears: number;
  amountType: string;
  amount: number;
  purpose: string;
  purposeLabel: string;
  targetedReturn: string;
}): string {
  const { clientName, wrapper, riskLabel, taxBracket, termYears, amountType, amount, purposeLabel, targetedReturn } = opts;
  const fmtAmt = `R${amount.toLocaleString('en-ZA')}`;
  const amtDesc = amountType === 'LUMP_SUM' ? `${fmtAmt} lump sum` : `${fmtAmt} per month`;
  const effectiveCGT = Math.round(taxBracket * 0.4);

  switch (wrapper) {
    case 'RA':
      return `Based on ${clientName}'s ${riskLabel} risk profile and ${purposeLabel} goal, we have recommended a Retirement Annuity (RA) as the primary investment wrapper.\n\n${clientName}'s marginal tax rate is ${taxBracket}%, making RA contributions highly tax-efficient — contributions of up to 27.5% of taxable income are fully deductible. For every rand contributed, SARS effectively subsidises ${taxBracket} cents, reducing the real cost of saving.\n\nGrowth inside the RA is completely tax-free — no income tax, capital gains tax, or dividends tax applies within the fund. This allows the full power of compound growth to work uninterrupted over the ${termYears}-year investment horizon.\n\nAt retirement (from age 55), ${clientName} may take up to one-third of the fund as a lump sum — the first R550,000 is tax-free under the retirement lump sum table. The remaining two-thirds is used to purchase an annuity income. The RA has been invested in a ${riskLabel}-aligned portfolio targeting approximately ${targetedReturn} per annum.\n\nNote: RA funds cannot be accessed before age 55. This is by design — the restriction enforces long-term discipline and is the mechanism that justifies the upfront tax benefit.`;

    case 'ENDOWMENT':
      return `Based on ${clientName}'s financial profile, we have selected an Endowment Policy as the most appropriate investment wrapper for the ${amtDesc} investment targeting ${purposeLabel}.\n\n${clientName}'s marginal income tax rate is ${taxBracket}%. Inside an endowment fund, all growth — income, dividends, and capital gains — is taxed at a flat effective rate of 30%, regardless of the investor's personal rate. At a tax rate of ${taxBracket}%, ${clientName} saves ${taxBracket - 30} percentage points on each rand of growth, compounding significantly over the ${termYears}-year investment horizon.\n\nAt maturity, the full surrender value is paid to ${clientName} with no further personal tax liability — the fund has already discharged the tax obligation to SARS. This eliminates the CGT event that would arise on a direct unit trust investment (effective CGT rate at ${taxBracket}% marginal = ${effectiveCGT}%).\n\nThe endowment carries a standard 5-year restriction period, during which access is limited. This aligns with the stated ${termYears}-year investment horizon. After the restriction period, full flexibility on withdrawals applies.\n\nThe endowment has been invested in a ${riskLabel}-aligned portfolio targeting approximately ${targetedReturn} per annum.`;

    case 'TFSA':
      return `Based on ${clientName}'s ${riskLabel} risk profile and ${purposeLabel} goal, we have recommended a Tax-Free Savings Account (TFSA) for the ${amtDesc} investment.\n\nAll growth within the TFSA — income, dividends, and capital gains — is completely tax-free, with no tax liability at any point, including on withdrawal. There are no restrictions on when or how ${clientName} may access the funds.\n\nThe TFSA annual contribution limit is R${TFSA_ANNUAL_LIMIT.toLocaleString('en-ZA')} per tax year, with a R${TFSA_LIFETIME_LIMIT.toLocaleString('en-ZA')} lifetime limit. Contributions exceeding these limits attract a 40% penalty tax, so care must be taken not to exceed the limits. Once withdrawn, contribution room is not restored.\n\nOver a ${termYears}-year horizon, the TFSA's tax-free compounding represents a significant advantage — particularly as fund values grow and the tax saving on dividends and capital gains becomes material.\n\nThe TFSA has been invested in a ${riskLabel}-aligned portfolio targeting approximately ${targetedReturn} per annum. Once the lifetime limit is reached, additional investment should flow into a complementary wrapper determined by ${clientName}'s tax profile at that time.`;

    case 'UNIT_TRUST':
      return `Based on ${clientName}'s ${riskLabel} risk profile, ${purposeLabel} goal, and ${termYears}-year investment horizon, we have recommended a direct Unit Trust investment for the ${amtDesc}.\n\nThe unit trust offers full liquidity — ${clientName} may redeem units at any time without restriction — and broad diversification through professionally managed portfolios.\n\nGrowth within a direct unit trust is subject to ${clientName}'s personal tax: capital gains are taxed at an effective rate of ${effectiveCGT}% (marginal rate of ${taxBracket}% × 40% CGT inclusion rate), dividends at 20% dividends withholding tax, and interest income at the marginal income tax rate of ${taxBracket}%.\n\nFor the stated term and purpose, the unit trust's flexibility and absence of restriction periods make it the appropriate choice. As ${clientName}'s TFSA annual limits and RA tax deductions are utilised, the direct unit trust serves as the overflow vehicle for additional investment.\n\nThe unit trust has been invested in a ${riskLabel}-aligned portfolio targeting approximately ${targetedReturn} per annum.`;

    case 'COMBINATION':
      return `Based on ${clientName}'s ${riskLabel} risk profile, ${purposeLabel} goal, and ${taxBracket}% tax rate, we have recommended a combination of wrappers to maximise tax efficiency across the ${amtDesc} investment over the ${termYears}-year horizon.\n\nPrimary allocation — Retirement Annuity (RA): Contributions are tax-deductible (up to 27.5% of taxable income), and all growth is tax-free inside the fund. At ${taxBracket}%, the upfront tax saving on every rand contributed makes the RA the most cost-efficient vehicle for retirement savings.\n\nSecondary allocation — Tax-Free Savings Account (TFSA): The R${TFSA_ANNUAL_LIMIT.toLocaleString('en-ZA')}/year tax-free limit is prioritised after maximising the RA. All TFSA growth is completely tax-free with full liquidity — providing a tax-efficient emergency buffer and non-retirement savings complement to the RA.\n\nThis combination approach maximises the tax benefit from both wrappers, ensuring ${clientName} benefits from the RA's contribution deduction (impactful now) and the TFSA's tax-free compounding (increasingly valuable over time). Both wrappers have been invested in portfolios aligned to the ${riskLabel} risk category, targeting approximately ${targetedReturn} per annum.`;

    default:
      return `Based on ${clientName}'s ${riskLabel} risk profile and ${purposeLabel} goal, we have recommended the following investment structure for the ${amtDesc} investment over ${termYears} years, targeting approximately ${targetedReturn} per annum. Full rationale to be completed by the adviser.`;
  }
}

export const PURPOSE_LABELS: Record<string, string> = {
  RETIREMENT: 'retirement savings',
  EDUCATION:  'education funding',
  PROPERTY:   'property purchase',
  WEALTH:     'long-term wealth building',
  INCOME:     'supplementary income',
  EMERGENCY:  'emergency fund',
  OTHER:      'specific financial goal',
};

export const SOURCE_LABELS: Record<string, string> = {
  SAVINGS:         'Personal savings',
  INHERITANCE:     'Inheritance',
  SALE_OF_ASSET:   'Sale of an asset',
  BONUS:           'Employment bonus / windfall',
  BUSINESS:        'Business proceeds',
  OTHER:           'Other',
};
