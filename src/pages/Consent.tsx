import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const CONSENT_SCRIPTS: Record<string, { label: string; full_text: string }> = {
  POPIA_CONSENT: {
    label: 'POPIA Consent',
    full_text: 'I, the undersigned, hereby consent to Partridg3 Financial Services collecting, processing, storing, and using my personal information for the purpose of providing financial planning services, in accordance with the Protection of Personal Information Act, 4 of 2013 (POPIA). I understand that my information will be kept confidential and will not be shared with third parties without my further consent, except as required by law.',
  },
  ASTUTE: {
    label: 'Astute Data Submission',
    full_text: 'I consent to my personal and policy information being submitted to Astute, a regulatory data platform, for the purpose of compliance reporting and policy management as required by the Financial Sector Conduct Authority (FSCA). I understand this submission is required for regulatory purposes and does not constitute a change to my policy or financial adviser.',
  },
  NEEDS_ANALYSIS: {
    label: 'Financial Needs Analysis',
    full_text: 'I consent to Partridg3 Financial Services conducting a Financial Needs Analysis (FNA) on my behalf. I understand that the FNA is a process used to assess my current financial position, identify gaps in my financial plan, and recommend appropriate financial products. I acknowledge that the FNA does not constitute advice until a formal Record of Advice has been issued.',
  },
  RECORD_OF_ADVICE: {
    label: 'Record of Advice',
    full_text: 'I acknowledge receipt of a Record of Advice (ROA) from Partridg3 Financial Services, issued in compliance with the Financial Advisory and Intermediary Services Act (FAIS), 37 of 2002. I confirm that I have read and understood the advice contained therein and that I have had the opportunity to ask questions and raise concerns before making a decision.',
  },
  DATA_SHARING: {
    label: 'Product Provider Data Sharing',
    full_text: 'I consent to Partridg3 Financial Services sharing my personal and financial information with approved product providers (including but not limited to life insurers, investment managers, and health administrators) for the purpose of obtaining quotations, submitting applications, and administering my financial products. I understand that each product provider is bound by their own POPIA obligations.',
  },
  MARKETING: {
    label: 'Marketing Communications',
    full_text: 'I consent to receiving marketing communications from Partridg3 Financial Services, including newsletters, product updates, financial education content, and event invitations, via email, SMS, and WhatsApp. I understand that I may withdraw this consent at any time by contacting Partridg3 directly, and that withdrawal of marketing consent does not affect the servicing of my existing policies.',
  },
};

type ConsentRequest = {
  id: string;
  sa_id_number: string;
  adviser_name?: string;
  permissions: string[];
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  message?: string;
  response_note?: string;
  responded_at?: string;
  created_at: string;
};

type AuditRow = {
  id: string;
  action: string;
  actor_role: string;
  created_at: string;
};

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  PENDING:  { label: 'Action Required', color: '#D97706', bg: '#D9770618' },
  ACCEPTED: { label: 'Accepted',        color: '#059669', bg: '#05966918' },
  DECLINED: { label: 'Declined',        color: '#DC2626', bg: '#DC262618' },
  EXPIRED:  { label: 'Expired',         color: '#6B7280', bg: '#6B728018' },
};

