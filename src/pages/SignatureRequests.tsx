import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import SignaturePad from '../components/SignaturePad';
import { useCurrentClient } from '../hooks/useCurrentClient';

type SigRequest = {
  id: string;
  sa_id_number: string;
  document_type: string;
  title: string;
  description: string | null;
  status: 'PENDING' | 'SIGNED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED';
  signed_at: string | null;
  created_at: string;
  expires_at: string | null;
};

const TYPE_LABELS: Record<string, string> = {
  FNA:               'Financial Needs Analysis',
  ROA:               'Record of Advice',
  TRANSFER_CONSENT:  'Transfer of Consent',
  DEBICHECK_MANDATE: 'DebiCheck Mandate',
  MEETING_SUMMARY:   'Meeting Summary',
  COMPLIANCE_PACK:   'Compliance Pack',
  OTHER:             'Document',
};

const STATUS_STYLE: Record<string, { color: string; bg: string; border: string; label: string }> = {
  PENDING:   { color: '#D97706', bg: '#FFFBEB', border: '#FCD34D', label: 'Awaiting your signature' },
  SIGNED:    { color: '#059669', bg: '#ECFDF5', border: '#6EE7B7', label: 'Signed'    },
  DECLINED:  { color: '#DC2626', bg: '#FEF2F2', border: '#FCA5A5', label: 'Declined'  },
  EXPIRED:   { color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB', label: 'Expired'   },
  CANCELLED: { color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB', label: 'Cancelled' },
};

function fmt(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-ZA', { dateStyle: 'medium' });
}

export default function SignatureRequests() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const userName = user?.user_metadata?.full_name || '';
  const [requests,    setRequests]    = useState<SigRequest[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [signing,     setSigning]     = useState<SigRequest | null>(null);
  const [submitting,  setSubmitting]  = useState(false);

  useEffect(() => {
    if (clientLoading) return;
    load();
  }, [clientLoading, saId]);

  async function load() {
    setLoading(true);
    if (!saId) {
      setRequests([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('signature_requests')
      .select('id,sa_id_number,document_type,title,description,status,signed_at,created_at,expires_at')
      .eq('sa_id_number', saId)
      .order('created_at', { ascending: false });
    setRequests((data as SigRequest[]) || []);
    setLoading(false);
  }

  async function handleSign(dataUrl: string) {
    if (!signing || !saId || saId !== signing.sa_id_number) return;
    setSubmitting(true);
    await supabase.from('signature_requests').update({
      status:             'SIGNED',
      signature_data_url: dataUrl,
      signed_at:          new Date().toISOString(),
      signer_name:        userName,
      session_user_agent: navigator.userAgent,
    }).eq('id', signing.id).eq('sa_id_number', saId);
    setRequests(rs => rs.map(r =>
      r.id === signing.id ? { ...r, status: 'SIGNED', signed_at: new Date().toISOString() } : r
    ));
    setSigning(null);
    setSubmitting(false);
  }

  const pending   = requests.filter(r => r.status === 'PENDING');
  const completed = requests.filter(r => r.status !== 'PENDING');

  return (
    <div style={{ padding: '24px 16px' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--deep)', marginBottom: 4 }}>
          Documents to Sign
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-2)', margin: 0 }}>
          Your adviser has sent these for your electronic signature.
        </p>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{
              height: 110, borderRadius: 16,
              background: 'linear-gradient(90deg, #F3F4F6 25%, #E9EAEC 50%, #F3F4F6 75%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.4s infinite',
            }} />
          ))}
        </div>
      ) : (
        <>
          {/* ── Pending ─────────────────────────────────────── */}
          {pending.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <div style={{
                fontSize: 10, fontWeight: 700, color: '#9CA3AF',
                textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12,
              }}>
                Needs your signature · {pending.length}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {pending.map(req => (
                  <div key={req.id} style={{
                    border: '1.5px solid #FCD34D',
                    borderRadius: 18,
                    background: '#FFFBEB',
                    overflow: 'hidden',
                  }}>
                    <div style={{ padding: '16px 16px 12px' }}>
                      <div style={{
                        fontSize: 10, color: '#92400E', fontWeight: 700,
                        textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4,
                      }}>
                        {TYPE_LABELS[req.document_type] ?? req.document_type}
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: '#1A2E26', marginBottom: 6 }}>
                        {req.title}
                      </div>
                      {req.description && (
                        <div style={{ fontSize: 13, color: '#6B7280', marginBottom: 10, lineHeight: 1.5 }}>
                          {req.description}
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: '#9CA3AF' }}>
                        Requested {fmt(req.created_at)}
                        {req.expires_at ? ` · Expires ${fmt(req.expires_at)}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => setSigning(req)}
                      style={{
                        width: '100%', padding: '13px 16px', border: 'none',
                        background: 'linear-gradient(135deg,#059669,#047857)',
                        color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      }}>
                      ✍️ Sign Now
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Completed ───────────────────────────────────── */}
          {completed.length > 0 && (
            <section>
              <div style={{
                fontSize: 10, fontWeight: 700, color: '#9CA3AF',
                textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12,
              }}>
                Completed
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {completed.map(req => {
                  const ss = STATUS_STYLE[req.status] ?? STATUS_STYLE.CANCELLED;
                  return (
                    <div key={req.id} style={{
                      border: `1px solid ${ss.border}`,
                      borderRadius: 14,
                      background: ss.bg,
                      padding: '14px 16px',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 10, color: '#9CA3AF', fontWeight: 600, marginBottom: 2 }}>
                            {TYPE_LABELS[req.document_type] ?? req.document_type}
                          </div>
                          <div style={{ fontSize: 15, fontWeight: 600, color: '#1A2E26' }}>{req.title}</div>
                          {req.signed_at && (
                            <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 5 }}>
                              Signed {fmt(req.signed_at)}
                            </div>
                          )}
                        </div>
                        <span style={{
                          flexShrink: 0, fontSize: 10, fontWeight: 700,
                          padding: '3px 10px', borderRadius: 99,
                          color: ss.color, background: ss.bg,
                          border: `1px solid ${ss.border}`,
                        }}>
                          {ss.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Empty state ─────────────────────────────────── */}
          {pending.length === 0 && completed.length === 0 && (
            <div style={{ textAlign: 'center', padding: '56px 0' }}>
              <div style={{ fontSize: 44, marginBottom: 14 }}>📄</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--deep)', marginBottom: 6 }}>
                Nothing to sign yet
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-2)', maxWidth: 260, margin: '0 auto' }}>
                Your adviser will send documents here when they need your signature.
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Signature Pad ───────────────────────────────────── */}
      {signing && !submitting && (
        <SignaturePad
          signerName={userName}
          documentTitle={signing.title}
          documentType={signing.document_type}
          onConfirm={handleSign}
          onCancel={() => setSigning(null)}
        />
      )}

      {submitting && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 200,
          background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#fff', borderRadius: 20,
            padding: '32px 40px', textAlign: 'center',
            boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
          }}>
            <div style={{
              width: 32, height: 32,
              border: '3px solid #059669', borderTopColor: 'transparent',
              borderRadius: '50%', animation: 'spin 0.8s linear infinite',
              margin: '0 auto 16px',
            }} />
            <div style={{ color: '#1A2E26', fontWeight: 600, fontSize: 14 }}>
              Saving your signature…
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes shimmer {
          0%   { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
