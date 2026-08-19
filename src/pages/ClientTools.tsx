import { useState, useMemo, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

// ── Tab types ─────────────────────────────────────────────────────────────────

type ToolTab = 'budget' | 'debt' | 'goals' | 'life' | 'ip' | 'cd' | 'dd' | 'ret' | 'emerg' | 'estate';

const TABS: { key: ToolTab; label: string; icon: string }[] = [
  { key: 'budget', label: 'Budget',    icon: '📊' },
  { key: 'debt',   label: 'Debt',      icon: '💳' },
  { key: 'goals',  label: 'Goals',     icon: '🎯' },
  { key: 'life',   label: 'Life Cover',icon: '🛡️' },
  { key: 'ip',     label: 'Income',    icon: '💼' },
  { key: 'cd',     label: 'Disability',icon: '♿'  },
  { key: 'dd',     label: 'Dread',     icon: '❤️‍🩹' },
  { key: 'ret',    label: 'Retirement',icon: '🌅' },
  { key: 'emerg',  label: 'Emergency', icon: '🏦' },
  { key: 'estate', label: 'Estate',    icon: '🏛️' },
];

// ── Monthly-snapshot persistence helpers ────────────────────────────────────────
// Budget, Debt and Goals all persist as one row per client per calendar month,
// so re-saving within the same month updates that month rather than creating
// noise, while a new month naturally starts a new trend point.

function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function monthsToStr(m: number): string {
  if (m >= 600) return '50+ yrs';
  const yrs = Math.floor(m / 12);
  const mo  = m % 12;
  if (yrs === 0) return `${mo}mo`;
  if (mo === 0)  return `${yrs}yr`;
  return `${yrs}yr ${mo}mo`;
}

function Sparkline({ points, color, height = 40 }: { points: number[]; color: string; height?: number }) {
  if (points.length < 2) return null;
  const w = 260;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const stepX = w / (points.length - 1);
  const coords = points.map((p, i) => {
    const x = i * stepX;
    const y = height - ((p - min) / range) * (height - 6) - 3;
    return [x, y];
  });
  const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${w},${height} L0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} style={{ width: '100%', height }} preserveAspectRatio="none">
      <path d={areaPath} fill={color} opacity={0.08} />
      <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {coords.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === coords.length - 1 ? 3 : 1.5} fill={color} />
      ))}
    </svg>
  );
}

// ── Formatters ────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  return `R ${Math.round(Math.abs(n)).toLocaleString('en-ZA')}`;
}

function fmtK(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `R ${(abs / 1_000_000).toFixed(2)}m`;
  if (abs >= 1_000) return `R ${(abs / 1_000).toFixed(0)}k`;
  return `R ${Math.round(abs).toLocaleString('en-ZA')}`;
}

// ── Budget Builder ─────────────────────────────────────────────────────────────

interface BudgetCategory {
  key: string;
  label: string;
  icon: string;
  group: 'needs' | 'wants' | 'savings';
  hint: string;
  target?: number; // % of income
}

const CATEGORIES: BudgetCategory[] = [
  { key: 'housing',    label: 'Housing',                icon: '🏠', group: 'needs',   hint: 'Rent or bond, rates, levies, utilities',   target: 30 },
  { key: 'transport',  label: 'Transport',              icon: '🚗', group: 'needs',   hint: 'Vehicle finance, fuel, Uber, taxi',         target: 15 },
  { key: 'food',       label: 'Food & Groceries',       icon: '🛒', group: 'needs',   hint: 'Groceries, household supplies',             target: 15 },
  { key: 'insurance',  label: 'Insurance & Medical Aid',icon: '🛡️', group: 'needs',   hint: 'Life, medical aid, short-term insurance',   target: 10 },
  { key: 'debt',       label: 'Debt Repayments',        icon: '💳', group: 'needs',   hint: 'Credit cards, personal loans, store accounts', target: 10 },
  { key: 'savings',    label: 'Savings & Investments',  icon: '📈', group: 'savings', hint: 'Emergency fund, retirement, unit trusts',   target: 20 },
  { key: 'education',  label: 'Education',              icon: '🎓', group: 'wants',   hint: 'School fees, university, online courses',   target: 10 },
  { key: 'lifestyle',  label: 'Lifestyle & Entertainment',icon:'🎉', group: 'wants',  hint: 'Clothing, subscriptions, dining, hobbies',  target: 10 },
  { key: 'other',      label: 'Other',                  icon: '📦', group: 'wants',   hint: 'Anything not listed above' },
];

const GROUP_COLORS = {
  needs:   { bg: 'rgba(5,150,105,0.07)',  border: 'rgba(5,150,105,0.15)',  bar: '#059669', label: '#059669' },
  wants:   { bg: 'rgba(217,119,6,0.07)',  border: 'rgba(217,119,6,0.15)',  bar: '#D97706', label: '#D97706' },
  savings: { bg: 'rgba(37,99,235,0.07)',  border: 'rgba(37,99,235,0.15)',  bar: '#2563EB', label: '#2563EB' },
};

