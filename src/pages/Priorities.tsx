import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import {
  ageFromSaId, bandForAge, buildPillars, FNA_SCORING_SELECT,
  type FnaForScoring, type Pillar,
} from '../lib/wellnessScore';

type GapPillar = Pick<Pillar, 'key' | 'label' | 'icon' | 'color' | 'has' | 'need' | 'monthly'>;

// How many the client ranks at each end, given how many gap pillars they have.
function split(n: number): { top: number; bottom: number } {
  if (n <= 3) return { top: n, bottom: 0 };          // rank them all — everything matters
  if (n <= 5) return { top: 3, bottom: n - 3 };
  return { top: 3, bottom: 3 };
}

function randLine(p: GapPillar): string {
  if (!p.need) return 'Recommended — not yet in place';
  const gap = Math.max(0, p.need - p.has);
  const fmt = (v: number) => 'R ' + Math.round(v).toLocaleString('en-ZA') + (p.monthly ? '/mo' : '');
  if (p.has <= 0) return `${fmt(p.need)} recommended — nothing in place`;
  return `Shortfall of ${fmt(gap)}`;
}

export default function Priorities() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const navigate = useNavigate();

  const [gaps, setGaps]       = useState<GapPillar[] | null>(null);
  const [locked, setLocked]   = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  // Selections: top is an ordered array of keys, bottom is a set of keys.
  const [top, setTop]       = useState<string[]>([]);
  const [bottom, setBottom] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (clientLoading || !saId || !user) return;
    (async () => {
      const id = (user.user_metadata?.sa_id_number as string) || saId;
      const age = ageFromSaId(id);
      const band = bandForAge(age);

      const [{ data: fna }, { data: cs }] = await Promise.all([
        supabase.from('fna_records').select(FNA_SCORING_SELECT)
          .eq('client_sa_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('client_case_status')
          .select('proceed_to_quotes_at, client_priorities')
          .eq('sa_id_number', id).maybeSingle(),
      ]);

      if (!fna) { setGaps([]); setLoading(false); return; }

      const pillars = buildPillars(fna as unknown as FnaForScoring, band);
      const g: GapPillar[] = pillars
        .filter(p => p.score !== null && !p.notApplicable && p.weight > 0 && (p.score ?? 100) < 100)
        .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))
        .map(p => ({ key: p.key, label: p.label, icon: p.icon, color: p.color, has: p.has, need: p.need, monthly: p.monthly }));
      setGaps(g);

      if (cs?.proceed_to_quotes_at) setLocked(true);
      const prev = cs?.client_priorities as { top?: string[]; bottom?: string[] } | null;
      if (prev?.top?.length) {
        const keys = new Set(g.map(x => x.key as string));
        setTop((prev.top || []).filter(k => keys.has(k)));
        setBottom((prev.bottom || []).filter(k => keys.has(k)));
      }
      setLoading(false);
    })();
  }, [clientLoading, saId, user]);

  const rule = useMemo(() => split(gaps?.length ?? 0), [gaps]);
  const phase: 'top' | 'bottom' | 'done' =
    top.length < rule.top ? 'top'
    : bottom.length < rule.bottom ? 'bottom'
    : 'done';

  function toggleTop(key: string) {
    if (locked) return;
    setError('');
    setTop(cur => cur.includes(key) ? cur.filter(k => k !== key) : cur.length < rule.top ? [...cur, key] : cur);
    setBottom(cur => cur.filter(k => k !== key));
  }
  function toggleBottom(key: string) {
    if (locked) return;
    setError('');
    setBottom(cur => cur.includes(key) ? cur.filter(k => k !== key) : cur.length < rule.bottom ? [...cur, key] : cur);
  }

  async function submit() {
    setSaving(true); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Your session has expired — please sign in again.');
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/client-set-priorities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ top, bottom }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not save your priorities.');
      navigate('/status');
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
      {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 bg-gray-100 rounded-2xl animate-pulse" />)}
    </div>
  );

  if (!gaps || gaps.length === 0) return (
    <div className="px-4 pt-14 max-w-lg mx-auto text-center">
      <div className="text-5xl mb-4">🎉</div>
      <h2 className="text-lg font-bold mb-2 text-[#1A2E26]">Nothing to prioritise</h2>
      <p className="text-sm text-[#4A6B5E] leading-relaxed mb-6">
        Your analysis didn't flag any protection gaps, so there's nothing to rank here.
      </p>
      <button onClick={() => navigate('/status')}
        className="px-5 py-2.5 bg-[#059669] text-white font-semibold rounded-xl text-sm">Back to My Journey</button>
    </div>
  );

  const topRank = (key: string) => { const i = top.indexOf(key); return i === -1 ? null : i + 1; };
  const inBottom = (key: string) => bottom.includes(key);

  return (
    <div className="px-4 pt-6 pb-10 max-w-lg mx-auto">
      <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#4A6B5E]">Before we quote</div>
      <h1 className="text-xl font-extrabold tracking-tight text-[#1A2E26]">What matters most to you?</h1>
      <p className="text-sm text-[#4A6B5E] leading-relaxed mt-1.5">
        You've seen where your gaps are. Now tell your adviser which to close first — and which can wait.
        This shapes the quotes they bring back.
      </p>

      {locked && (
        <div className="mt-4 text-xs px-3 py-2.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
          Quotes have already been requested, so your priorities are locked. Speak to your adviser to change them.
        </div>
      )}

      {/* Step banner */}
      {!locked && (
        <div className="mt-5 mb-3 text-sm font-semibold text-[#1A2E26]">
          {phase === 'top' && `Pick your top ${rule.top} — tap in order, most important first (${top.length}/${rule.top})`}
          {phase === 'bottom' && `Now pick ${rule.bottom} you're least worried about (${bottom.length}/${rule.bottom})`}
          {phase === 'done' && `You're set — review and confirm below`}
        </div>
      )}

      <div className="space-y-2">
        {gaps.map(g => {
          const rank = topRank(g.key as string);
          const bot = inBottom(g.key as string);
          const dimmed = !locked && phase === 'bottom' && rank !== null;
          return (
            <div key={g.key}
              className={`rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                rank !== null ? 'border-[#059669] bg-[#059669]/[0.06]'
                : bot ? 'border-gray-300 bg-gray-50'
                : 'border-gray-200 bg-white'
              } ${dimmed ? 'opacity-50' : ''}`}>
              <div className="text-xl flex-shrink-0">{g.icon}</div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#1A2E26] truncate">{g.label}</div>
                <div className="text-[11px] text-[#4A6B5E] truncate">{randLine(g)}</div>
              </div>

              {rank !== null ? (
                <button onClick={() => toggleTop(g.key as string)} disabled={locked}
                  className="flex-shrink-0 w-8 h-8 rounded-full bg-[#059669] text-white text-sm font-bold flex items-center justify-center">
                  {rank}
                </button>
              ) : bot ? (
                <button onClick={() => toggleBottom(g.key as string)} disabled={locked}
                  className="flex-shrink-0 text-[11px] font-semibold px-2 py-1 rounded-full bg-gray-200 text-gray-600">
                  Can wait ✕
                </button>
              ) : (!locked && phase === 'top') ? (
                <button onClick={() => toggleTop(g.key as string)}
                  className="flex-shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-full border border-[#059669] text-[#059669]">
                  Top priority
                </button>
              ) : (!locked && phase === 'bottom') ? (
                <button onClick={() => toggleBottom(g.key as string)}
                  className="flex-shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-full border border-gray-300 text-gray-500">
                  Can wait
                </button>
              ) : <div className="w-8 flex-shrink-0" />}
            </div>
          );
        })}
      </div>

      {error && <p className="text-red-500 text-xs mt-3">{error}</p>}

      {!locked && (
        <button onClick={submit} disabled={phase !== 'done' || saving}
          className="mt-5 w-full py-3 bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white font-semibold rounded-xl text-sm transition-colors">
          {saving ? 'Saving…' : top.length && phase === 'done' ? 'Confirm my priorities' : `Pick ${rule.top - top.length > 0 ? `${rule.top - top.length} more top` : `${rule.bottom - bottom.length} more`}`}
        </button>
      )}
      {locked && (
        <button onClick={() => navigate('/status')}
          className="mt-5 w-full py-3 bg-gray-100 text-[#1A2E26] font-semibold rounded-xl text-sm">Back to My Journey</button>
      )}
    </div>
  );
}
