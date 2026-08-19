import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useEngagementTracker } from '../hooks/useEngagementTracker';
import { useCurrentClient } from '../hooks/useCurrentClient';

type GoalType = 'EMERGENCY' | 'CUSTOM';
type GoalStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

interface Goal {
  id: string;
  goal_type: GoalType;
  goal_name: string;
  emoji: string;
  target_amount: number;
  current_amount: number;
  target_date?: string;
  notes?: string;
  status: GoalStatus;
  net_monthly_salary?: number;
}

interface Contribution {
  id: string;
  logged_at: string;
  goal_id: string;
  amount: number;
  note?: string;
}

const EMOJI_OPTIONS = ['✈️','🏖️','🎁','🏠','🚗','💍','🎓','💻','📱','🐕','🍽️','🎉','⛷️','🌍','🏋️','🎸','🏗️','👶','💐','🎂'];

function ProgressRing({ pct, color, size = 80 }: { pct: number; color: string; size?: number }) {
  const r = size / 2 - 7;
  const circ = 2 * Math.PI * r;
  const filled = Math.min(pct / 100, 1) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(13,44,26,0.08)" strokeWidth={7} />
      <circle
        cx={size/2} cy={size/2} r={r} fill="none"
        stroke={color} strokeWidth={7} strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        strokeDashoffset={circ * 0.25}
        style={{ transition: 'stroke-dasharray 0.8s cubic-bezier(0.22,1,0.36,1)' }}
      />
      <text x={size/2} y={size/2 - 4} textAnchor="middle" fontSize={size * 0.18} fontWeight="800"
        fontFamily="-apple-system,sans-serif" fill={color}>{Math.min(pct, 100)}%</text>
      <text x={size/2} y={size/2 + 10} textAnchor="middle" fontSize={size * 0.11}
        fontFamily="-apple-system,sans-serif" fill="#9CA3AF">saved</text>
    </svg>
  );
}

function fmtR(n: number) {
  return `R${Math.round(n).toLocaleString('en-ZA')}`;
}

function monthsLeft(targetDate: string) {
  const now = new Date();
  const end = new Date(targetDate);
  const diff = (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth());
  return Math.max(0, diff);
}

function goalColor(pct: number) {
  if (pct >= 100) return '#059669';
  if (pct >= 67) return '#10B981';
  if (pct >= 33) return '#D97706';
  return '#DC2626';
}

