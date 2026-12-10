import { useState } from 'react';
import { supabase } from '../lib/supabase';
import P3Logo from '../components/P3Logo';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || 'https://aebsqfrfqovyfztmdnkw.supabase.co') as string;
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_Tj0xe1TlfANh5r9BnRtJYw_LGGAdgTn') as string;

// Pre-auth wall. Reached from the activation link an adviser issues. Shows no
// client data — the client proves identity with their own ID/passport number
// plus a password they nominate before any dashboard loads.
export default function Activate() {
  const token = new URLSearchParams(window.location.search).get('t') || '';

  const [saId, setSaId]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const badLink = !token;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('Those passwords do not match.'); return; }
    if (password.length < 8)  { setError('Choose a password of at least 8 characters.'); return; }
    if (!saId.trim())         { setError('Enter your ID or passport number.'); return; }

    setLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/client-portal-activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ token, sa_id_number: saId.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) { setError(json.error || 'We could not activate your portal.'); setLoading(false); return; }

      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: json.email, password });
      if (signInErr) {
        setError('Your portal is activated — please go to the sign-in page and log in with the password you just set.');
        setLoading(false);
        return;
      }
      // onAuthStateChange in App.tsx picks up the session and routes to the dashboard.
      window.location.replace('/dashboard');
    } catch {
      setError('Something went wrong. Please check your connection and try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col items-center justify-center px-4">
      <div className="mb-8 text-center">
        <P3Logo size={72} className="mx-auto mb-3" />
        <div className="text-[#1A2E26] font-bold text-xl tracking-tight">
          PARTRIDG<span className="text-[#059669]">3</span>
        </div>
        <div className="text-gray-400 text-sm mt-1">Activate your portal</div>
      </div>

      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        {badLink ? (
          <p className="text-sm text-gray-600 leading-relaxed">
            This activation link is incomplete. Please open the most recent link your adviser sent you,
            or ask them to send a new one.
          </p>
        ) : (
          <>
            <p className="text-sm text-gray-600 leading-relaxed mb-5">
              Confirm it's you and choose a password. Your dashboard will not open until this is done —
              the link on its own gives no one access.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Your ID / passport number" type="text" value={saId} onChange={setSaId}
                placeholder="As given to your adviser" />
              <Field label="Create password" type="password" value={password} onChange={setPassword}
                placeholder="Min. 8 characters" />
              <Field label="Confirm password" type="password" value={confirm} onChange={setConfirm}
                placeholder="Repeat password" />
              {error && <p className="text-red-500 text-xs leading-relaxed">{error}</p>}
              <button type="submit" disabled={loading}
                className="w-full py-3 bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-semibold rounded-xl transition-colors text-sm">
                {loading ? 'Activating…' : 'Activate my portal'}
              </button>
            </form>
            <p className="text-gray-400 text-[11px] text-center leading-relaxed mt-4">
              Already activated? <a href="/login" className="text-[#059669] font-semibold">Sign in</a> with your email and password.
            </p>
          </>
        )}
      </div>

      <p className="text-gray-300 text-xs mt-6">Secured by Partridg3 · Powered by Supabase</p>
    </div>
  );
}

function Field({ label, type, value, onChange, placeholder }: {
  label: string; type: string; value: string;
  onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} autoComplete="off"
        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:border-[#059669] transition-colors"
      />
    </div>
  );
}
