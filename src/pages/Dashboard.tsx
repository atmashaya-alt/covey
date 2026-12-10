import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import StarterAssessment from '../components/StarterAssessment';

const CENTRAL_WA = import.meta.env.VITE_WA_NUMBER || '27718810266';

type Client          = { full_name?:string; insurer?:string; adviser_name?:string; adviser_id?:string; status?:string; self_assessment_score?: number|null; self_assessment_answers?: Record<string,boolean>|null; };
type AdviserProfile  = { display_name?:string; avatar_url?:string; fsp_number?:string; fsca_rep_number?:string; };
type CaseStatus = { current_stage?:string; policy_number?:string; };
type Policy     = { policy_type?:string; insurer?:string; status?:string; };

const STAGE_ORDER = [
  'PROFILE_CREATED','INFO_GATHERING','FNA_IN_PROGRESS','FNA_COMPLETE',
  'QUOTES_REQUESTED','QUOTES_RECEIVED','RECOMMENDATION_PRESENTED','SOLUTION_SELECTED',
  'DOCUMENTS_SUBMITTED','MEDICALS_REQUESTED','MEDICALS_COMPLETE','CASE_SUBMITTED',
  'UNDERWRITING','UNDERWRITING_DECISION','POLICY_ISSUED','FIRST_PREMIUM','POLICY_ACTIVE',
];

const STAGE_LABELS: Record<string,string> = {
  PROFILE_CREATED:'Profile Created', INFO_GATHERING:'Information Gathering',
  FNA_IN_PROGRESS:'Financial Needs Analysis', FNA_COMPLETE:'FNA Complete',
  QUOTES_REQUESTED:'Quotes Being Requested', QUOTES_RECEIVED:'Quotes Received',
  RECOMMENDATION_PRESENTED:'Recommendation Presented', SOLUTION_SELECTED:'Solution Selected',
  DOCUMENTS_SUBMITTED:'Documents Submitted', MEDICALS_REQUESTED:'Medical Assessment',
  MEDICALS_COMPLETE:'Medicals Complete', CASE_SUBMITTED:'Case Submitted',
  UNDERWRITING:'Underwriting in Progress', UNDERWRITING_DECISION:'Underwriting Decision',
  POLICY_ISSUED:'Policy Issued', FIRST_PREMIUM:'First Premium Collected', POLICY_ACTIVE:'Policy Active',
};

const STAGE_NEXT_STEP: Record<string, string> = {
  PROFILE_CREATED:          'Your adviser will reach out to schedule your financial needs analysis.',
  INFO_GATHERING:           'Your adviser is collecting your financial details. Have your payslip and policy documents ready.',
  FNA_IN_PROGRESS:          'Your financial needs analysis session is underway. Your adviser will share a full report when complete.',
  FNA_COMPLETE:             'Your FNA is complete. Your adviser is preparing personalised quotes for you.',
  QUOTES_REQUESTED:         'Quotes are being sourced from multiple providers. This typically takes 2–3 business days.',
  QUOTES_RECEIVED:          'Quotes are ready. Your adviser will present your personalised recommendation shortly.',
  RECOMMENDATION_PRESENTED: 'Review your recommendation and let your adviser know which solution works best for you.',
  SOLUTION_SELECTED:        'Great choice. Your adviser is preparing your application documents.',
  DOCUMENTS_SUBMITTED:      'Your documents are with the insurer. We\'ll keep you posted on progress.',
  MEDICALS_REQUESTED:       'The insurer has requested a medical assessment. Your adviser will arrange this for you.',
  MEDICALS_COMPLETE:        'Medicals done. Your application is being finalised for submission.',
  CASE_SUBMITTED:           'Your case is submitted to the insurer. Underwriting typically takes 5–10 business days.',
  UNDERWRITING:             'Your application is being underwritten. We\'ll notify you the moment a decision is made.',
  UNDERWRITING_DECISION:    'A decision has been received. Your adviser will contact you to discuss the outcome.',
  POLICY_ISSUED:            'Your policy has been issued. Your adviser will confirm your first premium date.',
  FIRST_PREMIUM:            'First premium collected. Your cover is now active.',
  POLICY_ACTIVE:            'You\'re covered. Your adviser will check in at your 6-month anniversary.',
};

const PILLARS = [
  { label:'Will & Estate',  icon:'📜', color:'#7C3AED', types:['ESTATE','WILL'],                               route:'/wills' },
  { label:'Life Insurance', icon:'🛡️', color:'#059669', types:['LIFE','FUNERAL'],                              route:'/life' },
  { label:'Short-term',     icon:'🏠', color:'#2563EB', types:['SHORT_TERM','VEHICLE','HOME'],                  route:'/short-term' },
  { label:'Health',         icon:'❤️',  color:'#DC2626', types:['HEALTH','MEDICAL_AID','GAP_COVER'],            route:'/health' },
  { label:'Investment',     icon:'📈', color:'#D97706', types:['RA','ENDOWMENT','LIVING_ANNUITY','INVESTMENT'], route:'/investment' },
  { label:'Savings',        icon:'💰', color:'#0891B2', types:['TFSA','SAVINGS'],                               route:'/savings' },
  { label:'Tax',            icon:'🧾', color:'#B45309', types:['TAX'],                                          route:'/tax' },
];

