import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type CaseStatus = Record<string, string | boolean | null>;

// Most stages read their timestamp from client_case_status. Disclosures
// Confirmed is the exception — it reads underwriting_disclosures.client_confirmed
// directly instead of duplicating that state into a new client_case_status
// column, since that table is already the source of truth for it (adviser-app's
// DisclosureTab and Covey's own Disclosures page both read it the same way).
const STAGES = [
  { key: 'intake_pack_sent_at',          label: 'Questionnaire Sent',            icon: '📨', desc: 'Your adviser sent you the intake questionnaire and disclosure forms to complete together.' },
  { key: 'profile_created_at',           label: 'Profile Created',               icon: '👤', desc: 'Your basic information has been captured by your adviser.' },
  { key: 'info_gathering_complete_at',   label: 'Information Gathering',         icon: '📋', desc: 'Your adviser has captured your answers and uploaded them.' },
  { key: 'fna_started_at',               label: 'Financial Needs Analysis',      icon: '📊', desc: 'Your adviser is building your personalised financial needs analysis.' },
  { key: 'fna_complete_at',              label: 'FNA Complete',                  icon: '✅', desc: 'Your financial needs have been fully analysed and documented.' },
  { key: 'priorities_set_at',            label: 'Priorities Set',                icon: '🎯', desc: 'You told your adviser which needs matter most and which can wait — this shapes the quotes they bring back.' },
  { key: 'disclosures_confirmed_at',     label: 'Disclosures Confirmed',         icon: '✍️', desc: 'You have reviewed and signed your pre-quote disclosures.', source: 'disclosure' as const },
  { key: 'quotes_requested_at',          label: 'Quotes Requested',              icon: '🔍', desc: 'Your adviser has requested quotes from product providers on your behalf.' },
  { key: 'quotes_received_at',           label: 'Quotes Received',               icon: '📬', desc: 'Quotes from providers have been received and are being compared.' },
  { key: 'recommendation_presented_at',  label: 'Recommendation Presented',      icon: '📄', desc: 'Your adviser has presented you with a recommendation and reason for it.' },
  { key: 'solution_selected_at',         label: 'Solution Selected',             icon: '🎯', desc: 'You have selected your preferred solution.' },
  { key: 'roa_acknowledged_at',          label: 'Engagement Record Signed',      icon: '🖊️', desc: 'You reviewed and signed the platform’s advice engagement record. Your adviser’s formal Record of Advice, on the FSP’s templates, is the binding advice document.' },
  { key: 'documents_submitted_at',       label: 'Documents Submitted',           icon: '📁', desc: 'All required documents have been submitted.' },
  { key: 'medicals_requested_at',        label: 'Medical Assessment Requested',  icon: '🏥', desc: 'A medical assessment has been requested by the insurer.' },
  { key: 'medicals_complete_at',         label: 'Medical Assessment Complete',   icon: '✔️', desc: 'Your medical assessment is complete and has been submitted.' },
  { key: 'case_submitted_at',            label: 'Case Submitted',                icon: '📤', desc: 'Your full application has been submitted to the insurer.' },
  { key: 'underwriting_started_at',      label: 'Underwriting in Progress',      icon: '⚖️', desc: 'The insurer\'s underwriting team is reviewing your application.' },
  { key: 'underwriting_decision_at',     label: 'Underwriting Decision',         icon: '🎯', desc: 'The insurer has made a decision on your application.' },
  { key: 'policy_issued_at',             label: 'Policy Issued',                 icon: '📜', desc: 'Your policy has been issued. Your schedule will be sent to you.' },
  { key: 'first_premium_at',             label: 'First Premium Collected',       icon: '💳', desc: 'Your first premium has been successfully collected.' },
  { key: 'policy_active_at',             label: 'Policy Active',                 icon: '🛡️', desc: 'Your policy is fully active. You are covered.' },
];

