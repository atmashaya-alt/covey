import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

/* ── Types ── */
type Referral = {
  id: string;
  client_full_name: string | null;
  provider_name: string;
  referral_reason: string | null;
  status: string;
  consultation_date: string | null;
  consultation_time: string | null;
  created_at: string;
  client_response_at: string | null;
};

/* ── Status pill ── */
function StatusPill({ status }: { status: string }) {
  const MAP: Record<string, { bg: string; color: string; label: string }> = {
    CLIENT_ACCEPTED:  { bg: 'rgba(96,165,250,.12)',  color: '#3B82F6', label: 'Accepted' },
    SENT_TO_PROVIDER: { bg: 'rgba(96,165,250,.12)',  color: '#3B82F6', label: 'Sent to Specialist' },
    BOOKED:           { bg: 'rgba(5,150,105,.10)',   color: '#059669', label: 'Booked' },
    COMPLETED:        { bg: 'rgba(5,150,105,.10)',   color: '#059669', label: 'Completed' },
    CLIENT_DECLINED:  { bg: 'rgba(239,68,68,.10)',   color: '#DC2626', label: 'Declined' },
  };
  const s = MAP[status] ?? { bg: 'rgba(0,0,0,.06)', color: '#6B7280', label: status.replace(/_/g, ' ') };
  return (
    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
      style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

/* ── Main page ── */
export default function TaxReferral() {
  const { saId, loading: clientLoading } = useCurrentClient();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    async function load() {
      const { data } = await supabase
        .from('tax_referrals')
        .select('id,client_full_name,provider_name,referral_reason,status,consultation_date,consultation_time,created_at,client_response_at')
        .eq('client_sa_id', saId)
        .order('created_at', { ascending: false });

      setReferrals((data as Referral[]) || []);
      setLoading(false);
    }
    load();
  }, [saId, clientLoading]);

  async function respond(id: string, accept: boolean) {
    setActing(id);
    const now = new Date().toISOString();
    const updates: Record<string, string> = {
      status: accept ? 'CLIENT_ACCEPTED' : 'CLIENT_DECLINED',
      client_response_at: now,
      updated_at: now,
    };
    if (accept) updates.provider_notified_at = now;

    const { error } = await supabase.from('tax_referrals').update(updates).eq('id', id);
    if (!error) {
      setReferrals(rs =>
        rs.map(r => r.id === id ? { ...r, status: updates.status, client_response_at: now } : r)
      );
    }
    setActing(null);
  }

  const pending = referrals.filter(r => r.status === 'PENDING_CLIENT');
  const responded = referrals.filter(r => r.status !== 'PENDING_CLIENT');

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Page header */}
      <div className="mb-5">
        <h1 className="text-xl font-bold" style={{ color: 'var(--deep)' }}>Tax Practitioner</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
          Manage your tax practitioner consultation requests.
        </p>
      </div>

      {referrals.length === 0 && (
        <div className="text-center py-16">
          <div className="text-4xl mb-3">🧾</div>
          <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>No referrals yet</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
            When your adviser sends you a tax practitioner consultation invite, it will appear here.
          </div>
        </div>
      )}

      <div className="space-y-6">
        {pending.map(r => (
          <div key={r.id} className="rounded-2xl overflow-hidden"
            style={{ border: '1.5px solid rgba(180,83,9,0.25)', background: 'rgba(180,83,9,0.04)' }}>
            <div className="px-5 py-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: '#B45309' }}>
                    Action Required
                  </div>
                  <div className="text-base font-bold" style={{ color: 'var(--deep)' }}>
                    Tax Practitioner Consultation
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(251,191,36,0.12)', color: '#D97706' }}>
                  Pending
                </span>
              </div>

              <div className="space-y-1.5 mb-4 text-sm" style={{ color: 'var(--text-2)' }}>
                <div className="flex gap-2">
                  <span className="w-5 text-center">🏢</span>
                  <span>Referred to: <strong style={{ color: 'var(--deep)' }}>{r.provider_name}</strong></span>
                </div>
                {r.referral_reason && (
                  <div className="flex gap-2">
                    <span className="w-5 text-center">📋</span>
                    <span>Regarding: <strong style={{ color: 'var(--deep)' }}>{r.referral_reason}</strong></span>
                  </div>
                )}
                <div className="flex gap-2">
                  <span className="w-5 text-center">📅</span>
                  <span>Received: {new Date(r.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                </div>
              </div>

              <p className="text-xs mb-5 leading-relaxed" style={{ color: 'var(--text-2)' }}>
                Your adviser thinks a registered tax practitioner could help with your situation. A consultation will help you get expert tax guidance alongside your financial plan. There is no obligation to proceed after the consultation.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => respond(r.id, true)}
                  disabled={acting === r.id}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-opacity"
                  style={{ background: '#B45309', color: '#fff' }}>
                  {acting === r.id ? 'Processing…' : 'Accept — Book Consultation'}
                </button>
                <button
                  onClick={() => respond(r.id, false)}
                  disabled={acting === r.id}
                  className="px-4 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-opacity"
                  style={{ border: '1px solid rgba(0,0,0,0.1)', color: 'var(--text-2)', background: 'transparent' }}>
                  Decline
                </button>
              </div>
            </div>
          </div>
        ))}

        {responded.length > 0 && (
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>History</div>
            {responded.map(r => (
              <div key={r.id} className="rounded-2xl px-5 py-4"
                style={{ background: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.06)' }}>
                <div className="flex items-center justify-between mb-1">
                  <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>
                    Tax Practitioner Consultation
                  </div>
                  <StatusPill status={r.status} />
                </div>
                <div className="text-xs" style={{ color: 'var(--text-2)' }}>
                  {r.provider_name}
                  {r.consultation_date && (
                    <span> · Booked {r.consultation_date}{r.consultation_time ? ` at ${r.consultation_time}` : ''}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