export default function Savings() {
  const navigate = useNavigate();
  useEngagementTracker('savings');
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Emergency salary setup
  const [salaryInput, setSalaryInput] = useState('');
  const [salaryEditing, setSalaryEditing] = useState(false);

  // Update-balance modal
  const [updateGoalId, setUpdateGoalId] = useState<string | null>(null);
  const [updateAmount, setUpdateAmount] = useState('');
  const [updateNote, setUpdateNote] = useState('');
  const [updateSaving, setUpdateSaving] = useState(false);

  // Add goal form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newGoal, setNewGoal] = useState({
    goal_name: '',
    emoji: '🎯',
    target_amount: '',
    target_date: '',
    notes: '',
  });
  const [addSaving, setAddSaving] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (clientLoading) return;
    async function load() {
      if (!user) return;

      const [{ data: gs }, { data: cs }] = await Promise.all([
        supabase.from('savings_goals').select('*').eq('sa_id_number', saId).order('created_at'),
        supabase.from('savings_contributions').select('*').eq('sa_id_number', saId).order('logged_at', { ascending: false }).limit(30),
      ]);

      if (gs) setGoals(gs as Goal[]);
      if (cs) setContributions(cs as Contribution[]);
      setLoading(false);
    }
    load();
  }, [clientLoading, user, saId]);

  const emergency = goals.find(g => g.goal_type === 'EMERGENCY');
  const customGoals = goals.filter(g => g.goal_type === 'CUSTOM');

  async function saveEmergencySalary() {
    const salary = parseFloat(salaryInput.replace(/[^0-9.]/g, ''));
    if (!salary || salary <= 0) return;
    const target = salary * 6;
    if (emergency) {
      await supabase.from('savings_goals').update({ net_monthly_salary: salary, target_amount: target, updated_at: new Date().toISOString() }).eq('id', emergency.id);
      setGoals(gs => gs.map(g => g.id === emergency.id ? { ...g, net_monthly_salary: salary, target_amount: target } : g));
    } else {
      const { data } = await supabase.from('savings_goals').insert({
        sa_id_number: saId,
        goal_type: 'EMERGENCY',
        goal_name: 'Emergency Fund',
        emoji: '🛡️',
        target_amount: target,
        current_amount: 0,
        net_monthly_salary: salary,
        status: 'ACTIVE',
      }).select().single();
      if (data) setGoals(gs => [data as Goal, ...gs]);
    }
    setSalaryEditing(false);
  }

  async function updateBalance(goalId: string, sign: 1 | -1) {
    const amt = parseFloat(updateAmount.replace(/[^0-9.]/g, ''));
    if (!amt || amt <= 0) return;
    setUpdateSaving(true);
    const delta = amt * sign;
    const goal = goals.find(g => g.id === goalId)!;
    const newBalance = Math.max(0, goal.current_amount + delta);

    await Promise.all([
      supabase.from('savings_goals').update({ current_amount: newBalance, updated_at: new Date().toISOString() }).eq('id', goalId),
      supabase.from('savings_contributions').insert({
        sa_id_number: saId,
        goal_id: goalId,
        amount: delta,
        note: updateNote || null,
      }),
    ]);

    setGoals(gs => gs.map(g => g.id === goalId ? { ...g, current_amount: newBalance } : g));
    setContributions(cs => [
      { id: crypto.randomUUID(), logged_at: new Date().toISOString(), goal_id: goalId, amount: delta, note: updateNote },
      ...cs,
    ]);
    setUpdateGoalId(null);
    setUpdateAmount('');
    setUpdateNote('');
    setUpdateSaving(false);
  }

  async function markComplete(goalId: string) {
    await supabase.from('savings_goals').update({ status: 'COMPLETED', updated_at: new Date().toISOString() }).eq('id', goalId);
    setGoals(gs => gs.map(g => g.id === goalId ? { ...g, status: 'COMPLETED' } : g));
  }

  async function deleteGoal(goalId: string) {
    await supabase.from('savings_goals').delete().eq('id', goalId);
    setGoals(gs => gs.filter(g => g.id !== goalId));
  }

  async function addGoal() {
    const target = parseFloat(newGoal.target_amount.replace(/[^0-9.]/g, ''));
    if (!newGoal.goal_name.trim() || !target) return;
    setAddSaving(true);
    const { data } = await supabase.from('savings_goals').insert({
      sa_id_number: saId,
      goal_type: 'CUSTOM',
      goal_name: newGoal.goal_name.trim(),
      emoji: newGoal.emoji,
      target_amount: target,
      current_amount: 0,
      target_date: newGoal.target_date || null,
      notes: newGoal.notes || null,
      status: 'ACTIVE',
    }).select().single();
    if (data) setGoals(gs => [...gs, data as Goal]);
    setNewGoal({ goal_name: '', emoji: '🎯', target_amount: '', target_date: '', notes: '' });
    setShowAddForm(false);
    setAddSaving(false);
  }

  const efPct = emergency ? Math.round((emergency.current_amount / emergency.target_amount) * 100) : 0;
  const efMonths = emergency ? (emergency.current_amount / (emergency.net_monthly_salary || 1)) : 0;
  const efColor = goalColor(efPct);

  const totalSaved = goals.filter(g => g.status !== 'COMPLETED').reduce((s, g) => s + g.current_amount, 0);
  const totalTarget = goals.filter(g => g.status !== 'COMPLETED').reduce((s, g) => s + g.target_amount, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-[#0891B2] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-24">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/dashboard')}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(8,145,178,0.12)' }}
        >
          <span className="text-[#0891B2] text-lg">←</span>
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#0D2C1A]">Savings</h1>
          <p className="text-sm text-gray-500">Emergency fund · Savings goals</p>
        </div>
        {(totalTarget > 0) && (
          <div className="ml-auto text-right">
            <p className="text-xs text-gray-400">Total saved</p>
            <p className="text-base font-bold text-[#0891B2]">{fmtR(totalSaved)}</p>
          </div>
        )}
      </div>
      <p className="text-[10px] text-gray-400 -mt-4 mb-5">
        Targets are guideline estimates only, not financial advice — speak to your adviser for a personalised plan.
      </p>

      {/* ── EMERGENCY FUND ── */}
      <div className="mb-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-lg">🛡️</span>
          <h2 className="font-bold text-[#0D2C1A]">Emergency Fund</h2>
          <span
            className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full"
            style={{ background: 'rgba(8,145,178,0.1)', color: '#0891B2' }}
          >
            Target: 6 months salary
          </span>
        </div>

        {!emergency || salaryEditing ? (
          <div
            className="rounded-2xl p-5 border"
            style={{ background: 'rgba(8,145,178,0.05)', borderColor: 'rgba(8,145,178,0.2)' }}
          >
            <p className="text-sm font-semibold text-[#0D2C1A] mb-1">
              {emergency ? 'Update your net monthly salary' : 'What is your net monthly salary?'}
            </p>
            <p className="text-xs text-gray-500 mb-4">
              Your emergency fund target will be set to 6× this amount — enough to cover all living expenses for 6 months if your income stops.
            </p>
            <div className="relative mb-3">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">R</span>
              <input
                type="number"
                className="w-full border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0891B2]"
                placeholder="e.g. 25000"
                value={salaryInput}
                onChange={e => setSalaryInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && saveEmergencySalary()}
              />
            </div>
            <div className="flex gap-2">
              {salaryEditing && (
                <button
                  onClick={() => setSalaryEditing(false)}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold border border-gray-200 text-gray-500"
                >
                  Cancel
                </button>
              )}
              <button
                onClick={saveEmergencySalary}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white"
                style={{ background: '#0891B2' }}
              >
                Set My Target
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
            {/* Progress hero */}
            <div
              className="p-5"
              style={{ background: `linear-gradient(135deg, ${efColor}10, ${efColor}06)` }}
            >
              <div className="flex items-center gap-4">
                <ProgressRing pct={efPct} color={efColor} size={88} />
                <div className="flex-1">
                  <p className="text-2xl font-black text-[#0D2C1A]">{fmtR(emergency.current_amount)}</p>
                  <p className="text-sm text-gray-500">of {fmtR(emergency.target_amount)} target</p>
                  <p className="text-xs font-semibold mt-1" style={{ color: efColor }}>
                    {efMonths >= 6
                      ? '🎉 6 months covered — fully funded!'
                      : `${efMonths.toFixed(1)} of 6 months covered`}
                  </p>
                </div>
              </div>

              {/* Milestone strip */}
              <div className="mt-4 relative">
                <div className="w-full h-2 rounded-full bg-gray-100">
                  <div
                    className="h-2 rounded-full transition-all"
                    style={{ width: `${Math.min(efPct, 100)}%`, background: efColor }}
                  />
                </div>
                <div className="flex justify-between mt-1.5 text-[10px] text-gray-400 font-semibold">
                  <span>0</span>
                  <span style={{ color: efMonths >= 1 ? efColor : undefined }}>1 month</span>
                  <span style={{ color: efMonths >= 3 ? efColor : undefined }}>3 months</span>
                  <span style={{ color: efMonths >= 6 ? '#059669' : undefined }}>6 months ✓</span>
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-3 divide-x divide-gray-100 border-t border-gray-100">
              {[
                { label: 'Monthly salary', value: fmtR(emergency.net_monthly_salary || 0) },
                { label: 'Still needed', value: fmtR(Math.max(0, emergency.target_amount - emergency.current_amount)) },
                { label: 'Coverage', value: `${efMonths.toFixed(1)} mo` },
              ].map(({ label, value }) => (
                <div key={label} className="py-3 px-3 text-center">
                  <p className="text-xs text-gray-400">{label}</p>
                  <p className="text-sm font-bold text-[#0D2C1A] mt-0.5">{value}</p>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-2 p-4 border-t border-gray-100">
              <button
                onClick={() => { setUpdateGoalId(emergency.id); setUpdateAmount(''); setUpdateNote(''); }}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
                style={{ background: '#0891B2' }}
              >
                + Add savings
              </button>
              <button
                onClick={() => setSalaryEditing(true)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 text-gray-500"
              >
                Edit
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── WHY EMERGENCY FUND ── */}
      {emergency && efPct < 100 && (
        <div
          className="rounded-2xl p-4 mb-5 border"
          style={{ background: 'rgba(220,38,38,0.04)', borderColor: 'rgba(220,38,38,0.15)' }}
        >
          <p className="text-xs font-bold text-[#DC2626] mb-1">Why 6 months?</p>
          <p className="text-xs text-gray-600 leading-relaxed">
            South Africa's average job search takes 4–6 months. Your emergency fund is your financial immune system — it prevents you from breaking investments, taking loans, or missing premiums when life happens. Keep it in a high-interest call account at your bank, separate from your everyday account.
          </p>
        </div>
      )}

      {/* ── SAVINGS GOALS ── */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">🎯</span>
          <h2 className="font-bold text-[#0D2C1A]">Savings Goals</h2>
        </div>
        <button
          onClick={() => { setShowAddForm(true); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth' }), 100); }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white"
          style={{ background: '#0D2C1A' }}
        >
          <span className="text-base leading-none">+</span> Add goal
        </button>
      </div>

      {customGoals.length === 0 && !showAddForm && (
        <div
          className="rounded-2xl p-6 text-center border border-dashed border-gray-200 mb-5 cursor-pointer"
          onClick={() => setShowAddForm(true)}
        >
          <div className="text-4xl mb-2">✈️</div>
          <p className="font-semibold text-[#0D2C1A] mb-1">No savings goals yet</p>
          <p className="text-xs text-gray-500 mb-4">
            Add goals for things you're saving towards — a trip abroad, anniversary gift, new laptop, or anything that matters to you.
          </p>
          <span className="inline-block px-4 py-2 rounded-xl text-xs font-bold bg-[#0D2C1A] text-white">
            + Add my first goal
          </span>
        </div>
      )}

      {/* Goal cards */}
      <div className="space-y-3 mb-4">
        {customGoals.map(goal => {
          const pct = goal.target_amount > 0 ? Math.round((goal.current_amount / goal.target_amount) * 100) : 0;
          const color = goal.status === 'COMPLETED' ? '#059669' : goalColor(pct);
          const mLeft = goal.target_date ? monthsLeft(goal.target_date) : null;
          const needed = Math.max(0, goal.target_amount - goal.current_amount);
          const monthlyNeeded = (mLeft && mLeft > 0 && needed > 0) ? needed / mLeft : null;
          const isExpanded = expandedId === goal.id;
          const goalContribs = contributions.filter(c => c.goal_id === goal.id).slice(0, 5);

          return (
            <div
              key={goal.id}
              className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden"
            >
              <button
                className="w-full text-left"
                onClick={() => setExpandedId(isExpanded ? null : goal.id)}
              >
                <div className="flex items-center gap-3 p-4">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                    style={{ background: `${color}12`, border: `1px solid ${color}25` }}
                  >
                    {goal.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-[#0D2C1A] truncate">{goal.goal_name}</p>
                      {goal.status === 'COMPLETED' && (
                        <span className="flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#059669]/10 text-[#059669]">
                          ✓ Done
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {fmtR(goal.current_amount)} <span className="text-gray-300">/ {fmtR(goal.target_amount)}</span>
                      {goal.target_date && (
                        <span className="ml-2 text-gray-400">
                          · {mLeft !== null && mLeft > 0 ? `${mLeft} months left` : new Date(goal.target_date).toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' })}
                        </span>
                      )}
                    </p>
                    {/* Progress bar */}
                    <div className="mt-2 w-full h-1.5 rounded-full bg-gray-100">
                      <div
                        className="h-1.5 rounded-full transition-all"
                        style={{ width: `${Math.min(pct, 100)}%`, background: color }}
                      />
                    </div>
                  </div>
                  <ProgressRing pct={pct} color={color} size={52} />
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-gray-100">
                  {/* Monthly savings suggestion */}
                  {monthlyNeeded && goal.status !== 'COMPLETED' && (
                    <div
                      className="mx-4 mt-3 mb-2 rounded-xl p-3"
                      style={{ background: `${color}0D` }}
                    >
                      <p className="text-xs text-gray-600">
                        <span className="font-bold" style={{ color }}>Save {fmtR(monthlyNeeded)}/month</span> to hit your goal by{' '}
                        {new Date(goal.target_date!).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })}.
                      </p>
                    </div>
                  )}

                  {/* Recent contributions */}
                  {goalContribs.length > 0 && (
                    <div className="px-4 pt-2 pb-1">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Recent</p>
                      {goalContribs.map(c => (
                        <div key={c.id} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                          <div>
                            <span
                              className="text-xs font-bold"
                              style={{ color: c.amount > 0 ? '#059669' : '#DC2626' }}
                            >
                              {c.amount > 0 ? '+' : ''}{fmtR(c.amount)}
                            </span>
                            {c.note && <span className="text-xs text-gray-400 ml-2">{c.note}</span>}
                          </div>
                          <span className="text-xs text-gray-400">
                            {new Date(c.logged_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {goal.notes && (
                    <p className="px-4 pt-2 pb-2 text-xs text-gray-500 italic">{goal.notes}</p>
                  )}

                  {/* Actions */}
                  {goal.status !== 'COMPLETED' && (
                    <div className="flex gap-2 p-4">
                      <button
                        onClick={() => { setUpdateGoalId(goal.id); setUpdateAmount(''); setUpdateNote(''); }}
                        className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white"
                        style={{ background: color }}
                      >
                        + Add savings
                      </button>
                      {pct >= 100 && (
                        <button
                          onClick={() => markComplete(goal.id)}
                          className="flex-1 py-2.5 rounded-xl text-xs font-bold border-2 text-[#059669]"
                          style={{ borderColor: '#059669' }}
                        >
                          🎉 Mark done
                        </button>
                      )}
                      <button
                        onClick={() => deleteGoal(goal.id)}
                        className="px-3 py-2.5 rounded-xl text-xs text-gray-400 border border-gray-200"
                      >
                        🗑
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Completed goals */}
        {goals.filter(g => g.goal_type === 'CUSTOM' && g.status === 'COMPLETED').length > 0 && (
          <div className="rounded-2xl bg-[#059669]/05 border border-[#059669]/15 p-4">
            <p className="text-xs font-bold text-[#059669] mb-2">Completed goals 🎉</p>
            {goals.filter(g => g.goal_type === 'CUSTOM' && g.status === 'COMPLETED').map(g => (
              <div key={g.id} className="flex items-center gap-2 py-1">
                <span>{g.emoji}</span>
                <span className="text-sm text-gray-600 flex-1">{g.goal_name}</span>
                <span className="text-xs font-semibold text-[#059669]">{fmtR(g.current_amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── ADD GOAL FORM ── */}
      {showAddForm && (
        <div ref={formRef} className="rounded-2xl bg-white border border-[#0D2C1A]/15 shadow-md overflow-hidden mb-5">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <p className="font-bold text-[#0D2C1A]">New savings goal</p>
            <button onClick={() => setShowAddForm(false)} className="text-gray-400 text-lg">×</button>
          </div>
          <div className="p-5 space-y-4">
            {/* Emoji + name row */}
            <div className="flex gap-3">
              <div className="relative">
                <button
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className="w-14 h-14 rounded-2xl border-2 border-gray-200 flex items-center justify-center text-2xl"
                >
                  {newGoal.emoji}
                </button>
                {showEmojiPicker && (
                  <div className="absolute top-16 left-0 z-10 bg-white border border-gray-200 rounded-2xl shadow-lg p-3 w-56">
                    <div className="grid grid-cols-5 gap-2">
                      {EMOJI_OPTIONS.map(e => (
                        <button
                          key={e}
                          onClick={() => { setNewGoal(g => ({ ...g, emoji: e })); setShowEmojiPicker(false); }}
                          className="text-2xl hover:bg-gray-100 rounded-xl p-1.5 transition-colors"
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <input
                className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D2C1A]"
                placeholder="Goal name (e.g. Bali holiday)"
                value={newGoal.goal_name}
                onChange={e => setNewGoal(g => ({ ...g, goal_name: e.target.value }))}
              />
            </div>

            {/* Target amount */}
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Target amount</label>
              <div className="relative mt-1">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R</span>
                <input
                  type="number"
                  className="w-full border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D2C1A]"
                  placeholder="0"
                  value={newGoal.target_amount}
                  onChange={e => setNewGoal(g => ({ ...g, target_amount: e.target.value }))}
                />
              </div>
            </div>

            {/* Target date */}
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Target date <span className="normal-case font-normal">(optional)</span></label>
              <input
                type="date"
                className="mt-1 w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D2C1A]"
                value={newGoal.target_date}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setNewGoal(g => ({ ...g, target_date: e.target.value }))}
              />
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Note <span className="normal-case font-normal">(optional)</span></label>
              <input
                className="mt-1 w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D2C1A]"
                placeholder="e.g. Saving for our 10th anniversary trip to Italy"
                value={newGoal.notes}
                onChange={e => setNewGoal(g => ({ ...g, notes: e.target.value }))}
              />
            </div>

            <button
              onClick={addGoal}
              disabled={!newGoal.goal_name.trim() || !newGoal.target_amount || addSaving}
              className="w-full py-4 rounded-2xl font-bold text-white text-sm transition-all"
              style={{ background: newGoal.goal_name.trim() && newGoal.target_amount ? '#0D2C1A' : '#D1D5DB' }}
            >
              {addSaving ? 'Adding…' : 'Add Goal'}
            </button>
          </div>
        </div>
      )}

      {/* ── ADVISER ACCOUNTABILITY NOTE ── */}
      <div
        className="rounded-2xl p-5 border"
        style={{ background: 'rgba(201,169,110,0.07)', borderColor: 'rgba(201,169,110,0.25)' }}
      >
        <p className="text-sm font-bold text-[#6B4E1A] mb-2">💼 Your adviser sees this</p>
        <p className="text-xs text-[#92610C] leading-relaxed">
          Your savings goals and progress are visible to your Partridg3 adviser. They can help you choose the right savings vehicle at your bank, track your progress at each review, and make sure your goals stay on track — even when motivation dips. The money stays in your bank account; this platform keeps you accountable.
        </p>
      </div>

      {/* ── UPDATE BALANCE MODAL ── */}
      {updateGoalId && (() => {
        const g = goals.find(x => x.id === updateGoalId)!;
        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center"
            style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}
            onClick={e => { if (e.target === e.currentTarget) setUpdateGoalId(null); }}
          >
            <div className="w-full max-w-lg bg-white rounded-t-3xl p-6 pb-10">
              <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
              <div className="flex items-center gap-3 mb-5">
                <span className="text-2xl">{g.goal_type === 'EMERGENCY' ? '🛡️' : g.emoji}</span>
                <div>
                  <p className="font-bold text-[#0D2C1A]">{g.goal_name}</p>
                  <p className="text-xs text-gray-500">{fmtR(g.current_amount)} saved so far</p>
                </div>
              </div>

              <div className="relative mb-3">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R</span>
                <input
                  type="number"
                  autoFocus
                  className="w-full border-2 border-[#0D2C1A] rounded-xl pl-8 pr-4 py-4 text-lg font-bold focus:outline-none"
                  placeholder="0"
                  value={updateAmount}
                  onChange={e => setUpdateAmount(e.target.value)}
                />
              </div>

              <input
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-[#0D2C1A]"
                placeholder="Note (optional) — e.g. Monthly transfer"
                value={updateNote}
                onChange={e => setUpdateNote(e.target.value)}
              />

              <div className="flex gap-3">
                <button
                  onClick={() => updateBalance(updateGoalId, -1)}
                  disabled={updateSaving || !updateAmount}
                  className="flex-1 py-3.5 rounded-2xl text-sm font-bold border-2 border-[#DC2626] text-[#DC2626] disabled:opacity-40"
                >
                  − Withdrawal
                </button>
                <button
                  onClick={() => updateBalance(updateGoalId, 1)}
                  disabled={updateSaving || !updateAmount}
                  className="flex-1 py-3.5 rounded-2xl text-sm font-bold text-white disabled:opacity-40"
                  style={{ background: '#0D2C1A' }}
                >
                  {updateSaving ? '…' : '+ Deposit'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
