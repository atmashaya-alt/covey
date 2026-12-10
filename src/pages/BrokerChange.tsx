import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type Request = {
  id: string;
  reason: string | null;
  requested_adviser_name: string | null;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'COMPLETED';
  review_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
};

function StatusPill({ status }: { status: string }) {
  const MAP: Record<string, { bg: string; color: string; label: string }> = {
    PENDING:   { bg: 'rgba(251,191,36,.12)', color: '#D97706', label: 'Pending' },
    APPROVED:  { bg: 'rgba(96,165,250,.12)', color: '#3B82F6', label: 'Approved' },
    COMPLETED: { bg: 'rgba(5,150,105,.10)',  color: '#059669', label: 'Completed' },
    DECLINED:  { bg: 'rgba(239,68,68,.10)',  color: '#DC2626', label: 'Declined' },
  };
  const s = MAP[status] ?? { bg: 'rgba(0,0,0,.06)', color: '#6B7280', label: status };
  return (
    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

export default function BrokerChange() {
  const { saId, loading: clientLoading } = useCurrentClient();
  const [currentAdviserId, setCurrentAdviserId] = useState<string | null>(null);
  const [currentAdviserName, setCurrentAdviserName] = useState<string | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState('');
  const [preferredAdviser, setPreferredAdviser] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    load();
  }, [saId, clientLoading]);

  async function load() {
    setLoading(true);
    const [clientRes, reqRes] = await Promise.all([
      supabase.from('clients').select('adviser_id,adviser_name').eq('sa_id_number', saId).maybeSingle(),
      supabase.from('broker_change_requests').select('id,reason,requested_adviser_name,status,review_notes,created_at,reviewed_at')
        .eq('client_sa_id', saId).order('created_at', { ascending: false }),
    ]);
    setCurrentAdviserId((clientRes.data as { adviser_id: string | null } | null)?.adviser_id ?? null);
    setCurrentAdviserName((clientRes.data as { adviser_name: string | null } | null)?.adviser_name ?? null);
    setRequests((reqRes.data as Request[]) || []);
    setLoading(false);
  }

  async function submit() {
    if (!saId || !reason.trim()) return;
    setSubmitting(true);
    setError('');
    const { error: insertErr } = await supabase.from('broker_change_requests').insert({
      client_sa_id: saId,
      current_adviser_id: currentAdviserId,
      requested_adviser_name: preferredAdviser.trim() || null,
      reason: reason.trim(),
      requested_by: 'CLIENT',
      status: 'PENDING',
    });
    if (insertErr) {
      setError('Something went wrong sending your request — please try again.');
      setSubmitting(false);
      return;
    }
    setSubmitted(true);
    setReason('');
    setPreferredAdviser('');
    setSubmitting(false);
    load();
  }

  const hasPending = requests.some(r => r.status === 'PENDING');

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">
      <div className="mb-5">
        <h1 className="text-xl font-bold" style={{ color: 'var(--deep)' }}>Request a Broker Change</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
          {currentAdviserName ? <>Currently with <strong style={{ color: 'var(--deep)' }}>{currentAdviserName}</strong>.</> : 'Ask to move to a different adviser.'}
        </p>
      </div>

      {hasPending ? (
        <div className="rounded-2xl px-5 py-4 mb-6" style={{ border: '1.5px solid rgba(180,83,9,0.25)', background: 'rgba(180,83,9,0.04)' }}>
          <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: '#B45309' }}>Request in progress</div>
          <p className="text-sm" style={{ color: 'var(--text-2)' }}>
            You already have a broker change request awaiting review. We'll notify you once it's been looked at.
          </p>
        </div>
      ) : submitted ? (
        <div className="rounded-2xl px-5 py-4 mb-6" style={{ border: '1.5px solid rgba(5,150,105,0.25)', background: 'rgba(5,150,105,0.04)' }}>
          <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>Request sent</div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>We'll let you know once it's been reviewed.</p>
        </div>
      ) : (
        <div className="rounded-2xl px-5 py-5 mb-6" style={{ border: '1px solid rgba(0,0,0,0.08)' }}>
          <label className="block mb-4">
            <span className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--deep)' }}>Why would you like to change advisers?</span>
            <textarea
              rows={4}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Tell us what's prompting this — it helps us find the right fit."
              className="w-full px-3 py-2.5 rounded-xl text-sm resize-none outline-none"
              style={{ border: '1px solid rgba(0,0,0,0.12)', color: 'var(--deep)' }}
            />
          </label>
          <label className="block mb-5">
            <span className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--deep)' }}>Preferred adviser (optional)</span>
            <input
              type="text"
              value={preferredAdviser}
              onChange={e => setPreferredAdviser(e.target.value)}
              placeholder="Leave blank if you'd like us to match you"
              className="w-full px-3 py-2.5 rounded-xl text-sm outline-none"
              style={{ border: '1px solid rgba(0,0,0,0.12)', color: 'var(--deep)' }}
            />
          </label>
          {error && <div className="text-xs mb-3" style={{ color: '#DC2626' }}>{error}</div>}
          <button
            onClick={submit}
            disabled={submitting || !reason.trim()}
            className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-opacity"
            style={{ background: 'var(--deep)', color: '#fff' }}>
            {submitting ? 'Sending…' : 'Send Request'}
          </button>
        </div>
      )}

      {requests.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>History</div>
          {requests.map(r => (
            <div key={r.id} className="rounded-2xl px-5 py-4" style={{ background: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.06)' }}>
              <div className="flex items-center justify-between mb-1">
                <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>
                  {new Date(r.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
                <StatusPill status={r.status} />
              </div>
              {r.reason && <div className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>"{r.reason}"</div>}
              {r.review_notes && <div className="text-xs mt-1 italic" style={{ color: 'var(--text-2)' }}>Response: {r.review_notes}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
