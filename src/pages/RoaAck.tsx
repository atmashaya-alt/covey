import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import SignaturePad from '../components/SignaturePad';

type Roa = {
  id: string; status: string; html: string | null; is_replacement: boolean;
  client_acknowledged_at: string | null;
};

const A10 = [
  'I understand Partridg3 is a technology platform and is not my adviser and gives no financial advice.',
  'The advice and the financial planning are given by my adviser, as a representative of the FSP named in the document.',
  'My adviser — not the platform — explained the advice and the reasons for it, and I had the opportunity to ask questions.',
  'I understand the binding advice document is the FSP’s formal Record of Advice; this platform record supplements it.',
  'The information I gave my adviser is accurate and complete; incomplete or inaccurate information can make the advice unsuitable.',
  'I understand the consequences of any need I have chosen to defer, as recorded in section A8.',
];
const B5 = [
  'My adviser explained that this involves replacing an existing product, and I am giving up benefits that cannot be recovered.',
  'I understand new waiting periods and fresh underwriting apply, and the new application could be declined or accepted on worse terms.',
  'I was advised that I could keep my existing product, and I instruct the replacement notwithstanding.',
];

export default function RoaAck() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [roa, setRoa] = useState<Roa | null>(null);
  const [loading, setLoading] = useState(true);
  const [checks, setChecks] = useState<boolean[]>([]);
  const [signing, setSigning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (clientLoading || !saId) return;
    (async () => {
      const { data } = await supabase.from('roa_records')
        .select('id, status, html, is_replacement, client_acknowledged_at')
        .eq('sa_id_number', saId).in('status', ['FINALISED', 'ACKNOWLEDGED'])
        .order('finalised_at', { ascending: false }).limit(1).maybeSingle();
      const r = data as Roa | null;
      setRoa(r);
      if (r?.status === 'ACKNOWLEDGED') setDone(r.client_acknowledged_at);
      if (r) setChecks(new Array(A10.length + (r.is_replacement ? B5.length : 0)).fill(false));
      setLoading(false);
    })();
  }, [clientLoading, saId]);

  const items = roa?.is_replacement ? [...A10, ...B5] : A10;
  const allChecked = checks.length > 0 && checks.every(Boolean);

  async function confirm(signatureDataUrl: string) {
    if (!roa || !saId) return;
    setSaving(true); setErr('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Your session has expired — please sign in again.');
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/roa-acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ roa_id: roa.id, signature: signatureDataUrl, checklist: items }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not record your signature.');
      setDone(new Date().toISOString());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false); setSigning(false);
    }
  }

  if (loading) return <div className="px-4 pt-10 max-w-lg mx-auto"><div className="skeleton h-40 rounded-2xl" /></div>;

  if (!roa) return (
    <div className="px-4 pt-14 max-w-lg mx-auto text-center">
      <div className="text-5xl mb-4">📄</div>
      <h2 className="text-lg font-bold mb-2" style={{ color: 'var(--deep, #1A2E26)' }}>Nothing to sign yet</h2>
      <p className="text-sm" style={{ color: 'var(--text-2, #4A6B5E)' }}>
        Your adviser hasn’t finalised your engagement record. It will appear here once they have.
      </p>
    </div>
  );

  return (
    <div className="px-4 pt-6 pb-10 max-w-lg mx-auto">
      <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2, #4A6B5E)' }}>From the platform</div>
      <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--deep, #1A2E26)' }}>Advice Engagement Record</h1>

      {done ? (
        <div className="mt-4 rounded-2xl p-4 text-sm" style={{ background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0' }}>
          ✓ Signed {new Date(done).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}. Your adviser has a countersigned copy for your file.
        </div>
      ) : (
        <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--text-2, #4A6B5E)' }}>
          Please read it, then confirm the statements below and sign. Your adviser’s formal Record of Advice, on the FSP’s own templates, is the binding advice document.
        </p>
      )}

      {roa.html && (
        <iframe
          title="Advice Engagement Record"
          srcDoc={roa.html}
          className="w-full mt-4 rounded-2xl bg-white"
          style={{ height: 520, border: '1px solid #E2E8F0' }}
        />
      )}

      {!done && (
        <>
          <div className="mt-5 space-y-2.5">
            {items.map((t, i) => (
              <label key={i} className="flex items-start gap-2.5 text-[13px] leading-snug"
                style={{ color: 'var(--deep, #1A2E26)' }}>
                <input type="checkbox" checked={checks[i] || false}
                  onChange={e => setChecks(c => c.map((v, j) => j === i ? e.target.checked : v))}
                  className="mt-0.5 flex-shrink-0" />
                <span>{i >= A10.length && <strong>Replacement — </strong>}{t}</span>
              </label>
            ))}
          </div>

          {err && <p className="text-red-500 text-xs mt-3">{err}</p>}

          <button onClick={() => setSigning(true)} disabled={!allChecked || saving}
            className="mt-5 w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40 transition-colors"
            style={{ background: '#059669' }}>
            {saving ? 'Recording…' : 'Sign this record'}
          </button>
        </>
      )}

      {signing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md">
            <SignaturePad
              signerName={(user?.user_metadata?.full_name as string) || ''}
              documentTitle="Advice Engagement Record"
              documentType="ROA"
              onConfirm={confirm}
              onCancel={() => setSigning(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