function catScoreD(has: number, need: number | null): number | null {
  if (!need || need <= 0) return null;
  return Math.min(100, Math.round((has / need) * 100));
}

function scoreColorD(s: number) {
  if (s >= 90) return '#047857';
  if (s >= 67) return '#059669';
  if (s >= 34) return '#D97706';
  return '#DC2626';
}

function WellnessMiniRing({ score, large, fixedColor }: { score: number; large?: boolean; fixedColor?: string }) {
  const sz    = large ? 130 : 108;
  const r     = large ? 52  : 44;
  const cx    = sz / 2;
  const cy    = sz / 2;
  const sw    = large ? 11  : 9;
  const circ  = 2 * Math.PI * r;
  const filled = (score / 100) * circ;
  const col   = fixedColor ?? scoreColorD(score);
  const pxW   = large ? 104 : 72;
  return (
    <svg viewBox={`0 0 ${sz} ${sz}`} style={{width: pxW, height: pxW, flexShrink: 0}}>
      <circle cx={cx} cy={cy} r={r} fill="none"
        stroke={large ? 'rgba(255,255,255,0.08)' : 'rgba(13,31,25,0.07)'}
        strokeWidth={sw} />
      <circle cx={cx} cy={cy} r={r} fill="none"
        stroke={col} strokeWidth={sw} strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        strokeDashoffset={circ * 0.25}
        style={{ transition: 'stroke-dasharray 1.2s cubic-bezier(0.22,1,0.36,1)' }} />
      {!large && (
        <>
          <text x={cx} y={cy - 5} textAnchor="middle" fontSize="17" fontWeight="800"
            fontFamily="-apple-system,sans-serif" fill={col}>{score}%</text>
          <text x={cx} y={cy + 8} textAnchor="middle" fontSize="7"
            fontFamily="-apple-system,sans-serif" fill="#5A7870">Wellness</text>
        </>
      )}
    </svg>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, saId: saIdHook, loading: clientLoading } = useCurrentClient();
  const [client,       setClient]       = useState<Client|null>(null);
  const [cs,           setCs]           = useState<CaseStatus|null>(null);
  const [policies,     setPolicies]     = useState<Policy[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [wellnessScore,  setWellnessScore]  = useState<number | null>(null);
  const [displayScore,   setDisplayScore]   = useState(0);
  const [fnaReady,       setFnaReady]       = useState(false);
  const [adviserProfile, setAdviserProfile] = useState<AdviserProfile | null>(null);
  const [pendingAckFnaId, setPendingAckFnaId] = useState<string | null>(null);
  const [pendingDisclosure, setPendingDisclosure] = useState(false);
  const [showRatingPrompt, setShowRatingPrompt] = useState(false);

  useEffect(()=>{
    if (clientLoading) return;
    async function load() {
      if (!user) return;
      const saId:string = saIdHook??'';
      const [cRes,sRes,pRes] = await Promise.all([
        supabase.from('clients').select('full_name,insurer,adviser_name,adviser_id,status,wellness_score').eq('sa_id_number',saId).single(),
        supabase.from('client_case_status').select('current_stage,policy_number').eq('sa_id_number',saId).maybeSingle(),
        supabase.from('policies').select('policy_type,insurer,status').eq('client_sa_id',saId),
      ]);
      if (cRes.data) setClient(cRes.data as Client);
      if (sRes.data) setCs(sRes.data as CaseStatus);
      if (pRes.data) setPolicies(pRes.data as Policy[]);
      // Fetched separately from the core client row — self_assessment_* are a
      // newer pair of columns, and a schema mismatch here (e.g. migration not
      // yet run) must never take down name/score/stage with it.
      if (saId) {
        supabase.from('clients').select('self_assessment_score,self_assessment_answers').eq('sa_id_number', saId).maybeSingle()
          .then(({ data }) => {
            if (data) setClient(c => c ? { ...c, ...data } : c);
          });
      }
      if (saId) {
        // Five independent lookups — none depends on another's result, so
        // they run concurrently instead of one after another. Each keeps
        // its own internal chain (e.g. signoff → verify) sequential, since
        // that dependency is real.
        const wellnessTask = (async () => {
          // Use age-weighted score persisted by My Plan page; fall back to fna_records check for fnaReady flag
          const savedScore = (cRes.data as (Client & { wellness_score?: number }) | null)?.wellness_score;
          if (savedScore != null) {
            setFnaReady(true);
            setWellnessScore(savedScore);
          } else {
            // No saved score yet — check if an FNA record exists at all
            const { data: fna } = await supabase
              .from('fna_records')
              .select('gap_analysis_sent_at')
              .eq('client_sa_id', saId)
              .limit(1)
              .maybeSingle();
            if (fna) { setFnaReady(true); setWellnessScore(0); }
          }
        })();

        const adviserProfileTask = (async () => {
          // Matched by adviser_id (a real FK) rather than a display_name text
          // match — the old name-based lookup risked showing the wrong
          // adviser's FSP/FSCA number on a name collision, and only worked at
          // all because adviser_profiles used to be readable by any
          // authenticated user. RLS now scopes the full row (including
          // fsp_number/fsca_rep_number) to this client's own assigned
          // adviser, so the id-based join is both more correct and required.
          if (!cRes.data?.adviser_id) return;
          const { data: ap } = await supabase
            .from('adviser_profiles')
            .select('display_name,avatar_url,fsp_number,fsca_rep_number')
            .eq('user_id', cRes.data.adviser_id)
            .maybeSingle();
          if (ap) setAdviserProfile(ap as AdviserProfile);
        })();

        const signoffTask = (async () => {
          // Check for a pending post-quote acknowledgement
          const { data: pendingSignoff } = await supabase
            .from('fna_comparison_signoffs')
            .select('fna_id')
            .eq('ack_complete', false)
            .is('client_signed_at', null)
            .limit(1)
            .maybeSingle();
          if (pendingSignoff) {
            // Verify this FNA belongs to this client
            const { data: fnaCheck } = await supabase
              .from('fna_records')
              .select('id')
              .eq('id', (pendingSignoff as { fna_id: string }).fna_id)
              .eq('client_sa_id', saId)
              .maybeSingle();
            if (fnaCheck) setPendingAckFnaId((pendingSignoff as { fna_id: string }).fna_id);
          }
        })();

        const disclosureTask = (async () => {
          // Check for a disclosure awaiting client confirmation
          const { data: discRow } = await supabase
            .from('underwriting_disclosures')
            .select('disclosure_complete, client_confirmed')
            .eq('client_sa_id', saId)
            .eq('disclosure_complete', true)
            .eq('client_confirmed', false)
            .limit(1)
            .maybeSingle();
          if (discRow) setPendingDisclosure(true);
        })();

        const ratingTask = (async () => {
          // Show rating prompt once client has a policy issued/active and hasn't rated yet
          const RATING_STAGES = ['POLICY_ISSUED', 'FIRST_PREMIUM', 'POLICY_ACTIVE'];
          if (!(saId && sRes.data && RATING_STAGES.includes((sRes.data as CaseStatus).current_stage ?? ''))) return;
          const { data: fnaForRating } = await supabase
            .from('fna_records')
            .select('id, adviser_id')
            .eq('client_sa_id', saId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (fnaForRating?.adviser_id) {
            const { data: existingRating } = await supabase
              .from('adviser_ratings')
              .select('id')
              .eq('client_sa_id', saId)
              .eq('adviser_id', fnaForRating.adviser_id)
              .maybeSingle();
            if (!existingRating) setShowRatingPrompt(true);
          }
        })();

        await Promise.all([wellnessTask, adviserProfileTask, signoffTask, disclosureTask, ratingTask]);
      }
      setLoading(false);
    }
    load();
  },[clientLoading, user, saIdHook]);

  useEffect(() => {
    if (wellnessScore === null) return;
    let frame: number;
    const start = performance.now();
    const duration = 1500;
    const target = wellnessScore;
    function step(now: number) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(eased * target));
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [wellnessScore]);

  const stage    = cs?.current_stage||'PROFILE_CREATED';
  const stageIdx = STAGE_ORDER.indexOf(stage);
  const progress = stageIdx>=0?Math.round(((stageIdx+1)/STAGE_ORDER.length)*100):5;

  // Once a policy is active there's nothing left to track week-to-week, so
  // the big hero progress card demotes to a small tile in the action grid
  // (alongside Claims/Complaints/Broker Change) instead of sitting there
  // indefinitely with a static "you're covered" message. The tile never
  // disappears — the journey history stays reachable via /status — it's the
  // prominence that changes, not the availability. Reappears as the hero
  // card the moment current_stage moves off POLICY_ACTIVE again (a new
  // application or a servicing top-up), since that's just this same check.
  const showJourneyHero = stage !== 'POLICY_ACTIVE';
  const firstName= client?.full_name?.split(' ')[0]||'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  function pillarActive(types:string[]) { return policies.some(p=>p.policy_type&&types.includes(p.policy_type)&&p.status!=='CANCELLED'); }
  function pillarInsurer(types:string[]) { return policies.find(p=>p.policy_type&&types.includes(p.policy_type)&&p.status!=='CANCELLED')?.insurer; }

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-4">
      {Array.from({length:5}).map((_,i)=><div key={i} className="skeleton h-28" />)}
    </div>
  );

  return (
    <div className="px-4 pt-5 pb-4 max-w-lg mx-auto space-y-4">

      {/* ── Greeting ──────────────────────────────────────────── */}
      <div className="fade-up">
        <p className="text-[11px] font-bold uppercase tracking-widest mb-2 slide-right" style={{color:'var(--text-2)'}}>
          {new Date().toLocaleDateString('en-ZA', {weekday:'long', day:'numeric', month:'long'})}
        </p>
        <h1 className="font-black tracking-tight leading-[1.02] slide-right delay-1"
          style={{fontSize: 40, letterSpacing: '-0.025em', color: 'var(--deep)'}}>
          {greeting},
        </h1>
        <h1 className="font-black tracking-tight leading-[1.02] grad-green slide-right delay-2"
          style={{fontSize: 40, letterSpacing: '-0.025em'}}>
          {firstName}.
        </h1>
        <p className="text-sm mt-2 slide-right delay-3" style={{color:'var(--text-2)'}}>
          Your financial overview.
        </p>
      </div>

      {/* ── Pending acknowledgement banner ───────────────────── */}
      {pendingAckFnaId && (
        <div className="fade-up delay-1"
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 16, padding: '16px 16px', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span style={{ fontSize: 22, flexShrink: 0 }}>📋</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#F59E0B', marginBottom: 3 }}>Action Required</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                Your adviser has sent a policy comparison for your review. Please go through each item and confirm your understanding before your policies can be placed.
              </div>
              <button
                onClick={() => navigate(`/acknowledgement/${pendingAckFnaId}`)}
                style={{
                  display: 'inline-block', padding: '8px 16px', borderRadius: 10, border: 'none',
                  background: 'linear-gradient(135deg,#D97706,#B45309)',
                  fontSize: 12, fontWeight: 700, color: '#fff', cursor: 'pointer',
                }}>
                Review & Acknowledge →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pending disclosure confirmation banner ───────────── */}
      {pendingDisclosure && (
        <div className="fade-up delay-1"
          style={{ background: 'rgba(220,38,38,0.08)', border: '1.5px solid rgba(220,38,38,0.25)', borderRadius: 16, padding: '16px', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span style={{ fontSize: 22, flexShrink: 0 }}>⚠️</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#EF4444', marginBottom: 3 }}>Action Required — Review Your Disclosures</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                Your adviser has captured your personal disclosures and needs you to review and confirm them before quotes can be requested. This is a legal requirement — it protects you if a claim ever arises.
              </div>
              <button
                onClick={() => navigate('/disclosures')}
                style={{
                  display: 'inline-block', padding: '8px 16px', borderRadius: 10, border: 'none',
                  background: 'linear-gradient(135deg,#DC2626,#B91C1C)',
                  fontSize: 12, fontWeight: 700, color: '#fff', cursor: 'pointer',
                }}>
                Review & Confirm Disclosures →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rate your experience prompt ─────────────────────── */}
      {showRatingPrompt && (
        <div className="fade-up delay-2"
          style={{ borderRadius: 20, padding: '20px', background: 'linear-gradient(135deg, rgba(245,200,66,0.07) 0%, rgba(52,211,153,0.05) 100%)', border: '1px solid rgba(245,200,66,0.2)', position: 'relative', overflow: 'hidden' }}>
          {/* Decorative stars */}
          <div style={{ position: 'absolute', top: 14, right: 16, display: 'flex', gap: 3, opacity: 0.3 }}>
            {[1,2,3,4,5].map(i => (
              <svg key={i} viewBox="0 0 10 10" style={{ width: 12, height: 12 }}>
                <path d="M5 1l1.2 2.4 2.7.4-1.95 1.9.46 2.66L5 7.2 2.57 8.4l.46-2.66L1.1 3.8l2.7-.4z" fill="#F5C842" />
              </svg>
            ))}
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#F5C842', marginBottom: 6 }}>
            Share your experience
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 5, letterSpacing: '-0.2px' }}>
            How are we doing?
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, marginBottom: 16 }}>
            Your feedback shapes the service we give you and every client who comes after you. It takes 60 seconds.
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => navigate('/rate')}
              style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#D4A017,#B8860B)', fontSize: 12, fontWeight: 700, color: '#000', cursor: 'pointer', letterSpacing: '0.02em' }}>
              Rate my experience →
            </button>
            <button
              onClick={() => setShowRatingPrompt(false)}
              style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)', background: 'transparent', fontSize: 12, color: 'rgba(255,255,255,0.35)', cursor: 'pointer' }}>
              Later
            </button>
          </div>
        </div>
      )}

      {/* ── Journey hero card (pre-activation only) ───────────── */}
      {showJourneyHero && (
      <div className="card-hero p-5 fade-up delay-1">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{color:'rgba(52,211,153,0.6)'}}>
              My Journey
            </div>
            <div className="text-base font-bold text-white">{STAGE_LABELS[stage]||'Getting Started'}</div>
            {cs?.policy_number && (
              <div className="text-[11px] font-mono mt-0.5 grad-gold">{cs.policy_number}</div>
            )}
          </div>
          <button
            onClick={()=>navigate('/status')}
            className="text-[10px] font-semibold px-3 py-1.5 rounded-full flex-shrink-0 ml-2 transition-colors"
            style={{background:'rgba(52,211,153,0.18)', color:'#34D399', border:'1px solid rgba(52,211,153,0.25)'}}
          >
            View →
          </button>
        </div>

        {/* Animated progress bar */}
        <div className="w-full rounded-full h-1.5 overflow-hidden mb-1.5" style={{background:'rgba(255,255,255,0.10)'}}>
          <div
            className="h-1.5 rounded-full bar-grow"
            style={{width:`${progress}%`, background:'linear-gradient(90deg,#34D399,#6EE7B7)', boxShadow:'0 0 8px rgba(52,211,153,0.5)'}}
          />
        </div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-[10px]" style={{color:'rgba(255,255,255,0.35)'}}>{stageIdx+1} of {STAGE_ORDER.length} stages</div>
          <div className="text-[10px] font-bold" style={{color:'rgba(52,211,153,0.7)'}}>{progress}% complete</div>
        </div>
        {STAGE_NEXT_STEP[stage] && (
          <div className="flex items-start gap-2 pt-3" style={{borderTop:'1px solid rgba(255,255,255,0.07)'}}>
            <div className="w-1 h-1 rounded-full mt-1.5 flex-shrink-0" style={{background:'rgba(52,211,153,0.6)'}} />
            <p className="text-[10px] leading-relaxed" style={{color:'rgba(255,255,255,0.42)'}}>
              {STAGE_NEXT_STEP[stage]}
            </p>
          </div>
        )}
      </div>
      )}

      {/* ── Pre-appointment prep checklist ───────────────────── */}
      {(stage === 'PROFILE_CREATED' || stage === 'INFO_GATHERING') && (
        <div className="fade-up delay-2">
          <div
            className="rounded-3xl p-5"
            style={{
              background: 'linear-gradient(155deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.82) 100%)',
              backdropFilter: 'blur(32px) saturate(240%)',
              WebkitBackdropFilter: 'blur(32px) saturate(240%)',
              boxShadow: '0 0 0 1.5px rgba(5,150,105,0.18), 0 10px 36px rgba(5,150,105,0.10), 0 1px 0 rgba(255,255,255,0.95) inset',
              border: '1.5px solid rgba(5,150,105,0.18)',
            }}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl"
                style={{ background: 'linear-gradient(135deg,rgba(5,150,105,0.15),rgba(5,150,105,0.06))', border: '1px solid rgba(5,150,105,0.2)' }}>
                📋
              </div>
              <div>
                <div className="text-[13px] font-black tracking-tight" style={{ color: 'var(--deep)' }}>
                  Prepare for your appointment
                </div>
                <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>
                  Complete these sections before your FNA session. The more detail you add, the faster and more personalised your meeting will be.
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {[
                { icon: '🛡️', label: 'Existing life & funeral cover',   sub: 'Policies you already have',            route: '/life',           color: '#059669' },
                { icon: '🏠', label: 'Short-term insurance',             sub: 'Car, home & possessions',               route: '/short-term',     color: '#2563EB' },
                { icon: '❤️',  label: 'Medical aid & health cover',       sub: 'Medical scheme, gap cover',             route: '/health',         color: '#DC2626' },
                { icon: '🏢', label: 'Group & employer benefits',         sub: 'What your employer provides',           route: '/group-benefits', color: '#7C3AED' },
                { icon: '📈', label: 'Investments',                       sub: 'RA, unit trusts, endowments',           route: '/investment',     color: '#D97706' },
                { icon: '💰', label: 'Savings & emergency fund',          sub: 'Cash savings, 32-day, money market',    route: '/savings',        color: '#0891B2' },
              ].map(({ icon, label, sub, route, color }) => (
                <button
                  key={route}
                  onClick={() => navigate(route)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-all product-tap"
                  style={{
                    background: 'rgba(13,44,26,0.04)',
                    border: '1px solid rgba(13,44,26,0.08)',
                  }}
                >
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-base"
                    style={{ background: `${color}12`, border: `1px solid ${color}25` }}>
                    {icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-bold leading-tight" style={{ color: 'var(--deep)' }}>{label}</div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-2)' }}>{sub}</div>
                  </div>
                  <div className="text-[11px] font-bold flex-shrink-0" style={{ color }}>→</div>
                </button>
              ))}
            </div>

            <div className="mt-4 pt-3 flex items-center gap-2" style={{ borderTop: '1px solid rgba(13,44,26,0.08)' }}>
              <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#059669' }} />
              <p className="text-[10px] leading-snug" style={{ color: 'var(--text-2)' }}>
                Your information is encrypted and only shared with your adviser — never with insurers without your consent.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Starter assessment (pre-FNA only) ─────────────────── */}
      {!fnaReady && saIdHook && (
        <div className="fade-up delay-2">
          <StarterAssessment
            saId={saIdHook}
            initialScore={client?.self_assessment_score ?? null}
            initialAnswers={client?.self_assessment_answers ?? null}
            onSaved={(score, answers) => setClient(c => c ? { ...c, self_assessment_score: score, self_assessment_answers: answers } : c)}
          />
        </div>
      )}

      {/* ── Financial Wellness hero ───────────────────────────── */}
      <div className="card-emerald p-5 fade-up delay-2">
        <div className="flex items-center gap-4 relative z-10">

          {/* Ring */}
          <div className="flex-shrink-0 flex flex-col items-center gap-2">
            {fnaReady && wellnessScore !== null ? (
              <>
                <div className="ring-glow pop-in delay-3">
                  <WellnessMiniRing score={displayScore} large fixedColor={scoreColorD(wellnessScore!)} />
                </div>
                <span className="live-dot" />
              </>
            ) : client?.self_assessment_score != null ? (
              <div className="flex items-center justify-center rounded-full pop-in"
                style={{width:104, height:104, background:'rgba(217,119,6,0.06)', border:'2.5px dashed rgba(217,119,6,0.35)'}}>
                <div className="text-center">
                  <div className="font-black" style={{fontSize:24, color:'#D97706'}}>{client.self_assessment_score}%</div>
                  <div className="text-[7px] font-bold uppercase tracking-wide mt-0.5" style={{color:'rgba(217,119,6,0.55)'}}>
                    Starter<br/>Score
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-full pop-in"
                style={{width:104, height:104, background:'rgba(52,211,153,0.06)', border:'1.5px dashed rgba(52,211,153,0.22)'}}>
                <div className="text-center">
                  <div className="text-[22px] mb-0.5">🌱</div>
                  <div className="text-[8px] font-bold uppercase tracking-wide" style={{color:'rgba(52,211,153,0.42)'}}>
                    FNA<br/>Pending
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{color:'rgba(52,211,153,0.60)'}}>
              Financial Wellness
            </div>

            {fnaReady && wellnessScore !== null ? (
              <>
                <div className="font-black tabular-nums leading-none"
                  style={{fontSize: 42, color: scoreColorD(wellnessScore), lineHeight: 1}}>
                  {displayScore}<span style={{fontSize: 22, fontWeight: 800}}>%</span>
                </div>
                <p className="text-[11px] mt-2 leading-snug" style={{color:'rgba(255,255,255,0.45)'}}>
                  {wellnessScore >= 90 ? 'Excellent — your cover is well aligned.' :
                   wellnessScore >= 67 ? 'Good foundation — a few gaps to close.' :
                   wellnessScore >= 34 ? 'Important gaps found. Your adviser has solutions.' :
                   'Significant gaps — your next appointment is key.'}
                </p>
                <p className="text-[9px] mt-1" style={{color:'rgba(255,255,255,0.22)', fontStyle:'italic'}}>
                  Benefits only · no premiums shown
                </p>
                <button
                  onClick={() => navigate('/wellness')}
                  className="mt-3 text-[11px] font-bold px-4 py-2 rounded-full inline-flex items-center gap-1.5 transition-all"
                  style={{background:'rgba(52,211,153,0.16)', color:'#34D399', border:'1px solid rgba(52,211,153,0.28)', boxShadow:'0 2px 12px rgba(52,211,153,0.12)'}}>
                  View Report →
                </button>
              </>
            ) : client?.self_assessment_score != null ? (
              <>
                <p className="text-[13px] font-bold text-white leading-snug mt-1">
                  Your real Wellness Score is next
                </p>
                <p className="text-[11px] mt-1.5 leading-snug" style={{color:'rgba(255,255,255,0.42)'}}>
                  Your starter score is a rough, self-reported estimate. Complete your FNA with your adviser to get the full, verified picture.
                </p>
                <button
                  onClick={() => navigate('/status')}
                  className="mt-3 text-[11px] font-bold px-4 py-2 rounded-full inline-flex items-center gap-1.5 transition-all"
                  style={{background:'rgba(52,211,153,0.12)', color:'rgba(52,211,153,0.70)', border:'1px solid rgba(52,211,153,0.18)'}}>
                  My journey →
                </button>
              </>
            ) : (
              <>
                <p className="text-[13px] font-bold text-white leading-snug mt-1">
                  Unlock your Wellness Score
                </p>
                <p className="text-[11px] mt-1.5 leading-snug" style={{color:'rgba(255,255,255,0.42)'}}>
                  Complete your FNA with your adviser to see your personalised financial wellness report.
                </p>
                <button
                  onClick={() => navigate('/status')}
                  className="mt-3 text-[11px] font-bold px-4 py-2 rounded-full inline-flex items-center gap-1.5 transition-all"
                  style={{background:'rgba(52,211,153,0.12)', color:'rgba(52,211,153,0.70)', border:'1px solid rgba(52,211,153,0.18)'}}>
                  My journey →
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── My Products grid ──────────────────────────────────── */}
      <div className="fade-up delay-3">
        <div className="text-[10px] font-bold uppercase tracking-widest mb-3 px-1" style={{color:'var(--text-2)'}}>My Benefits</div>
        <div className="grid grid-cols-2 gap-3">
          {PILLARS.map((p, pillarIdx)=>{
            const active = pillarActive(p.types);
            const ins    = pillarInsurer(p.types);
            return (
              <button
                key={p.label}
                onClick={() => navigate(p.route)}
                className="rounded-2xl p-4 text-left relative overflow-hidden transition-all duration-300 group product-tap fade-up"
                style={{
                  animationDelay: `${0.22 + pillarIdx * 0.055}s`,
                  background: active
                    ? 'linear-gradient(155deg, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.86) 100%)'
                    : 'linear-gradient(155deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.44) 100%)',
                  backdropFilter: 'blur(32px) saturate(240%)',
                  WebkitBackdropFilter: 'blur(32px) saturate(240%)',
                  boxShadow: active
                    ? `0 0 0 1.5px ${p.color}30, 0 14px 32px ${p.color}22, 0 4px 10px rgba(13,44,26,0.12), 0 3px 0 ${p.color}38, 0 1px 0 rgba(255,255,255,0.95) inset`
                    : '0 8px 20px rgba(13,44,26,0.10), 0 3px 8px rgba(13,44,26,0.06), 0 3px 0 rgba(13,44,26,0.07), 0 1px 0 rgba(255,255,255,0.8) inset',
                  border: active
                    ? `1.5px solid ${p.color}30`
                    : '1px solid rgba(255,255,255,0.65)',
                }}
              >
                {/* top gloss shimmer */}
                <div className="absolute top-0 left-2 right-2 h-px"
                  style={{background:'linear-gradient(90deg, transparent, rgba(255,255,255,0.95), transparent)'}} />

                {/* colored top accent — active only */}
                {active && (
                  <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl"
                    style={{background:`linear-gradient(90deg, ${p.color}00, ${p.color}E0, ${p.color}00)`}} />
                )}

                {/* subtle color glow corner on active */}
                {active && (
                  <div className="absolute -top-6 -right-6 w-20 h-20 rounded-full pointer-events-none"
                    style={{background:`radial-gradient(circle, ${p.color}18 0%, transparent 70%)`}} />
                )}

                <div className="flex items-start justify-between gap-1 mb-3.5">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                    style={{
                      background: active
                        ? `linear-gradient(135deg, ${p.color}30, ${p.color}14)`
                        : 'linear-gradient(135deg, rgba(13,44,26,0.08), rgba(13,44,26,0.04))',
                      boxShadow: active
                        ? `0 3px 12px ${p.color}28, 0 2px 0 ${p.color}30, 0 1px 0 rgba(255,255,255,0.85) inset`
                        : '0 2px 6px rgba(13,44,26,0.06), 0 1px 0 rgba(13,44,26,0.05), 0 1px 0 rgba(255,255,255,0.7) inset',
                      border: active
                        ? `1px solid ${p.color}28`
                        : '1px solid rgba(255,255,255,0.55)',
                    }}
                  >
                    {p.icon}
                  </div>
                  {active && (
                    <span
                      className="text-[9px] font-bold px-2 py-0.5 rounded-full leading-none mt-0.5"
                      style={{
                        background: `${p.color}18`,
                        color: p.color,
                        border: `1px solid ${p.color}30`,
                        boxShadow: `0 1px 4px ${p.color}15`,
                      }}
                    >
                      Active
                    </span>
                  )}
                </div>

                <div className="text-[12px] font-bold leading-tight tracking-tight" style={{color:'var(--deep)'}}>{p.label}</div>
                <div
                  className="text-[10px] mt-1 truncate font-semibold"
                  style={{color: active ? p.color : 'rgba(13,44,26,0.35)'}}
                >
                  {active ? (ins || 'In place') : 'Not in place'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Adviser Credential ────────────────────────────────── */}
      {(adviserProfile || client?.adviser_name) && (
        <div className="card p-4 fade-up delay-3 cursor-pointer" onClick={() => navigate('/adviser')}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
              Your Adviser
            </div>
            <div className="text-[10px] font-semibold" style={{ color: '#059669' }}>Full profile →</div>
          </div>
          <div className="flex items-center gap-3">
            {adviserProfile?.avatar_url ? (
              <img
                src={adviserProfile.avatar_url}
                alt=""
                className="w-12 h-12 rounded-2xl object-cover flex-shrink-0"
                style={{ boxShadow: '0 2px 8px rgba(13,44,26,0.12)' }}
              />
            ) : (
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 font-bold text-lg text-white"
                style={{ background: 'linear-gradient(135deg, #059669, #047857)', boxShadow: '0 2px 8px rgba(5,150,105,0.25)' }}
              >
                {(adviserProfile?.display_name ?? client?.adviser_name ?? 'A').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-bold tracking-tight" style={{ color: 'var(--deep)' }}>
                {adviserProfile?.display_name ?? client?.adviser_name}
              </div>
              {(adviserProfile?.fsp_number || adviserProfile?.fsca_rep_number) && (
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-2)' }}>
                  {adviserProfile.fsp_number ? `FSP ${adviserProfile.fsp_number}` : ''}
                  {adviserProfile.fsp_number && adviserProfile.fsca_rep_number ? ' · ' : ''}
                  {adviserProfile.fsca_rep_number ? `Rep ${adviserProfile.fsca_rep_number}` : ''}
                </div>
              )}
              <div className="flex items-center gap-1.5 mt-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: '#059669' }} />
                <span className="text-[9px] font-semibold" style={{ color: '#059669' }}>
                  Licensed FAIS Adviser · Regulated by FSCA
                </span>
              </div>
            </div>
            <a href={`https://wa.me/${CENTRAL_WA}`} target="_blank" rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white flex-shrink-0 text-sm"
              style={{background:'#25D366', boxShadow:'0 2px 8px rgba(37,211,102,0.35)'}}>
              💬
            </a>
          </div>
        </div>
      )}

      {/* ── Claims + Complaints ───────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 fade-up delay-3">
        {[
          ...(showJourneyHero ? [] : [
            {path:'/status', color:'#34D399', icon:'🧭', title:'My Journey', sub:STAGE_LABELS[stage]||'View status'},
          ]),
          {path:'/claims',        color:'#059669', icon:'📋', title:'Make a Claim',   sub:'Submit and track'},
          {path:'/complaints',    color:'#D97706', icon:'⚖️', title:'Complaints',     sub:'Ombudsman & dispute'},
          {path:'/broker-change', color:'#3B82F6', icon:'🔀', title:'Broker Change',  sub:'Request a new adviser'},
          {path:'/rewards',       color:'#C9A96E', icon:'🤝', title:'Local Perks',    sub:'Discounts from local businesses'},
        ].map(({path,color,icon,title,sub})=>(
          <button
            key={path}
            onClick={()=>navigate(path)}
            className="rounded-2xl p-4 text-left relative overflow-hidden transition-all duration-300 product-tap"
            style={{
              background: 'linear-gradient(155deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.72) 100%)',
              backdropFilter: 'blur(24px) saturate(200%)',
              WebkitBackdropFilter: 'blur(24px) saturate(200%)',
              boxShadow: `0 0 0 1.5px ${color}18, 0 10px 26px ${color}16, 0 4px 8px rgba(13,44,26,0.08), 0 3px 0 ${color}30, 0 1px 0 rgba(255,255,255,0.95) inset`,
              border: `1.5px solid ${color}22`,
            }}
          >
            <div className="absolute top-0 left-0 right-0 h-[2.5px] rounded-t-2xl"
              style={{background:`linear-gradient(90deg, ${color}00, ${color}BB, ${color}00)`}} />
            <div className="absolute top-0 left-3 right-3 h-px"
              style={{background:'linear-gradient(90deg, transparent, rgba(255,255,255,0.85), transparent)'}} />
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl mb-3"
              style={{
                background:`linear-gradient(135deg, ${color}22, ${color}0E)`,
                boxShadow:`0 2px 8px ${color}18, 0 2px 0 ${color}28, 0 1px 0 rgba(255,255,255,0.8) inset`,
                border:`1px solid ${color}20`,
              }}
            >
              {icon}
            </div>
            <div className="text-[12px] font-bold" style={{color:'var(--deep)'}}>{title}</div>
            <div className="text-[9px] mt-0.5 leading-tight font-semibold" style={{color:'var(--text-2)'}}>{sub}</div>
          </button>
        ))}
      </div>

    </div>
  );
}
