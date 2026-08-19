import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const CLAIM_TYPES = [
  { value: 'DEATH',             label: 'Death Benefit' },
  { value: 'DISABILITY',        label: 'Disability' },
  { value: 'DREAD_DISEASE',     label: 'Dread Disease / CI' },
  { value: 'INCOME_PROTECTION', label: 'Income Protection' },
  { value: 'FUNERAL',           label: 'Funeral Cover' },
  { value: 'VEHICLE',           label: 'Vehicle Claim' },
  { value: 'HOME',              label: 'Home / Property' },
  { value: 'HEALTH',            label: 'Health / Medical' },
  { value: 'OTHER',             label: 'Other' },
];

const STAGE_META: Record<string, { label: string; bg: string; text: string }> = {
  CLAIM_RECEIVED:    { label: 'Received',         bg: '#EFF6FF', text: '#1D4ED8' },
  DOCS_REQUESTED:    { label: 'Documents Needed', bg: '#FFFBEB', text: '#B45309' },
  DOCS_RECEIVED:     { label: 'Docs Received',    bg: '#F0FDF4', text: '#166534' },
  SUBMITTED_INSURER: { label: 'At Insurer',        bg: '#F5F3FF', text: '#5B21B6' },
  UNDER_ASSESSMENT:  { label: 'Under Assessment',  bg: '#FFF7ED', text: '#C2410C' },
  APPROVED:          { label: 'Approved',          bg: '#F0FDF4', text: '#166534' },
  PAID:              { label: 'Paid',              bg: '#ECFDF5', text: '#059669' },
  DECLINED:          { label: 'Declined',          bg: '#FEF2F2', text: '#DC2626' },
  CLOSED:            { label: 'Closed',            bg: '#F9FAFB', text: '#6B7280' },
};

const STAGE_PIPELINE = [
  'CLAIM_RECEIVED', 'DOCS_REQUESTED', 'DOCS_RECEIVED',
  'SUBMITTED_INSURER', 'UNDER_ASSESSMENT', 'APPROVED', 'PAID',
];

const STAGE_SLA: Record<string, string> = {
  CLAIM_RECEIVED:    'Your claim has been logged. Your adviser will contact you within 24 hours.',
  DOCS_REQUESTED:    'We need supporting documents to proceed. Check your WhatsApp for a document list.',
  DOCS_RECEIVED:     'Documents received and being verified. We\'ll submit to the insurer shortly.',
  SUBMITTED_INSURER: 'Your claim is with the insurer. Assessment typically takes 5–15 business days.',
  UNDER_ASSESSMENT:  'The insurer is reviewing your claim. We\'ll notify you of any updates immediately.',
  APPROVED:          'Claim approved. Payment processing usually takes 2–5 business days.',
  PAID:              'Payment processed. Please allow 1–3 business days for funds to reflect.',
  DECLINED:          'Your adviser will contact you to discuss the outcome and any appeal options.',
  CLOSED:            'This claim has been closed.',
};

function StagePipeline({ stage }: { stage: string }) {
  const idx = STAGE_PIPELINE.indexOf(stage);
  const pairs: { isLine: boolean; key: string; past: boolean; current: boolean }[] = [];
  STAGE_PIPELINE.forEach((s, i) => {
    if (i > 0) pairs.push({ isLine: true, key: `l${i}`, past: i <= idx, current: false });
    pairs.push({ isLine: false, key: s, past: i < idx, current: i === idx });
  });
  return (
    <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(13,31,25,0.06)' }}>
      <div className="flex items-center mb-2">
        {pairs.map(p =>
          p.isLine ? (
            <div key={p.key} style={{ flexGrow: 1, height: 1, background: p.past ? '#A7F3D0' : 'rgba(13,31,25,0.08)' }} />
          ) : (
            <div key={p.key} className="rounded-full flex-shrink-0" style={{
              width: 8, height: 8,
              background: p.current ? '#059669' : p.past ? '#6EE7B7' : 'rgba(13,31,25,0.10)',
              boxShadow: p.current ? '0 0 0 3px rgba(5,150,105,0.18)' : 'none',
            }} />
          )
        )}
      </div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold" style={{ color: stage === 'DECLINED' ? '#DC2626' : '#059669' }}>
          {STAGE_META[stage]?.label ?? stage}
        </span>
        {idx >= 0 && (
          <span className="text-[9px]" style={{ color: '#9CA3AF' }}>Step {idx + 1} of {STAGE_PIPELINE.length}</span>
        )}
      </div>
      {STAGE_SLA[stage] && (
        <p className="text-[10px] leading-relaxed" style={{ color: '#6B7280' }}>{STAGE_SLA[stage]}</p>
      )}
    </div>
  );
}

type ClaimRow = {
  id: string;
  claim_type: string;
  current_stage: string;
  notes?: string;
  created_at: string;
};

