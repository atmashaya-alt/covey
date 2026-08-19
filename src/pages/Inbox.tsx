import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type Mandate = {
  id: string;
  sa_id_number: string;
  client_full_name: string;
  insurer_name: string;
  product_name: string;
  premium_amount: number;
  debit_order_day: number;
  bank_name: string;
  account_type: string;
  account_last4: string;
  status: 'PENDING' | 'AUTHORISED' | 'DECLINED';
  authorised_at?: string;
  declined_at?: string;
  created_at: string;
};

type ClientNotification = {
  id: string;
  client_sa_id: string;
  fna_id?: string;
  notification_type: string;
  title: string;
  body: string;
  scheduled_at: string;
  sent_at?: string;
  read_at?: string;
  response?: 'QUOTING' | 'NOT_READY' | 'NOT_INTERESTED' | null;
  responded_at?: string;
  created_at: string;
};

function ordSuffix(n: number) {
  const s = ['th','st','nd','rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

export default function Inbox() {
  const navigate = useNavigate();
  const { saId } = useCurrentClient();
  const [mandates,      setMandates]      = useState<Mandate[]>([]);
  const [notifications, setNotifications] = useState<ClientNotification[]>([]);
  const [pendingConsents,   setPendingConsents]   = useState(0);
  const [pendingSignatures, setPendingSignatures] = useState(0);
  const [loading,  setLoading]  = useState(true);
  const [acting,   setActing]   = useState<string | null>(null);

  useEffect(() => {
    if (!saId) return;
    async function load() {
      const [mandateRes, notifRes, consentRes, sigRes] = await Promise.all([
        supabase
          .from('debicheck_consents')
          .select('*')
          .eq('sa_id_number', saId)
          .order('created_at', { ascending: false }),
        supabase
          .from('client_notifications')
          .select('*')
          .eq('client_sa_id', saId)
          .lte('scheduled_at', new Date().toISOString())
          .order('scheduled_at', { ascending: false }),
        supabase.from('consent_requests').select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING').eq('client_sa_id', saId),
        supabase.from('signature_requests').select('id', { count: 'exact', head: true })
          .eq('sa_id_number', saId).eq('status', 'PENDING'),
      ]);

      setMandates((mandateRes.data as Mandate[]) || []);
      setNotifications((notifRes.data as ClientNotification[]) || []);
      setPendingConsents(consentRes.count || 0);
      setPendingSignatures(sigRes.count || 0);
      setLoading(false);
    }
    load();
  }, [saId]);

  async function authorise(id: string) {
    setActing(id);
    await supabase.from('debicheck_consents').update({
      status: 'AUTHORISED',
      authorised_at: new Date().toISOString(),
    }).eq('id', id);
    setMandates(ms => ms.map(m => m.id === id
      ? { ...m, status: 'AUTHORISED', authorised_at: new Date().toISOString() }
      : m
    ));
    setActing(null);
  }

  async function decline(id: string) {
    setActing(id);
    await supabase.from('debicheck_consents').update({
      status: 'DECLINED',
      declined_at: new Date().toISOString(),
    }).eq('id', id);
    setMandates(ms => ms.map(m => m.id === id
      ? { ...m, status: 'DECLINED', declined_at: new Date().toISOString() }
      : m
    ));
    setActing(null);
  }

  async function respondNotif(id: string, response: 'QUOTING' | 'NOT_READY' | 'NOT_INTERESTED') {
    setActing(id);
    const now = new Date().toISOString();
    await supabase.from('client_notifications').update({
      response,
      responded_at: now,
      read_at: now,
    }).eq('id', id);
    setNotifications(ns => ns.map(n => n.id === id
      ? { ...n, response, responded_at: now, read_at: now }
      : n
    ));
    setActing(null);
  }

  const pendingMandates   = mandates.filter(m => m.status === 'PENDING');
  const completedMandates = mandates.filter(m => m.status !== 'PENDING');
  const pendingNotifs     = notifications.filter(n => !n.response);
  const completedNotifs   = notifications.filter(n => !!n.response);
  const totalPending      = pendingMandates.length + pendingNotifs.length + pendingConsents + pendingSignatures;

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
      {[1, 2].map(i => <div key={i} className="h-44 card animate-pulse" />)}
    </div>
  );

  return (
    <div className="px-4 pt-6 pb-6 max-w-lg mx-auto">
      <button onClick={() => navigate('/dashboard')}
        className="text-gray-400 text-sm mb-5 flex items-center gap-1 hover:text-gray-600 transition-colors">
        ← Back
      </button>

      <div className="mb-6">
        <h1 className="text-xl font-bold text-[#1A2E26]">Inbox</h1>
        <p className="text-gray-400 text-sm mt-1">Messages and authorisations from your adviser.</p>
      </div>

      {totalPending === 0 && mandates.length === 0 && notifications.length === 0 && (
        <div className="card p-10 text-center">
          <div className="text-3xl mb-3">🔔</div>
          <div className="text-[#1A2E26] font-semibold text-sm">Nothing to action</div>
          <div className="text-gray-400 text-xs mt-1">Your adviser will send messages and authorisation requests here.</div>
        </div>
      )}

      {/* Signatures + Consent — entry cards into their own dedicated flows */}
      {(pendingSignatures > 0 || pendingConsents > 0) && (
        <div className="mb-6 space-y-3">
          {pendingSignatures > 0 && (
            <EntryCard
              icon="✎" color="#059669"
              title="Signature requests"
              sub={`${pendingSignatures} document${pendingSignatures !== 1 ? 's' : ''} awaiting your signature`}
              onClick={() => navigate('/sign')}
            />
          )}
          {pendingConsents > 0 && (
            <EntryCard
              icon="🔒" color="#D97706"
              title="Consent requests"
              sub={`${pendingConsents} request${pendingConsents !== 1 ? 's' : ''} from your adviser awaiting your response`}
              onClick={() => navigate('/consent')}
            />
          )}
        </div>
      )}

      {/* Pending FNA follow-ups */}
      {pendingNotifs.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">
              From Your Adviser · {pendingNotifs.length}
            </span>
          </div>
          <div className="space-y-3">
            {pendingNotifs.map(n => (
              <NotifCard key={n.id} notif={n} acting={acting} onRespond={respondNotif} />
            ))}
          </div>
        </div>
      )}

      {/* Pending DebiCheck mandates */}
      {pendingMandates.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-600">
              Action Required · {pendingMandates.length}
            </span>
          </div>
          <div className="space-y-3">
            {pendingMandates.map(m => (
              <MandateCard key={m.id} mandate={m} acting={acting}
                onAuthorise={() => authorise(m.id)}
                onDecline={() => decline(m.id)} />
            ))}
          </div>
        </div>
      )}

      {/* Completed items */}
      {(completedNotifs.length > 0 || completedMandates.length > 0) && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-gray-300 mb-3">Completed</div>
          <div className="space-y-2">
            {completedNotifs.map(n => <CompletedNotifCard key={n.id} notif={n} />)}
            {completedMandates.map(m => <CompletedCard key={m.id} mandate={m} />)}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Entry card — hands off to a dedicated flow (Sign / Consent) ─────────────

function EntryCard({ icon, color, title, sub, onClick }: {
  icon: string; color: string; title: string; sub: string; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full card-hover p-4 flex items-center gap-3.5 text-left"
      style={{ background: `linear-gradient(155deg, ${color}10, ${color}03)`, border: `1px solid ${color}22` }}
    >
      <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0"
        style={{ background: `${color}18`, border: `1px solid ${color}28`,
          boxShadow: `0 3px 10px ${color}20, 0 2px 0 ${color}30, 0 1px 0 rgba(255,255,255,0.7) inset` }}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-bold" style={{ color: '#1A2E26' }}>{title}</div>
        <div className="text-[11px] mt-0.5 leading-snug" style={{ color: '#6B7280' }}>{sub}</div>
      </div>
      <div className="text-lg flex-shrink-0" style={{ color }}>→</div>
    </button>
  );
}

// ── FNA Notification card ────────────────────────────────────────────────────

function NotifCard({ notif: n, acting, onRespond }: {
  notif: ClientNotification;
  acting: string | null;
  onRespond: (id: string, r: 'QUOTING' | 'NOT_READY' | 'NOT_INTERESTED') => void;
}) {
  const busy = acting === n.id;
  return (
    <div className="card overflow-hidden">
      <div className="px-5 pt-4 pb-3"
        style={{ background: 'linear-gradient(135deg,#0D3326 0%,#1A4A34 100%)' }}>
        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/60 mb-2">
          Message from Your Adviser
        </div>
        <div className="text-white font-bold text-sm leading-tight">{n.title}</div>
        <div className="text-emerald-300/60 text-[10px] mt-1">
          {new Date(n.scheduled_at).toLocaleDateString('en-ZA', { dateStyle: 'medium' })}
        </div>
      </div>
      <div className="px-5 py-4">
        <p className="text-[#1A2E26] text-sm leading-relaxed mb-4">{n.body}</p>
        <p className="text-gray-400 text-xs mb-3 font-medium">How would you like to proceed?</p>
        <div className="space-y-2">
          <button
            onClick={() => onRespond(n.id, 'QUOTING')}
            disabled={busy}
            className="w-full py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-50 transition-all"
            style={{ background: 'linear-gradient(135deg,#059669,#047857)' }}
          >
            {busy ? '…' : "✓ Start Quoting — I'm ready to proceed"}
          </button>
          <button
            onClick={() => onRespond(n.id, 'NOT_READY')}
            disabled={busy}
            className="w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors"
            style={{ background: 'rgba(251,191,36,0.08)', color: '#D97706', border: '1px solid rgba(251,191,36,0.2)' }}
          >
            Not Ready Yet — Please Follow Up Later
          </button>
          <button
            onClick={() => onRespond(n.id, 'NOT_INTERESTED')}
            disabled={busy}
            className="w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors"
            style={{ background: 'rgba(239,68,68,0.08)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.15)' }}
          >
            Not Interested at This Time
          </button>
        </div>
      </div>
    </div>
  );
}

function CompletedNotifCard({ notif: n }: { notif: ClientNotification }) {
  const map = {
    QUOTING:        { label: 'Quoting requested',   color: '#059669', bg: 'rgba(5,150,105,0.06)',   border: 'rgba(5,150,105,0.12)' },
    NOT_READY:      { label: 'Follow-up requested', color: '#D97706', bg: 'rgba(251,191,36,0.06)', border: 'rgba(251,191,36,0.12)' },
    NOT_INTERESTED: { label: 'Not interested',      color: '#EF4444', bg: 'rgba(239,68,68,0.06)',  border: 'rgba(239,68,68,0.12)' },
  };
  const s = map[n.response!] ?? { label: n.response, color: '#9CA3AF', bg: 'rgba(0,0,0,0.03)', border: 'rgba(0,0,0,0.06)' };
  return (
    <div className="rounded-2xl px-4 py-3" style={{ background: s.bg, border: `1px solid ${s.border}` }}>
      <div className="text-[#1A2E26] font-semibold text-sm">{n.title}</div>
      <div className="text-xs mt-1 font-medium" style={{ color: s.color }}>{s.label}</div>
      {n.responded_at && (
        <div className="text-[10px] text-gray-400 mt-0.5">
          {new Date(n.responded_at).toLocaleDateString('en-ZA', { dateStyle: 'medium' })}
        </div>
      )}
    </div>
  );
}

// ── DebiCheck mandate cards ──────────────────────────────────────────────────

function MandateCard({ mandate: m, acting, onAuthorise, onDecline }: {
  mandate: Mandate;
  acting: string | null;
  onAuthorise: () => void;
  onDecline: () => void;
}) {
  const busy = acting === m.id;

  return (
    <div className="card overflow-hidden">
      <div className="px-5 pt-4 pb-3"
        style={{ background: 'linear-gradient(135deg,#0D3326 0%,#1A4A34 100%)' }}>
        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/60 mb-2">
          DebiCheck Mandate
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-white font-bold text-sm leading-tight">{m.client_full_name}</div>
            <div className="text-emerald-300/60 text-xs font-mono mt-0.5">{m.sa_id_number}</div>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-white font-bold text-base tabular-nums">
              R {Number(m.premium_amount).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-emerald-400/50 text-[10px]">per month</div>
          </div>
        </div>
      </div>

      <div className="px-5 py-4">
        <div className="space-y-1.5 mb-4">
          <MRow label="Insurer"    value={m.insurer_name} />
          <MRow label="Product"   value={m.product_name} />
          <MRow label="Bank"      value={`${m.bank_name} · ${m.account_type} · ····${m.account_last4}`} />
          <MRow label="Debit day" value={`${m.debit_order_day}${ordSuffix(m.debit_order_day)} of each month`} />
        </div>

        <div className="flex gap-2">
          <button
            onClick={onAuthorise}
            disabled={busy}
            className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-50 transition-all"
            style={{ background: 'linear-gradient(135deg,#059669,#047857)' }}
          >
            {busy ? '…' : '✓  Authorise'}
          </button>
          <button
            onClick={onDecline}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors"
            style={{ background: 'rgba(239,68,68,0.08)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.15)' }}
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}

function CompletedCard({ mandate: m }: { mandate: Mandate }) {
  const isAuth    = m.status === 'AUTHORISED';
  const color     = isAuth ? '#059669' : '#EF4444';
  const bg        = isAuth ? 'rgba(5,150,105,0.06)' : 'rgba(239,68,68,0.06)';
  const border    = isAuth ? 'rgba(5,150,105,0.12)' : 'rgba(239,68,68,0.12)';
  const ts        = isAuth ? m.authorised_at : m.declined_at;

  return (
    <div className="rounded-2xl px-4 py-3 flex items-center justify-between gap-4"
      style={{ background: bg, border: `1px solid ${border}` }}>
      <div>
        <div className="text-[#1A2E26] font-semibold text-sm">{m.insurer_name} · {m.product_name}</div>
        <div className="text-gray-400 text-xs mt-0.5 font-mono">{m.sa_id_number}</div>
        {ts && (
          <div className="text-[10px] mt-0.5" style={{ color }}>
            {isAuth ? 'Authorised' : 'Declined'} ·{' '}
            {new Date(ts).toLocaleDateString('en-ZA', { dateStyle: 'medium' })}{' '}
            {new Date(ts).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}
          </div>
        )}
      </div>
      <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
        style={{ background: color + '18', color, border: `1px solid ${color}35` }}>
        {isAuth ? '✓' : '✗'}
      </div>
    </div>
  );
}

function MRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-gray-400 text-xs w-20 flex-shrink-0">{label}</span>
      <span className="text-[#1A2E26] text-xs font-medium text-right">{value}</span>
    </div>
  );
}
