import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type FamilyMember = {
  id: string;
  full_name: string;
  relationship: string;
  date_of_birth: string | null;
  is_beneficiary: boolean;
};

const RELATIONSHIPS = ['Spouse', 'Partner', 'Child', 'Parent', 'Sibling', 'Beneficiary', 'Other'];

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age;
}

const EMPTY_FORM = { full_name: '', relationship: 'Spouse', date_of_birth: '', is_beneficiary: false };

export default function Family() {
  const navigate = useNavigate();
  const { saId, loading: clientLoading } = useCurrentClient();
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (clientLoading) return;
    load();
  }, [clientLoading, saId]);

  async function load() {
    if (!saId) { setLoading(false); return; }
    const { data } = await supabase
      .from('client_family_members')
      .select('id, full_name, relationship, date_of_birth, is_beneficiary')
      .eq('client_sa_id', saId)
      .order('created_at', { ascending: true });
    setMembers((data as FamilyMember[]) || []);
    setLoading(false);
  }

  function startAdd() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function startEdit(m: FamilyMember) {
    setEditingId(m.id);
    setForm({
      full_name: m.full_name,
      relationship: m.relationship,
      date_of_birth: m.date_of_birth ?? '',
      is_beneficiary: m.is_beneficiary,
    });
    setFormOpen(true);
  }

  async function handleSave() {
    if (!saId || !form.full_name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        relationship: form.relationship,
        date_of_birth: form.date_of_birth || null,
        is_beneficiary: form.is_beneficiary,
      };
      if (editingId) {
        const { error } = await supabase.from('client_family_members').update(payload).eq('id', editingId);
        if (error) throw error;
        setMembers(ms => ms.map(m => m.id === editingId ? { ...m, ...payload } : m));
      } else {
        const { data, error } = await supabase.from('client_family_members')
          .insert({ ...payload, client_sa_id: saId }).select('id, full_name, relationship, date_of_birth, is_beneficiary').single();
        if (error) throw error;
        setMembers(ms => [...ms, data as FamilyMember]);
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setMembers(ms => ms.filter(m => m.id !== id));
    await supabase.from('client_family_members').delete().eq('id', id);
  }

  const beneficiaries = members.filter(m => m.is_beneficiary);

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
      {[1, 2].map(i => <div key={i} className="h-20 card animate-pulse" />)}
    </div>
  );

  return (
    <div className="px-4 pt-6 pb-8 max-w-lg mx-auto">
      <button onClick={() => navigate('/profile')}
        className="text-sm mb-5 flex items-center gap-1 transition-colors" style={{ color: 'var(--text-2)' }}>
        ← Back
      </button>

      <div className="mb-6">
        <h1 className="text-xl font-bold" style={{ color: 'var(--deep)' }}>My Family &amp; Beneficiaries</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
          Keep your dependants and nominated beneficiaries up to date — this helps your adviser plan cover accurately.
        </p>
      </div>

      {/* Add / Edit form */}
      {formOpen && (
        <div className="card p-4 mb-4 space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>
            {editingId ? 'Edit Family Member' : 'Add Family Member'}
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-2)' }}>Full Name &amp; Surname</label>
            <input
              value={form.full_name}
              onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
              placeholder="e.g. Thandeka Nkosi"
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none focus:ring-2 focus:ring-emerald-200"
              style={{ borderColor: '#E5E7EB', color: 'var(--deep)', background: '#F9FAFB' }}
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-2)' }}>Relation</label>
            <select
              value={form.relationship}
              onChange={e => setForm(f => ({ ...f, relationship: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none focus:ring-2 focus:ring-emerald-200"
              style={{ borderColor: '#E5E7EB', color: 'var(--deep)', background: '#F9FAFB' }}
            >
              {RELATIONSHIPS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-2)' }}>Date of Birth</label>
            <input
              type="date"
              value={form.date_of_birth}
              onChange={e => setForm(f => ({ ...f, date_of_birth: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm border outline-none focus:ring-2 focus:ring-emerald-200"
              style={{ borderColor: '#E5E7EB', color: 'var(--deep)', background: '#F9FAFB' }}
            />
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-xs" style={{ color: 'var(--text-2)' }}>Nominate as a beneficiary</span>
            <button
              onClick={() => setForm(f => ({ ...f, is_beneficiary: !f.is_beneficiary }))}
              className="relative w-11 h-6 rounded-full transition-colors"
              style={{ background: form.is_beneficiary ? 'var(--emerald)' : '#E5E7EB' }}>
              <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ left: form.is_beneficiary ? '1.375rem' : '0.125rem' }} />
            </button>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => { setFormOpen(false); setEditingId(null); }}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold" style={{ color: 'var(--text-2)', background: '#F3F4F6' }}>
              Cancel
            </button>
            <button onClick={handleSave} disabled={saving || !form.full_name.trim()}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{ background: 'var(--emerald)' }}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </div>
      )}

      {!formOpen && (
        <button onClick={startAdd} className="btn-emerald mb-5">+ Add Family Member</button>
      )}

      {/* My Family */}
      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider px-1" style={{ color: 'var(--text-2)' }}>
        My Family · {members.length}
      </div>
      {members.length === 0 ? (
        <div className="card p-6 text-center mb-6">
          <div className="text-3xl mb-2">👨‍👩‍👧</div>
          <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>No family members yet</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>Add your spouse, children, or other dependants above.</div>
        </div>
      ) : (
        <div className="space-y-2.5 mb-6">
          {members.map(m => {
            const age = ageFromDob(m.date_of_birth);
            return (
              <div key={m.id} className="card p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-base font-bold flex-shrink-0"
                  style={{ background: 'rgba(5,150,105,0.10)', color: 'var(--emerald)' }}>
                  {m.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>{m.full_name}</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>
                    {m.relationship}
                    {age !== null && ` · Age ${age}`}
                    {m.date_of_birth && ` · ${new Date(m.date_of_birth).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  </div>
                  {m.is_beneficiary && (
                    <span className="inline-block mt-1.5 text-[9px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'rgba(5,150,105,0.12)', color: 'var(--emerald)' }}>
                      Beneficiary
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => startEdit(m)} className="w-8 h-8 rounded-xl flex items-center justify-center text-xs"
                    style={{ background: '#F3F4F6', color: 'var(--text-2)' }}>
                    ✎
                  </button>
                  <button onClick={() => handleDelete(m.id)} className="w-8 h-8 rounded-xl flex items-center justify-center text-xs"
                    style={{ background: '#FEF2F2', color: '#DC2626' }}>
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* My Beneficiaries */}
      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider px-1" style={{ color: 'var(--text-2)' }}>
        My Beneficiaries · {beneficiaries.length}
      </div>
      {beneficiaries.length === 0 ? (
        <div className="card p-5 text-[11px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
          No beneficiaries nominated yet. Toggle <strong>Nominate as a beneficiary</strong> on a family member above, or add a new one.
        </div>
      ) : (
        <div className="card p-2">
          {beneficiaries.map((m, i) => (
            <div key={m.id} className="flex items-center justify-between px-3 py-2.5"
              style={{ borderBottom: i < beneficiaries.length - 1 ? '1px solid rgba(13,31,25,0.06)' : 'none' }}>
              <span className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>{m.full_name}</span>
              <span className="text-[10px]" style={{ color: 'var(--text-2)' }}>{m.relationship}</span>
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] leading-relaxed mt-5 px-1" style={{ color: 'rgba(13,31,25,0.35)' }}>
        This information is shared with your adviser and used to inform financial needs analysis and estate planning —
        it is not a binding legal beneficiary nomination on any individual policy. Formal nominations are made through
        each product provider directly.
      </p>
    </div>
  );
}