function fmt(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-ZA', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function Consent() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [pending, setPending]   = useState<ConsentRequest[]>([]);
  const [history, setHistory]   = useState<ConsentRequest[]>([]);
  const [auditMap, setAuditMap] = useState<Record<string, AuditRow[]>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeReqId, setActiveReqId] = useState<string | null>(null);
  const [note, setNote]         = useState('');
  const [responding, setResponding] = useState<string | null>(null);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    if (clientLoading) return;
    load();
  }, [clientLoading, saId]);

  async function load() {
    setLoading(true);

    if (!saId) {
      setPending([]);
      setHistory([]);
      setLoading(false);
      return;
    }

    const { data } = await supabase
      .from('consent_requests')
      .select('*')
      .eq('sa_id_number', saId)
      .order('created_at', { ascending: false });

    const all = (data as ConsentRequest[]) || [];
    const pend = all.filter(r => r.status === 'PENDING');
    const hist = all.filter(r => r.status !== 'PENDING');
    setPending(pend);
    setHistory(hist);

    // Log VIEWED for unseen pending requests
    if (pend.length > 0 && user) {
      await Promise.all(
        pend.map(r =>
          supabase.from('consent_audit_log').insert({
            consent_request_id: r.id,
            sa_id_number:       r.sa_id_number,
            action:             'VIEWED',
            actor_role:         'CLIENT',
            actor_id:           user.id,
            metadata:           {},
          }).then(() => {})   // swallow duplicate errors gracefully
        )
      );
    }

    setLoading(false);
  }

  async function loadAudit(requestId: string) {
    if (auditMap[requestId]) {
      setExpandedId(expandedId === requestId ? null : requestId);
      return;
    }
    const { data } = await supabase
      .from('consent_audit_log')
      .select('id,action,actor_role,created_at')
      .eq('consent_request_id', requestId)
      .order('created_at', { ascending: true });
    setAuditMap(prev => ({ ...prev, [requestId]: (data as AuditRow[]) || [] }));
    setExpandedId(requestId);
  }

  async function respond(req: ConsentRequest, action: 'ACCEPTED' | 'DECLINED') {
    if (!saId || saId !== req.sa_id_number) return;
    setResponding(req.id);

    await supabase.from('consent_requests').update({
      status:        action,
      responded_at:  new Date().toISOString(),
      response_note: note.trim() || null,
      updated_at:    new Date().toISOString(),
    }).eq('id', req.id).eq('sa_id_number', saId);

    if (user) {
      await supabase.from('consent_audit_log').insert({
        consent_request_id: req.id,
        sa_id_number:       req.sa_id_number,
        action,
        actor_role:         'CLIENT',
        actor_id:           user.id,
        metadata:           { note: note.trim() || null },
      });
    }

    setResponding(null);
    setActiveReqId(null);
    setNote('');
    load();
  }

  return (
    <div className="px-4 pt-6 pb-8 max-w-lg mx-auto">
      <div className="mb-6">
        <h1 className="text-[#1A2E26] text-xl font-bold">Consent & Authorisation</h1>
        <p className="text-gray-400 text-xs mt-0.5">
          Requests from your adviser that require your response
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* ── Pending requests ── */}
          {pending.length > 0 && (
            <div className="mb-6">
              <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">
                Action Required ({pending.length})
              </div>
              <div className="space-y-4">
                {pending.map(req => {
                  const isActive = activeReqId === req.id;
                  return (
                    <div key={req.id} className="rounded-2xl border border-[#D97706]/30 overflow-hidden shadow-sm"
                      style={{ background: '#FFFDF7' }}>
                      {/* Alert banner */}
                      <div className="px-4 py-2.5 flex items-center gap-2"
                        style={{ background: '#D9770610', borderBottom: '1px solid #D9770620' }}>
                        <div className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse" />
                        <span className="text-[#D97706] text-[10px] font-bold uppercase tracking-wide">
                          Consent Request — Action Required
                        </span>
                      </div>

                      <div className="p-4">
                        {/* From + date */}
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <div className="text-[#1A2E26] font-bold text-sm">
                              From: {req.adviser_name || 'Your Adviser'}
                            </div>
                            <div className="text-gray-400 text-[10px] mt-0.5">{fmt(req.created_at)}</div>
                          </div>
                        </div>

                        {/* Adviser note */}
                        {req.message && (
                          <div className="bg-gray-50 rounded-xl px-3 py-2 mb-4 text-[10px] text-gray-500 italic border border-gray-100">
                            "{req.message}"
                          </div>
                        )}

                        {/* Consent items */}
                        <div className="space-y-3 mb-4">
                          {req.permissions.map(key => {
                            const script = CONSENT_SCRIPTS[key];
                            if (!script) return null;
                            return (
                              <div key={key} className="rounded-xl border border-gray-100 overflow-hidden">
                                <div className="px-3 py-2 bg-[#059669]/5 border-b border-gray-100">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                                    <span className="text-[#1A2E26] text-xs font-bold">{script.label}</span>
                                  </div>
                                </div>
                                <div className="px-3 py-3 bg-white">
                                  <p className="text-gray-500 text-[10px] leading-relaxed">{script.full_text}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Response section */}
                        {isActive ? (
                          <div className="space-y-3">
                            <textarea
                              rows={2}
                              placeholder="Optional note (e.g. I accept subject to review of my documents)"
                              value={note}
                              onChange={e => setNote(e.target.value)}
                              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[11px] text-[#1A2E26] placeholder-gray-300 outline-none focus:border-[#059669] resize-none"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                onClick={() => respond(req, 'DECLINED')}
                                disabled={responding === req.id}
                                className="py-3 rounded-xl text-sm font-bold border border-[#DC2626]/30 text-[#DC2626] bg-[#DC2626]/5 hover:bg-[#DC2626]/10 transition-colors disabled:opacity-40"
                              >
                                {responding === req.id ? '…' : 'Decline'}
                              </button>
                              <button
                                onClick={() => respond(req, 'ACCEPTED')}
                                disabled={responding === req.id}
                                className="py-3 rounded-xl text-sm font-bold bg-[#059669] text-white hover:bg-[#047857] transition-colors disabled:opacity-40"
                              >
                                {responding === req.id ? 'Saving…' : 'Accept All'}
                              </button>
                            </div>
                            <button
                              onClick={() => { setActiveReqId(null); setNote(''); }}
                              className="w-full text-center text-gray-400 text-xs py-1"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setActiveReqId(req.id)}
                            className="w-full py-3 rounded-xl text-sm font-bold bg-[#1A2E26] text-white hover:bg-[#0F1E19] transition-colors"
                          >
                            Review &amp; Respond
                          </button>
                        )}
                      </div>

                      {/* Audit trail */}
                      <button
                        onClick={() => loadAudit(req.id)}
                        className="w-full border-t border-gray-100 px-4 py-2 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
                      >
                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Audit Trail</span>
                        <span className="text-gray-400 text-xs">{expandedId === req.id ? '▲' : '▼'}</span>
                      </button>
                      {expandedId === req.id && (
                        <div className="bg-gray-50 px-4 py-3 space-y-2">
                          {(auditMap[req.id] || []).map(a => (
                            <div key={a.id} className="flex items-start gap-3">
                              <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 bg-gray-300" />
                              <div>
                                <span className="text-[#1A2E26] text-[10px] font-semibold">{a.action}</span>
                                <span className="text-gray-400 text-[9px] ml-2">by {a.actor_role}</span>
                                <div className="text-gray-400 text-[9px]">{fmt(a.created_at)}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── No pending ── */}
          {pending.length === 0 && history.length === 0 && (
            <div className="text-center py-16">
              <div className="text-5xl mb-4">🔐</div>
              <div className="text-[#1A2E26] font-semibold text-sm mb-1">No consent requests</div>
              <div className="text-gray-400 text-xs">Your adviser will send requests here when your consent is needed.</div>
            </div>
          )}

          {/* ── History ── */}
          {history.length > 0 && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">History</div>
              <div className="space-y-3">
                {history.map(req => {
                  const sm = STATUS_META[req.status] || STATUS_META.ACCEPTED;
                  return (
                    <div key={req.id} className="rounded-2xl border border-gray-100 overflow-hidden bg-white">
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="text-[#1A2E26] font-semibold text-sm">
                              {req.adviser_name || 'Your Adviser'}
                            </div>
                            <div className="text-gray-400 text-[10px]">{fmt(req.created_at)}</div>
                          </div>
                          <span className="text-[9px] font-bold px-2 py-1 rounded-full flex-shrink-0"
                            style={{ color: sm.color, background: sm.bg }}>
                            {sm.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 mb-2">
                          {req.permissions.map(p => (
                            <span key={p} className="text-[8px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                              {CONSENT_SCRIPTS[p]?.label || p}
                            </span>
                          ))}
                        </div>
                        {req.response_note && (
                          <div className="text-[10px] text-gray-500 italic">Your note: "{req.response_note}"</div>
                        )}
                        {req.responded_at && (
                          <div className="text-gray-300 text-[9px] mt-1">Responded {fmt(req.responded_at)}</div>
                        )}
                      </div>
                      <button
                        onClick={() => loadAudit(req.id)}
                        className="w-full border-t border-gray-100 px-4 py-2 flex items-center justify-between hover:bg-gray-50 transition-colors"
                      >
                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Audit Trail</span>
                        <span className="text-gray-400 text-xs">{expandedId === req.id ? '▲' : '▼'}</span>
                      </button>
                      {expandedId === req.id && (
                        <div className="bg-gray-50 px-4 py-3 space-y-2">
                          {(auditMap[req.id] || []).map(a => (
                            <div key={a.id} className="flex items-start gap-3">
                              <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 bg-gray-300" />
                              <div>
                                <span className="text-[#1A2E26] text-[10px] font-semibold">{a.action}</span>
                                <span className="text-gray-400 text-[9px] ml-2">by {a.actor_role}</span>
                                <div className="text-gray-400 text-[9px]">{fmt(a.created_at)}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
