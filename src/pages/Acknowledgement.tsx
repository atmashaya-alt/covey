import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import SignaturePad from '../components/SignaturePad';

// ─── Dimension types per pillar (mirrors adviser PostQuote.tsx) ────────────

const ACK_TYPE_LABEL: Record<string, string> = {
  ALWAYS:       'Must acknowledge',
  IF_DIFFERENT: 'If changed',
  STANDARD:     'Standard',
};

const PILLAR_DIMS: Record<string, { key: string; label: string; type: 'ALWAYS' | 'IF_DIFFERENT' | 'STANDARD' }[]> = {
  life_cover: [
    { key: 'benefit',         label: 'Benefit Amount',             type: 'ALWAYS' },
    { key: 'premium',         label: 'Monthly Premium',            type: 'ALWAYS' },
    { key: 'waiting_period',  label: 'Waiting Period',             type: 'ALWAYS' },
    { key: 'claims_criteria', label: 'Claims Criteria',            type: 'ALWAYS' },
    { key: 'exclusions',      label: 'Key Exclusions',             type: 'ALWAYS' },
    { key: 'loading',         label: 'Premium Loading',            type: 'IF_DIFFERENT' },
    { key: 'escalation',      label: 'Premium Escalation',         type: 'STANDARD' },
  ],
  dread_disease: [
    { key: 'benefit',         label: 'Benefit Amount',             type: 'ALWAYS' },
    { key: 'premium',         label: 'Monthly Premium',            type: 'ALWAYS' },
    { key: 'waiting_period',  label: 'Waiting Period',             type: 'ALWAYS' },
    { key: 'severity_scale',  label: 'Severity Staging',           type: 'ALWAYS' },
    { key: 'claims_criteria', label: 'Claims Criteria',            type: 'ALWAYS' },
    { key: 'exclusions',      label: 'Key Exclusions',             type: 'ALWAYS' },
    { key: 'loading',         label: 'Premium Loading',            type: 'IF_DIFFERENT' },
  ],
  capital_disability: [
    { key: 'benefit',          label: 'Benefit Amount',            type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Premium',           type: 'ALWAYS' },
    { key: 'waiting_period',   label: 'Waiting Period',            type: 'ALWAYS' },
    { key: 'impairment_scale', label: 'Functional Impairment',     type: 'ALWAYS' },
    { key: 'claims_criteria',  label: 'Claims Criteria',           type: 'ALWAYS' },
    { key: 'exclusions',       label: 'Key Exclusions',            type: 'ALWAYS' },
    { key: 'loading',          label: 'Premium Loading',           type: 'IF_DIFFERENT' },
  ],
  income_protection: [
    { key: 'benefit',          label: 'Monthly Benefit',           type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Premium',           type: 'ALWAYS' },
    { key: 'waiting_period',   label: 'Deferral Period',           type: 'ALWAYS' },
    { key: 'occupation_def',   label: 'Occupational Definition',   type: 'ALWAYS' },
    { key: 'claims_criteria',  label: 'Claims Criteria',           type: 'ALWAYS' },
    { key: 'benefit_period',   label: 'Benefit Period',            type: 'ALWAYS' },
    { key: 'two_policy_rule',  label: 'Two-Policy Rule',           type: 'ALWAYS' },
    { key: 'exclusions',       label: 'Key Exclusions',            type: 'ALWAYS' },
    { key: 'loading',          label: 'Premium Loading',           type: 'IF_DIFFERENT' },
  ],
  funeral: [
    { key: 'benefit',          label: 'Main Member Benefit',       type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Premium',           type: 'ALWAYS' },
    { key: 'waiting_period',   label: 'Waiting Period',            type: 'ALWAYS' },
    { key: 'exclusions',       label: 'Key Exclusions',            type: 'ALWAYS' },
    { key: 'loading',          label: 'Premium Loading',           type: 'IF_DIFFERENT' },
  ],
  education: [
    { key: 'target',           label: 'Education Target',          type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Contribution',      type: 'ALWAYS' },
    { key: 'claims_criteria',  label: 'Payout Conditions',         type: 'ALWAYS' },
    { key: 'exclusions',       label: 'Key Restrictions',          type: 'ALWAYS' },
  ],
  retirement: [
    { key: 'target',           label: 'Retirement Target',         type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Contribution',      type: 'ALWAYS' },
    { key: 'fund_type',        label: 'Fund Type',                 type: 'ALWAYS' },
    { key: 'exclusions',       label: 'Access Restrictions',       type: 'ALWAYS' },
  ],
  emergency_fund: [
    { key: 'target',           label: 'Emergency Fund Target',     type: 'ALWAYS' },
    { key: 'premium',          label: 'Monthly Contribution',      type: 'ALWAYS' },
    { key: 'fund_type',        label: 'Vehicle',                   type: 'ALWAYS' },
  ],
};

const PILLAR_LABELS: Record<string, string> = {
  life_cover: 'Life Cover', dread_disease: 'Dread Disease', capital_disability: 'Capital Disability',
  income_protection: 'Income Protection', funeral: 'Funeral Cover', education: 'Education',
  retirement: 'Retirement', emergency_fund: 'Emergency Fund',
};

// ─── Types ─────────────────────────────────────────────────────────────────

interface PolicyOption {
  label: string;
  provider: string;
  product: string;
  premium: string;
  cover: string;
  dims: Record<string, string>;
}

interface Comparison {
  id: string;
  pillar: string;
  options: PolicyOption[];
  chosen_option_label: string;
}

interface DimState {
  response: 'YES' | 'NO' | null;
  attempt: number;
  reexplanation: string;
  escalated: boolean;
  showReexplanation: boolean;
}

type Phase = 'loading' | 'ack' | 'review' | 'signing' | 'done' | 'already_complete';

// ─── Crypto helper ─────────────────────────────────────────────────────────

async function sha256(data: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ─── Session ID ────────────────────────────────────────────────────────────

function getSessionId(): string {
  const key = 'partridg3_ack_session';
  let id = sessionStorage.getItem(key);
  if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(key, id); }
  return id;
}

export default function Acknowledgement() {
  const { fnaId } = useParams<{ fnaId: string }>();

  const [phase,        setPhase]        = useState<Phase>('loading');
  const [comparisons,  setComparisons]  = useState<Comparison[]>([]);
  const [clientName,   setClientName]   = useState('');
  const [signoffId,    setSignoffId]    = useState<string | null>(null);
  const [dimStates,    setDimStates]    = useState<Record<string, Record<string, DimState>>>({});
  const [showSig,      setShowSig]      = useState(false);
  const [submitting,   setSubmitting]   = useState(false);
  const [error,        setError]        = useState<string | null>(null);

  // Track scroll position per pillar for progress reading
  const sessionId = useRef(getSessionId());

  useEffect(() => {
    if (!fnaId) return;
    load();
  }, [fnaId]);

  async function load() {
    const [fnaRes, cmpRes, signoffRes, userRes] = await Promise.all([
      supabase.from('fna_records').select('client_name,client_sa_id').eq('id', fnaId).single(),
      supabase.from('fna_policy_comparisons').select('id,pillar,options,chosen_option_label').eq('fna_id', fnaId).eq('locked', true),
      supabase.from('fna_comparison_signoffs').select('id,ack_complete,client_signed_at').eq('fna_id', fnaId).maybeSingle(),
      supabase.auth.getUser(),
    ]);

    if (fnaRes.data) setClientName((fnaRes.data as { client_name: string }).client_name);

    // If already signed
    const signoff = signoffRes.data as { id: string; ack_complete: boolean; client_signed_at: string | null } | null;
    if (signoff?.client_signed_at) {
      setPhase('already_complete');
      return;
    }

    if (signoff) setSignoffId(signoff.id);

    const cmps = (cmpRes.data || []) as Comparison[];
    setComparisons(cmps);

    // Build initial dim states
    const initial: Record<string, Record<string, DimState>> = {};
    for (const cmp of cmps) {
      const dims = PILLAR_DIMS[cmp.pillar] || [];
      initial[cmp.pillar] = {};
      for (const d of dims) {
        initial[cmp.pillar][d.key] = { response: null, attempt: 1, reexplanation: '', escalated: false, showReexplanation: false };
      }
    }
    setDimStates(initial);
    setPhase('ack');

    void userRes; // used for RLS — Supabase handles via session cookie
  }

  function setDimField<K extends keyof DimState>(pillar: string, dimKey: string, field: K, val: DimState[K]) {
    setDimStates(prev => ({
      ...prev,
      [pillar]: {
        ...prev[pillar],
        [dimKey]: { ...prev[pillar][dimKey], [field]: val },
      },
    }));
  }

  async function respondToDim(pillar: string, dimKey: string, response: 'YES' | 'NO', cmp: Comparison) {
    const dim     = (PILLAR_DIMS[pillar] || []).find(d => d.key === dimKey)!;
    const state   = dimStates[pillar]?.[dimKey];
    const chosen  = cmp.options.find(o => o.label === cmp.chosen_option_label);
    const detail  = chosen?.dims?.[dimKey] || '';

    const attempt = state?.attempt ?? 1;

    // Insert acknowledgement record (append-only)
    await supabase.from('fna_acknowledgements').insert({
      comparison_id:        cmp.id,
      fna_id:               fnaId,
      dimension_key:        dimKey,
      dimension_label:      dim.label,
      policy_detail:        detail,
      acknowledgement_type: dim.type,
      client_response:      response,
      attempt_number:       attempt,
      adviser_reexplanation: state?.reexplanation || null,
      escalated_to_supervisor: attempt > 1 && response === 'NO',
      client_session_id:    sessionId.current,
    });

    if (response === 'NO' && attempt === 1) {
      // Show re-explanation request
      setDimField(pillar, dimKey, 'showReexplanation', true);
    } else if (response === 'NO' && attempt > 1) {
      // Two NOs — escalate
      setDimField(pillar, dimKey, 'response', 'NO');
      setDimField(pillar, dimKey, 'escalated', true);
      setDimField(pillar, dimKey, 'showReexplanation', false);
    } else {
      setDimField(pillar, dimKey, 'response', 'YES');
      setDimField(pillar, dimKey, 'showReexplanation', false);
    }
  }

  async function submitSecondNo(pillar: string, dimKey: string, cmp: Comparison) {
    await respondToDim(pillar, dimKey, 'NO', cmp);
    setDimField(pillar, dimKey, 'attempt', 2);
  }

  async function retryAfterReexplanation(pillar: string, dimKey: string, response: 'YES' | 'NO', cmp: Comparison) {
    setDimField(pillar, dimKey, 'attempt', 2);
    setDimField(pillar, dimKey, 'showReexplanation', false);
    await respondToDim(pillar, dimKey, response, cmp);
  }

  function isAllAcknowledged(): boolean {
    return comparisons.every(cmp => {
      const dims = PILLAR_DIMS[cmp.pillar] || [];
      return dims.every(d => {
        const s = dimStates[cmp.pillar]?.[d.key];
        return s?.response !== null || s?.escalated;
      });
    });
  }

  function hasPendingItems(): string[] {
    const items: string[] = [];
    for (const cmp of comparisons) {
      const dims = PILLAR_DIMS[cmp.pillar] || [];
      for (const d of dims) {
        const s = dimStates[cmp.pillar]?.[d.key];
        if (s?.escalated) {
          items.push(`${PILLAR_LABELS[cmp.pillar]} — ${d.label} (requires adviser follow-up)`);
        }
      }
    }
    return items;
  }

  async function onClientSign(sigDataUrl: string) {
    setSubmitting(true);
    setShowSig(false);
    setError(null);

    try {
      // Build document hash from comparison data
      const hashInput = JSON.stringify({ fnaId, comparisons, signed_at: new Date().toISOString() });
      const docHash   = await sha256(hashInput);

      const pending = hasPendingItems();

      if (signoffId) {
        // Update existing signoff
        await supabase.from('fna_comparison_signoffs').update({
          ack_complete:      true,
          pending_items:     pending.length > 0 ? pending : null,
          client_declaration: `I, ${clientName}, confirm I have reviewed each item in this comparison and provided my response. I understand my right to ask questions and have received all explanations requested. Signed electronically under ECT Act No. 25 of 2002.`,
          client_sig_data:   sigDataUrl,
          client_signed_at:  new Date().toISOString(),
          client_session_id: sessionId.current,
          document_hash:     docHash,
        }).eq('id', signoffId);
      } else {
        // Create signoff
        await supabase.from('fna_comparison_signoffs').insert({
          fna_id:            fnaId,
          ack_complete:      true,
          pending_items:     pending.length > 0 ? pending : null,
          client_declaration: `I, ${clientName}, confirm I have reviewed each item in this comparison and provided my response. I understand my right to ask questions and have received all explanations requested. Signed electronically under ECT Act No. 25 of 2002.`,
          client_sig_data:   sigDataUrl,
          client_signed_at:  new Date().toISOString(),
          client_session_id: sessionId.current,
          document_hash:     docHash,
        });
      }

      setPhase('done');
    } catch (e) {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  if (phase === 'loading') {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', border: '2px solid #059669', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (phase === 'already_complete') {
    return (
      <div style={{ minHeight: '100dvh', padding: '48px 24px', maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>✅</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#1A2E26', marginBottom: 8 }}>Already signed</div>
        <div style={{ fontSize: 14, color: '#6B7280', lineHeight: 1.6 }}>
          You have already reviewed and signed this comparison. Your adviser has been notified.
        </div>
      </div>
    );
  }

  if (phase === 'done') {
    const pending = hasPendingItems();
    return (
      <div style={{ minHeight: '100dvh', padding: '48px 24px', maxWidth: 480, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>🤝</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#1A2E26', marginBottom: 8 }}>Thank you, {clientName.split(' ')[0]}.</div>
          <div style={{ fontSize: 15, color: '#6B7280', lineHeight: 1.65, maxWidth: 360, margin: '0 auto' }}>
            Your acknowledgement has been recorded. Your adviser will countersign and you will receive a copy for your records.
          </div>
        </div>
        {pending.length > 0 && (
          <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: 12, padding: 16, marginBottom: 24 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#92400E', marginBottom: 8 }}>Items for adviser follow-up</div>
            {pending.map((item, i) => (
              <div key={i} style={{ fontSize: 13, color: '#78350F', marginBottom: 4, display: 'flex', gap: 8 }}>
                <span>•</span><span>{item}</span>
              </div>
            ))}
            <div style={{ fontSize: 11, color: '#92400E', marginTop: 8 }}>Your adviser will contact you about these before any policy is placed.</div>
          </div>
        )}
        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#14532D', marginBottom: 4 }}>What happens next</div>
          <div style={{ fontSize: 13, color: '#166534', lineHeight: 1.6 }}>
            Your adviser will review your responses, countersign, and proceed with placing your recommended policies. You will be notified at each step.
          </div>
        </div>
      </div>
    );
  }

  const allDone  = isAllAcknowledged();

  return (
    <div style={{ minHeight: '100dvh', background: '#fff', paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ padding: '24px 20px 0', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
          FAIS · Record of Advice
        </div>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#1A2E26', lineHeight: 1.2, marginBottom: 6 }}>
          Policy Comparison Review
        </h1>
        <p style={{ fontSize: 13, color: '#6B7280', lineHeight: 1.65, marginBottom: 24 }}>
          Your adviser has prepared a comparison of the products recommended for you. Please review each item and confirm your understanding by tapping YES or NO. You may ask your adviser to re-explain anything before confirming.
        </p>
      </div>

      {/* Pillar sections */}
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 16px' }}>
        {comparisons.map(cmp => {
          const dims   = PILLAR_DIMS[cmp.pillar] || [];
          const chosen = cmp.options.find(o => o.label === cmp.chosen_option_label);

          return (
            <div key={cmp.pillar} style={{ marginBottom: 32 }}>
              {/* Pillar header */}
              <div style={{
                background: '#F8FAF9', borderRadius: '14px 14px 0 0',
                padding: '14px 16px', borderBottom: '1px solid #E5E7EB',
              }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#1A2E26' }}>
                  {PILLAR_LABELS[cmp.pillar] || cmp.pillar}
                </div>
                {chosen && (
                  <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
                    Recommended: {chosen.provider} — {chosen.product}
                  </div>
                )}
              </div>

              {/* Dimensions */}
              {dims.map((dim, dIdx) => {
                const state  = dimStates[cmp.pillar]?.[dim.key];
                const detail = chosen?.dims?.[dim.key] || '';
                if (!state) return null;

                const isResolved = state.response !== null || state.escalated;

                return (
                  <div key={dim.key} style={{
                    border: '1px solid #E5E7EB',
                    borderTop: dIdx === 0 ? 'none' : '1px solid #F3F4F6',
                    borderRadius: dIdx === dims.length - 1 ? '0 0 14px 14px' : 0,
                    background: state.escalated ? '#FFF7ED' : state.response === 'YES' ? '#F0FDF4' : '#fff',
                    padding: '14px 16px',
                    transition: 'background 0.2s',
                  }}>
                    {/* Dim label + type */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#374151', flex: 1 }}>{dim.label}</div>
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 6, flexShrink: 0,
                        background: dim.type === 'ALWAYS' ? '#FEE2E2' : dim.type === 'IF_DIFFERENT' ? '#FEF3C7' : '#F3F4F6',
                        color:      dim.type === 'ALWAYS' ? '#991B1B' : dim.type === 'IF_DIFFERENT' ? '#92400E' : '#6B7280',
                      }}>
                        {ACK_TYPE_LABEL[dim.type]}
                      </span>
                    </div>

                    {/* Detail value */}
                    {detail && (
                      <div style={{
                        fontSize: 13, color: '#1F2937', fontWeight: 500,
                        background: '#F9FAFB', borderRadius: 8, padding: '8px 12px',
                        marginBottom: 10, lineHeight: 1.5,
                      }}>
                        {detail}
                      </div>
                    )}

                    {/* Response buttons or resolved state */}
                    {!isResolved && !state.showReexplanation && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <button
                          onClick={() => respondToDim(cmp.pillar, dim.key, 'NO', cmp)}
                          style={{
                            flex: 1, padding: '9px 0', borderRadius: 10, border: '1px solid #E5E7EB',
                            background: '#fff', fontSize: 13, fontWeight: 600, color: '#6B7280', cursor: 'pointer',
                          }}>
                          No — explain more
                        </button>
                        <button
                          onClick={() => respondToDim(cmp.pillar, dim.key, 'YES', cmp)}
                          style={{
                            flex: 2, padding: '9px 0', borderRadius: 10, border: 'none',
                            background: 'linear-gradient(135deg,#059669,#047857)',
                            fontSize: 13, fontWeight: 700, color: '#fff', cursor: 'pointer',
                          }}>
                          Yes — I understand
                        </button>
                      </div>
                    )}

                    {/* Re-explanation request (after first NO) */}
                    {state.showReexplanation && (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#92400E', marginBottom: 6 }}>
                          Your adviser will be asked to explain this further. What would you like them to clarify?
                        </div>
                        <textarea
                          rows={2}
                          placeholder="e.g. I don't understand the waiting period — can we discuss?"
                          value={state.reexplanation}
                          onChange={e => setDimField(cmp.pillar, dim.key, 'reexplanation', e.target.value)}
                          style={{
                            width: '100%', fontSize: 13, padding: '8px 10px', borderRadius: 8,
                            border: '1px solid #FED7AA', background: '#FFFBF5', resize: 'none',
                            outline: 'none', boxSizing: 'border-box', marginBottom: 8, color: '#1F2937',
                          }}
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            onClick={() => retryAfterReexplanation(cmp.pillar, dim.key, 'NO', cmp)}
                            style={{
                              flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid #FED7AA',
                              background: '#fff', fontSize: 13, fontWeight: 600, color: '#92400E', cursor: 'pointer',
                            }}>
                            Raise as concern
                          </button>
                          <button
                            onClick={() => retryAfterReexplanation(cmp.pillar, dim.key, 'YES', cmp)}
                            style={{
                              flex: 2, padding: '8px 0', borderRadius: 10, border: 'none',
                              background: 'linear-gradient(135deg,#059669,#047857)',
                              fontSize: 13, fontWeight: 700, color: '#fff', cursor: 'pointer',
                            }}>
                            Yes — I now understand
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Resolved: YES */}
                    {state.response === 'YES' && !state.showReexplanation && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <span style={{ fontSize: 16 }}>✅</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#065F46' }}>Understood and confirmed</span>
                      </div>
                    )}

                    {/* Resolved: escalated */}
                    {state.escalated && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginTop: 4 }}>
                        <span style={{ fontSize: 16 }}>⚠️</span>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#92400E' }}>Raised for adviser follow-up</div>
                          <div style={{ fontSize: 11, color: '#78350F', marginTop: 2 }}>Your adviser will address this before placing any policy.</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Bottom CTA */}
      {allDone && (
        <div style={{
          position: 'fixed', bottom: 0, left: 0, right: 0,
          background: '#fff', borderTop: '1px solid #E5E7EB',
          padding: '16px 20px', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))',
        }}>
          <div style={{ maxWidth: 560, margin: '0 auto' }}>
            <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 10, lineHeight: 1.5 }}>
              You have reviewed all items. Please sign to confirm your acknowledgements. This creates a legally binding record under FAIS BN 80/2003.
            </div>
            {error && (
              <div style={{ fontSize: 12, color: '#DC2626', marginBottom: 8, background: '#FEF2F2', borderRadius: 8, padding: '8px 12px' }}>
                {error}
              </div>
            )}
            <button
              onClick={() => setShowSig(true)}
              disabled={submitting}
              style={{
                width: '100%', padding: 15, borderRadius: 14, border: 'none',
                background: submitting ? '#E5E7EB' : 'linear-gradient(135deg,#059669,#047857)',
                fontSize: 15, fontWeight: 700,
                color: submitting ? '#9CA3AF' : '#fff',
                cursor: submitting ? 'not-allowed' : 'pointer',
                boxShadow: submitting ? 'none' : '0 4px 16px rgba(5,150,105,0.3)',
              }}>
              {submitting ? 'Recording…' : 'Sign & Submit Acknowledgements'}
            </button>
          </div>
        </div>
      )}

      {/* Signature pad */}
      {showSig && (
        <SignaturePad
          signerName={clientName}
          documentTitle="Policy Comparison Acknowledgement"
          documentType="ROA"
          onConfirm={onClientSign}
          onCancel={() => setShowSig(false)}
        />
      )}
    </div>
  );
}
