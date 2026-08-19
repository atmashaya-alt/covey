import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import ParticipationMeter from '../components/ParticipationMeter';

type Circle = { id: string; name: string; role: 'admin' | 'member' };

type Member = { sa_id_number: string; display_name: string; role: 'admin' | 'member' };

type StokvelDetails = {
  stokvel_type: string;
  contribution_amount: number;
  contribution_frequency: 'weekly' | 'monthly';
  payout_amount: number;
  payout_month: string | null;
};

type Contribution = { sa_id_number: string; amount: number; paid: boolean };

const STOKVEL_TYPES = [
  { value: 'rotating',   label: 'Rotating payout' },
  { value: 'grocery',    label: 'Grocery' },
  { value: 'burial',     label: 'Burial society' },
  { value: 'investment', label: 'Investment club' },
  { value: 'savings',    label: 'Savings' },
];

function fmt(n: number) { return `R ${Math.round(n).toLocaleString('en-ZA')}`; }

function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function StokvelHub({ saId }: { saId: string | null }) {
  const [circles, setCircles] = useState<Circle[]>([]);
  const [loaded,  setLoaded]  = useState(false);
  const [active,  setActive]  = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName,  setNewName]  = useState('');
  const [busy,     setBusy]     = useState(false);
  const [err,      setErr]      = useState('');

  async function loadCircles() {
    if (!saId) { setLoaded(true); return; }
    const { data } = await supabase
      .from('circle_members')
      .select('role, community_circles!inner(id,name,type)')
      .eq('sa_id_number', saId).eq('status', 'active').eq('community_circles.type', 'stokvel');
    if (data) {
      setCircles(data.map((r: any) => ({ id: r.community_circles.id, name: r.community_circles.name, role: r.role })));
    }
    setLoaded(true);
  }

  useEffect(() => { loadCircles(); }, [saId]);

  const createCircle = async () => {
    if (!newName.trim()) return;
    setBusy(true); setErr('');
    const { data, error } = await supabase.functions.invoke('circle-create', { body: { type: 'stokvel', name: newName.trim() } });
    setBusy(false);
    if (error || data?.error) { setErr(data?.error ?? 'Could not create community'); return; }
    setNewName(''); setCreating(false);
    await loadCircles();
    if (data?.circle_id) setActive(data.circle_id);
  };

  if (!loaded) return <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-24 bg-gray-100 rounded-2xl animate-pulse" />)}</div>;

  if (active) {
    return <StokvelDetail circleId={active} saId={saId} onBack={() => { setActive(null); loadCircles(); }} />;
  }

  return (
    <div className="space-y-4">
      {circles.length === 0 && !creating && (
        <div className="card p-6 text-center">
          <div className="text-3xl mb-2">💰</div>
          <p className="text-sm font-bold" style={{ color: 'var(--deep)' }}>No community groups yet</p>
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-2)' }}>Track your community's contributions and payouts here — privately, with the other members who are on Covey.</p>
        </div>
      )}

      {circles.map(c => (
        <button key={c.id} onClick={() => setActive(c.id)}
          className="w-full card p-4 flex items-center justify-between text-left transition-all product-tap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl flex-shrink-0" style={{ background: 'rgba(5,150,105,0.1)', border: '1px solid rgba(5,150,105,0.2)' }}>💰</div>
            <div>
              <p className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>{c.name}</p>
              <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-2)' }}>{c.role === 'admin' ? 'You administer this community' : 'Member'}</p>
            </div>
          </div>
          <span className="text-[13px]" style={{ color: 'var(--text-2)' }}>→</span>
        </button>
      ))}

      {creating ? (
        <div className="card p-4 space-y-3">
          <p className="text-[11px] font-bold" style={{ color: 'var(--deep)' }}>Name your community</p>
          <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
            placeholder="e.g. Khumalo Family Community"
            className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
          {err && <p className="text-[11px]" style={{ color: '#DC2626' }}>{err}</p>}
          <div className="flex gap-2">
            <button disabled={busy} onClick={createCircle} className="flex-1 py-2 rounded-xl text-sm font-bold text-white transition-all" style={{ background: '#059669' }}>
              {busy ? 'Creating…' : 'Create — you become admin'}
            </button>
            <button onClick={() => { setCreating(false); setNewName(''); setErr(''); }}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setCreating(true)}
          className="w-full py-2.5 rounded-xl text-sm font-semibold border-dashed transition-all"
          style={{ border: '1.5px dashed rgba(5,150,105,0.3)', color: '#059669', background: 'rgba(5,150,105,0.03)' }}>
          + Create a community
        </button>
      )}

      <p className="text-[9px] leading-relaxed px-1 text-center" style={{ color: 'rgba(13,31,25,0.3)' }}>
        Only members you or your admin add can ever see a community's dashboard — never shared outside the group.
      </p>
    </div>
  );
}