// Ongoing review checkpoints, shown after Policy Active. Not one-off
// pipeline steps like the rest of STAGES — these recur for the life of the
// policy, so they're rendered from real appointments where one exists
// (flow_type='anniversary_review' in the WhatsApp booking flow) and fall
// back to a projected date off policy_active_at otherwise. The point is the
// client always sees a concrete next date, booked or not — never a dead end.
const REVIEW_STAGES = [
  { label: '6 Month Check-in', icon: '📞', daysAfterActive: 182, desc: 'A quick check-in to make sure your cover is still keeping pace with your life.' },
  { label: 'Annual Review',    icon: '🗓️', daysAfterActive: 365, desc: 'Your yearly review — premiums, cover levels, and any life changes get revisited.' },
];

type ReviewAppt = { slot_start: string; status: string };
type ReviewState =
  | { kind: 'completed'; date: string }
  | { kind: 'booked'; date: string }
  | { kind: 'projected'; date: string }
  | { kind: 'not_yet' };

type ProceedSignal = 'proceed_to_quotes' | 'solution_selected' | 'quotes_confirmed';

export default function CaseStatus() {
  const navigate = useNavigate();
  const { saId, loading: clientLoading } = useCurrentClient();
  const [status, setStatus]   = useState<CaseStatus | null>(null);
  const [disclosureConfirmedAt, setDisclosureConfirmedAt] = useState<string | null>(null);
  const [reviewAppts, setReviewAppts] = useState<ReviewAppt[]>([]);
  const [loading, setLoading] = useState(true);
  const [signalling, setSignalling] = useState<ProceedSignal | null>(null);
  const [signalError, setSignalError] = useState('');

  async function load() {
    if (!saId) return;
    const [{ data: caseData }, { data: fna }, { data: appts }] = await Promise.all([
      supabase.from('client_case_status').select('*').eq('sa_id_number', saId).single(),
      supabase.from('fna_records').select('id').eq('client_sa_id', saId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('appointments').select('slot_start, status')
        .eq('client_sa_id', saId).eq('flow_type', 'anniversary_review')
        .in('status', ['CONFIRMED', 'COMPLETED']).order('slot_start', { ascending: true }),
    ]);
    setStatus(caseData as CaseStatus || null);
    setReviewAppts((appts as ReviewAppt[]) || []);

    if (fna) {
      const { data: disc } = await supabase
        .from('underwriting_disclosures')
        .select('client_confirmed, client_confirmed_at')
        .eq('fna_id', fna.id)
        .maybeSingle();
      if (disc?.client_confirmed) setDisclosureConfirmedAt(disc.client_confirmed_at as string);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saId, clientLoading]);

  function stageTimestamp(stage: typeof STAGES[number]): string | null {
    return stage.source === 'disclosure' ? disclosureConfirmedAt : (status?.[stage.key] as string | null);
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function reviewState(index: number): ReviewState {
    const appt = reviewAppts[index];
    if (appt?.status === 'COMPLETED') return { kind: 'completed', date: appt.slot_start };
    if (appt?.status === 'CONFIRMED') return { kind: 'booked', date: appt.slot_start };
    const policyActiveAt = status?.policy_active_at as string | null;
    if (!policyActiveAt) return { kind: 'not_yet' };
    const projected = new Date(policyActiveAt);
    projected.setDate(projected.getDate() + REVIEW_STAGES[index].daysAfterActive);
    return { kind: 'projected', date: projected.toISOString() };
  }

  // "Collecting yeses" — a small, explicit commitment at each checkpoint
  // instead of one big decision at the end. Whichever action is next-due
  // is shown as a single prompt; the adviser can log the same signal on
  // the client's behalf after a call, so this isn't the only path.
  function pendingAction(): { signal?: ProceedSignal; to?: string; title: string; body: string; cta: string } | null {
    if (!status) return null;
    // Record of Advice — once the adviser has finalised it, the client signs it.
    // Independent of the other checkpoints.
    if (status.roa_generated_at && !status.roa_acknowledged_at) {
      return {
        to: '/roa', title: 'Sign your advice engagement record',
        body: 'Your adviser has finalised the platform’s engagement record. Please read it and sign. Your adviser’s formal Record of Advice remains the binding advice document.',
        cta: 'Review & sign',
      };
    }
    // Priorities gate — first thing after the FNA is complete. Client ranks
    // their gap pillars (top 3 / bottom 3) before the quote request appears.
    if (status.current_stage === 'FNA_COMPLETE' && !status.priorities_set_at && !status.proceed_to_quotes_at) {
      return {
        to: '/priorities', title: 'Set your priorities',
        body: "You've seen your financial gaps. Before your adviser requests quotes, tell them which needs to close first — and which can wait.",
        cta: 'Choose my priorities',
      };
    }
    if (status.current_stage === 'FNA_COMPLETE' && status.priorities_set_at && disclosureConfirmedAt && !status.proceed_to_quotes_at) {
      return {
        signal: 'proceed_to_quotes', title: 'Ready to get your quotes?',
        body: 'Your needs analysis, priorities and disclosures are all done. Say the word and your adviser will request quotes from insurers on your behalf.',
        cta: 'Yes, get my quotes',
      };
    }
    if (status.quotes_received_at && !status.recommendation_presented_at && !status.quotes_confirmed_at) {
      return {
        signal: 'quotes_confirmed', title: 'Reviewed your quotes?',
        body: 'Your quotes are in. Confirm you’ve had a look, and your adviser will book a time to walk through the recommendation with you.',
        cta: 'Yes, I’ve reviewed them',
      };
    }
    if (status.current_stage === 'RECOMMENDATION_PRESENTED' && !status.solution_selected_at) {
      return {
        signal: 'solution_selected', title: 'Ready to proceed with this plan?',
        body: 'Your adviser has presented a recommendation. Confirming here starts the process of getting your cover in place — disclosures will follow within 24 hours.',
        cta: 'Yes, proceed with this plan',
      };
    }
    return null;
  }

  async function sendSignal(signal: ProceedSignal) {
    setSignalling(signal); setSignalError('');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setSignalError('Session expired'); setSignalling(null); return; }
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/client-proceed-signal`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({ signal }),
      },
    );
    const json = await res.json();
    if (!res.ok) { setSignalError(json.error ?? 'Something went wrong'); setSignalling(null); return; }
    setSignalling(null);
    await load();
  }

  if (loading) {
    return (
      <div className="px-4 pt-6 max-w-lg mx-auto space-y-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-[#1A2E26]">My Journey</h1>
        <p className="text-[#4A6B5E] text-sm mt-1">Every step of your financial planning process, tracked in real time.</p>
      </div>

      {pendingAction() && (() => {
        const action = pendingAction()!;
        return (
          <div className="mb-6 bg-[#1A2E26] rounded-2xl p-4">
            <div className="text-white font-semibold text-sm">{action.title}</div>
            <div className="text-gray-300 text-xs mt-1.5 leading-relaxed">{action.body}</div>
            {signalError && <div className="text-red-300 text-xs mt-2">{signalError}</div>}
            <button
              onClick={() => action.to ? navigate(action.to) : sendSignal(action.signal!)}
              disabled={!action.to && signalling === action.signal}
              className="mt-3 w-full bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-semibold rounded-xl py-2.5 transition-colors"
            >
              {!action.to && signalling === action.signal ? 'Confirming…' : action.cta}
            </button>
          </div>
        );
      })()}

      <div className="relative">
        {/* Vertical line */}
        <div className="absolute left-5 top-5 bottom-5 w-0.5 bg-gray-100" />

        <div className="space-y-3">
          {STAGES.map((stage, i) => {
            const timestamp = stageTimestamp(stage);
            const isDone    = Boolean(timestamp);
            const isSkipped = stage.key === 'medicals_requested_at' && !isDone &&
              Boolean(status?.['case_submitted_at']);

            // Find the current active stage
            const firstPendingIdx = STAGES.findIndex(s => !Boolean(stageTimestamp(s)));
            const isCurrent = i === firstPendingIdx && !isSkipped;

            return (
              <div key={stage.key} className={`flex gap-4 items-start transition-opacity ${isSkipped ? 'opacity-30' : ''}`}>
                {/* Icon */}
                <div className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-base transition-all ${
                  isDone    ? 'bg-[#059669] shadow-lg shadow-green-100' :
                  isCurrent ? 'bg-[#1A2E26] ring-2 ring-[#059669] ring-offset-2 ring-offset-[#F8FAF9]' :
                              'bg-gray-100'
                }`}>
                  {isDone ? '✓' : <span className={isCurrent ? 'pulse-soft' : ''}>{stage.icon}</span>}
                </div>

                {/* Content */}
                <div className={`flex-1 pb-4 ${i < STAGES.length - 1 ? '' : ''}`}>
                  <div className={`font-semibold text-sm ${
                    isDone    ? 'text-[#059669]' :
                    isCurrent ? 'text-[#1A2E26]' :
                                'text-[#4A6B5E]'
                  }`}>
                    {stage.label}
                  </div>

                  {isDone && (
                    <div className="text-[#4A6B5E] text-xs mt-0.5">{formatDate(timestamp!)}</div>
                  )}

                  {isCurrent && (
                    <div className="mt-1.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-3 py-2">
                      <div className="text-[10px] font-bold text-[#059669] uppercase tracking-wider pulse-soft">In Progress</div>
                      <div className="text-[#065F46] text-xs mt-0.5">{stage.desc}</div>
                    </div>
                  )}

                  {!isDone && !isCurrent && !isSkipped && (
                    <div className="text-[#4A6B5E] text-xs mt-0.5">Pending</div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Ongoing review checkpoints — only once the policy is actually active */}
          {Boolean(status?.policy_active_at) && REVIEW_STAGES.map((stage, i) => {
            const rs = reviewState(i);
            const isCompleted = rs.kind === 'completed';
            const isBooked    = rs.kind === 'booked';
            return (
              <div key={stage.label} className="flex gap-4 items-start">
                <div className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-base transition-all ${
                  isCompleted ? 'bg-[#059669] shadow-lg shadow-green-100' :
                  isBooked    ? 'bg-[#1A2E26] ring-2 ring-[#059669] ring-offset-2 ring-offset-[#F8FAF9]' :
                                'bg-gray-100'
                }`}>
                  {isCompleted ? '✓' : <span className={isBooked ? 'pulse-soft' : ''}>{stage.icon}</span>}
                </div>
                <div className="flex-1 pb-4">
                  <div className={`font-semibold text-sm ${
                    isCompleted ? 'text-[#059669]' : isBooked ? 'text-[#1A2E26]' : 'text-[#4A6B5E]'
                  }`}>
                    {stage.label}
                  </div>

                  {isCompleted && (
                    <div className="text-[#4A6B5E] text-xs mt-0.5">{formatDate(rs.date)}</div>
                  )}

                  {isBooked && (
                    <div className="mt-1.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-3 py-2">
                      <div className="text-[10px] font-bold text-[#059669] uppercase tracking-wider">Booked</div>
                      <div className="text-[#065F46] text-xs mt-0.5">{formatDate(rs.date)} — {stage.desc}</div>
                    </div>
                  )}

                  {rs.kind === 'projected' && (
                    <div className="text-[#4A6B5E] text-xs mt-0.5">Expected around {formatDate(rs.date)}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Underwriting notes */}
      {status?.underwriting_notes && (
        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <div className="text-amber-700 font-semibold text-sm mb-1">Underwriting Note</div>
          <div className="text-amber-600 text-xs">{status.underwriting_notes as string}</div>
        </div>
      )}
    </div>
  );
}
