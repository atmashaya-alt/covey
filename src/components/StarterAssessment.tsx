import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

type Answers = Record<string, boolean>;

const QUESTIONS: { key: string; short: string; label: string; why: string; route: string; icon: string; color: string }[] = [
  { key: 'life',      short: 'Life & funeral cover',   label: 'Do you have life or funeral cover in place?',                         why: 'Life cover stops your family being left with debt or no income if something happens to you.', route: '/life',       icon: '🛡️', color: '#059669' },
  { key: 'shortterm', short: 'Short-term insurance',   label: 'Is your car and home insured?',                                        why: 'Short-term cover pays to replace or repair your vehicle, home and possessions after a loss.',  route: '/short-term', icon: '🏠', color: '#2563EB' },
  { key: 'health',    short: 'Health cover',            label: 'Do you have medical aid, a hospital plan, or health insurance?',       why: 'Health cover protects you from unaffordable private medical bills.',                            route: '/health',     icon: '❤️', color: '#DC2626' },
  { key: 'invest',    short: 'Retirement & investment', label: 'Are you contributing to a retirement annuity, pension, or investment?', why: 'Retirement savings compound over decades — starting early matters more than the amount.',      route: '/investment', icon: '📈', color: '#D97706' },
  { key: 'savings',   short: 'Emergency savings',       label: 'Do you have 3+ months of expenses saved for emergencies?',            why: 'An emergency fund keeps one setback from turning into debt.',                                   route: '/savings',    icon: '💰', color: '#0891B2' },
  { key: 'will',      short: 'Will & estate',           label: 'Do you have an up-to-date will?',                                      why: 'Without a valid will, the law — not you — decides who inherits your estate.',                   route: '/wills',      icon: '📜', color: '#7C3AED' },
];

