import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const active = hover || value;
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: 4,
            transition: 'transform 0.12s',
            transform: active >= n ? 'scale(1.15)' : 'scale(1)',
          }}
        >
          <svg viewBox="0 0 24 24" style={{ width: 40, height: 40, display: 'block' }}>
            <path
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              fill={active >= n ? '#F5C842' : 'rgba(13,44,26,0.08)'}
              stroke={active >= n ? '#D4A017' : 'rgba(13,44,26,0.15)'}
              strokeWidth="1"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}

const STAR_LABELS: Record<number, string> = {
  1: 'Poor', 2: 'Below expectations', 3: 'Good', 4: 'Very good', 5: 'Outstanding',
};

function PrimaryButton({ children, disabled, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full py-3 rounded-2xl text-sm font-bold transition-all"
      style={{
        background: disabled ? 'rgba(13,44,26,0.06)' : 'linear-gradient(135deg,#059669,#047857)',
        color: disabled ? 'rgba(13,44,26,0.3)' : 'white',
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {children}
    </button>
  );
}

export default function Rating() {
  const navigate = useNavigate();
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [step,          setStep]          = useState(0);  // 0=adviser, 1=platform, 2=feedback, 3=done
  const [adviserScore,  setAdviserScore]  = useState(0);
  const [platformScore, setPlatformScore] = useState(0);
  const [feedback,      setFeedback]      = useState('');
  const [submitting,    setSubmitting]    = useState(false);
  const [adviserId,     setAdviserId]     = useState<string | null>(null);
  const [adviserName,   setAdviserName]   = useState('your adviser');
  const [fnaId,         setFnaId]         = useState<string | null>(null);
  const [alreadyRated,  setAlreadyRated]  = useState(false);
  const [loadError,     setLoadError]     = useState('');
  const [submitError,   setSubmitError]   = useState('');

  useEffect(() => {
    if (clientLoading) return;
    async function load() {
      if (!user) return;
      if (!saId) return;

      // fna_records has no adviser_name column — that was the actual bug,
      // not just a missing null-check. clients.adviser_id/adviser_name are
      // the reliable source now; fna.adviser_id is kept as a fallback for
      // cases where a client has an FNA but no adviser_id on their client
      // row (shouldn't happen post-backfill, but cheap to keep).
      const [fnaRes, clientRes] = await Promise.all([
        supabase.from('fna_records').select('id, adviser_id')
          .eq('client_sa_id', saId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('clients').select('adviser_id, adviser_name').eq('sa_id_number', saId).maybeSingle(),
      ]);

      const fna = fnaRes.data;
      const client = clientRes.data;
      const resolvedAdviserId = client?.adviser_id ?? fna?.adviser_id ?? null;

      if (fna?.id) setFnaId(fna.id);
      if (resolvedAdviserId) setAdviserId(resolvedAdviserId);
      if (client?.adviser_name) setAdviserName(client.adviser_name);

      if (!resolvedAdviserId) {
        setLoadError('We couldn’t find your adviser on file, so we can’t attribute this rating yet. Please contact your adviser directly, or try again shortly.');
        return;
      }

      const { data: existing } = await supabase
        .from('adviser_ratings')
        .select('id')
        .eq('client_sa_id', saId)
        .eq('adviser_id', resolvedAdviserId)
        .limit(1)
        .maybeSingle();
      if (existing) setAlreadyRated(true);
    }
    load();
  }, [clientLoading, user, saId]);

  async function submit() {
    if (!adviserId || !saId || submitting) return;
    setSubmitting(true); setSubmitError('');
    const { error } = await supabase.from('adviser_ratings').insert({
      adviser_id:       adviserId,
      client_sa_id:     saId,
      fna_id:           fnaId,
      adviser_score:    adviserScore,
      platform_score:   platformScore,
      adviser_feedback: feedback.trim() || null,
    });
    if (error) {
      setSubmitError('Something went wrong submitting your feedback. Please try again.');
      setSubmitting(false);
      return;
    }
    setStep(3);
    setSubmitting(false);
  }

  // ── Could not resolve adviser — show error instead of a dead-end form ─────
  if (loadError) {
    return (
      <div className="px-4 pt-12 pb-10 text-center max-w-lg mx-auto">
        <div className="text-4xl mb-4">⚠️</div>
        <div className="font-bold text-lg mb-2" style={{ color: 'var(--deep)' }}>Can't submit a rating right now</div>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>{loadError}</p>
        <button onClick={() => navigate('/dashboard')} className="mt-6 px-6 py-2 rounded-2xl text-sm font-bold"
          style={{ background: 'var(--emerald)', color: 'white' }}>Back to Dashboard</button>
      </div>
    );
  }

  // ── Already rated ────────────────────────────────────────────────────────
  if (alreadyRated) {
    return (
      <div className="px-4 pt-12 pb-10 text-center max-w-lg mx-auto">
        <div className="text-4xl mb-4">⭐</div>
        <div className="font-bold text-lg mb-2" style={{ color: 'var(--deep)' }}>Already submitted</div>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>You've already shared your experience with us. We appreciate it deeply.</p>
        <button onClick={() => navigate('/dashboard')} className="mt-6 px-6 py-2 rounded-2xl text-sm font-bold"
          style={{ background: 'var(--emerald)', color: 'white' }}>Back to Dashboard</button>
      </div>
    );
  }

  // ── Done ─────────────────────────────────────────────────────────────────
  if (step === 3) {
    return (
      <div className="px-4 pt-12 pb-10 text-center max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-full flex items-center justify-center text-3xl mx-auto mb-5"
          style={{ background: 'rgba(5,150,105,0.10)', border: '1.5px solid rgba(5,150,105,0.25)' }}>
          🙏
        </div>
        <div className="font-black text-xl mb-2" style={{ color: 'var(--deep)' }}>Thank you</div>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
          Your feedback shapes how we serve you and every client who comes after you.
        </p>
        <button onClick={() => navigate('/dashboard')} className="mt-6 px-6 py-2 rounded-2xl text-sm font-bold"
          style={{ background: 'var(--emerald)', color: 'white' }}>Back to Dashboard</button>
      </div>
    );
  }

  // ── Feedback step ────────────────────────────────────────────────────────
  if (step === 2) {
    return (
      <div className="px-4 pt-8 pb-10 max-w-lg mx-auto">
        <div className="mb-8 text-center">
          <h1 className="text-xl font-black tracking-tight mb-1.5" style={{ color: 'var(--deep)' }}>Anything else to share?</h1>
          <p className="text-[13px]" style={{ color: 'var(--text-2)' }}>Optional. Your words help us improve.</p>
        </div>
        <div className="mb-6">
          <textarea
            value={feedback}
            onChange={e => setFeedback(e.target.value)}
            placeholder="What could we do better? What did we get right?"
            rows={5}
            className="w-full rounded-2xl p-4 text-sm resize-none outline-none"
            style={{
              background: 'rgba(255,255,255,0.6)',
              border: '1px solid rgba(13,44,26,0.12)',
              color: 'var(--deep)',
              fontFamily: 'inherit',
            }}
          />
        </div>
        {submitError && <p className="text-red-600 text-xs mb-3 text-center">{submitError}</p>}
        <PrimaryButton disabled={submitting} onClick={submit}>
          {submitting ? 'Submitting…' : feedback.trim() ? 'Submit' : 'Skip & Submit'}
        </PrimaryButton>
      </div>
    );
  }

  // ── Star rating steps (0 = adviser, 1 = platform) ────────────────────────
  const isAdviserStep = step === 0;
  const currentScore  = isAdviserStep ? adviserScore : platformScore;
  const setScore      = isAdviserStep ? setAdviserScore : setPlatformScore;
  const canAdvance    = currentScore > 0;

  return (
    <div className="px-4 pt-8 pb-10 max-w-lg mx-auto flex flex-col" style={{ minHeight: '100dvh' }}>
      {/* Step indicator */}
      <div className="flex gap-1.5 justify-center mb-10">
        {[0, 1].map(i => (
          <div key={i} className="h-1 rounded-full flex-1 transition-colors"
            style={{ background: i <= step ? '#059669' : 'rgba(13,44,26,0.10)' }} />
        ))}
      </div>

      <div className="flex-1 flex flex-col items-center text-center">
        <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>
          Step {step + 1} of 2
        </div>

        <h1 className="text-xl font-black tracking-tight mb-2 max-w-xs" style={{ color: 'var(--deep)' }}>
          {isAdviserStep ? `How would you rate ${adviserName}?` : 'How was your Partridg3 experience?'}
        </h1>

        <p className="text-[13px] leading-relaxed mb-10 max-w-xs" style={{ color: 'var(--text-2)' }}>
          {isAdviserStep
            ? 'Rate the quality of advice, care, and communication you received.'
            : 'Rate the platform — the portal, the process, and your overall experience.'}
        </p>

        <StarPicker value={currentScore} onChange={setScore} />

        <div className="h-7 mt-5 flex items-center justify-center">
          {currentScore > 0 && (
            <div className="text-sm font-bold"
              style={{ color: currentScore >= 4 ? '#059669' : currentScore === 3 ? '#D97706' : '#DC2626' }}>
              {STAR_LABELS[currentScore]}
            </div>
          )}
        </div>

        {isAdviserStep && currentScore > 0 && currentScore <= 2 && (
          <div className="mt-5 px-4 py-3 rounded-2xl max-w-xs text-xs leading-relaxed"
            style={{ background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', color: 'var(--text-2)' }}>
            We take every concern seriously. A member of our team will personally follow up with you.
          </div>
        )}
      </div>

      <div className="mt-8">
        <PrimaryButton disabled={!canAdvance} onClick={() => isAdviserStep ? setStep(1) : setStep(2)}>
          Continue
        </PrimaryButton>
      </div>
    </div>
  );
}