export default function Claims() {
  const navigate = useNavigate();
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [loadingClaims, setLoadingClaims] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ claim_type: '', description: '', contact_number: '' });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoadingClaims(false); return; }
    async function load() {
      const { data } = await supabase
        .from('claims_tracker')
        .select('id,claim_type,current_stage,notes,created_at')
        .eq('sa_id_number', saId)
        .order('created_at', { ascending: false });
      setClaims((data || []) as ClaimRow[]);
      setLoadingClaims(false);
    }
    load();
  }, [saId, clientLoading, done]);

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.claim_type) { setError('Please select a claim type.'); return; }
    if (!form.description.trim()) { setError('Please describe your claim.'); return; }
    setError('');
    setSubmitting(true);
    const { error: dbErr } = await supabase.from('claims_tracker').insert({
      sa_id_number:  saId,
      claim_type:    form.claim_type,
      notes:         form.description,
      current_stage: 'CLAIM_RECEIVED',
      claimant_name: user?.email || '',
    });
    setSubmitting(false);
    if (dbErr) { setError('Could not submit. Please contact your adviser directly.'); return; }
    setDone(true);
    setShowForm(false);
    setForm({ claim_type: '', description: '', contact_number: '' });
  }

  const open   = claims.filter(c => !['PAID', 'CLOSED', 'DECLINED'].includes(c.current_stage));
  const closed = claims.filter(c =>  ['PAID', 'CLOSED', 'DECLINED'].includes(c.current_stage));

  const typeLabel = (t: string) =>
    CLAIM_TYPES.find(x => x.value === t)?.label || t;

  const dateStr = (iso: string) =>
    new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="px-4 pt-6 pb-8 max-w-lg mx-auto">
      <button onClick={() => navigate('/dashboard')} className="text-gray-400 text-sm mb-5 flex items-center gap-1 hover:text-gray-600">
        ← Back
      </button>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#1A2E26]">My Claims</h1>
          <p className="text-gray-400 text-sm mt-0.5">Track existing claims or submit a new one.</p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-[#059669] text-white text-xs font-semibold px-4 py-2 rounded-xl hover:bg-[#047857] transition-colors"
          >
            + New Claim
          </button>
        )}
      </div>

      {done && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 mb-5 text-center">
          <div className="text-2xl mb-1">✅</div>
          <p className="text-[#059669] text-sm font-semibold">Claim submitted</p>
          <p className="text-gray-500 text-xs mt-1">Your adviser will contact you within 24 hours.</p>
        </div>
      )}

      {/* Active claims */}
      {!loadingClaims && open.length > 0 && (
        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-3">Active</p>
          <div className="space-y-3">
            {open.map(c => (
              <div key={c.id} className="bg-white border border-gray-100 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[#1A2E26]">{typeLabel(c.claim_type)}</span>
                  <span className="text-[9px] text-gray-400">Submitted {dateStr(c.created_at)}</span>
                </div>
                {c.notes && <p className="text-xs text-gray-400 line-clamp-2">{c.notes}</p>}
                <StagePipeline stage={c.current_stage} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Closed claims */}
      {!loadingClaims && closed.length > 0 && (
        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-3">Resolved</p>
          <div className="space-y-3">
            {closed.map(c => {
              const sm = STAGE_META[c.current_stage] || { label: c.current_stage, bg: '#F9FAFB', text: '#6B7280' };
              return (
                <div key={c.id} className="bg-white border border-gray-100 rounded-2xl p-4 opacity-70">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-[#1A2E26]">{typeLabel(c.claim_type)}</span>
                    <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full" style={{ background: sm.bg, color: sm.text }}>
                      {sm.label}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-400">{dateStr(c.created_at)}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!loadingClaims && claims.length === 0 && !showForm && (
        <div className="bg-gray-50 border border-gray-100 rounded-2xl p-8 text-center mb-6">
          <div className="text-4xl mb-3">📋</div>
          <p className="text-[#1A2E26] font-semibold text-sm mb-1">No claims on record</p>
          <p className="text-gray-400 text-xs">Need to submit a claim? Tap the button above.</p>
        </div>
      )}

      {/* Submission form */}
      {showForm && (
        <div className="border-t border-gray-100 pt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#1A2E26]">New claim</h2>
            <button onClick={() => setShowForm(false)} className="text-gray-400 text-xs hover:text-gray-600">Cancel</button>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <div className="card p-4">
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Claim Type *</label>
              <div className="grid grid-cols-2 gap-2">
                {CLAIM_TYPES.map(ct => (
                  <button
                    key={ct.value}
                    type="button"
                    onClick={() => set('claim_type', ct.value)}
                    className={`text-left px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      form.claim_type === ct.value
                        ? 'border-[#059669] bg-[#ECFDF5] text-[#059669]'
                        : 'border-gray-100 bg-gray-50 text-gray-500 hover:border-gray-200'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="card p-4">
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Description *</label>
              <textarea
                value={form.description}
                onChange={e => set('description', e.target.value)}
                rows={4}
                placeholder="Briefly describe what happened, when it occurred, and any relevant policy or insurer details..."
                className="w-full text-sm text-[#1A2E26] placeholder-gray-300 border border-gray-100 rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div className="card p-4">
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Best Contact Number</label>
              <input
                type="tel"
                value={form.contact_number}
                onChange={e => set('contact_number', e.target.value)}
                placeholder="e.g. 082 000 0000"
                className="w-full text-sm text-[#1A2E26] placeholder-gray-300 border border-gray-100 rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#059669]"
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-red-600 text-xs">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#059669] text-white text-sm font-semibold py-3.5 rounded-xl hover:bg-[#047857] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit Claim'}
            </button>
          </form>

          <div className="mt-4 bg-amber-50 border border-amber-100 rounded-2xl p-4">
            <div className="text-amber-700 text-xs">
              <strong>Urgent claim?</strong> Call your adviser directly or WhatsApp the Partridg3 claims line for immediate assistance.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
