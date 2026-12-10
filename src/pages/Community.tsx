import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import StokvelHub from './StokvelHub';

const CENTRAL_WA = import.meta.env.VITE_WA_NUMBER || '27718810266';

async function deriveRefCode(saId: string): Promise<string> {
  const data = new TextEncoder().encode(saId + 'p3referral');
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).slice(0, 4)
    .map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

type Funnel = { reached_channel: number; downloaded_app: number; reached_presentation: number };

export default function Community() {
  const { saId, loading: clientLoading } = useCurrentClient();
  const [referralCode, setReferralCode] = useState('');
  const [shareCount,   setShareCount]   = useState(0);
  const [funnel,       setFunnel]       = useState<Funnel | null>(null);

  useEffect(() => {
    if (clientLoading || !saId) return;
    (async () => {
      const code = await deriveRefCode(saId);
      setReferralCode(code);
      supabase.from('clients').update({ referral_code: code }).eq('sa_id_number', saId);
      const scRes = await supabase.from('referral_events').select('id', { count: 'exact', head: true }).eq('referrer_sa_id', saId).eq('event_type', 'QR_SHARED');
      setShareCount(scRes.count || 0);
      const { data: funnelRows } = await supabase.rpc('referral_funnel');
      const row = Array.isArray(funnelRows) ? funnelRows[0] : null;
      if (row) setFunnel(row);
    })();
  }, [clientLoading, saId]);

  async function logShare() {
    if (!saId || !referralCode) return;
    await supabase.from('referral_events').insert({ referrer_sa_id: saId, referral_code: referralCode, event_type: 'QR_SHARED', metadata: { via: 'whatsapp_share' } });
    setShareCount(c => c + 1);
  }

  return (
    <div className="px-4 pt-5 pb-4 max-w-lg mx-auto space-y-4">

      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="fade-up">
        <p className="text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>
          Community
        </p>
        <h1 className="font-black tracking-tight leading-[1.02]" style={{ fontSize: 32, letterSpacing: '-0.02em', color: 'var(--deep)' }}>
          Grow together.
        </h1>
        <p className="text-sm mt-2" style={{ color: 'var(--text-2)' }}>
          Your community and your referral circle — private, and yours to grow.
        </p>
      </div>

      {/* ── Referral QR ───────────────────────────────────────── */}
      {referralCode ? (() => {
        const qrValue = `https://wa.me/${CENTRAL_WA}?text=${encodeURIComponent(`P3REF:${referralCode} – I'd like to join Partridg3.`)}`;
        const shareText = `Join me at Partridg3 Wealth — SA's community-first financial planning service.\n\nUse my referral code: ${referralCode}\n\nWhatsApp us: +${CENTRAL_WA}\n\nLet's build wealth together. 🌱`;
        const shareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
        return (
          <div className="fade-up delay-1" style={{
            borderRadius: 24,
            background: 'linear-gradient(145deg,#0D3326,#1A4A34)',
            border: '1px solid rgba(52,211,153,0.15)',
            boxShadow: '0 8px 32px rgba(5,150,105,0.2)',
            padding: 20,
          }}>
            <div className="flex items-center gap-4">
              <div className="rounded-2xl p-2 flex-shrink-0" style={{ background: 'rgba(255,255,255,0.95)', boxShadow: '0 2px 12px rgba(0,0,0,0.15)' }}>
                <QRCodeSVG value={qrValue} size={76} fgColor="#0D1F19" bgColor="#FFFFFF" level="M" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-white font-bold text-sm leading-tight">Refer a friend</div>
                <div className="text-xs mt-1 leading-snug" style={{ color: 'rgba(255,255,255,0.55)' }}>
                  Your code: <span className="grad-gold font-mono font-bold">{referralCode}</span>
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
                  {shareCount} {shareCount === 1 ? 'share' : 'shares'} so far
                </div>
                <a href={shareHref} target="_blank" rel="noopener noreferrer" onClick={logShare}
                  className="inline-flex items-center gap-1.5 mt-2.5 text-[10px] font-bold px-3 py-1.5 rounded-full no-underline text-white"
                  style={{ background: '#25D366', boxShadow: '0 2px 8px rgba(37,211,102,0.35)' }}>
                  <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                    <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.556 4.122 1.528 5.855L.057 23.882a.5.5 0 0 0 .611.61l6.098-1.488A11.954 11.954 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.686-.523-5.204-1.433l-.374-.22-3.862.942.973-3.785-.243-.389A9.937 9.937 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
                  </svg>
                  Share on WhatsApp
                </a>
              </div>
            </div>

            {funnel && funnel.reached_channel > 0 && (
              <div className="mt-3 pt-3 grid grid-cols-3 gap-2" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                {[
                  { label: 'Reached out', value: funnel.reached_channel, color: 'rgba(255,255,255,0.55)' },
                  { label: 'Downloaded',  value: funnel.downloaded_app,  color: '#34D399' },
                  { label: 'Presented',   value: funnel.reached_presentation, color: '#C9A96E' },
                ].map(s => (
                  <div key={s.label} className="text-center">
                    <div className="text-lg font-extrabold tabular-nums" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[8px] font-semibold uppercase tracking-wide mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 pt-3 text-[9px] text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ color: 'rgba(255,255,255,0.25)' }}>Scan · tap Share · referrals tracked by your unique code</span>
            </div>
          </div>
        );
      })() : (
        <div className="fade-up delay-1 rounded-3xl p-5 relative overflow-hidden"
          style={{ background: 'linear-gradient(145deg,#0D3326,#1A4A34)', border: '1px solid rgba(52,211,153,0.12)', boxShadow: '0 8px 32px rgba(5,150,105,0.2)' }}>
          <div className="absolute -top-8 -right-8 w-32 h-32 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(52,211,153,0.10) 0%, transparent 70%)' }} />
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'rgba(52,211,153,0.55)' }}>
            Referrals
          </div>
          <div className="text-white font-bold text-sm mb-1">Grow the Partridg3 family</div>
          <p className="text-[11px] leading-relaxed mb-4" style={{ color: 'rgba(255,255,255,0.45)' }}>
            Know someone who deserves better financial planning? Invite them to join.
          </p>
          <a
            href={`https://wa.me/?text=${encodeURIComponent('I found a financial planning service that actually looks out for you.\n\nCheck out Partridg3 Wealth — community-first, adviser-led.\n\nWhatsApp them: +27718810266 🌱')}`}
            target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-[10px] font-bold px-4 py-2 rounded-full no-underline text-white"
            style={{ background: '#25D366', boxShadow: '0 2px 8px rgba(37,211,102,0.35)' }}>
            <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
              <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.556 4.122 1.528 5.855L.057 23.882a.5.5 0 0 0 .611.61l6.098-1.488A11.954 11.954 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.686-.523-5.204-1.433l-.374-.22-3.862.942.973-3.785-.243-.389A9.937 9.937 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
            </svg>
            Invite on WhatsApp
          </a>
          <div className="mt-3 pt-3 text-[9px]" style={{ borderTop: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.2)' }}>
            Your personal referral QR unlocks once your adviser links your profile.
          </div>
        </div>
      )}

      {/* ── Community groups ──────────────────────────────────── */}
      <div className="fade-up delay-2">
        <div className="text-[10px] font-bold uppercase tracking-widest mb-3 px-1" style={{ color: 'var(--text-2)' }}>Your Community</div>
        <StokvelHub saId={saId} />
      </div>

    </div>
  );
}