function StokvelDetail({ circleId, saId, onBack }: { circleId: string; saId: string | null; onBack: () => void }) {
  const [name,    setName]    = useState('');
  const [myRole,  setMyRole]  = useState<'admin' | 'member'>('member');
  const [members, setMembers] = useState<Member[]>([]);
  const [details, setDetails] = useState<StokvelDetails | null>(null);
  const [contributions, setContributions] = useState<Record<string, Contribution>>({});
  const [loaded,  setLoaded]  = useState(false);
  const [editing, setEditing] = useState(false);
  const [editVal, setEditVal] = useState<{ stokvel_type: string; contribution_amount: number; contribution_frequency: 'weekly' | 'monthly'; payout_amount: number; payout_month: string }>({ stokvel_type: 'savings', contribution_amount: 0, contribution_frequency: 'monthly', payout_amount: 0, payout_month: '' });
  const [adding,  setAdding]  = useState(false);
  const [phone,   setPhone]   = useState('');
  const [addErr,  setAddErr]  = useState('');
  const [busy,    setBusy]    = useState(false);

  const isAdmin = myRole === 'admin';

  async function load() {
    const month = monthKey();
    const [circleRes, membersRes, detailsRes, contribRes] = await Promise.all([
      supabase.from('community_circles').select('name').eq('id', circleId).maybeSingle(),
      supabase.from('circle_members').select('sa_id_number,display_name,role').eq('circle_id', circleId).eq('status', 'active').order('joined_at', { ascending: true }),
      supabase.from('stokvel_details').select('stokvel_type,contribution_amount,contribution_frequency,payout_amount,payout_month').eq('circle_id', circleId).maybeSingle(),
      supabase.from('stokvel_contributions').select('sa_id_number,amount,paid').eq('circle_id', circleId).eq('month', month),
    ]);
    if (circleRes.data) setName(circleRes.data.name);
    if (membersRes.data) {
      setMembers(membersRes.data);
      const mine = membersRes.data.find(m => m.sa_id_number === saId);
      if (mine) setMyRole(mine.role);
    }
    if (detailsRes.data) setDetails(detailsRes.data);
    if (contribRes.data) {
      const map: Record<string, Contribution> = {};
      contribRes.data.forEach(c => { map[c.sa_id_number] = c; });
      setContributions(map);
    }
    setLoaded(true);
  }

  useEffect(() => { load(); }, [circleId]);

  const startEdit = () => {
    if (details) setEditVal({ stokvel_type: details.stokvel_type, contribution_amount: details.contribution_amount, contribution_frequency: details.contribution_frequency, payout_amount: details.payout_amount, payout_month: details.payout_month ?? '' });
    setEditing(true);
  };

  const saveDetails = async () => {
    const payload = { ...editVal, payout_month: editVal.payout_month || null, updated_at: new Date().toISOString() };
    await supabase.from('stokvel_details').update(payload).eq('circle_id', circleId);
    setDetails(payload as StokvelDetails);
    setEditing(false);
  };

  const addMember = async () => {
    if (!phone.trim()) return;
    setBusy(true); setAddErr('');
    const { data, error } = await supabase.functions.invoke('circle-add-member', { body: { circle_id: circleId, phone_number: phone.trim() } });
    setBusy(false);
    if (error || data?.error) { setAddErr(data?.error ?? 'Could not add member'); return; }
    setPhone(''); setAdding(false);
    await load();
  };

  const removeMember = async (sa: string) => {
    const { data, error } = await supabase.functions.invoke('circle-remove-member', { body: { circle_id: circleId, member_sa_id: sa } });
    if (error || data?.error) { alert(data?.error ?? 'Could not remove member'); return; }
    await load();
  };

  const toggleContribution = async (sa: string, currentPaid: boolean) => {
    const amount = details?.contribution_amount ?? 0;
    const next = { sa_id_number: sa, amount, paid: !currentPaid };
    setContributions(prev => ({ ...prev, [sa]: next }));
    if (!saId) return;
    await supabase.from('stokvel_contributions').upsert({
      circle_id: circleId, sa_id_number: sa, month: monthKey(), amount, paid: !currentPaid, recorded_by: saId,
    }, { onConflict: 'circle_id,sa_id_number,month' });
  };

  if (!loaded) return <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}</div>;

  const paidCount = members.filter(m => contributions[m.sa_id_number]?.paid).length;
  const collected = members.reduce((s, m) => s + (contributions[m.sa_id_number]?.paid ? (contributions[m.sa_id_number]?.amount ?? 0) : 0), 0);
  const target = (details?.contribution_amount ?? 0) * members.length;

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-[11px] font-semibold flex items-center gap-1" style={{ color: 'var(--emerald)' }}>← All community groups</button>

      <div className="card-emerald p-5">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'rgba(5,150,105,0.6)' }}>{name}</p>
        <div className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(collected)}</div>
        <p className="text-[11px] mt-1" style={{ color: 'var(--text-2)' }}>
          collected this month of {fmt(target)} target · {paidCount}/{members.length} paid
        </p>
        {details?.payout_amount ? (
          <p className="text-[11px] mt-2 font-semibold" style={{ color: '#059669' }}>
            {fmt(details.payout_amount)} payout {details.payout_month ? `expected ${new Date(details.payout_month).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })}` : ''}
          </p>
        ) : null}
      </div>

      <ParticipationMeter circleId={circleId} isAdmin={isAdmin} />

      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>Community Details</p>
          {isAdmin && !editing && (
            <button onClick={startEdit} className="text-[10px] font-bold" style={{ color: 'var(--emerald)' }}>Edit</button>
          )}
        </div>
        {editing ? (
          <div className="space-y-2.5">
            <select value={editVal.stokvel_type} onChange={e => setEditVal(v => ({ ...v, stokvel_type: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }}>
              {STOKVEL_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Contribution (R)</label>
                <input type="number" value={editVal.contribution_amount || ''} onChange={e => setEditVal(v => ({ ...v, contribution_amount: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-2 rounded-lg text-sm font-bold outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
              </div>
              <div>
                <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Frequency</label>
                <select value={editVal.contribution_frequency} onChange={e => setEditVal(v => ({ ...v, contribution_frequency: e.target.value as 'weekly' | 'monthly' }))}
                  className="w-full px-2.5 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }}>
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div>
                <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Payout amount (R)</label>
                <input type="number" value={editVal.payout_amount || ''} onChange={e => setEditVal(v => ({ ...v, payout_amount: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-2 rounded-lg text-sm font-bold outline-none tabular-nums" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
              </div>
              <div>
                <label className="text-[9px] font-semibold uppercase tracking-wide block mb-1" style={{ color: 'var(--text-2)' }}>Payout month</label>
                <input type="month" value={editVal.payout_month ? editVal.payout_month.slice(0, 7) : ''} onChange={e => setEditVal(v => ({ ...v, payout_month: e.target.value ? `${e.target.value}-01` : '' }))}
                  className="w-full px-2.5 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={saveDetails} className="flex-1 py-2 rounded-xl text-sm font-bold text-white" style={{ background: '#059669' }}>Save</button>
              <button onClick={() => setEditing(false)} className="px-4 py-2 rounded-xl text-sm font-semibold" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex justify-between py-2" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
              <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>Type</span>
              <span className="text-[12px] font-bold" style={{ color: 'var(--deep)' }}>{STOKVEL_TYPES.find(t => t.value === details?.stokvel_type)?.label ?? '—'}</span>
            </div>
            <div className="flex justify-between py-2" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
              <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>Contribution</span>
              <span className="text-[12px] font-bold tabular-nums" style={{ color: 'var(--deep)' }}>{fmt(details?.contribution_amount ?? 0)} / {details?.contribution_frequency === 'weekly' ? 'week' : 'month'}</span>
            </div>
            <div className="flex justify-between py-2" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
              <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>Members</span>
              <span className="text-[12px] font-bold" style={{ color: 'var(--deep)' }}>{members.length}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[12px]" style={{ color: 'var(--text-2)' }}>Payout month</span>
              <span className="text-[12px] font-bold" style={{ color: 'var(--deep)' }}>
                {details?.payout_month ? new Date(details.payout_month).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' }) : 'Not set'}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="card p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>Members · This Month</p>
        <div className="space-y-2">
          {members.map(m => {
            const paid = contributions[m.sa_id_number]?.paid ?? false;
            return (
              <div key={m.sa_id_number} className="flex items-center justify-between py-2" style={{ borderBottom: '1px solid rgba(13,31,25,0.06)' }}>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0" style={{ background: '#059669' }}>
                    {m.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold truncate" style={{ color: 'var(--deep)' }}>{m.display_name}{m.sa_id_number === saId ? ' (you)' : ''}</p>
                    {m.role === 'admin' && <p className="text-[9px]" style={{ color: 'var(--emerald)' }}>Admin</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {isAdmin ? (
                    <button onClick={() => toggleContribution(m.sa_id_number, paid)}
                      className="text-[10px] font-bold px-2.5 py-1 rounded-full transition-all"
                      style={{ background: paid ? 'rgba(5,150,105,0.14)' : 'rgba(13,31,25,0.06)', color: paid ? '#059669' : 'var(--text-2)', border: `1px solid ${paid ? 'rgba(5,150,105,0.3)' : 'rgba(13,31,25,0.1)'}` }}>
                      {paid ? '✓ Paid' : 'Mark paid'}
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold" style={{ color: paid ? '#059669' : 'var(--text-2)' }}>{paid ? '✓ Paid' : 'Pending'}</span>
                  )}
                  {isAdmin && m.sa_id_number !== saId && (
                    <button onClick={() => removeMember(m.sa_id_number)} className="text-[10px] px-1.5" style={{ color: '#DC2626' }}>✕</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isAdmin && (adding ? (
          <div className="mt-3 rounded-xl p-3 space-y-2" style={{ background: 'rgba(5,150,105,0.04)', border: '1px solid rgba(5,150,105,0.12)' }}>
            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)}
              placeholder="Their Covey phone number, e.g. 27821234567"
              className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={{ background: 'white', border: '1px solid rgba(13,31,25,0.12)', color: 'var(--deep)' }} />
            {addErr && <p className="text-[10px]" style={{ color: '#DC2626' }}>{addErr}</p>}
            <div className="flex gap-2">
              <button disabled={busy} onClick={addMember} className="flex-1 py-2 rounded-xl text-[11px] font-bold text-white" style={{ background: '#059669' }}>{busy ? 'Adding…' : 'Add member'}</button>
              <button onClick={() => { setAdding(false); setAddErr(''); }} className="px-3 py-2 rounded-xl text-[11px] font-semibold" style={{ background: 'rgba(13,31,25,0.06)', color: 'var(--text-2)' }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setAdding(true)}
            className="w-full mt-3 py-2 rounded-xl text-[11px] font-bold border-dashed transition-all"
            style={{ border: '1.5px dashed rgba(5,150,105,0.3)', color: '#059669', background: 'rgba(5,150,105,0.03)' }}>
            + Add a member
          </button>
        ))}
        <p className="text-[9px] mt-3" style={{ color: 'var(--text-2)' }}>
          {isAdmin ? 'Only members already on Covey can be added right now.' : 'Your admin manages who\'s in this community.'}
        </p>
      </div>
    </div>
  );
}
