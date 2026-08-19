import { useState } from 'react';
import { supabase } from '../lib/supabase';
import P3Logo from '../components/P3Logo';

type Mode = 'login' | 'register';

export default function Login() {
  const [mode, setMode]       = useState<Mode>('login');
  const [email, setEmail]     = useState('');
  const [saId, setSaId]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [success, setSuccess] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSuccess('');
    if (password !== confirm) { setError('Passwords do not match'); return; }
    if (password.length < 8)  { setError('Password must be at least 8 characters'); return; }
    if (!/^\d{13}$/.test(saId)) { setError('SA ID must be exactly 13 digits'); return; }
    setLoading(true);

    // sa_id_number is deliberately NOT set at signup — it's only trustworthy
    // once link_client_portal_account() has verified it server-side against
    // the email your adviser has on file, and written clients.auth_user_id
    // (the real link — see clients_table_real_fix.sql).
    const { data: signUpData, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { role: 'client' } }
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    if (signUpData.session) {
      const { error: linkError } = await supabase.rpc('link_client_portal_account', { p_sa_id: saId });
      if (linkError) {
        setError(linkError.message || 'We could not verify that ID number. Please contact your adviser.');
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }
      // Only set once the link is verified — every other page's
      // user_metadata.sa_id_number read now reflects a checked value, and
      // Layout.tsx re-verifies it against clients.auth_user_id on every load.
      await supabase.auth.updateUser({ data: { sa_id_number: saId } });
    } else {
      setSuccess('Account created! Check your email to confirm, then sign in — you\'ll verify your ID number on first login.');
      setMode('login');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col items-center justify-center px-4">
      {/* Logo */}
      <div className="mb-8 text-center">
        <P3Logo size={72} className="mx-auto mb-3" />
        <div className="text-[#1A2E26] font-bold text-xl tracking-tight">
          PARTRIDG<span className="text-[#059669]">3</span>
        </div>
        <div className="text-gray-400 text-sm mt-1">My Service Portal</div>
      </div>

      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        {/* Tab toggle */}
        <div className="flex bg-gray-50 rounded-xl p-1 mb-6">
          {(['login', 'register'] as Mode[]).map(m => (
            <button key={m} onClick={() => { setMode(m); setError(''); setSuccess(''); }}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors capitalize ${
                mode === m ? 'bg-white text-[#059669] shadow-sm' : 'text-gray-400'
              }`}>
              {m === 'login' ? 'Sign In' : 'Register'}
            </button>
          ))}
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <Field label="Email address" type="email" value={email} onChange={setEmail} placeholder="you@email.com" />
            <Field label="Password" type="password" value={password} onChange={setPassword} placeholder="Your password" />
            {error && <p className="text-red-500 text-xs">{error}</p>}
            {success && <p className="text-[#059669] text-xs">{success}</p>}
            <button type="submit" disabled={loading}
              className="w-full py-3 bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-semibold rounded-xl transition-colors text-sm">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <Field label="Email address" type="email" value={email} onChange={setEmail} placeholder="Same email your adviser has on file" />
            <Field label="SA ID Number" type="text" value={saId} onChange={setSaId} placeholder="13-digit SA ID number" maxLength={13} />
            <Field label="Create password" type="password" value={password} onChange={setPassword} placeholder="Min. 8 characters" />
            <Field label="Confirm password" type="password" value={confirm} onChange={setConfirm} placeholder="Repeat password" />
            {error && <p className="text-red-500 text-xs">{error}</p>}
            <button type="submit" disabled={loading}
              className="w-full py-3 bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-semibold rounded-xl transition-colors text-sm">
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
            <p className="text-gray-400 text-[11px] text-center leading-relaxed">
              Use any email address. Your 13-digit SA ID links your account to your adviser's records.
            </p>
          </form>
        )}
      </div>

      <p className="text-gray-300 text-xs mt-6">Secured by Partridg3 · Powered by Supabase</p>
    </div>
  );
}

function Field({ label, type, value, onChange, placeholder, maxLength }: {
  label: string; type: string; value: string;
  onChange: (v: string) => void; placeholder?: string; maxLength?: number;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} maxLength={maxLength}
        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:border-[#059669] transition-colors"
      />
    </div>
  );
}
