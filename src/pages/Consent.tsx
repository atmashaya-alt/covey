import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

// ─── Rebuilt 2026-08-26 ──────────────────────────────────────────────────────
// Previously assumed consent_requests held bundled POPIA-style permissions
// (permissions: string[], sa_id_number, message, response_note) — none of
// those columns exist on the live table. The real schema (client_sa_id,
// request_type default 'DEBICHECK', insurer, product_type, monthly_premium,
// expires_at) plus the one seeded example row make clear this table is for
// DebiCheck debit-order mandate authorization, not a generic consent bundle.
// Rebuilt around that real shape — see adviser-app/src/pages/AuthRequests.tsx
// for the matching adviser-side rebuild.

type MandateRequest = {
  id: string;
  client_sa_id: string;
  client_name: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  monthly_premium: number | null;
  insurer: string | null;
  product_type: string | null;
  notes: string | null;
  expires_at: string | null;
  created_at: string;
  responded_at: string | null;
};

type AuditRow = {
  id: string;
  action: string;
  performed_by_role: string;
  created_at: string;
};

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  PENDING:  { label: 'Action Required', color: '#D97706', bg: '#D9770618' },
  ACCEPTED: { label: 'Accepted',        color: '#059669', bg: '#05966918' },
  DECLINED: { label: 'Declined',        color: '#DC2626', bg: '#DC262618' },
  EXPIRED:  { label: 'Expired',         color: '#6B7280', bg: '#6B728018' },
};

function fmt(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-ZA', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function fmtRand(n: number | null) {
  if (n == null) return '—';
  return 'R ' + n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Consent() {
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [adviserName, setAdviserName] = useState<string | null>(null);
  const [pending, setPending]   = useState<MandateRequest[]>([]);
  const [history, setHistory]   = useState<MandateRequest[]>([]);
  const [auditMap, setAuditMap] = useState<Record<string, AuditRow[]>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeReqId, setActiveReqId] = useState<string | null>(null);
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

    const [reqRes, clientRes] = await Promise.all([
      supabase
        .from('consent_requests')
        .select('*')
        .eq('client_sa_id', saId)
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('adviser_name').eq('sa_id_number', saId).maybeSingle(),
    ]);

    setAdviserName((clientRes.data as { adviser_name?: string } | null)?.adviser_name ?? null);

    const all = (reqRes.data as MandateRequest[]) || [];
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
            action:             'VIEWED',
            performed_by:       user.email || saId || 'Client',
            performed_by_role:  'client',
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
      .select('id,action,performed_by_role,created_at')
      .eq('consent_request_id', requestId)
      .order('created_at', { ascending: true });
    setAuditMap(prev => ({ ...prev, [requestId]: (data as AuditRow[]) || [] }));
    setExpandedId(requestId);
  }

  async function respond(req: MandateRequest, action: 'ACCEPTED' | 'DECLINED') {
    if (!saId || saId !== req.client_sa_id) return;
    setResponding(req.id);

    await supabase.from('consent_requests').update({
      status:        action,
      responded_at:  new Date().toISOString(),
    }).eq('id', req.id).eq('client_sa_id', saId);

    if (user) {
      await supabase.from('consent_audit_log').insert({
        consent_request_id: req.id,
        action,
        performed_by:        user.email || saId,
        performed_by_role:   'client',
        metadata:            {},
      });
    }

    setResponding(null);
    setActiveReqId(null);
    load();
  }

  return (
    <div className="px-4 pt-6 pb-8 max-w-lg mx-auto">
      <div className="mb-6">
        <h1 className="text-[#1A2E26] text-xl font-bold">Debit Order Authorisation</h1>
        <p className="text-gray-400 text-xs mt-0.5">
          DebiCheck mandate requests from your adviser that require your response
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
                          Mandate Request — Action Required
                        </span>
                      </div>

                      <div className="p-4">
                        {/* From + date */}
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <div className="text-[#1A2E26] font-bold text-sm">
                              From: {adviserName || 'Your Adviser'}
                            </div>
                            <div className="text-gray-400 text-[10px] mt-0.5">{fmt(req.created_at)}</div>
                          </div>
                        </div>

                        {/* What's being authorised */}
                        <div className="rounded-xl border border-gray-100 overflow-hidden mb-3">
                          <div className="px-3 py-2 bg-[#059669]/5 border-b border-gray-100">
                            <span className="text-[#1A2E26] text-xs font-bold">Debit order mandate</span>
                          </div>
                          <div className="px-3 py-3 bg-white space-y-1.5">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-gray-400">Insurer</span>
                              <span className="text-[#1A2E26] font-semibold">{req.insurer || '—'}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-gray-400">Product</span>
                              <span className="text-[#1A2E26] font-semibold">{req.product_type || '—'}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-gray-400">Monthly premium</span>
                              <span className="text-[#1A2E26] font-semibold">{fmtRand(req.monthly_premium)}</span>
                            </div>
                            {req.expires_at && (
                              <div className="flex justify-between text-[11px]">
                                <span className="text-gray-400">Expires</span>
                                <span className="text-[#1A2E26] font-semibold">{fmt(req.expires_at)}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <p className="text-gray-500 text-[10px] leading-relaxed mb-3">
                          Accepting authorises {req.insurer || 'the insurer'} to collect {fmtRand(req.monthly_premium)} per month from your bank account via DebiCheck — a bank-authenticated debit order system. Your bank will send you its own confirmation before the first collection.
                        </p>

                        {/* Adviser note */}
                        {req.notes && (
                          <div className="bg-gray-50 rounded-xl px-3 py-2 mb-4 text-[10px] text-gray-500 italic border border-gray-100">
                            "{req.notes}"
                          </div>
                        )}

                        {/* Response section */}
                        {isActive ? (
                          <div className="space-y-3">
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
                                {responding === req.id ? 'Saving…' : 'Authorise'}
                              </button>
                            </div>
                            <button
                              onClick={() => setActiveReqId(null)}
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
                                <span className="text-gray-400 text-[9px] ml-2">by {a.performed_by_role}</span>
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
              <div className="text-5xl mb-4">🏦</div>
              <div className="text-[#1A2E26] font-semibold text-sm mb-1">No mandate requests</div>
              <div className="text-gray-400 text-xs">Your adviser will send requests here when a debit order mandate needs your authorisation.</div>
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
                              {adviserName || 'Your Adviser'}
                            </div>
                            <div className="text-gray-400 text-[10px]">{fmt(req.created_at)}</div>
                          </div>
                          <span className="text-[9px] font-bold px-2 py-1 rounded-full flex-shrink-0"
                            style={{ color: sm.color, background: sm.bg }}>
                            {sm.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 mb-2">
                          {req.insurer && <span className="text-[8px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{req.insurer}</span>}
                          {req.product_type && <span className="text-[8px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{req.product_type}</span>}
                          <span className="text-[8px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{fmtRand(req.monthly_premium)}/mo</span>
                        </div>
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
                                <span className="text-gray-400 text-[9px] ml-2">by {a.performed_by_role}</span>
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
