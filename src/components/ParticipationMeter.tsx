import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Circle-type-agnostic by design — reads circle_participation() + the goal
// fields on community_circles directly, so this drops into a workplace or
// church circle later with no changes. The goal is deliberately optional and
// admin-set: no sponsorship threshold exists yet to hardcode, so an unset
// goal just shows the plain, honest count with no promise attached.
export default function ParticipationMeter({ circleId, isAdmin }: { circleId: string; isAdmin: boolean }) {
  const [stats,   setStats]   = useState<{ total: number; planning: number } | null>(null);
  const [goal,    setGoal]    = useState<{ target: number | null; reward: string | null }>({ target: null, reward: null });
  const [loaded,  setLoaded]  = useState(false);
  const [editing, setEditing] = useState(false);
  const [editVal, setEditVal] = useState({ target: '', reward: '' });
  const [saving,  setSaving]  = useState(false);

  async function load() {
    const [statsRes, circleRes] = await Promise.all([
      supabase.rpc('circle_participation', { p_circle_id: circleId }),
      supabase.from('community_circles').select('goal_target,goal_reward').eq('id', circleId).maybeSingle(),
    ]);
    const row = Array.isArray(statsRes.data) ? statsRes.data[0] : null;
    if (row) setStats({ total: row.total_members, planning: row.planning_members });
    if (circleRes.data) setGoal({ target: circleRes.data.goal_target, reward: circleRes.data.goal_reward });
    setLoaded(true);
  }

  useEffect(() => { load(); }, [circleId]);

  const startEdit = () => {
    setEditVal({ target: goal.target != null ? String(goal.target) : '', reward: goal.reward ?? '' });
    setEditing(true);
  };

  const saveGoal = async () => {
    setSaving(true);
    const target = editVal.target.trim() ? parseInt(editVal.target, 10) : null;
    const reward = editVal.reward.trim() || null;
    await supabase.from('community_circles')
      .update({ goal_target: target, goal_reward: reward, updated_at: new Date().toISOString() })
      .eq('id', circleId);
    setGoal({ target, reward });
    setSaving(false);
    setEditing(false);
  };

  if (!loaded || !stats) return null;

  const pct = stats.total > 0 ? Math.min(100, Math.round((stats.planning / stats.total) * 100)) : 0;
  const remaining = goal.target != null ? Math.max(0, goal.target - stats.planning) : null;

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>Planning Together</p>
        {isAdmin && !editing && (
          <button onClick={startEdit} className="text-[10px] font-bold" style={{ color: 'var(--emerald)' }}>
            {goal.target != null ? 'Edit goal' : 'Set a goal'}
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-2.5">
          <div>
            <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Member goal (optional)</label>
            <input type="number" value={editVal.target} onChange={e => setEditVal(v => ({ ...v, target: e.target.value }))}
              placeholder="e.g. 20" className="w-full px-3 py-2 rounded-lg text-sm outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
          </div>
          <div>
            <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>What it unlocks (optional)</label>
            <input type="text" value={editVal.reward} onChange={e => setEditVal(v => ({ ...v, reward: e.target.value }))}
              placeholder="e.g. A sponsored financial-literacy evening" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
          </div>
          <div className="flex gap-2">
            <button disabled={saving} onClick={saveGoal} className="flex-1 py-2 rounded-xl text-[11px] font-bold text-white" style={{ background: '#059669' }}>{saving ? 'Saving…' : 'Save'}</button>
            <button onClick={() => setEditing(false)} className="px-4 py-2 rounded-xl text-[11px] font-semibold" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-baseline gap-1.5 mb-2">
            <span className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--deep)' }}>{stats.planning}</span>
            <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>of {stats.total} planning with an adviser</span>
          </div>
          <div className="h-2 rounded-full mb-2.5" style={{ background: 'rgba(13,31,25,0.06)' }}>
            <div className="h-2 rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: '#059669' }} />
          </div>
          {goal.target != null && goal.reward ? (
            remaining !== null && remaining > 0 ? (
              <p className="text-[11px] font-semibold leading-relaxed" style={{ color: '#059669' }}>{remaining} more {remaining === 1 ? 'member' : 'members'} unlocks: {goal.reward}</p>
            ) : (
              <p className="text-[11px] font-semibold leading-relaxed" style={{ color: '#059669' }}>🎉 Goal reached — {goal.reward}</p>
            )
          ) : (
            <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-2)' }}>Private to this circle — never shown to anyone outside it, not even which members these are.</p>
          )}
        </>
      )}
    </div>
  );
}