export default function StarterAssessment({
  saId, initialScore, initialAnswers, onSaved,
}: {
  saId: string;
  initialScore: number | null;
  initialAnswers: Answers | null;
  onSaved: (score: number, answers: Answers) => void;
}) {
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Answers>(initialAnswers ?? {});
  const [saving, setSaving]   = useState(false);
  const [done, setDone]       = useState(initialScore != null);
  const [score, setScore]     = useState<number | null>(initialScore);

  const allAnswered = QUESTIONS.every(q => answers[q.key] !== undefined);
  const yesCount     = QUESTIONS.filter(q => answers[q.key]).length;
  const liveScore    = Math.round((yesCount / QUESTIONS.length) * 100);

  async function submit() {
    setSaving(true);
    await supabase.from('clients').update({
      self_assessment_score:         liveScore,
      self_assessment_answers:       answers,
      self_assessment_completed_at:  new Date().toISOString(),
    }).eq('sa_id_number', saId);
    setSaving(false);
    setScore(liveScore);
    setDone(true);
    onSaved(liveScore, answers);
  }

  const cardStyle = {
    background: 'linear-gradient(155deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.82) 100%)',
    backdropFilter: 'blur(32px) saturate(240%)',
    WebkitBackdropFilter: 'blur(32px) saturate(240%)',
    boxShadow: '0 0 0 1.5px rgba(217,119,6,0.18), 0 10px 36px rgba(217,119,6,0.10), 0 1px 0 rgba(255,255,255,0.95) inset',
    border: '1.5px solid rgba(217,119,6,0.18)',
  } as const;

  if (!done) {
    return (
      <div className="rounded-3xl p-5" style={cardStyle}>
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl"
            style={{ background: 'linear-gradient(135deg,rgba(217,119,6,0.15),rgba(217,119,6,0.06))', border: '1px solid rgba(217,119,6,0.2)' }}>
            🌱
          </div>
          <div>
            <div className="text-[13px] font-black tracking-tight" style={{ color: 'var(--deep)' }}>
              Get a starter score — 60 seconds
            </div>
            <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>
              Six quick questions for a rough picture of where you stand today, while you wait for your full financial needs analysis.
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {QUESTIONS.map(q => (
            <div key={q.key} className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl"
              style={{ background: 'rgba(13,44,26,0.04)', border: '1px solid rgba(13,44,26,0.08)' }}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-base flex-shrink-0">{q.icon}</span>
                <span className="text-[11px] font-semibold leading-tight" style={{ color: 'var(--deep)' }}>{q.label}</span>
              </div>
              <div className="flex gap-1.5 flex-shrink-0">
                <button
                  onClick={() => setAnswers(a => ({ ...a, [q.key]: true }))}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full transition-all"
                  style={{
                    background: answers[q.key] === true ? '#05966920' : 'rgba(13,44,26,0.06)',
                    color: answers[q.key] === true ? '#059669' : 'var(--text-2)',
                    border: `1px solid ${answers[q.key] === true ? '#05966940' : 'rgba(13,44,26,0.1)'}`,
                  }}>
                  Yes
                </button>
                <button
                  onClick={() => setAnswers(a => ({ ...a, [q.key]: false }))}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full transition-all"
                  style={{
                    background: answers[q.key] === false ? '#DC262620' : 'rgba(13,44,26,0.06)',
                    color: answers[q.key] === false ? '#DC2626' : 'var(--text-2)',
                    border: `1px solid ${answers[q.key] === false ? '#DC262640' : 'rgba(13,44,26,0.1)'}`,
                  }}>
                  No
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          disabled={!allAnswered || saving}
          onClick={submit}
          className="w-full mt-4 text-[12px] font-bold py-2.5 rounded-full transition-all"
          style={{
            background: allAnswered ? 'linear-gradient(135deg,#D97706,#B45309)' : 'rgba(13,44,26,0.08)',
            color: allAnswered ? '#fff' : 'var(--text-2)',
            border: 'none',
            cursor: allAnswered ? 'pointer' : 'default',
          }}>
          {saving ? 'Saving…' : allAnswered ? 'See my starter score →' : `Answer all 6 (${QUESTIONS.filter(q => answers[q.key] !== undefined).length}/6)`}
        </button>

        <p className="text-[9px] mt-3 leading-snug" style={{ color: 'var(--text-2)' }}>
          Self-reported and provisional — this is not your real Wellness Score. Your adviser will confirm that during your FNA.
        </p>
      </div>
    );
  }

  const gaps = QUESTIONS.filter(q => answers[q.key] === false);

  return (
    <div className="rounded-3xl p-5" style={cardStyle}>
      <div className="flex items-center gap-4 mb-1">
        <div className="flex items-center justify-center rounded-full flex-shrink-0"
          style={{ width: 64, height: 64, border: '3px dashed rgba(217,119,6,0.4)' }}>
          <div className="font-black" style={{ fontSize: 18, color: '#D97706' }}>{score}%</div>
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-black tracking-tight" style={{ color: 'var(--deep)' }}>
            Your starter score
          </div>
          <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>
            Self-reported, provisional — your adviser confirms the real number during your FNA.
          </div>
        </div>
      </div>

      {gaps.length > 0 && (
        <div className="mt-4 pt-4 space-y-2" style={{ borderTop: '1px solid rgba(13,44,26,0.08)' }}>
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
            Worth exploring before your appointment
          </div>
          {gaps.map(g => (
            <button
              key={g.key}
              onClick={() => navigate(g.route)}
              className="w-full flex items-start gap-3 px-3 py-2.5 rounded-2xl text-left transition-all product-tap"
              style={{ background: 'rgba(13,44,26,0.04)', border: '1px solid rgba(13,44,26,0.08)' }}>
              <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-base"
                style={{ background: `${g.color}12`, border: `1px solid ${g.color}25` }}>
                {g.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-bold leading-tight" style={{ color: 'var(--deep)' }}>{g.short}</div>
                <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>{g.why}</div>
              </div>
              <div className="text-[11px] font-bold flex-shrink-0" style={{ color: g.color }}>→</div>
            </button>
          ))}
        </div>
      )}

      <button
        onClick={() => { setDone(false); }}
        className="mt-4 text-[10px] font-semibold"
        style={{ color: 'var(--text-2)', background: 'none', border: 'none', cursor: 'pointer' }}>
        Retake assessment
      </button>
    </div>
  );
}