function BudgetBuilder({ saId }: { saId: string | null }) {
  const [income, setIncome]   = useState(35000);
  const [values, setValues]   = useState<Record<string, number>>({});
  const [history, setHistory] = useState<{ month: string; income: number; surplus: number }[]>([]);
  const [loaded,  setLoaded]  = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!saId) { setLoaded(true); return; }
    (async () => {
      const { data } = await supabase
        .from('client_budget_snapshots')
        .select('snapshot_month, income, values')
        .eq('sa_id_number', saId)
        .order('snapshot_month', { ascending: true })
        .limit(12);
      if (data && data.length > 0) {
        const rows = data as { snapshot_month: string; income: number; values: Record<string, number> }[];
        const latest = rows[rows.length - 1];
        setIncome(latest.income);
        setValues(latest.values ?? {});
        setHistory(rows.map(row => {
          const totalExpenses = CATEGORIES.reduce((s, c) => s + (row.values?.[c.key] ?? 0), 0);
          return { month: row.snapshot_month, income: row.income, surplus: row.income - totalExpenses };
        }));
      }
      setLoaded(true);
    })();
  }, [saId]);

  const set = (key: string, v: number) => setValues(prev => ({ ...prev, [key]: v }));
  const get = (key: string) => values[key] ?? 0;

  // Debounced autosave to this month's row — avoids a write per keystroke.
  useEffect(() => {
    if (!saId || !loaded) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      supabase.from('client_budget_snapshots').upsert({
        sa_id_number:   saId,
        snapshot_month: monthKey(),
        income,
        values,
        updated_at:     new Date().toISOString(),
      }, { onConflict: 'sa_id_number,snapshot_month' });
    }, 900);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [saId, loaded, income, values]);

  const r = useMemo(() => {
    const totalExpenses = CATEGORIES.reduce((s, c) => s + get(c.key), 0);
    const surplus       = income - totalExpenses;
    const surplusPct    = income > 0 ? (surplus / income) * 100 : 0;

    const needsTotal   = CATEGORIES.filter(c => c.group === 'needs').reduce((s, c) => s + get(c.key), 0);
    const wantsTotal   = CATEGORIES.filter(c => c.group === 'wants').reduce((s, c) => s + get(c.key), 0);
    const savingsTotal = CATEGORIES.filter(c => c.group === 'savings').reduce((s, c) => s + get(c.key), 0);

    const needsPct   = income > 0 ? (needsTotal / income) * 100 : 0;
    const wantsPct   = income > 0 ? (wantsTotal / income) * 100 : 0;
    const savingsPct = income > 0 ? (savingsTotal / income) * 100 : 0;

    const savingsRate = income > 0 ? (get('savings') / income) * 100 : 0;
    const debtRatio   = income > 0 ? (get('debt') / income) * 100 : 0;
    const housingRatio = income > 0 ? (get('housing') / income) * 100 : 0;

    return { totalExpenses, surplus, surplusPct, needsTotal, wantsTotal, savingsTotal, needsPct, wantsPct, savingsPct, savingsRate, debtRatio, housingRatio };
  }, [income, values]);

  const surplusColor = r.surplus >= 0 ? '#059669' : '#DC2626';

  return (
    <div className="space-y-5">

      {/* Trend — surplus/deficit over saved months */}
      {history.length > 1 && (
        <div className="card p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--text-2)' }}>
            Monthly Surplus — Last {history.length} Months
          </p>
          <Sparkline points={history.map(h => h.surplus)} color={history[history.length - 1].surplus >= 0 ? '#059669' : '#DC2626'} />
        </div>
      )}

      {/* Big balance display */}
      <div className="rounded-2xl p-5 text-center" style={{
        background: r.surplus >= 0 ? 'rgba(5,150,105,0.05)' : 'rgba(220,38,38,0.05)',
        border: `1.5px solid ${r.surplus >= 0 ? 'rgba(5,150,105,0.15)' : 'rgba(220,38,38,0.15)'}`,
      }}>
        <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'rgba(13,31,25,0.4)' }}>
          Monthly {r.surplus >= 0 ? 'Surplus' : 'Deficit'}
        </p>
        <div className="text-4xl font-extrabold tabular-nums leading-none" style={{ color: surplusColor }}>
          {r.surplus >= 0 ? '+' : '−'}{fmt(r.surplus)}
        </div>
        <p className="text-[11px] mt-2" style={{ color: 'rgba(13,31,25,0.4)' }}>
          {r.surplus >= 0
            ? `${Math.round(r.surplusPct)}% of income unallocated`
            : `Spending ${Math.round(Math.abs(r.surplusPct))}% above income`}
        </p>
      </div>

      {/* Income */}
      <div className="card p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
          Monthly Take-Home Income
        </p>
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl" style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.15)' }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--text-2)' }}>R</span>
          <input
            type="number"
            value={income || ''}
            onChange={e => setIncome(parseFloat(e.target.value) || 0)}
            placeholder="0"
            className="flex-1 bg-transparent text-lg font-bold outline-none tabular-nums"
            style={{ color: 'var(--deep)' }}
          />
        </div>
        <p className="text-[10px] mt-1.5" style={{ color: 'var(--text-2)' }}>After-tax, after-deduction take-home</p>
      </div>

      {/* Expense categories */}
      <div className="card p-4 space-y-4">
        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
          Monthly Expenses
        </p>
        {CATEGORIES.map(cat => {
          const val    = get(cat.key);
          const pct    = income > 0 ? (val / income) * 100 : 0;
          const over   = cat.target ? pct > cat.target : false;
          const colors = GROUP_COLORS[cat.group];
          return (
            <div key={cat.key}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm leading-none">{cat.icon}</span>
                  <div>
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>{cat.label}</p>
                    <p className="text-[9px]" style={{ color: 'var(--text-2)' }}>{cat.hint}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {cat.target && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full"
                      style={{ background: over ? 'rgba(220,38,38,0.08)' : 'rgba(5,150,105,0.08)', color: over ? '#DC2626' : '#059669' }}>
                      {Math.round(pct)}% {over ? `▲ target ${cat.target}%` : `/ ${cat.target}%`}
                    </span>
                  )}
                  <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg"
                    style={{ background: colors.bg, border: `1px solid ${colors.border}` }}>
                    <span className="text-[11px]" style={{ color: colors.label }}>R</span>
                    <input
                      type="number"
                      value={val || ''}
                      onChange={e => set(cat.key, parseFloat(e.target.value) || 0)}
                      placeholder="0"
                      className="w-20 bg-transparent text-sm font-bold outline-none tabular-nums text-right"
                      style={{ color: 'var(--deep)' }}
                    />
                  </div>
                </div>
              </div>
              {val > 0 && (
                <div className="h-1 rounded-full" style={{ background: 'rgba(13,31,25,0.06)' }}>
                  <div className="h-1 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, pct)}%`, background: over ? '#DC2626' : colors.bar }} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 50/30/20 analysis */}
      <div className="card p-4 space-y-3">
        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
          Budget Allocation
        </p>
        {[
          { label: 'Needs', pct: r.needsPct, target: 50, color: '#059669', value: r.needsTotal },
          { label: 'Savings & Investments', pct: r.savingsPct, target: 20, color: '#2563EB', value: r.savingsTotal },
          { label: 'Wants & Lifestyle', pct: r.wantsPct, target: 30, color: '#D97706', value: r.wantsTotal },
        ].map(row => (
          <div key={row.label}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--deep)' }}>{row.label}</span>
              <div className="flex items-center gap-2">
                <span className="text-[10px]" style={{ color: 'var(--text-2)' }}>{fmt(row.value)}</span>
                <span className="text-[10px] font-bold tabular-nums" style={{ color: row.color }}>
                  {Math.round(row.pct)}%
                </span>
              </div>
            </div>
            <div className="h-1.5 rounded-full" style={{ background: 'rgba(13,31,25,0.06)' }}>
              <div className="h-1.5 rounded-full transition-all duration-400"
                style={{ width: `${Math.min(100, row.pct)}%`, background: row.color }} />
            </div>
            <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-2)' }}>
              50/30/20 guideline: {row.target}%
            </p>
          </div>
        ))}
      </div>

      {/* Health indicators */}
      <div className="card p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
          Financial Health Indicators
        </p>
        {[
          {
            label: 'Savings Rate',
            value: `${Math.round(r.savingsRate)}%`,
            status: r.savingsRate >= 20 ? 'good' : r.savingsRate >= 10 ? 'caution' : 'alert',
            guide: 'Target: ≥ 20% of income',
          },
          {
            label: 'Debt-to-Income Ratio',
            value: `${Math.round(r.debtRatio)}%`,
            status: r.debtRatio <= 10 ? 'good' : r.debtRatio <= 20 ? 'caution' : 'alert',
            guide: 'Target: ≤ 10% of income',
          },
          {
            label: 'Housing Cost Ratio',
            value: `${Math.round(r.housingRatio)}%`,
            status: r.housingRatio <= 30 ? 'good' : r.housingRatio <= 40 ? 'caution' : 'alert',
            guide: 'Target: ≤ 30% of income',
          },
        ].map(ind => {
          const c = ind.status === 'good' ? '#059669' : ind.status === 'caution' ? '#D97706' : '#DC2626';
          const icon = ind.status === 'good' ? '✓' : ind.status === 'caution' ? '⚠' : '✕';
          return (
            <div key={ind.label} className="flex items-center justify-between py-2.5"
              style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
              <div>
                <p className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>{ind.label}</p>
                <p className="text-[10px]" style={{ color: 'var(--text-2)' }}>{ind.guide}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-base leading-none">{icon}</span>
                <span className="text-sm font-bold tabular-nums" style={{ color: c }}>{ind.value}</span>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[9px] leading-relaxed px-1 text-center" style={{ color: 'rgba(13,31,25,0.3)' }}>
        For guidance only · not financial advice · consult your adviser for a personalised plan
      </p>
    </div>
  );
}

// ── Debt Repayment Planner ─────────────────────────────────────────────────────

interface Debt {
  id: string;
  name: string;
  balance: number;
  rate: number;
  minPayment: number;
}

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function amortize(debts: Debt[], extra: number, strategy: 'snowball' | 'avalanche') {
  if (debts.length === 0 || debts.every(d => d.balance <= 0)) {
    return { months: 0, totalInterest: 0, savings: 0, order: [], monthsMinOnly: 0 };
  }

  function run(sorted: Debt[], extraPayment: number) {
    const ds = sorted.map(d => ({ ...d, bal: d.balance, paid: false, paidMonth: 0 }));
    let month = 0;
    let totalInterest = 0;
    let rollingExtra = extraPayment;

    while (ds.some(d => d.bal > 0.01) && month < 600) {
      month++;
      // Pay interest + minimum on all active debts
      for (const d of ds) {
        if (d.bal <= 0.01) continue;
        const mr = d.rate / 100 / 12;
        const interest = d.bal * mr;
        totalInterest += interest;
        const principal = Math.min(Math.max(0, d.minPayment - interest), d.bal);
        d.bal = Math.max(0, d.bal - principal);
      }
      // Apply extra to first unpaid debt in sorted order
      let remaining = rollingExtra;
      for (const d of ds) {
        if (d.bal <= 0.01) continue;
        const pay = Math.min(remaining, d.bal);
        d.bal = Math.max(0, d.bal - pay);
        remaining -= pay;
        if (remaining <= 0.01) break;
      }
      // Roll freed minimums into extra
      for (const d of ds) {
        if (!d.paid && d.bal <= 0.01) {
          d.paid = true;
          d.paidMonth = month;
          rollingExtra += d.minPayment;
        }
      }
    }

    const payoffOrder = [...ds]
      .filter(d => d.paidMonth > 0)
      .sort((a, b) => a.paidMonth - b.paidMonth)
      .map(d => ({ id: d.id, name: d.name, paidMonth: d.paidMonth }));

    return { months: month, totalInterest, payoffOrder };
  }

  const sorted = [...debts].map(d => ({ ...d }));
  if (strategy === 'snowball') sorted.sort((a, b) => a.balance - b.balance);
  else sorted.sort((a, b) => b.rate - a.rate);

  const { months, totalInterest, payoffOrder } = run(sorted, extra);

  // Min-only comparison (no extra, no rollover)
  const minOnly = run(sorted.map(d => ({ ...d })), 0);

  return {
    months,
    totalInterest,
    monthsMinOnly: minOnly.months,
    savings: minOnly.totalInterest - totalInterest,
    order: payoffOrder,
  };
}

const EMPTY_DEBT: Omit<Debt, 'id'> = { name: '', balance: 0, rate: 0, minPayment: 0 };

async function recordDebtSnapshot(saId: string, totalBalance: number) {
  await supabase.from('client_debt_snapshots').upsert({
    sa_id_number:   saId,
    snapshot_month: monthKey(),
    total_balance:  totalBalance,
  }, { onConflict: 'sa_id_number,snapshot_month' });
}

function DebtPlanner({ saId }: { saId: string | null }) {
  const [debts,    setDebts]    = useState<Debt[]>([]);
  const [history,  setHistory]  = useState<{ month: string; total: number }[]>([]);
  const [loaded,   setLoaded]   = useState(false);
  const [extra,    setExtra]    = useState(1000);
  const [strategy, setStrategy] = useState<'snowball' | 'avalanche'>('avalanche');
  const [adding,   setAdding]   = useState(false);
  const [newDebt,  setNewDebt]  = useState<Omit<Debt, 'id'>>({ ...EMPTY_DEBT });
  const [lumpSum,    setLumpSum]    = useState(0);
  const [lumpTarget, setLumpTarget] = useState('');
  const [applying,   setApplying]   = useState(false);

  useEffect(() => {
    if (!saId) { setLoaded(true); return; }
    (async () => {
      const [debtsRes, snapRes] = await Promise.all([
        supabase.from('client_debts').select('id,name,balance,rate,min_payment')
          .eq('sa_id_number', saId).is('paid_off_at', null).order('created_at', { ascending: true }),
        supabase.from('client_debt_snapshots').select('snapshot_month,total_balance')
          .eq('sa_id_number', saId).order('snapshot_month', { ascending: true }).limit(12),
      ]);
      if (debtsRes.data) {
        setDebts(debtsRes.data.map(d => ({ id: d.id, name: d.name, balance: d.balance, rate: d.rate, minPayment: d.min_payment })));
      }
      if (snapRes.data) {
        setHistory(snapRes.data.map(s => ({ month: s.snapshot_month, total: s.total_balance })));
      }
      setLoaded(true);
    })();
  }, [saId]);

  const result           = useMemo(() => amortize(debts, extra, strategy), [debts, extra, strategy]);
  const baselineNoExtra   = useMemo(() => amortize(debts, 0, strategy), [debts, strategy]);
  const avalancheResult  = useMemo(() => amortize(debts, extra, 'avalanche'), [debts, extra]);
  const snowballResult   = useMemo(() => amortize(debts, extra, 'snowball'), [debts, extra]);

  const totalDebt    = debts.reduce((s, d) => s + d.balance, 0);
  const totalMinPay  = debts.reduce((s, d) => s + d.minPayment, 0);
  const payoffDate   = new Date();
  payoffDate.setMonth(payoffDate.getMonth() + result.months);

  // Default the ad-hoc payment target to whichever debt the current strategy attacks first.
  useEffect(() => {
    if (lumpTarget && debts.some(d => d.id === lumpTarget)) return;
    if (result.order.length > 0) setLumpTarget(result.order[0].id);
    else if (debts.length > 0) setLumpTarget(debts[0].id);
  }, [result.order, debts, lumpTarget]);

  const lumpResult = useMemo(() => {
    if (!lumpTarget || lumpSum <= 0) return null;
    const adjusted = debts.map(d => d.id === lumpTarget ? { ...d, balance: Math.max(0, d.balance - lumpSum) } : d);
    return amortize(adjusted, extra, strategy);
  }, [debts, lumpSum, lumpTarget, extra, strategy]);

  const lumpMonthsSaved   = lumpResult ? Math.max(0, result.months - lumpResult.months) : 0;
  const lumpInterestSaved = lumpResult ? Math.max(0, result.totalInterest - lumpResult.totalInterest) : 0;

  const applyLumpSum = async () => {
    const target = debts.find(d => d.id === lumpTarget);
    if (!target || lumpSum <= 0) return;
    setApplying(true);
    const newBalance = Math.max(0, target.balance - lumpSum);
    if (newBalance <= 0.01) {
      setDebts(prev => prev.filter(d => d.id !== lumpTarget));
      if (saId) await supabase.from('client_debts').update({ balance: 0, paid_off_at: new Date().toISOString() }).eq('id', lumpTarget).eq('sa_id_number', saId);
    } else {
      setDebts(prev => prev.map(d => d.id === lumpTarget ? { ...d, balance: newBalance } : d));
      if (saId) await supabase.from('client_debts').update({ balance: newBalance, updated_at: new Date().toISOString() }).eq('id', lumpTarget).eq('sa_id_number', saId);
    }
    setLumpSum(0);
    setApplying(false);
  };

  // Keep this month's balance snapshot current whenever the debt list changes.
  useEffect(() => {
    if (!saId || !loaded) return;
    recordDebtSnapshot(saId, totalDebt);
  }, [saId, loaded, totalDebt]);

  const addDebt = async () => {
    if (!newDebt.name || newDebt.balance <= 0) return;
    if (saId) {
      const { data } = await supabase.from('client_debts').insert({
        sa_id_number: saId, name: newDebt.name, balance: newDebt.balance,
        rate: newDebt.rate, min_payment: newDebt.minPayment, strategy, extra_payment: extra,
      }).select('id').single();
      setDebts(prev => [...prev, { ...newDebt, id: data?.id ?? uid() }]);
    } else {
      setDebts(prev => [...prev, { ...newDebt, id: uid() }]);
    }
    setNewDebt({ ...EMPTY_DEBT });
    setAdding(false);
  };

  const removeDebt = (id: string) => {
    setDebts(prev => prev.filter(d => d.id !== id));
    if (saId) supabase.from('client_debts').delete().eq('id', id).eq('sa_id_number', saId);
  };

  return (
    <div className="space-y-5">

      {/* Trend — total balance over saved months */}
      {history.length > 1 && (
        <div className="card p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--text-2)' }}>
            Total Balance — Last {history.length} Months
          </p>
          <Sparkline points={history.map(h => h.total)} color="#DC2626" />
          {history[history.length - 1].total < history[0].total && (
            <p className="text-[10px] mt-1.5 font-semibold" style={{ color: '#059669' }}>
              ↓ {fmtK(history[0].total - history[history.length - 1].total)} paid down since {new Date(history[0].month).toLocaleString('en-ZA', { month: 'short', year: 'numeric' })}
            </p>
          )}
        </div>
      )}

      {/* Summary banner */}
      {debts.length > 0 && (
        <div className="card-emerald p-5 text-center">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'rgba(5,150,105,0.6)' }}>
            Total Debt
          </p>
          <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--deep)' }}>
            {fmtK(totalDebt)}
          </div>
          <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-2)' }}>
            {debts.length} {debts.length === 1 ? 'account' : 'accounts'} · R {totalMinPay.toLocaleString('en-ZA')} minimum payments pm
          </p>
        </div>
      )}

      {/* Debt list */}
      <div className="card p-4 space-y-3">
        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
          Your Debts
        </p>
        {debts.length === 0 && (
          <p className="text-sm text-center py-4" style={{ color: 'var(--text-2)' }}>Add your debts below to get started</p>
        )}
        {debts.map(d => (
          <div key={d.id} className="rounded-xl p-3" style={{ background: 'rgba(13,31,25,0.04)', border: '1px solid rgba(13,31,25,0.07)' }}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>{d.name}</p>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>
                  {fmt(d.balance)} outstanding · {d.rate}% pa · {fmt(d.minPayment)}/mo minimum
                </p>
              </div>
              <button onClick={() => removeDebt(d.id)}
                className="text-[10px] px-2 py-1 rounded-lg transition-colors"
                style={{ color: '#DC2626', background: 'rgba(220,38,38,0.06)' }}>
                Remove
              </button>
            </div>
          </div>
        ))}

        {adding ? (
          <div className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(5,150,105,0.04)', border: '1px solid rgba(5,150,105,0.12)' }}>
            <p className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>Add a debt</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Name</label>
                <input
                  type="text"
                  value={newDebt.name}
                  onChange={e => setNewDebt(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Credit Card, Personal Loan"
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }}
                />
              </div>
              {([
                { key: 'balance'    as const, label: 'Balance (R)',          placeholder: '15000' },
                { key: 'rate'       as const, label: 'Interest Rate (% pa)', placeholder: '21'    },
                { key: 'minPayment' as const, label: 'Min Payment (R/mo)',   placeholder: '450'   },
              ]).map(f => (
                <div key={f.key}>
                  <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>{f.label}</label>
                  <input
                    type="number"
                    value={newDebt[f.key] || ''}
                    onChange={e => setNewDebt(p => ({ ...p, [f.key]: parseFloat(e.target.value) || 0 }))}
                    placeholder={f.placeholder}
                    className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={addDebt}
                className="flex-1 py-2 rounded-xl text-sm font-bold text-white transition-all"
                style={{ background: '#059669' }}>
                Add Debt
              </button>
              <button onClick={() => { setAdding(false); setNewDebt({ ...EMPTY_DEBT }); }}
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => setAdding(true)}
            className="w-full py-2.5 rounded-xl text-sm font-semibold border-dashed transition-all"
            style={{ border: '1.5px dashed rgba(5,150,105,0.3)', color: '#059669', background: 'rgba(5,150,105,0.03)' }}>
            + Add a debt
          </button>
        )}
      </div>

      {debts.length > 0 && (
        <>
          {/* Strategy + extra payment */}
          <div className="card p-4 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
              Repayment Strategy
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['avalanche', 'snowball'] as const).map(s => {
                const r = s === 'avalanche' ? avalancheResult : snowballResult;
                return (
                  <button
                    key={s}
                    onClick={() => setStrategy(s)}
                    className="p-3 rounded-xl text-left transition-all"
                    style={strategy === s ? {
                      background: 'rgba(5,150,105,0.08)',
                      border: '1.5px solid rgba(5,150,105,0.25)',
                    } : {
                      background: 'rgba(13,31,25,0.04)',
                      border: '1.5px solid rgba(13,31,25,0.08)',
                    }}
                  >
                    <p className="text-[12px] font-bold" style={{ color: strategy === s ? '#059669' : 'var(--deep)' }}>
                      {s === 'avalanche' ? '🔥 Avalanche' : '⛄ Snowball'}
                    </p>
                    <p className="text-[9px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>
                      {s === 'avalanche' ? 'Highest rate first' : 'Smallest balance first'}
                    </p>
                    <div className="mt-2 pt-2 flex items-center justify-between" style={{ borderTop: '1px solid rgba(13,31,25,0.06)' }}>
                      <span className="text-[10px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>{monthsToStr(r.months)}</span>
                      <span className="text-[9px] font-semibold tabular-nums" style={{ color: '#DC2626' }}>{fmtK(r.totalInterest)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {avalancheResult.order.length > 0 && snowballResult.order.length > 0 && (() => {
              const interestGap = snowballResult.totalInterest - avalancheResult.totalInterest;
              const firstDebtGap = avalancheResult.order[0].paidMonth - snowballResult.order[0].paidMonth;
              if (Math.abs(interestGap) < 1 && firstDebtGap === 0) {
                return (
                  <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                    With your current debts, Avalanche and Snowball land on the same order — pick either.
                  </p>
                );
              }
              return (
                <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  {interestGap > 0
                    ? `Avalanche saves you ${fmt(interestGap)} more in interest.${firstDebtGap < 0 ? ` Snowball clears your first debt ${monthsToStr(-firstDebtGap)} sooner, for the early motivation.` : ''}`
                    : `Snowball clears your first debt ${monthsToStr(Math.max(0, firstDebtGap))} sooner and costs about the same in interest here.`}
                </p>
              );
            })()}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: 'var(--text-2)' }}>
                Extra Monthly Payment
              </label>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.15)' }}>
                <span className="text-sm font-semibold" style={{ color: 'var(--text-2)' }}>R</span>
                <input
                  type="number"
                  value={extra || ''}
                  onChange={e => setExtra(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="flex-1 bg-transparent text-lg font-bold outline-none tabular-nums"
                  style={{ color: 'var(--deep)' }}
                />
                <span className="text-[10px]" style={{ color: 'var(--text-2)' }}>/month</span>
              </div>
              <div className="flex gap-1.5 mt-2">
                {[250, 500, 1000].map(inc => (
                  <button key={inc} onClick={() => setExtra(e => e + inc)}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-full transition-all"
                    style={{ background: 'rgba(5,150,105,0.08)', color: '#059669', border: '1px solid rgba(5,150,105,0.2)' }}>
                    +R{inc}
                  </button>
                ))}
                {extra > 0 && (
                  <button onClick={() => setExtra(0)}
                    className="text-[10px] font-semibold px-2.5 py-1 rounded-full transition-all"
                    style={{ background: 'rgba(13,31,25,0.05)', color: 'var(--text-2)', border: '1px solid rgba(13,31,25,0.1)' }}>
                    Reset
                  </button>
                )}
              </div>
              {extra > 0 && baselineNoExtra.months > result.months ? (
                <p className="text-[10px] mt-2 font-semibold leading-relaxed" style={{ color: '#059669' }}>
                  This extra {fmt(extra)}/month is already saving you {monthsToStr(baselineNoExtra.months - result.months)} and {fmt(baselineNoExtra.totalInterest - result.totalInterest)} in interest.
                </p>
              ) : (
                <p className="text-[10px] mt-1" style={{ color: 'var(--text-2)' }}>
                  Total payment: {fmt(totalMinPay + extra)}/mo · Even R500 extra makes a significant difference
                </p>
              )}
            </div>
          </div>

          {/* Ad-hoc / once-off payment simulator */}
          <div className="card p-4 space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
                What If You Paid Extra Today?
              </p>
              <p className="text-[10px] mt-1 leading-relaxed" style={{ color: 'var(--text-2)' }}>
                A bonus, tax refund, or 13th cheque — see what a once-off payment does to your payoff date.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Once-off amount</label>
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg" style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.15)' }}>
                  <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>R</span>
                  <input type="number" value={lumpSum || ''} onChange={e => setLumpSum(parseFloat(e.target.value) || 0)}
                    placeholder="5000" className="w-full bg-transparent text-sm font-bold outline-none tabular-nums" style={{ color: 'var(--deep)' }} />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Apply to</label>
                <select value={lumpTarget} onChange={e => setLumpTarget(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-[12px] font-bold outline-none"
                  style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }}>
                  {debts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-1.5">
              {[2000, 5000, 10000].map(amt => (
                <button key={amt} onClick={() => setLumpSum(amt)}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full transition-all"
                  style={{ background: lumpSum === amt ? 'rgba(5,150,105,0.14)' : 'rgba(13,31,25,0.05)', color: lumpSum === amt ? '#059669' : 'var(--text-2)', border: `1px solid ${lumpSum === amt ? 'rgba(5,150,105,0.3)' : 'rgba(13,31,25,0.1)'}` }}>
                  R{amt.toLocaleString('en-ZA')}
                </button>
              ))}
            </div>
            {lumpResult && lumpSum > 0 && (
              <div className="rounded-xl p-3.5" style={{ background: 'rgba(5,150,105,0.07)', border: '1px solid rgba(5,150,105,0.18)' }}>
                <p className="text-[12px] font-bold leading-snug" style={{ color: '#059669' }}>
                  {lumpMonthsSaved > 0
                    ? `Debt-free ${monthsToStr(lumpMonthsSaved)} sooner, saving ${fmt(lumpInterestSaved)} in interest.`
                    : 'This clears the debt — recalculating your new payoff plan.'}
                </p>
                <button
                  disabled={applying}
                  onClick={applyLumpSum}
                  className="w-full mt-3 py-2 rounded-xl text-[11px] font-bold text-white transition-all"
                  style={{ background: '#059669' }}>
                  {applying ? 'Saving…' : "I'm making this payment"}
                </button>
              </div>
            )}
          </div>

          {/* Results */}
          <div className="card p-4 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
              Payoff Plan
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Debt-free date', value: result.months < 600 ? payoffDate.toLocaleString('en-ZA', { month: 'long', year: 'numeric' }) : '50+ yrs', color: '#059669' },
                { label: 'Months to debt-free', value: monthsToStr(result.months), color: 'var(--deep)' },
                { label: 'Total interest paid', value: fmtK(result.totalInterest), color: '#DC2626' },
                { label: 'Interest saved vs min-only', value: fmtK(result.savings), color: '#059669' },
              ].map(stat => (
                <div key={stat.label} className="rounded-xl p-3 text-center"
                  style={{ background: 'rgba(13,31,25,0.04)', border: '1px solid rgba(13,31,25,0.07)' }}>
                  <p className="text-[9px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
                    {stat.label}
                  </p>
                  <p className="text-[15px] font-extrabold tabular-nums leading-tight" style={{ color: stat.color }}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Time saved vs min-only */}
            {result.monthsMinOnly > result.months && (
              <div className="rounded-xl p-3 text-center" style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.15)' }}>
                <p className="text-[11px] font-bold" style={{ color: '#059669' }}>
                  Your strategy saves {monthsToStr(result.monthsMinOnly - result.months)} vs paying minimums only
                </p>
              </div>
            )}

            {/* Payoff order */}
            {result.order.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: 'var(--text-2)' }}>
                  Payoff Order
                </p>
                <div className="space-y-2">
                  {result.order.map((o, i) => {
                    const d = new Date();
                    d.setMonth(d.getMonth() + o.paidMonth);
                    return (
                      <div key={o.name} className="flex items-center gap-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-extrabold text-white"
                          style={{ background: '#059669' }}>
                          {i + 1}
                        </div>
                        <div className="flex-1">
                          <p className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>{o.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>
                            {d.toLocaleString('en-ZA', { month: 'short', year: 'numeric' })}
                          </p>
                          <p className="text-[9px]" style={{ color: 'var(--text-2)' }}>{monthsToStr(o.paidMonth)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <p className="text-[9px] leading-relaxed px-1 text-center" style={{ color: 'rgba(13,31,25,0.3)' }}>
        Estimates based on fixed interest rates and consistent payments · For guidance only · consult your adviser
      </p>
    </div>
  );
}

// ── Goal-based savings progress ─────────────────────────────────────────────────

interface Goal {
  id: string; name: string; icon: string; targetAmount: number; targetDate: string | null;
  currentAmount: number; monthlyContribution: number; growthRate: number;
}

const GOAL_ICONS = ['🎯', '🏠', '🚗', '✈️', '🎓', '💍', '👶', '🏖️'];
const EMPTY_GOAL = { name: '', icon: '🎯', targetAmount: 0, targetDate: '', monthlyContribution: 0, growthRate: 8 };

// Month-by-month projection rather than a closed-form annuity formula — same
// style as the debt amortize() loop, and avoids edge cases when rate or
// contribution is zero. Capped at 600 months (50 years), matching the debt
// calculator's "never realistically getting there" sentinel.
function monthsToGoal(current: number, target: number, monthly: number, annualRatePct: number): number {
  if (target <= 0 || current >= target) return 0;
  const r = annualRatePct / 100 / 12;
  let bal = current;
  let months = 0;
  while (bal < target && months < 600) {
    bal = bal * (1 + r) + monthly;
    months++;
  }
  return months;
}

function GoalsTracker({ saId }: { saId: string | null }) {
  const [goals,   setGoals]   = useState<Goal[]>([]);
  const [loaded,  setLoaded]  = useState(false);
  const [adding,  setAdding]  = useState(false);
  const [newGoal, setNewGoal] = useState({ ...EMPTY_GOAL });
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState({ current: 0, monthly: 0, growth: 8 });
  const [topUp,   setTopUp]   = useState<Record<string, number>>({});

  useEffect(() => {
    if (!saId) { setLoaded(true); return; }
    (async () => {
      const { data } = await supabase
        .from('client_goals')
        .select('id,name,icon,target_amount,target_date,current_amount,monthly_contribution,growth_rate')
        .eq('sa_id_number', saId)
        .order('created_at', { ascending: true });
      if (data) {
        setGoals(data.map(g => ({
          id: g.id, name: g.name, icon: g.icon, targetAmount: g.target_amount, targetDate: g.target_date,
          currentAmount: g.current_amount, monthlyContribution: g.monthly_contribution ?? 0, growthRate: g.growth_rate ?? 8,
        })));
      }
      setLoaded(true);
    })();
  }, [saId]);

  const addGoal = async () => {
    if (!saId || !newGoal.name || newGoal.targetAmount <= 0) return;
    const { data } = await supabase.from('client_goals').insert({
      sa_id_number: saId, name: newGoal.name, icon: newGoal.icon,
      target_amount: newGoal.targetAmount, target_date: newGoal.targetDate || null,
      monthly_contribution: newGoal.monthlyContribution, growth_rate: newGoal.growthRate,
    }).select('id').single();
    setGoals(prev => [...prev, {
      id: data?.id ?? uid(), name: newGoal.name, icon: newGoal.icon, targetAmount: newGoal.targetAmount,
      targetDate: newGoal.targetDate || null, currentAmount: 0,
      monthlyContribution: newGoal.monthlyContribution, growthRate: newGoal.growthRate,
    }]);
    setNewGoal({ ...EMPTY_GOAL });
    setAdding(false);
  };

  const removeGoal = (id: string) => {
    setGoals(prev => prev.filter(g => g.id !== id));
    if (saId) supabase.from('client_goals').delete().eq('id', id).eq('sa_id_number', saId);
  };

  const startEdit = (g: Goal) => { setEditing(g.id); setEditVal({ current: g.currentAmount, monthly: g.monthlyContribution, growth: g.growthRate }); };

  const saveEdit = async (id: string) => {
    setGoals(prev => prev.map(g => g.id === id
      ? { ...g, currentAmount: editVal.current, monthlyContribution: editVal.monthly, growthRate: editVal.growth }
      : g));
    setEditing(null);
    if (!saId) return;
    const g = goals.find(x => x.id === id);
    await supabase.from('client_goals').update({
      current_amount: editVal.current, monthly_contribution: editVal.monthly, growth_rate: editVal.growth,
      updated_at: new Date().toISOString(),
      ...(g && editVal.current >= g.targetAmount ? { achieved_at: new Date().toISOString() } : {}),
    }).eq('id', id).eq('sa_id_number', saId);
    await supabase.from('client_goal_snapshots').upsert({
      goal_id: id, sa_id_number: saId, snapshot_month: monthKey(), current_amount: editVal.current,
    }, { onConflict: 'goal_id,snapshot_month' });
  };

  const applyTopUp = async (g: Goal) => {
    const amt = topUp[g.id] || 0;
    if (amt <= 0) return;
    const newAmount = g.currentAmount + amt;
    setGoals(prev => prev.map(x => x.id === g.id ? { ...x, currentAmount: newAmount } : x));
    setTopUp(prev => ({ ...prev, [g.id]: 0 }));
    if (!saId) return;
    await supabase.from('client_goals').update({
      current_amount: newAmount, updated_at: new Date().toISOString(),
      ...(newAmount >= g.targetAmount ? { achieved_at: new Date().toISOString() } : {}),
    }).eq('id', g.id).eq('sa_id_number', saId);
    await supabase.from('client_goal_snapshots').upsert({
      goal_id: g.id, sa_id_number: saId, snapshot_month: monthKey(), current_amount: newAmount,
    }, { onConflict: 'goal_id,snapshot_month' });
  };

  if (!loaded) return <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-24 bg-gray-100 rounded-2xl animate-pulse" />)}</div>;

  return (
    <div className="space-y-4">
      {goals.length === 0 && !adding && (
        <div className="card p-6 text-center">
          <div className="text-3xl mb-2">🎯</div>
          <p className="text-sm font-bold" style={{ color: 'var(--deep)' }}>No savings goals yet</p>
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-2)' }}>Set a target — a deposit, a trip, an emergency buffer — and track it here.</p>
        </div>
      )}

      {goals.map(g => {
        const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
        const achieved = g.currentAmount >= g.targetAmount && g.targetAmount > 0;
        const projMonths = monthsToGoal(g.currentAmount, g.targetAmount, g.monthlyContribution, g.growthRate);
        const projDate = new Date();
        projDate.setMonth(projDate.getMonth() + projMonths);
        const onTrack = !g.targetDate || achieved || projDate <= new Date(g.targetDate);

        const topUpAmt = topUp[g.id] || 0;
        const monthsWithTopUp = topUpAmt > 0 ? monthsToGoal(g.currentAmount + topUpAmt, g.targetAmount, g.monthlyContribution, g.growthRate) : projMonths;
        const topUpMonthsSaved = Math.max(0, projMonths - monthsWithTopUp);

        return (
          <div key={g.id} className="card p-4">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{g.icon}</span>
                <div>
                  <p className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>{g.name}</p>
                  {g.targetDate && (
                    <p className="text-[10px]" style={{ color: 'var(--text-2)' }}>
                      Target: {new Date(g.targetDate).toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' })}
                    </p>
                  )}
                </div>
              </div>
              <button onClick={() => removeGoal(g.id)}
                className="text-[10px] px-2 py-1 rounded-lg transition-colors"
                style={{ color: '#DC2626', background: 'rgba(220,38,38,0.06)' }}>
                Remove
              </button>
            </div>

            <div className="h-2 rounded-full mb-1.5" style={{ background: 'rgba(13,31,25,0.06)' }}>
              <div className="h-2 rounded-full transition-all duration-500"
                style={{ width: `${pct}%`, background: achieved ? '#059669' : '#D97706' }} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold" style={{ color: achieved ? '#059669' : 'var(--deep)' }}>
                {fmtK(g.currentAmount)} of {fmtK(g.targetAmount)} {achieved && '🎉'}
              </span>
              <span className="text-[11px] font-bold" style={{ color: achieved ? '#059669' : '#D97706' }}>{pct}%</span>
            </div>

            {/* Projection — the behavioural core: what happens if nothing changes */}
            {!achieved && g.targetAmount > 0 && (
              <div className="mt-3 rounded-xl p-3" style={{ background: onTrack ? 'rgba(5,150,105,0.06)' : 'rgba(220,38,38,0.05)', border: `1px solid ${onTrack ? 'rgba(5,150,105,0.15)' : 'rgba(220,38,38,0.15)'}` }}>
                {g.monthlyContribution > 0 ? (
                  <p className="text-[11px] leading-relaxed font-semibold" style={{ color: onTrack ? '#059669' : '#DC2626' }}>
                    At {fmt(g.monthlyContribution)}/mo ({g.growthRate}% growth), you'll reach this by{' '}
                    {projDate.toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' })} ({monthsToStr(projMonths)})
                    {g.targetDate ? (onTrack ? ' — on track.' : ' — behind your target date.') : '.'}
                  </p>
                ) : (
                  <p className="text-[11px] leading-relaxed font-semibold" style={{ color: '#DC2626' }}>
                    No monthly contribution set — at this rate this goal won't move. Add a monthly amount below.
                  </p>
                )}
              </div>
            )}

            {/* Ad-hoc top-up simulator */}
            {!achieved && g.targetAmount > 0 && (
              <div className="mt-2.5 rounded-xl p-3" style={{ background: 'rgba(13,31,25,0.03)', border: '1px solid rgba(13,31,25,0.07)' }}>
                <p className="text-[9px] font-bold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-2)' }}>What if you topped up today?</p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-1.5 px-2.5 py-2 rounded-lg" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)' }}>
                    <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>R</span>
                    <input type="number" value={topUpAmt || ''} onChange={e => setTopUp(p => ({ ...p, [g.id]: parseFloat(e.target.value) || 0 }))}
                      placeholder="1000" className="w-full bg-transparent text-sm font-bold outline-none tabular-nums" style={{ color: 'var(--deep)' }} />
                  </div>
                  <button
                    disabled={topUpAmt <= 0}
                    onClick={() => applyTopUp(g)}
                    className="px-3 py-2 rounded-lg text-[11px] font-bold text-white flex-shrink-0"
                    style={{ background: topUpAmt > 0 ? '#059669' : 'rgba(5,150,105,0.4)' }}>
                    Add it
                  </button>
                </div>
                {topUpAmt > 0 && topUpMonthsSaved > 0 && (
                  <p className="text-[10px] mt-2 font-semibold" style={{ color: '#059669' }}>
                    Gets you there {monthsToStr(topUpMonthsSaved)} sooner.
                  </p>
                )}
              </div>
            )}

            {editing === g.id ? (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Total saved (R)</label>
                    <input type="number" value={editVal.current || ''} onChange={e => setEditVal(v => ({ ...v, current: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-2 rounded-lg text-sm font-bold outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} autoFocus />
                  </div>
                  <div>
                    <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Monthly (R)</label>
                    <input type="number" value={editVal.monthly || ''} onChange={e => setEditVal(v => ({ ...v, monthly: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-2 rounded-lg text-sm font-bold outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
                  </div>
                </div>
                <div>
                  <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Expected growth (% per year)</label>
                  <input type="number" value={editVal.growth || ''} onChange={e => setEditVal(v => ({ ...v, growth: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-2.5 py-2 rounded-lg text-sm font-bold outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => saveEdit(g.id)} className="flex-1 py-2 rounded-xl text-[11px] font-bold text-white" style={{ background: '#059669' }}>Save</button>
                  <button onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-[11px] font-semibold" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => startEdit(g)}
                className="w-full mt-3 py-2 rounded-xl text-[11px] font-bold transition-all"
                style={{ background: 'rgba(5,150,105,0.08)', color: '#059669', border: '1px solid rgba(5,150,105,0.2)' }}>
                Update your plan
              </button>
            )}
          </div>
        );
      })}

      {adding ? (
        <div className="card p-4 space-y-3">
          <p className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>New goal</p>
          <div className="flex gap-1.5 flex-wrap">
            {GOAL_ICONS.map(icon => (
              <button key={icon} onClick={() => setNewGoal(p => ({ ...p, icon }))}
                className="w-9 h-9 rounded-xl text-lg flex items-center justify-center transition-all"
                style={newGoal.icon === icon ? { background: 'rgba(5,150,105,0.12)', border: '1.5px solid rgba(5,150,105,0.3)' } : { background: 'rgba(13,31,25,0.04)', border: '1.5px solid transparent' }}>
                {icon}
              </button>
            ))}
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Goal name</label>
            <input type="text" value={newGoal.name} onChange={e => setNewGoal(p => ({ ...p, name: e.target.value }))}
              placeholder="e.g. House deposit, Family holiday"
              className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Target amount (R)</label>
              <input type="number" value={newGoal.targetAmount || ''} onChange={e => setNewGoal(p => ({ ...p, targetAmount: parseFloat(e.target.value) || 0 }))}
                placeholder="100000" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Target date (optional)</label>
              <input type="date" value={newGoal.targetDate} onChange={e => setNewGoal(p => ({ ...p, targetDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Monthly contribution (R)</label>
              <input type="number" value={newGoal.monthlyContribution || ''} onChange={e => setNewGoal(p => ({ ...p, monthlyContribution: parseFloat(e.target.value) || 0 }))}
                placeholder="1500" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Expected growth (% pa)</label>
              <input type="number" value={newGoal.growthRate || ''} onChange={e => setNewGoal(p => ({ ...p, growthRate: parseFloat(e.target.value) || 0 }))}
                placeholder="8" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
            </div>
          </div>
          <p className="text-[9px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
            Growth is a guide: ~5% cash savings, ~8% money market, ~10% unit trust/TFSA. Your adviser can help you pick the right vehicle.
          </p>
          <div className="flex gap-2">
            <button onClick={addGoal} className="flex-1 py-2 rounded-xl text-sm font-bold text-white transition-all" style={{ background: '#059669' }}>Add Goal</button>
            <button onClick={() => { setAdding(false); setNewGoal({ ...EMPTY_GOAL }); }}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAdding(true)}
          className="w-full py-2.5 rounded-xl text-sm font-semibold border-dashed transition-all"
          style={{ border: '1.5px dashed rgba(5,150,105,0.3)', color: '#059669', background: 'rgba(5,150,105,0.03)' }}>
          + Add a goal
        </button>
      )}

      <p className="text-[9px] leading-relaxed px-1 text-center" style={{ color: 'rgba(13,31,25,0.3)' }}>
        Projections are estimates only, not financial advice · your progress is private to you and your adviser
      </p>
    </div>
  );
}

// ── Financial calculator helpers ───────────────────────────────────────────────

function fmtC(n: number) { return `R ${Math.round(Math.abs(n)).toLocaleString('en-ZA')}`; }

function pvAnnuity(pmt: number, r: number, n: number) {
  if (r === 0) return pmt * n;
  return pmt * (1 - Math.pow(1 + r, -n)) / r;
}

// Master's Office tariff — mirrors the same table used on the public landing calculator.
function estateMastersFee(e: number): number {
  if (e <= 250000) return 600;
  if (e <= 500000) return 1000;
  if (e <= 750000) return 1500;
  if (e <= 1000000) return 2000;
  return Math.min(7000, 2000 + Math.ceil((e - 1000000) / 100000) * 600);
}
// Indicative conveyancing (transfer) fee by property value — mirrors the landing calculator.
function estateConveyancingFee(p: number): number {
  if (p <= 100000) return 4000;
  if (p <= 250000) return 6000;
  if (p <= 500000) return 9000;
  if (p <= 1000000) return 14000;
  if (p <= 2000000) return 22000;
  if (p <= 5000000) return 35000;
  return 55000;
}

function Slider({ label, value, min, max, step, onChange, display }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; display: string;
}) {
  return (
    <div>
      <div className="flex justify-between mb-1">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--deep)' }}>{label}</span>
        <span className="text-[11px] font-bold" style={{ color: '#059669' }}>{display}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-emerald-600" />
    </div>
  );
}

function ResultBanner({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl p-4 text-center" style={{ background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.15)' }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'rgba(5,150,105,0.6)' }}>{label}</p>
      <p className="text-3xl font-extrabold tabular-nums" style={{ color: '#059669' }}>{value}</p>
      {sub && <p className="text-[11px] mt-1" style={{ color: 'var(--text-2)' }}>{sub}</p>}
    </div>
  );
}

function CalcRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-2" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
      <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>{label}</span>
      <span className="text-[12px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>{value}</span>
    </div>
  );
}

function AdviserCTA() {
  return (
    <div className="mt-2 rounded-xl p-4" style={{ background: 'rgba(5,150,105,0.04)', border: '1px solid rgba(5,150,105,0.12)' }}>
      <p className="text-[11px] leading-relaxed" style={{ color: 'rgba(13,31,25,0.45)' }}>
        These results are estimates for illustration only, may not be fully accurate for your situation, and do not constitute financial advice. Speak to your independent, licensed Partridg3 adviser for a personalised recommendation.
      </p>
    </div>
  );
}

// ── Life Cover Calculator ──────────────────────────────────────────────────────

function LifeCoverCalc() {
  const [income,   setIncome]   = useState(35000);
  const [age,      setAge]      = useState(35);
  const [bond,     setBond]     = useState(1500000);
  const [existing, setExisting] = useState(500000);

  const yearsToRetirement = Math.max(0, 65 - age);
  const inflation = 0.06; const growth = 0.10;
  const realRate = (1 + growth) / (1 + inflation) - 1;
  const incomeNeeds = income * 12 * 0.75;
  const capitalNeeds = realRate > 0 ? incomeNeeds / realRate : incomeNeeds * yearsToRetirement;
  const total = capitalNeeds + bond;
  const gap = Math.max(0, total - existing);

  return (
    <div className="space-y-4">
      <ResultBanner label="Estimated Life Cover Gap" value={fmtC(gap)}
        sub={`Total need ${fmtC(total)} · existing ${fmtC(existing)}`} />
      <div className="card p-4 space-y-4">
        <Slider label="Monthly income" value={income} min={5000} max={200000} step={1000}
          onChange={setIncome} display={`R ${income.toLocaleString('en-ZA')}`} />
        <Slider label="Current age" value={age} min={18} max={64} step={1}
          onChange={setAge} display={`${age} yrs`} />
        <Slider label="Outstanding bond" value={bond} min={0} max={10000000} step={50000}
          onChange={setBond} display={fmtC(bond)} />
        <Slider label="Existing life cover" value={existing} min={0} max={10000000} step={50000}
          onChange={setExisting} display={fmtC(existing)} />
      </div>
      <div className="card p-4">
        <CalcRow label="Income replacement capital" value={fmtC(capitalNeeds)} />
        <CalcRow label="Bond settlement" value={fmtC(bond)} />
        <CalcRow label="Total need" value={fmtC(total)} />
        <CalcRow label="Existing cover" value={fmtC(existing)} />
        <CalcRow label="Gap" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Income Protection Calculator ───────────────────────────────────────────────

function IncomeProtectionCalc() {
  const [income,   setIncome]   = useState(35000);
  const [existing, setExisting] = useState(0);
  const [benefit,  setBenefit]  = useState(75);

  const targetBenefit = Math.round(income * benefit / 100);
  const gap = Math.max(0, targetBenefit - existing);

  return (
    <div className="space-y-4">
      <ResultBanner label="Monthly Income Protection Gap" value={fmtC(gap)}
        sub={`Target ${fmtC(targetBenefit)}/mo · existing ${fmtC(existing)}/mo`} />
      <div className="card p-4 space-y-4">
        <Slider label="Gross monthly income" value={income} min={5000} max={200000} step={1000}
          onChange={setIncome} display={`R ${income.toLocaleString('en-ZA')}`} />
        <Slider label="Benefit level" value={benefit} min={50} max={100} step={5}
          onChange={setBenefit} display={`${benefit}%`} />
        <Slider label="Existing monthly IP benefit" value={existing} min={0} max={150000} step={1000}
          onChange={setExisting} display={fmtC(existing)} />
      </div>
      <div className="card p-4">
        <CalcRow label="Gross monthly income" value={fmtC(income)} />
        <CalcRow label={`Target benefit (${benefit}%)`} value={fmtC(targetBenefit)} />
        <CalcRow label="Existing benefit" value={fmtC(existing)} />
        <CalcRow label="Monthly gap" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Capital Disability Calculator ──────────────────────────────────────────────

function CapitalDisabilityCalc() {
  const [income,   setIncome]   = useState(35000);
  const [age,      setAge]      = useState(35);
  const [existing, setExisting] = useState(0);

  const yearsToRetirement = Math.max(0, 65 - age);
  const inflation = 0.06; const growth = 0.10;
  const realRate = (1 + growth) / (1 + inflation) - 1;
  const incomeNeeds = income * 12 * 0.75;
  const capitalNeeds = realRate > 0 ? incomeNeeds / realRate : incomeNeeds * yearsToRetirement;
  const adaptation = capitalNeeds * 0.15;
  const total = capitalNeeds + adaptation;
  const gap = Math.max(0, total - existing);

  return (
    <div className="space-y-4">
      <ResultBanner label="Estimated Disability Cover Gap" value={fmtC(gap)}
        sub={`Total need ${fmtC(total)} · existing ${fmtC(existing)}`} />
      <div className="card p-4 space-y-4">
        <Slider label="Gross monthly income" value={income} min={5000} max={200000} step={1000}
          onChange={setIncome} display={`R ${income.toLocaleString('en-ZA')}`} />
        <Slider label="Current age" value={age} min={18} max={64} step={1}
          onChange={setAge} display={`${age} yrs`} />
        <Slider label="Existing disability lump sum" value={existing} min={0} max={10000000} step={50000}
          onChange={setExisting} display={fmtC(existing)} />
      </div>
      <div className="card p-4">
        <CalcRow label="Income replacement capital" value={fmtC(capitalNeeds)} />
        <CalcRow label="Adaptation costs (15%)" value={fmtC(adaptation)} />
        <CalcRow label="Total need" value={fmtC(total)} />
        <CalcRow label="Existing cover" value={fmtC(existing)} />
        <CalcRow label="Gap" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Dread Disease Calculator ───────────────────────────────────────────────────

function DreadDiseaseCalc() {
  const [income, setIncome] = useState(35000);

  const annual = income * 12;
  const incomeComp = annual * 2;
  const rehab = incomeComp * 0.10;
  const total = incomeComp + rehab;

  return (
    <div className="space-y-4">
      <ResultBanner label="Recommended Severe Illness Cover" value={fmtC(total)}
        sub="2× annual income + 10% rehabilitation allowance" />
      <div className="card p-4 space-y-4">
        <Slider label="Gross monthly income" value={income} min={5000} max={200000} step={1000}
          onChange={setIncome} display={`R ${income.toLocaleString('en-ZA')}`} />
      </div>
      <div className="card p-4">
        <CalcRow label="Annual gross income" value={fmtC(annual)} />
        <CalcRow label="Income component (2×)" value={fmtC(incomeComp)} />
        <CalcRow label="Rehabilitation (10%)" value={fmtC(rehab)} />
        <CalcRow label="Total recommended" value={fmtC(total)} />
      </div>
      <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.15)' }}>
        <p className="text-[11px]" style={{ color: 'rgba(13,31,25,0.5)' }}>
          This excludes medical cost provision — your adviser will recommend an additional amount based on your medical aid cover (typically R500k–R2m).
        </p>
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Retirement Calculator ──────────────────────────────────────────────────────

function RetirementCalc() {
  const [income,   setIncome]   = useState(35000);
  const [age,      setAge]      = useState(35);
  const [saved,    setSaved]    = useState(150000);
  const [monthly,  setMonthly]  = useState(3000);

  const years = Math.max(0, 65 - age);
  const growthRate = 0.10;
  const inflationRate = 0.06;
  const realRate = (1 + growthRate) / (1 + inflationRate) - 1;

  const retirementIncome = income * 0.75 * 12;
  const targetNestEgg = realRate > 0 ? retirementIncome / realRate : retirementIncome * 20;

  const fvExisting = saved * Math.pow(1 + growthRate, years);
  const fvContributions = monthly * 12 * ((Math.pow(1 + growthRate, years) - 1) / growthRate);
  const projected = fvExisting + fvContributions;
  const gap = Math.max(0, targetNestEgg - projected);

  return (
    <div className="space-y-4">
      <ResultBanner label="Estimated Retirement Savings Gap" value={fmtC(gap)}
        sub={`Target ${fmtC(targetNestEgg)} · projected ${fmtC(projected)}`} />
      <div className="card p-4 space-y-4">
        <Slider label="Monthly income" value={income} min={5000} max={200000} step={1000}
          onChange={setIncome} display={`R ${income.toLocaleString('en-ZA')}`} />
        <Slider label="Current age" value={age} min={18} max={64} step={1}
          onChange={setAge} display={`${age} yrs (${years} yrs to retirement)`} />
        <Slider label="Existing retirement savings" value={saved} min={0} max={5000000} step={10000}
          onChange={setSaved} display={fmtC(saved)} />
        <Slider label="Monthly contributions" value={monthly} min={0} max={50000} step={500}
          onChange={setMonthly} display={fmtC(monthly)} />
      </div>
      <div className="card p-4">
        <CalcRow label="Target nest egg" value={fmtC(targetNestEgg)} />
        <CalcRow label="Projected savings" value={fmtC(projected)} />
        <CalcRow label="Gap at retirement" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Emergency Fund Calculator ──────────────────────────────────────────────────

function EmergencyFundCalc() {
  const [expenses, setExpenses] = useState(25000);
  const [months,   setMonths]   = useState(3);
  const [saved,    setSaved]    = useState(0);

  const target = expenses * months;
  const gap    = Math.max(0, target - saved);

  return (
    <div className="space-y-4">
      <ResultBanner label="Emergency Fund Gap" value={fmtC(gap)}
        sub={`Target ${fmtC(target)} · currently saved ${fmtC(saved)}`} />
      <div className="card p-4 space-y-4">
        <Slider label="Monthly living expenses" value={expenses} min={3000} max={100000} step={1000}
          onChange={setExpenses} display={`R ${expenses.toLocaleString('en-ZA')}`} />
        <Slider label="Months of cover" value={months} min={1} max={6} step={1}
          onChange={setMonths} display={`${months} months`} />
        <Slider label="Currently saved" value={saved} min={0} max={500000} step={5000}
          onChange={setSaved} display={fmtC(saved)} />
      </div>
      <div className="card p-4">
        <CalcRow label="Monthly expenses" value={fmtC(expenses)} />
        <CalcRow label={`Target (${months} months)`} value={fmtC(target)} />
        <CalcRow label="Currently saved" value={fmtC(saved)} />
        <CalcRow label="Gap" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Estate Liquidity Calculator ────────────────────────────────────────────────

function EstateLiquidityCalc() {
  const [estateValue,   setEstateValue]   = useState(5000000);
  const [liabilities,   setLiabilities]   = useState(1500000);
  const [liquidAssets,  setLiquidAssets]  = useState(200000);
  const [hasSpouse,     setHasSpouse]     = useState(false);
  const [hasProperty,   setHasProperty]   = useState(false);
  const [propertyValue, setPropertyValue] = useState(2000000);

  const netEstate    = Math.max(0, estateValue - liabilities);
  const abatement    = hasSpouse ? 7000000 : 3500000;
  const dutiable     = Math.max(0, netEstate - abatement);
  const at20         = Math.min(dutiable, 30000000);
  const estateDuty   = at20 * 0.20 + Math.max(0, dutiable - at20) * 0.25;
  const executorFees = estateValue * 0.035 * 1.15; // 3.5% + VAT, on gross estate value
  const mastersFee   = estateMastersFee(estateValue);
  const advertising  = 1500;
  const conveyancing = hasProperty ? estateConveyancingFee(propertyValue) : 0;
  const totalCosts   = estateDuty + executorFees + mastersFee + advertising + conveyancing;
  const gap          = Math.max(0, totalCosts - liquidAssets);

  return (
    <div className="space-y-4">
      <ResultBanner label="Estate Liquidity Shortfall" value={fmtC(gap)}
        sub={`Total estate costs ${fmtC(totalCosts)} · liquid assets ${fmtC(liquidAssets)}`} />
      <div className="card p-4 space-y-4">
        <Slider label="Gross estate value" value={estateValue} min={500000} max={50000000} step={100000}
          onChange={setEstateValue} display={fmtC(estateValue)} />
        <Slider label="Liabilities (bonds, debt)" value={liabilities} min={0} max={20000000} step={100000}
          onChange={setLiabilities} display={fmtC(liabilities)} />
        <Slider label="Liquid assets available" value={liquidAssets} min={0} max={5000000} step={50000}
          onChange={setLiquidAssets} display={fmtC(liquidAssets)} />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--deep)' }}>Surviving spouse inherits</p>
            <p className="text-[9px]" style={{ color: 'var(--text-2)' }}>Doubles the abatement to R7m (Section 4A)</p>
          </div>
          <button onClick={() => setHasSpouse(v => !v)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold flex-shrink-0"
            style={hasSpouse ? { background: '#059669', color: '#fff' } : { background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>
            {hasSpouse ? 'Yes' : 'No'}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--deep)' }}>Estate includes property</p>
          <button onClick={() => setHasProperty(v => !v)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold flex-shrink-0"
            style={hasProperty ? { background: '#059669', color: '#fff' } : { background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>
            {hasProperty ? 'Yes' : 'No'}
          </button>
        </div>
        {hasProperty && (
          <Slider label="Property value" value={propertyValue} min={100000} max={20000000} step={100000}
            onChange={setPropertyValue} display={fmtC(propertyValue)} />
        )}
      </div>
      <div className="card p-4">
        <CalcRow label="Gross estate" value={fmtC(estateValue)} />
        <CalcRow label="Liabilities" value={`−${fmtC(liabilities)}`} />
        <CalcRow label="Net estate" value={fmtC(netEstate)} />
        <CalcRow label={`Estate duty (20%/25%, ${fmtC(abatement)} abatement)`} value={fmtC(estateDuty)} />
        <CalcRow label="Executor fees (3.5% + VAT)" value={fmtC(executorFees)} />
        <CalcRow label="Master's fees" value={fmtC(mastersFee)} />
        <CalcRow label="Advertising costs" value={fmtC(advertising)} />
        {hasProperty && <CalcRow label="Conveyancing fees" value={fmtC(conveyancing)} />}
        <CalcRow label="Total estate costs" value={fmtC(totalCosts)} />
        <CalcRow label="Liquid assets available" value={fmtC(liquidAssets)} />
        <CalcRow label="Shortfall" value={fmtC(gap)} />
      </div>
      <AdviserCTA />
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function ClientTools() {
  const { saId } = useCurrentClient();
  const [active, setActive] = useState<ToolTab>('budget');

  function renderActive() {
    switch (active) {
      case 'budget': return <BudgetBuilder saId={saId} />;
      case 'debt':   return <DebtPlanner saId={saId} />;
      case 'goals':  return <GoalsTracker saId={saId} />;
      case 'life':   return <LifeCoverCalc />;
      case 'ip':     return <IncomeProtectionCalc />;
      case 'cd':     return <CapitalDisabilityCalc />;
      case 'dd':     return <DreadDiseaseCalc />;
      case 'ret':    return <RetirementCalc />;
      case 'emerg':  return <EmergencyFundCalc />;
      case 'estate': return <EstateLiquidityCalc />;
    }
  }

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto">
      <div className="mb-4">
        <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--deep)' }}>Tools</h1>
        <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-2)' }}>
          Financial calculators · results update instantly
        </p>
      </div>

      {/* Scrollable tab bar */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setActive(t.key)}
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-bold transition-all"
            style={active === t.key ? {
              background: 'rgba(5,150,105,0.10)',
              color: '#059669',
              border: '1.5px solid rgba(5,150,105,0.25)',
            } : {
              background: 'rgba(13,31,25,0.04)',
              color: 'var(--text-2)',
              border: '1.5px solid transparent',
            }}
          >
            <span>{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {renderActive()}
    </div>
  );
}
